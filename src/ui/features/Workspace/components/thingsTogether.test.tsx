import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { strengthOf } from "../utils/appear";
import { DURATION } from "../../../theme/motion";
import { markStrength } from "../utils/markPresence";
import { pageAsLaid } from "../utils/arrowWords";
import type { Caption } from "../store/types";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout } from "./drawnLayoutContext";
import Arrows2D from "./Arrows2D";
import Captions2D from "./Captions2D";
import Labels2D from "./Labels2D";
import Pluses2D from "./Pluses2D";
import Shapes2D from "./Shapes2D";

// What belongs to a structure, or came with it, comes and goes with it: in every frame drawn, the words under a structure, and the arrow,
// the "+" and the words of a reaction, and the brackets round it, as strong and as large as the structure they are with (utils/appear
// `broughtWith`, `captionsLeft`, utils/bracketsOnWay).
// Through the real provider and the real components; the batch that draws the letters tells what it is asked to draw.

vi.mock("../../../fonts/typefaces", () => ({ useLabelFontUrl: () => "typeface-a.woff", useRunFontUrls: () => ({}), useCutUrls: () => ({ "": "typeface-cut.woff" }), useTypefaces: () => 0, cutName: () => "", needsFallback: () => false }));
type Run = { text: string; size: number; scale?: number; x: number; y: number };
type Held = { item: unknown; runs: readonly Run[]; fillOpacity: number; set: boolean };
const batches = vi.hoisted(() => ({ all: new Set<{ held: Map<string, Held>; sync(): void }>(), sets: [] as string[] }));
vi.mock("./textBatch", async () => {
  const THREE = await import("three");
  const real = await vi.importActual<typeof import("./textBatch")>("./textBatch");
  class TextBatch {
    readonly root = new THREE.Group();
    readonly held = new Map<string, Held>();
    readonly told = new Set<() => void>();
    constructor() {
      batches.all.add(this);
    }
    has = (key: string, item: unknown) => this.held.get(key)?.item === item;
    holds = (key: string) => this.held.has(key);
    set(key: string, item: unknown, runs: readonly Run[], level: number) {
      batches.sets.push(runs.map((r) => r.text).join(""));
      const was = this.held.get(key);
      this.held.set(key, { item, runs, fillOpacity: level, set: !!was?.set && was.runs.length === runs.length });
    }
    keepOnly(keep: ReadonlySet<string>) {
      for (const k of [...this.held.keys()]) if (!keep.has(k)) this.held.delete(k);
    }
    shown = (key: string) => !!this.held.get(key)?.set;
    due = (key: string) => this.shown(key);
    unseen = () => ![...this.held.keys()].some((key) => this.shown(key));
    members = () => this.held.values();
    fadeKey(key: string, level: number) {
      const h = this.held.get(key);
      if (h) h.fillOpacity = level;
    }
    setting = () => [...this.held.values()].some((h) => !h.set);
    onSynced(f: () => void) {
      this.told.add(f);
      return () => void this.told.delete(f);
    }
    sync() {
      let any = false;
      for (const h of this.held.values()) if (!h.set) any = h.set = true;
      if (any) for (const f of [...this.told]) f();
    }
    dispose() {
      batches.all.delete(this);
    }
  }
  return { TextBatch, BOLD: 0, ITALIC_SLANT: 0, atSize: real.atSize };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, `onFrame` told as it is asked to draw. */
function nothingDrawn(onFrame: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const host = { style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy(
    { render: onFrame, getPixelRatio: () => 1, capabilities: { isWebGL2: true }, domElement: { ...host, parentElement: host }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } },
    handler,
  );
}

let clock = 0;
let timers: { id: number; at: number; f: () => void }[] = [];
const mounted: (() => Promise<void>)[] = [];
beforeEach(() => {
  const none = () => undefined;
  let next = 1;
  const setTimer = (f: () => void, ms = 0) => (timers.push({ id: next, at: clock + ms, f }), next++);
  const clearTimer = (id: number) => void (timers = timers.filter((t) => t.id !== id));
  vi.stubGlobal("window", { addEventListener: none, removeEventListener: none, setTimeout: setTimer, clearTimeout: clearTimer, requestAnimationFrame: () => 0, cancelAnimationFrame: none, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", none);
  clock = 1000;
  timers = [];
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  batches.all.clear();
});

/** HO-CH2-CH3, its first atom at `x`, numbered from `first`. */
const chain = (x: number, first: number) => ({
  atoms: [0, 1, 2].map((i) => ({ id: first + i, x: x + 1.3 * i, y: i % 2 ? 0.75 : 0, r: 0.9, el: i ? "C" : "O" })),
  bonds: [0, 1].map((i) => ({ id: first + i, a: first + i, b: first + i + 1, order: 1 })),
});
const both = (a: ReturnType<typeof chain>, b: ReturnType<typeof chain>) => ({ atoms: [...a.atoms, ...b.atoms], bonds: [...a.bonds, ...b.bonds] });

/** How something is drawn in a frame: its strength and its size, as shares of its own. */
type Look = { strength: number; size: number };
type Seen = { atoms: Map<number, Look>; words: Map<string, Look[]>; /** How high on the page each of the words is. */ heights: Map<string, number>; arrows: Look[]; pluses: Look[]; /** The lines of brackets and boxes, and where their middle is. */ shapes: (Look & { x: number })[] };

/** The size `o` is drawn at, with all that holds it. */
const sizeOf = (o: THREE.Object3D | null): number => (o ? o.scale.x * sizeOf(o.parent) : 1);

/** How high on the page the height `y` in what `o` holds is. */
const heightOf = (o: THREE.Object3D | null, y: number): number => (o ? heightOf(o.parent, o.position.y + o.scale.y * y) : y);

/** How far across the page the place `x` in what `o` holds is. */
const acrossOf = (o: THREE.Object3D | null, x: number): number => (o ? acrossOf(o.parent, o.position.x + o.scale.x * x) : x);

async function page(zoom = 40) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const frames: Seen[] = [];
  const drawn: { now: ReturnType<typeof useDrawnLayout> | null } = { now: null };
  let scene: THREE.Object3D | null = null;
  function Now() {
    const now = useDrawnLayout();
    useLayoutEffect(() => void (drawn.now = now));
    return null;
  }
  const seen = (): Seen => {
    const { atoms, growing, held } = drawn.now!;
    const out: Seen = { atoms: new Map(atoms.map((a) => [a.id, { strength: strengthOf(a.id, growing, held), size: growing?.get(a.id) ?? 1 }])), words: new Map(), heights: new Map(), arrows: [], pluses: [], shapes: [] };
    for (const b of batches.all) {
      const root = (b as unknown as { root: THREE.Object3D }).root;
      let shown = !!root.parent;
      root.traverseAncestors((o) => (shown &&= o.visible));
      if (!shown) continue;
      for (const h of b.held.values()) {
        if (!h.set || !h.runs.length) continue;
        const text = h.runs.map((r) => r.text).join("");
        out.words.set(text, [...(out.words.get(text) ?? []), { strength: h.fillOpacity, size: sizeOf(root) }]);
        out.heights.set(text, heightOf(root, h.runs[0].y));
      }
    }
    scene?.traverse((o) => {
      const m = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      if (m.geometry?.attributes?.middle) {
        m.geometry.computeBoundingBox();
        const { min, max } = m.geometry.boundingBox!;
        out.shapes.push({ strength: m.material.opacity, size: sizeOf(m), x: acrossOf(m, (min.x + max.x) / 2) });
      }
      if (m.geometry?.type !== "ShapeGeometry") return;
      m.geometry.computeBoundingBox();
      const wide = m.geometry.boundingBox!.max.x - m.geometry.boundingBox!.min.x;
      (wide > 2 ? out.arrows : out.pluses).push({ strength: m.material.userData.inkNow as number, size: sizeOf(m) });
    });
    return out;
  };
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(() => void (drawn.now && frames.push(seen()))) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom, position: [0, 0, 100] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Shapes2D />
          <Labels2D />
          <Arrows2D />
          <Pluses2D />
          <Captions2D />
          <Now />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  scene = three.scene;
  let t = 0;
  const run = async (n: number) => {
    for (let i = 0; i < n; i++) {
      clock += 1000 / 60;
      t += 1 / 60;
      await act(async () => {
        const due = timers.filter((x) => x.at <= clock);
        timers = timers.filter((x) => x.at > clock);
        for (const x of due) x.f();
      });
      await act(async () => three.advance(t, true));
      await act(async () => batches.all.forEach((b) => b.sync()));
    }
  };
  /** What each of the `n` frames after `edit` showed. */
  const after = async (edit: () => void, n: number) => {
    const from = frames.length;
    await act(async () => edit());
    await run(n);
    return frames.slice(from);
  };
  const words = (captions: Partial<Caption>[]) => after(() => void doc.edit("words", (d) => ({ ...d, nextCaptionId: 9, captions: captions as Caption[] })), 60);
  await run(60);
  return { doc, st, after, words };
}

/** Where in `frames` what `of` gives of each is not one thing as strong and as large as atom `id`; let off, the first `late` frames that have none of it: letters are drawn a frame after they are asked for. */
function offFrom(frames: readonly Seen[], id: number, of: (f: Seen) => readonly Look[], late = 0): string[] {
  return frames.flatMap((f, n) => {
    const s = f.atoms.get(id) ?? { strength: 0, size: 0 };
    const got = of(f);
    if (!got.length && (s.strength === 0 || n < late)) return [];
    if (got.length === 1 && Math.abs(got[0].strength - s.strength) < 1e-6 && (s.strength === 0 || Math.abs(got[0].size - s.size) < 1e-6)) return [];
    return [`frame ${n}: ${got.map((g) => `${g.strength.toFixed(2)} at ${g.size.toFixed(2)}`).join(" and ") || "none"}, its structure ${s.strength.toFixed(2)} at ${s.size.toFixed(2)}`];
  });
}

describe("what belongs to a structure comes and goes with it", () => {
  it("the words under it, deleted with it, undone and done again", async () => {
    const { doc, st, after, words } = await page();
    await after(() => st().putRead(chain(0, 0) as never), 60);
    const ids = st().model.atoms.map((a) => a.id);
    await words([{ id: 1, x: 1.3, y: -1.5, text: "4a", of: { atom: ids[0] } }]);
    const off: Record<string, string[]> = {};
    const look = (name: string, f: Seen[], late = 0) => void (off[name] = offFrom(f, ids[0], (s) => s.words.get("4a") ?? [], late));
    look("deleted", await after(() => (st().setSel({ atoms: new Set(ids), bonds: new Set() }), st().deleteSelection()), 40));
    expect(st().captions).toEqual([]);
    look("undone", await after(() => void doc.undo(), 40), 2);
    look("done again", await after(() => void doc.redo(), 40));
    // (brought back while still going: from the strength it had, never at once)
    await after(() => void doc.undo(), 40);
    look("deleted, for a moment", await after(() => void doc.redo(), 6));
    look("undone at once", await after(() => void doc.undo(), 40));
    expect(off).toEqual({ deleted: [], undone: [], "done again": [], "deleted, for a moment": [], "undone at once": [] });
  });

  it("the arrow, the + and the words of a reaction put down, undone and done again", async () => {
    const { doc, st, after } = await page();
    const scheme = { arrows: [{ id: 1, x: 7, y: 0.4, angle: 0, length: 4 }], pluses: [{ id: 1, x: -2, y: 0.4 }], captions: [{ x: 7, y: 1.2, text: "Pd", arrow: 1 }, { x: 1, y: 6, text: "rt" }] };
    const off: Record<string, string[]> = {};
    let id = 0;
    const look = (name: string, f: Seen[], what: ("arrow" | "plus" | "Pd" | "rt")[]) => {
      for (const w of what) off[`${w} ${name}`] = offFrom(f, id, (s) => (w === "arrow" ? s.arrows : w === "plus" ? s.pluses : (s.words.get(w) ?? [])), w.length === 2 ? 3 : 0);
    };
    const came = await after(() => st().putRead(both(chain(0, 0), chain(11, 3)) as never, scheme as never), 60);
    expect(st().captions.map((c) => [c.text, c.arrow])).toEqual([["Pd", st().arrows[0].id], ["rt", undefined]]);
    id = st().model.atoms[0].id;
    look("put down", came, ["arrow", "plus", "Pd", "rt"]);
    look("undone", await after(() => void doc.undo(), 40), ["arrow", "plus", "Pd", "rt"]);
    look("done again", await after(() => void doc.redo(), 40), ["arrow", "plus", "Pd", "rt"]);
    expect(Object.fromEntries(Object.entries(off).filter(([, f]) => f.length))).toEqual({});
  });

  it("the words over and under an arrow go from where they are drawn, deleted and done again: nearer their middle in every frame, never past where they stood", async () => {
    const { doc, st, after } = await page();
    // (too long for one line over so short an arrow: in two, over and under it, off the place the page keeps)
    const scheme = { arrows: [{ id: 1, x: 7, y: 0.4, angle: 0, length: 4 }], pluses: [], captions: [{ x: 7, y: 1.2, text: "AIBN, PhMe", arrow: 1 }] };
    await after(() => st().putRead(both(chain(0, 0), chain(11, 3)) as never, scheme as never), 60);
    const all = () => ({ atoms: new Set(st().model.atoms.map((a) => a.id)), bonds: new Set<number>() });
    const stood = (await after(() => undefined, 2))[1].heights;
    const { y } = pageAsLaid(st(), editorLayoutOptions(styleOf(st().docStyle))).captions[0];
    expect([stood.get("AIBN,")! > 0.4, stood.get("PhMe")! < 0.4, Math.abs(y - 1.2) > 0.5]).toEqual([true, true, true]);
    // (as far from their middle, `y`, as they are large)
    const off = (frames: Seen[]) =>
      frames.flatMap((f, n) =>
        ["AIBN,", "PhMe"].flatMap((w) => {
          const s = f.words.get(w)?.[0];
          const [at, wanted] = [f.heights.get(w)!, y + (stood.get(w)! - y) * (s?.size ?? 1)];
          return !s?.strength || Math.abs(at - wanted) < 1e-6 ? [] : [`frame ${n}: ${w} at ${at.toFixed(2)}, not ${wanted.toFixed(2)}`];
        }),
      );
    const looks: Record<string, string[]> = {};
    looks.deleted = off(await after(() => (st().setSel(all()), st().deleteSelection()), 40));
    expect([st().captions, st().arrows]).toEqual([[], []]);
    await after(() => void doc.undo(), 40);
    looks["done again"] = off(await after(() => void doc.redo(), 40));
    expect(looks).toEqual({ deleted: [], "done again": [] });
  });

  it("an arrow and a + put down by themselves come by themselves, at their size, whatever structure is there", async () => {
    const { doc, st, after } = await page();
    await after(() => st().putRead(chain(0, 0) as never), 60);
    const [first] = await after(() => void doc.edit("things", (d) => ({ ...d, arrows: [{ id: 1, x: 7, y: 0.4, angle: 0, length: 4 }], pluses: [{ id: 1, x: -2, y: 0.4 }] }) as never), 1);
    const strength = markStrength(1 / 60 / DURATION.base);
    for (const [seen] of [first.arrows, first.pluses]) {
      expect(seen.size).toBe(1);
      expect(seen.strength).toBeCloseTo(strength, 6);
    }
  });

  it("words given another colour go over to it, their letters whole in every frame", async () => {
    const { doc, after, words } = await page();
    await words([{ id: 1, text: "some words", x: 7, y: 0.4 }]);
    const seen = await after(() => void doc.edit("colour", (d) => ({ ...d, captions: (d.captions ?? []).map((c) => ({ ...c, marks: [{ from: 0, to: 10, color: "#c0392b" }] })) })), 30);
    // (by themselves, or word by word on the way: once in every frame)
    const by = (text: string) => seen.map((f) => (f.words.get(text) ?? []).map((w) => w.strength));
    const [whole, some, words2] = [by("some words"), by("some"), by("words")];
    for (const k of seen.keys()) expect([[[1], [], []], [[], [1], [1]]]).toContainEqual([whole[k], some[k], words2[k]]);
    expect(some.filter((w) => w.length).length).toBeGreaterThan(8);
    expect(whole[29]).toEqual([1]);
  });

  it("an arrow and words that stayed as the structure they came with was deleted stay as they are as it comes back", async () => {
    const { doc, st, after } = await page();
    await after(() => st().putRead(both(chain(0, 0), chain(11, 3)) as never, { arrows: [{ id: 1, x: 6, y: 0.4, angle: 0, length: 4 }], pluses: [], captions: [{ x: 1, y: 6, text: "rt" }] } as never), 60);
    // (the one of the two that both came with: the nearer)
    const ids = st().model.atoms.slice(0, 3).map((a) => a.id);
    const frames = [...(await after(() => (st().clearSel(), st().setSel({ atoms: new Set(ids), bonds: new Set() }), st().deleteSelection()), 40)), ...(await after(() => void doc.undo(), 40))];
    expect(st().model.atoms).toHaveLength(6);
    const whole = { strength: 1, size: 1 };
    expect(frames.flatMap((f, n) => (JSON.stringify([f.arrows, f.words.get("rt")]) === JSON.stringify([[whole], [whole]]) ? [] : [n]))).toEqual([]);
  });

  it("on a page of forty with a number each, one deleted and undone sets no letters but its own", async () => {
    const { doc, st, after, words } = await page();
    const many = Array.from({ length: 40 }, (_, i) => chain(6 * (i % 8), 3 * i)).map((c, i) => ({ atoms: c.atoms.map((a) => ({ ...a, y: a.y - 5 * Math.floor(i / 8) })), bonds: c.bonds.map((b) => ({ ...b, id: 1000 + b.id })) }));
    await after(() => st().putRead({ atoms: many.flatMap((m) => m.atoms), bonds: many.flatMap((m, i) => m.bonds.map((b, k) => ({ ...b, id: 2 * i + k }))) } as never), 60);
    const { atoms } = st().model;
    await words(many.map((_, i) => ({ id: i + 1, x: atoms[3 * i + 1].x, y: atoms[3 * i + 1].y - 2.5, text: `n${i + 1}`, of: { atom: atoms[3 * i].id } })));
    batches.sets.length = 0;
    const mine = atoms.slice(0, 3).map((a) => a.id);
    await after(() => (st().setSel({ atoms: new Set(mine), bonds: new Set() }), st().deleteSelection()), 40);
    const numbers = () => batches.sets.splice(0).filter((t) => /^n\d/.test(t));
    expect(numbers()).toEqual([]);
    await after(() => void doc.undo(), 40);
    expect(st().captions).toHaveLength(40);
    expect(numbers()).toEqual(["n1"]);
  });

  /** Ethanol's ion, a + on its O, in brackets that follow it, or that stand round it free. */
  const inBrackets = async (free = false, zoom = 40) => {
    const p = await page(zoom);
    await p.after(() => p.st().putRead(chain(0, 0) as never), 60);
    const ids = p.st().model.atoms.map((a) => a.id);
    await p.after(() => void p.doc.edit("charge", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === ids[0] ? { ...a, charge: 1 } : a)) } })), 40);
    await p.after(() => void p.st().addShape({ kind: "brackets", x0: -1, y0: -1, x1: 4, y1: 2, ...(free ? {} : { around: ids }) }), 40);
    const all = () => ({ atoms: new Set(ids), bonds: new Set<number>() });
    return { ...p, ids, all };
  };

  it.each([["that follow it", false], ["free, round it", true]])("the brackets %s and the + at them, deleted with it, undone and done again", async (_, free) => {
    const { doc, st, after, ids, all } = await inBrackets(free);
    const there = (await after(() => undefined, 1))[0];
    expect([there.shapes, there.words.get("+")]).toEqual([[{ strength: 1, size: 1, x: expect.any(Number) }], [{ strength: 1, size: 1 }]]);
    const off: Record<string, string[]> = {};
    const look = (name: string, f: Seen[], late = 0) => {
      off[name] = offFrom(f, ids[0], (s) => s.shapes);
      off[`+ ${name}`] = offFrom(f, ids[0], (s) => s.words.get("+") ?? [], late);
    };
    const gone = await after(() => {
      const [s] = st().shapes;
      st().setSel(all());
      if (free) st().selectShapes([s.id]);
      st().deleteSelection();
    }, 40);
    expect([st().model.atoms, st().shapes]).toEqual([[], []]);
    look("deleted", gone);
    // (about the middle of its atoms: it stays within them, however small)
    const [mid, drawn] = [ids.map((_, i) => 1.3 * i).reduce((a, b) => a + b) / 3, there.shapes[0].x];
    for (const f of gone) for (const s of f.shapes) expect(s.x).toBeCloseTo(mid + (drawn - mid) * s.size, 5);
    expect(gone.filter((f) => f.shapes.length).length).toBeGreaterThan(8);
    const back = await after(() => void doc.undo(), 40);
    look("undone", back, 2);
    expect(back.filter((f) => f.shapes[0]?.size < 1).length).toBeGreaterThan(8);
    look("done again", await after(() => void doc.redo(), 40));
    await after(() => void doc.undo(), 40);
    look("deleted, for a moment", await after(() => void doc.redo(), 6));
    look("undone at once", await after(() => void doc.undo(), 40));
    expect(Object.fromEntries(Object.entries(off).filter(([, f]) => f.length))).toEqual({});
    // (there whole, as they were: opaque, and drawn a device pixel wide where the view is out, as faint as any line)
    expect((await after(() => undefined, 2))[1]).toMatchObject({ shapes: there.shapes });
  });

  it("brackets thinner than a device pixel come and go as faint as they are, times how strong their structure is", async () => {
    const { doc, st, after, ids, all } = await inBrackets(false, 5);
    const [{ shapes: [whole] }] = await after(() => undefined, 1);
    expect(whole.strength).toBeLessThan(0.9);
    const frames = [...(await after(() => (st().setSel(all()), st().deleteSelection()), 40)), ...(await after(() => void doc.undo(), 40))];
    const off = frames.flatMap((f, n) => f.shapes.flatMap((s) => (Math.abs(s.strength - whole.strength * (f.atoms.get(ids[0])?.strength ?? 0)) < 1e-6 ? [] : [`frame ${n}: ${s.strength.toFixed(2)}`])));
    expect(off).toEqual([]);
    expect(frames[frames.length - 1].shapes).toEqual([whole]);
  });

  it("free brackets that stay as what is in them goes stay as they are, and as it comes back; a box beside it too", async () => {
    const { doc, st, after, all } = await inBrackets(true);
    await after(() => void st().addShape({ kind: "rect", x0: 8, y0: 0, x1: 9, y1: 1 }), 40);
    const frames = [...(await after(() => (st().clearSel(), st().setSel(all()), st().deleteSelection()), 40)), ...(await after(() => void doc.undo(), 40))];
    expect(st().model.atoms).toHaveLength(3);
    expect(frames.flatMap((f, n) => (f.shapes.length === 2 && f.shapes.every((s) => s.strength === 1 && s.size === 1) ? [] : [n]))).toEqual([]);
  });
});
