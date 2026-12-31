import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect, type ReactNode } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument, type LaidAnew } from "../document";
import { pageMoving } from "../utils/pageMoving";
import DrawingMarks2D from "./DrawingMarks2D";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { Atoms2D } from "./Atoms2D";
import { labelReach } from "../workflow/selectionSet";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import type { Drawn } from "../store/types";

/** How many structures were laid out from the beginning. */
const laid = vi.hoisted(() => ({ out: 0 }));
vi.mock("../../../../lib/chem/layout2d", async (original) => {
  const real = await original<typeof import("../../../../lib/chem/layout2d")>();
  return { ...real, layoutMolecule: (...of: Parameters<typeof real.layoutMolecule>) => (laid.out++, real.layoutMolecule(...of)) };
});

/** How often the way between two drawings was found at once. */
const ways = vi.hoisted(() => ({ found: 0 }));
vi.mock("../utils/layoutOnWay", async (original) => {
  const real = await original<typeof import("../utils/layoutOnWay")>();
  return { ...real, wayBetween: (...of: Parameters<typeof real.wayBetween>) => (ways.found++, real.wayBetween(...of)) };
});

/** How many structures' stereochemistry was read for its marks, how often the drawing was gone through for too many bonds, and the first steps of a way. */
const read = vi.hoisted(() => ({ structures: 0, valences: 0, steps: 0, plans: 0 }));
vi.mock("../../../../lib/layout/drawn", async (original) => {
  const real = await original<typeof import("../../../../lib/layout/drawn")>();
  return { ...real, unsureStereo: (...of: Parameters<typeof real.unsureStereo>) => (read.structures++, real.unsureStereo(...of)) };
});
vi.mock("../chem/marks", async (original) => {
  const real = await original<typeof import("../chem/marks")>();
  return { ...real, marksOf: (...of: Parameters<typeof real.marksOf>) => (read.valences++, real.marksOf(...of)) };
});
vi.mock("../utils/glide", async (original) => {
  const real = await original<typeof import("../utils/glide")>();
  return { ...real, glideAt: (...of: Parameters<typeof real.glideAt>) => (read.steps++, real.glideAt(...of)), planGlide: (...of: Parameters<typeof real.planGlide>) => (read.plans++, real.planGlide(...of)) };
});

