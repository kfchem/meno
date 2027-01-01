import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { strengthOf } from "../utils/appear";
import type { Drawn } from "../store/types";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout } from "./drawnLayoutContext";
import Labels2D from "./Labels2D";
import { measured } from "../../../../testing/timeouts";

// The letters of a structure, those at its brackets among them, as strong in every frame drawn as the structure is (utils/appear
// `strengthOf`): put down, deleted, undone, done again, and two deleted one soon after the other. Through the real provider and the real
// labels; the batch that draws them tells what it is asked to draw, each label's letters set a frame after they are asked for, as they are.

vi.mock("../../../fonts/typefaces", () => ({ useLabelFontUrl: () => "typeface-a.woff", useRunFontUrls: () => ({}), useCutUrls: () => ({ "": "typeface-cut.woff" }), useTypefaces: () => 0, cutName: () => "", needsFallback: () => false }));
type Run = { text: string; size: number; scale?: number };
type Held = { item: unknown; runs: readonly Run[]; level: number; set: boolean };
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
      batches.sets.push(key);
      const was = this.held.get(key);
      this.held.set(key, { item, runs, level, set: !!was?.set && was.runs.length === runs.length });
    }
    keepOnly(keep: ReadonlySet<string>) {
      for (const k of [...this.held.keys()]) if (!keep.has(k)) this.held.delete(k);
    }
    shown = (key: string) => !!this.held.get(key)?.set;
    due = (key: string) => this.shown(key);
    unseen = () => ![...this.held.keys()].some((key) => this.shown(key));
    members = () => [][Symbol.iterator]();
    fadeKey(key: string, level: number) {
      const h = this.held.get(key);
      if (h) h.level = level;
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

const group = { id: 1, type: "SRU", label: "n", connect: "HT" };
/** HO-CH2-CH2-CH3, its middle two bracketed or not, an n and ht at the brackets, its first atom at `x` - its second and third made the other way round, so that a walk along it meets them so. */
const chain = (x: number, first = "O", bracketed = true) => ({
  atoms: [0, 2, 1, 3].map((at, i) => ({ id: i + 1, x: x + 1.3 * at, y: at % 2 ? 0.75 : 0, r: 0.9, el: i ? "C" : first, ...(bracketed && (i === 1 || i === 2) ? { sgroups: [group] } : {}) })),
  bonds: [[1, 3], [3, 2], [2, 4]].map(([a, b], i) => ({ id: i + 1, a, b, order: 1 })),
  arrows: [],
  pluses: [],
});

/** What is drawn in a frame: each atom, how strong its structure is; and each label's letters, how strong against those of one at its whole. */
type Seen = { atoms: Map<number, number>; letters: { text: string; key: string; level: number; scale: number }[] };

async function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const frames: Seen[] = [];
  const drawn: { now: ReturnType<typeof useDrawnLayout> | null } = { now: null };
  function Now() {
    const now = useDrawnLayout();
    useLayoutEffect(() => void (drawn.now = now));
    return null;
  }
  const seen = (): Seen => {
    const { atoms, growing, held } = drawn.now!;
    return {
      atoms: new Map(atoms.map((a) => [a.id, strengthOf(a.id, growing, held)])),
      letters: [...batches.all].flatMap((b) => [...b.held].flatMap(([key, h]) => (h.set ? [{ text: h.runs.map((r) => r.text).sort().join(""), key, level: h.level, scale: h.runs[0]?.scale ?? 1 }] : []))),
    };
  };
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(() => void (drawn.now && frames.push(seen()))) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Labels2D />
          <Now />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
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
  const put = (m: object, n = 60) => after(() => st().pasteModel(m as unknown as Drawn), n);
  /** The atoms of the structure on the page with an `el`. */
  const atomsOf = (el: string) => {
    const { atoms } = st().model;
    const at = atoms.findIndex((a) => a.el === el);
    return atoms.slice(at, at + 4).map((a) => a.id);
  };
  // (the typeface's letters have come into view, as they do once it is read)
  await run(60);
  return { doc, st, after, put, atomsOf };
}

/** (What is written at a bracket is drawn letter by letter - utils/labelRuns `lettersApart` -: the h and the t of ht are looked at each by itself.) Where in `frames` the letters `texts` of the structure of atom `id` are not as strong as it, or are drawn twice; `whole`, how strong those of one at its whole are, and `others`, how many others at their whole have the same letters. */
function offFrom(frames: readonly Seen[], id: number, texts: readonly string[], whole: number, others = 0): string[] {
  return frames.flatMap((f, n) => {
    const s = f.atoms.get(id) ?? 0;
    return texts.flatMap((text) => {
      const got = f.letters.filter((l) => l.text === text).map((l) => l.level / whole);
      for (let i = 0; i < (text === "HO" ? 0 : others); i++) if (got.includes(1)) got.splice(got.indexOf(1), 1);
      else return [`frame ${n}: ${text} of the others not whole`];
      return got.length > 1 || Math.abs((got[0] ?? 0) - s) > 1e-6 ? [`frame ${n}: ${text} ${got.map((g) => g.toFixed(2)).join(" and ") || "none"}, its structure ${s.toFixed(2)}`] : [];
    });
  });
}

describe("the letters of a structure, those at its brackets with them", () => {
  for (const beside of [false, true])
    it(`are as strong as it in every frame, put down, deleted, undone and done again${beside ? ", with others on the page" : ""}`, async () => {
      const { doc, st, put, after, atomsOf } = await page();
      if (beside) for (const x of [-9, 9]) await put(chain(x, "N"));
      const came = await put(chain(0));
      const last = came[came.length - 1];
      expect(last.letters.map((l) => l.text).sort()).toEqual([...(beside ? ["2HN", "2HN"] : []), "HO", ...["h", "n", "t"].flatMap((c) => Array<string>(beside ? 3 : 1).fill(c))]);
      const whole = last.letters[0].level;
      const ids = atomsOf("O");
      const off: Record<string, string[]> = {};
      const look = (name: string, frames: Seen[]) => void (off[name] = offFrom(frames, ids[0], ["HO", "n", "h", "t"], whole, beside ? 2 : 0));
      look("put down", came);
      look("deleted", await after(() => (st().setSel({ atoms: new Set(ids), bonds: new Set() }), st().deleteSelection()), 40));
      look("undone", await after(() => void doc.undo(), 40));
      look("done again", await after(() => void doc.redo(), 40));
      expect(off).toEqual({ "put down": [], deleted: [], undone: [], "done again": [] });
    });

  it("of two structures deleted one soon after the other are each as strong as its own in every frame", async () => {
    const { st, put, after, atomsOf } = await page();
    const off: string[] = [];
    for (const turned of [false, true])
      for (const between of [1, 3, 6, 10, 12, 14, 16, 20]) {
        await put(chain(0));
        const both = await put(chain(9, "N"));
        const whole = both[both.length - 1].letters[0].level;
        const two = [["O", "HO"], ["N", "2HN"]].map(([el, text]) => ({ ids: atomsOf(el), text }));
        const [a, b] = turned ? two.reverse() : two;
        const gone = (ids: number[]) => () => (st().setSel({ atoms: new Set(ids), bonds: new Set() }), st().deleteSelection());
        const frames = [...(await after(gone(a.ids), between)), ...(await after(gone(b.ids), 40))];
        for (const { ids, text } of [a, b]) off.push(...offFrom(frames, ids[0], [text], whole).map((w) => `${between} between, ${w}`));
      }
    expect(off).toEqual([]);
  }, measured(3_950));

  it("are as strong as it in every frame of a delete undone and done again before each is over", async () => {
    const { doc, st, put, after, atomsOf } = await page();
    const off: string[] = [];
    const came = await put(chain(0));
    const whole = came[came.length - 1].letters[0].level;
    const ids = atomsOf("O");
    for (const gone of [1, 2, 5, 9, 13, 15, 20, 24])
      for (const back of [1, 2, 3, 8, 14, 20]) {
        const frames = [
          ...(await after(() => (st().setSel({ atoms: new Set(ids), bonds: new Set() }), st().deleteSelection()), gone)),
          ...(await after(() => void doc.undo(), back)),
          ...(await after(() => void doc.redo(), 40)),
        ];
        off.push(...offFrom(frames, ids[0], ["HO", "n", "h", "t"], whole).map((w) => `${gone} gone, ${back} back, ${w}`));
        await after(() => void doc.undo(), 40);
      }
    expect(off).toEqual([]);
  }, measured(5_050));

  it("are all that is set as one of forty structures goes and comes back: none of the others' letters", async () => {
    const { doc, st, put, after, atomsOf } = await page();
    for (let k = 0; k < 39; k++) await put({ ...chain(9 * (k % 7), "N", false), atoms: chain(9 * (k % 7), "N", false).atoms.map((a) => ({ ...a, y: a.y + 6 * Math.floor(k / 7) })) }, 1);
    await put(chain(-9));
    const ids = atomsOf("O");
    const setIn = async (edit: () => void) => {
      batches.sets = [];
      await after(edit, 30);
      return [...new Set(batches.sets)].map((k) => k.split("-")[1]);
    };
    // (its OH, and at its brackets the n and, letter by letter, the ht)
    const own = [ids[0], ids[1], ids[1], ids[1]].map(String);
    expect((await setIn(() => (st().setSel({ atoms: new Set(ids), bonds: new Set() }), st().deleteSelection()))).sort()).toEqual(own.sort());
    expect((await setIn(() => void doc.undo())).sort()).toEqual(own.sort());
  });
});