/** How far the labels were last said to reach, for the hits (utils/labelHits). */
const setReach = vi.hoisted(() => ({ last: null as unknown }));
vi.mock("../utils/labelHits", async (real) => ({ ...(await real<typeof import("../utils/labelHits")>()), setLabelReach: (_: object, reach: unknown) => void (setReach.last = reach) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing. */
function nothing(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get: (target, key) => (key === "then" || typeof key === "symbol" ? undefined : key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler)),
    apply: () => undefined,
  };
  const rect = { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 };
  return new Proxy(
    {
      getPixelRatio: () => 1,
      domElement: { style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => rect },
      xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
    },
    handler,
  );
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A page of `n` phenols in rows, drawn; each frame's drawing noted. */
async function page(n: number, beside: ReactNode = null) {
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  let drawn!: DrawnLayout;
  function Seen() {
    const now = useDrawnLayout();
    useLayoutEffect(() => void (drawn = now));
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothing() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Seen />
          {beside}
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let t = 0;
  const frame = async () => {
    clock += 1000 / 60;
    t += 1 / 60;
    await act(async () => three.advance(t, true));
  };
  const atoms = Array.from({ length: n }, (_, m) =>
    [0, 1, 2, 3, 4, 5, 6].map((k) => ({ id: 7 * m + k + 1, x: 12 * (m % 6) + (k < 6 ? 1.5 * Math.cos((k * Math.PI) / 3) : 3), y: 12 * Math.floor(m / 6) + (k < 6 ? 1.5 * Math.sin((k * Math.PI) / 3) : 0), r: 0.9, el: k < 6 ? "C" : "O" })),
  ).flat();
  const bonds = Array.from({ length: n }, (_, m) => [0, 1, 2, 3, 4, 5, 6].map((k) => ({ id: 7 * m + k + 1, a: 7 * m + (k < 6 ? k + 1 : 1), b: 7 * m + (k < 5 ? k + 2 : k === 5 ? 1 : 7), order: k < 6 && k % 2 ? 2 : 1 }))).flat();
  await act(async () => store.getState().pasteModel({ atoms, bonds, arrows: [], pluses: [] } as unknown as Drawn));
  for (let i = 0; i < 30; i++) await frame();
  /** Each structure turned a quarter about its first atom and moved, one edit - and, `crossed`, the first bond said to pass behind the last. */
  const turned = (dx: number, crossed = false) =>
    act(async () =>
      doc.edit("clean up", (d) => ({
        ...d,
        model: { ...d.model, ...(crossed ? { bonds: d.model.bonds.map((b, i, all) => (i ? b : { ...b, behind: [all[all.length - 1].id] })) } : {}), atoms: d.model.atoms.map((a, i, all) => ({ ...a, x: all[i - (i % 7)].x - (a.y - all[i - (i % 7)].y) + dx, y: all[i - (i % 7)].y + (a.x - all[i - (i % 7)].x) })) },
      })),
    );
  return { doc, frame, turned, now: () => drawn };
}

const places = (d: DrawnLayout) => d.layout.lines.map((l) => [l.x1, l.y1, l.x2, l.y2]);
const farthest = (a: number[][], b: number[][]) => Math.max(...a.map((p, i) => Math.max(...p.map((v, k) => Math.abs(v - b[i][k])))));

describe("many structures on their way at once", () => {
  it("are laid out once for the whole move, set off from the drawing they leave and come to the one laid out", async () => {
    const { frame, turned, now } = await page(24);
    const before = places(now());
    laid.out = 0;
    await turned(5);
    expect(laid.out).toBe(24);
    // (the first frame drawn is the drawing they leave)
    expect(farthest(places(now()), before)).toBeLessThan(1e-9);
    const seen: number[][][] = [];
    for (let i = 0; i < 20; i++) {
      await frame();
      seen.push(places(now()));
    }
    expect(laid.out).toBe(24);
    // (on their way: each frame a step on, none of it a leap)
    expect(farthest(seen[3], before)).toBeGreaterThan(0.5);
    for (let i = 1; i < 20; i++) expect(farthest(seen[i], seen[i - 1])).toBeLessThan(4);
    expect(now().way).toBeUndefined();
    expect(now().layout.faint).toBeUndefined();
    // (and there: the lines at the atoms where the model has them)
    const { atoms } = now();
    for (const l of now().layout.lines) expect(Math.min(...atoms.map((a) => Math.hypot(a.x - l.x1, a.y - l.y1)))).toBeLessThan(0.6);
  });

  it("are hit where the document has them, not where they are drawn on the way: the room of each label is that of the drawing gone to", async () => {
    const none = () => undefined;
    vi.stubGlobal("window", { addEventListener: none, removeEventListener: none, setTimeout, clearTimeout, devicePixelRatio: 1 });
    const { frame, turned, now } = await page(24, <Atoms2D />);
    await turned(5);
    for (let i = 0; i < 3; i++) await frame();
    const mid = now();
    expect(mid.end).toBeDefined();
    const on = labelReach(mid.end!.layout, mid.end!.atoms, mid.opts);
    expect(setReach.last).toEqual(on);
    expect(setReach.last).not.toEqual(labelReach(mid.layout, mid.atoms, mid.opts));
    const [label] = mid.end!.layout.texts;
    const a = mid.end!.atoms[label.atom!];
    expect(on.get(a.id)!.x0).toBeLessThan(a.x);
    for (let i = 0; i < 20; i++) await frame();
    expect(now().end).toBeUndefined();
    expect(setReach.last).toEqual(on);
  });

  it("made ready before they are put on, are not laid out again as they are, nor on the way; and the page says that it moves, till it is there", async () => {
    const { doc, frame, now } = await page(24);
    const store = storeOf(doc);
    const before = places(now());
    const at = (id: number) => doc.getState().model.atoms.find((a) => a.id === id)!;
    const laidAnew: LaidAnew = { change: { atoms: doc.getState().model.atoms.map((a) => { const f = at(a.id - ((a.id - 1) % 7)); return { id: a.id, x: f.x - (a.y - f.y) + 5, y: f.y + (a.x - f.x) }; }), bonds: [] }, labels: [], drawnOut: [] };
    laid.out = 0;
    const steps = store.getState().relayoutAhead(laidAnew);
    // (a structure a step, no more, and nothing seen of it)
    for (let was = laid.out; !steps.next().done; was = laid.out) expect(laid.out - was).toBeLessThanOrEqual(1);
    expect(laid.out).toBe(24);
    expect(places(now())).toEqual(before);
    expect(pageMoving(store)).toBe(false);
    laid.out = 0;
    ways.found = 0;
    await act(async () => store.getState().relayout(laidAnew));
    expect(farthest(places(now()), before)).toBeLessThan(1e-9);
    expect(pageMoving(store)).toBe(true);
    let last = before;
    for (let i = 0; i < 20; i++) {
      await frame();
      expect(farthest(places(now()), last)).toBeLessThan(4);
      last = places(now());
    }
    expect(pageMoving(store)).toBe(false);
    expect([laid.out, ways.found]).toEqual([0, 0]);
    // (and there: as laid out from the beginning)
    const { atoms } = now();
    expect(atoms.map((a) => [a.x, a.y])).toEqual(doc.getState().model.atoms.map((a) => [a.x, a.y]));
    for (const l of now().layout.lines) expect(Math.min(...atoms.map((a) => Math.hypot(a.x - l.x1, a.y - l.y1)))).toBeLessThan(0.6);
    // (moved on by hand from there, each is laid out where it then is)
    await act(async () => doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id < 8 ? { ...a, x: a.x + 9 } : a)) } })));
    for (let i = 0; i < 20; i++) await frame();
    expect(laid.out).toBeGreaterThan(0);
  });

  it("made ready before they are put on, have their marks read then too, a structure a step, their way planned and its first step taken: nothing of it is left to do as they are", async () => {
    // (one with a carbon of five bonds, and one more bond changed, so that both kinds of marks are read again)
    const { doc, frame, now } = await page(24, <DrawingMarks2D active />);
    const store = storeOf(doc);
    const marks = () => store.getState().shownMarks;
    const firstOf = (order: 1 | 2) => act(async () => doc.edit("bond", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b, i) => (i ? b : { ...b, order })) } })));
    await firstOf(2);
    for (let i = 0; i < 30; i++) await frame();
    expect(marks()?.valence.size).toBe(1);
    const { atoms, bonds } = doc.getState().model;
    const toO = bonds[6].id;
    const at = new Map(atoms.map((a) => [a.id, a]));
    const laidAnew: LaidAnew = {
      change: { atoms: atoms.map((a) => { const f = at.get(a.id - ((a.id - 1) % 7))!; return { id: a.id, x: f.x - (a.y - f.y) + 5, y: f.y + (a.x - f.x) }; }), bonds: [{ id: toO, stereo: "up", narrow: 1 }] },
      labels: [],
      drawnOut: [],
    };
    const none = () => Object.assign(read, { structures: 0, valences: 0, steps: 0, plans: 0 });
    none();
    const steps = store.getState().relayoutAhead(laidAnew);
    for (let was = read.structures; !steps.next().done; was = read.structures) expect(read.structures - was).toBeLessThanOrEqual(1);
    expect(read).toEqual({ structures: 24, valences: 1, steps: 1, plans: 1 });
    none();
    await act(async () => store.getState().relayout(laidAnew));
    expect(read).toEqual({ structures: 0, valences: 0, steps: 0, plans: 0 });
    expect([doc.getState().model.bonds[6].stereo, marks()?.valence.size]).toEqual(["up", 1]);
    await frame();
    expect(read).toEqual({ structures: 0, valences: 0, steps: 1, plans: 0 });
    for (let i = 0; i < 20; i++) await frame();
    expect(now().way).toBeUndefined();
    // (changed since by hand: read again, that structure alone)
    none();
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    await firstOf(1);
    expect([read.structures, read.valences, marks()?.valence.size]).toEqual([1, 1, 0]);
  });

  it("made ready, and the page changed otherwise since: its marks are those of the page as it is", async () => {
    const { doc, frame } = await page(24, <DrawingMarks2D active />);
    const store = storeOf(doc);
    const { atoms, bonds } = doc.getState().model;
    for (const _ of store.getState().relayoutAhead({ change: { atoms: atoms.map((a) => ({ id: a.id, x: a.x + 5, y: a.y })), bonds: [{ id: bonds[6].id, stereo: "up", narrow: 1 }] }, labels: [], drawnOut: [] }));
    await act(async () => doc.edit("bond", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b, i) => (i ? b : { ...b, order: 2 as const })) } })));
    expect(store.getState().shownMarks?.valence.size).toBe(1);
    await frame();
  });

  it("go on from where they are drawn, sent back on the way", async () => {
    const { doc, frame, turned, now } = await page(24);
    const before = places(now());
    await turned(5);
    for (let i = 0; i < 4; i++) await frame();
    const half = places(now());
    expect(farthest(half, before)).toBeGreaterThan(0.5);
    await act(async () => doc.undo());
    expect(farthest(places(now()), half)).toBeLessThan(1e-9);
    for (let i = 0; i < 20; i++) await frame();
    expect(farthest(places(now()), before)).toBeLessThan(1e-9);
  });

  it("are laid out once, too, where which of two bonds is in front is said or taken away by the same change", async () => {
    const { frame, turned } = await page(24);
    laid.out = 0;
    await turned(5, true);
    for (let i = 0; i < 20; i++) await frame();
    expect(laid.out).toBe(24);
  });

  it("few enough, are laid out at each frame as they stand", async () => {
    const { frame, turned, now } = await page(2);
    await turned(5);
    laid.out = 0;
    for (let i = 0; i < 4; i++) await frame();
    expect(laid.out).toBeGreaterThanOrEqual(8);
    expect(now().way).toBeUndefined();
  });
});
