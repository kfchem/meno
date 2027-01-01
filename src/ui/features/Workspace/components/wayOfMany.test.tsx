import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect, type ReactNode } from "react";
import { _roots, createRoot, extend, useThree, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument, type LaidAnew } from "../document";
import { pageMoving } from "../utils/pageMoving";
import DrawingMarks2D from "./DrawingMarks2D";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { Atoms2D } from "./Atoms2D";
import HoverOverlay2D from "./HoverOverlay2D";
import { PageSeenContext } from "./pageSeen";
import { heard } from "./pressHeld";
import { labelReach } from "../workflow/selectionSet";
import { useDrawnClock, useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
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
async function page(n: number, beside: ReactNode = null, seen: () => boolean = () => true) {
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
        <PageSeenContext.Provider value={seen}>
          <DrawnLayoutProvider>
            <Seen />
            {beside}
          </DrawnLayoutProvider>
        </PageSeenContext.Provider>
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
  const zoomed = async (zoom: number) => {
    (three.camera as unknown as { zoom: number }).zoom = zoom;
    for (let i = 0; i < 3; i++) await frame();
  };
  return { zoomed, doc, frame, turned, now: () => drawn };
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

describe("a structure drawn otherwise where it stands", () => {
  /** A double bond of the first ring. */
  const doubleOf = (d: DrawnLayout) => d.bonds.find((b) => b.order === 2)!.id!;
  const order = (doc: ReturnType<typeof createWorkspaceDocument>, id: number, to: 1 | 2 | 3) => act(async () => doc.edit("bond", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (b.id === id ? { ...b, order: to } : b)) } })));
  /** The lines of a drawing, each by its numbers, and how strong. */
  const drawn = (d: DrawnLayout) => d.layout.lines.map((l, i) => [l.x1, l.y1, l.x2, l.y2, d.layout.faint?.lines?.[i] ?? 1]);
  /** The largest step of any line from one drawing to the next, each from the nearest there was. */
  const step = (a: number[][], b: number[][]) => Math.max(...b.map((l) => Math.min(...a.map((m) => Math.max(...l.map((v, k) => Math.abs(v - m[k])))))));

  it("sets off in the frame of the change, a step on from what was drawn, the document changed already, and is there in thirteen", async () => {
    const { doc, frame, now } = await page(3);
    const id = doubleOf(now());
    const before = now();
    laid.out = 0;
    await order(doc, id, 1);
    expect(doc.getState().model.bonds.find((b) => b.id === id)!.order).toBe(1);
    expect(now().end!.layout.lines.length).toBe(before.layout.lines.length - 1);
    // (its first step, as any move's first frame shows it: that frame lays nothing out again)
    const first = step(drawn(before), drawn(now()));
    expect(first).toBeGreaterThan(0.01);
    expect(first).toBeLessThan(0.1);
    const shown = now().layout;
    await frame();
    expect(now().layout).toBe(shown);
    const seen = [drawn(before), drawn(now())];
    let frames = 0;
    while (now().end && frames < 40) {
      await frame();
      frames++;
      seen.push(drawn(now()));
    }
    expect(frames).toBeGreaterThanOrEqual(12);
    expect(frames).toBeLessThanOrEqual(14);
    // (laid out once, and the structures not changed no more than handed on)
    expect(laid.out).toBe(1);
    const second = seen.map((s) => s.length);
    expect(second.slice(0, -1).every((n) => n === second[0])).toBe(true);
    expect(Math.max(...seen.slice(1).map((s, i) => step(seen[i], s)))).toBeLessThan(0.2);
    expect(step(seen[0], seen[4])).toBeGreaterThan(0.1);
    // (and there: nothing of the way left)
    expect([now().goingOver, now().layout.faint]).toEqual([false, undefined]);
    await frame();
    expect(drawn(now())).toEqual(seen[seen.length - 1]);
  });

  it("changed again and again before it is there, goes on each time from what is drawn: no frame's step longer than one change's", async () => {
    const { doc, frame, now } = await page(1);
    const id = doubleOf(now());
    let was = drawn(now());
    let most = 0;
    const look = () => {
      const n = drawn(now()).filter((l) => l[4] > 0);
      most = Math.max(most, step(was, n), step(n, was.filter((l) => l[4] > 0.35)));
      was = n;
    };
    for (let k = 0; k < 10; k++) {
      await order(doc, id, k % 2 ? 2 : 1);
      expect(doc.getState().model.bonds.find((b) => b.id === id)!.order).toBe(k % 2 ? 2 : 1);
      look();
      for (let i = 0; i < 2; i++) {
        await frame();
        look();
      }
    }
    expect(most).toBeLessThan(0.2);
    for (let i = 0; i < 16; i++) await frame();
    expect(now().end).toBeUndefined();
  });

  it("changed twice before a frame, sets off from what the last frame showed; changed back before it, is on no way", async () => {
    const { doc, frame, now } = await page(1);
    const id = doubleOf(now());
    const was = drawn(now());
    await order(doc, id, 1);
    const once = drawn(now());
    await order(doc, id, 2);
    expect(step(was, drawn(now()))).toBeLessThan(1e-9);
    await order(doc, id, 1);
    expect(drawn(now())).toEqual(once);
    await order(doc, id, 2);
    for (let i = 0; i < 16; i++) {
      await frame();
      expect(step(was, drawn(now()))).toBeLessThan(1e-9);
    }
    expect(now().goingOver).toBe(false);
  });

  it("goes over to a wave though the view was zoomed since it was laid out: the wave is laid out for the zoom there is", async () => {
    const { doc, frame, now, zoomed } = await page(1);
    await zoomed(90);
    const was = now();
    expect(was.laidAt).toBe(40);
    const id = doc.getState().model.bonds.find((b) => b.order === 1)!.id;
    await act(async () => doc.edit("bond", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.map((b) => (b.id === id ? { ...b, stereo: "wavy" as const } : b)) } })));
    expect([now().laidAt, now().goingOver]).toEqual([90, true]);
    for (let i = 0; i < 16; i++) await frame();
    expect(now().goingOver).toBe(false);
  });

  it("goes over as it is undone and done again", async () => {
    const { doc, frame, now } = await page(1);
    const id = doubleOf(now());
    await order(doc, id, 1);
    for (let i = 0; i < 16; i++) await frame();
    for (const back of [() => doc.undo(), () => doc.redo()]) {
      const was = drawn(now());
      await act(async () => back());
      expect(now().goingOver).toBe(true);
      expect(step(was, drawn(now()))).toBeLessThan(0.1);
      for (let i = 0; i < 16; i++) await frame();
      expect(now().goingOver).toBe(false);
    }
  });

  it("has its letters the new ones at once: the labels are told of no way to fade along", async () => {
    const { doc, frame, now } = await page(1);
    const was = now().layout.texts.map((t) => t.text);
    await order(doc, doubleOf(now()), 1);
    expect([now().goingOver, now().way]).toEqual([true, undefined]);
    expect(now().layout.texts.map((t) => t.text)).toEqual(now().end!.layout.texts.map((t) => t.text));
    expect(now().layout.texts.map((t) => t.text)).toEqual(was);
    await frame();
    expect(now().way).toBeUndefined();
  });

  it("is there at once on a page not seen, and seen again goes over", async () => {
    let seen = true;
    const { doc, frame, now } = await page(1, null, () => seen);
    const id = doubleOf(now());
    seen = false;
    await order(doc, id, 1);
    expect(now().goingOver).toBe(false);
    expect(now().layout.lines.length).toBe(now().bonds.length + now().bonds.filter((b) => b.order === 2).length);
    seen = true;
    await order(doc, id, 2);
    expect(now().goingOver).toBe(true);
    for (let i = 0; i < 16; i++) await frame();
    expect(now().goingOver).toBe(false);
  });

  it("leaves a style chosen with it to the style's own ease", async () => {
    const { doc, now } = await page(1);
    const id = doubleOf(now());
    await act(async () => doc.edit("both", (d) => ({ ...d, style: { ...d.style, changes: { ...d.style.changes, lineThickness: { value: 3, unit: "pt" } } }, model: { ...d.model, bonds: d.model.bonds.map((b) => (b.id === id ? { ...b, order: 1 } : b)) } })));
    expect(now().goingOver).toBe(false);
  });

  it("is there at once while a button is held: what is led is never on a way", async () => {
    const { doc, now } = await page(1);
    const id = doubleOf(now());
    heard({ type: "pointerdown", buttons: 1 });
    await order(doc, id, 1);
    heard({ type: "pointerup", buttons: 0 });
    expect(now().goingOver).toBe(false);
    expect(now().layout.faint).toBeUndefined();
  });

  it("has a ring's colour come and go over by the layout's options, begun again on the way from what is drawn", async () => {
    const { doc, frame, now } = await page(1);
    const key = Object.keys(doc.getState().aromaticRings ?? {})[0] ?? [1, 2, 3, 4, 5, 6].join("-");
    const fill = (c: string | null) => act(async () => doc.edit("fill", (d) => ({ ...d, ringFills: c ? { [key]: c } : {} })));
    await fill("#ff0000");
    const under = () => ({ n: now().layout.under?.length ?? 0, c: now().layout.under?.[0]?.color, s: now().layout.faint?.under?.[0] ?? 1 });
    const first = under().s;
    expect(under()).toEqual({ n: 1, c: "#ff0000", s: first });
    expect(first).toBeGreaterThan(0.1);
    expect(first).toBeLessThan(0.3);
    for (let i = 0; i < 4; i++) await frame();
    const half = under().s;
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(1);
    await fill("#0000ff");
    // (from the red there was, as strong as it had come and a step stronger)
    expect(under().s).toBeGreaterThan(half);
    expect(under().s).toBeLessThan(half + 0.3 * (1 - half));
    expect(under().c).toMatch(/^#[c-f]/);
    for (let i = 0; i < 3; i++) await frame();
    expect(under().c).not.toBe("#ff0000");
    expect(under().c).not.toBe("#0000ff");
    for (let i = 0; i < 16; i++) await frame();
    expect(under()).toEqual({ n: 1, c: "#0000ff", s: 1 });
  });
});

describe("a structure that atoms come to, or go from", () => {
  /** The ethyl-like end of the first phenol: its ring's first atom, and the oxygen on it. */
  const ring = 2;
  const newest = (doc: Awaited<ReturnType<typeof page>>["doc"]) => Math.max(...doc.getState().model.atoms.map((a) => a.id));
  const grown = (doc: Awaited<ReturnType<typeof page>>["doc"], base = ring, dy = 1.5) => {
    const a = doc.getState().model.atoms.find((x) => x.id === base)!;
    return act(async () => void storeOf(doc).getState().addAtomBonded(base, a.x + 0.01, a.y + dy));
  };
  const total = (d: DrawnLayout) => d.layout.lines.reduce((t, l, i) => t + (d.layout.faint?.lines?.[i] ?? 1) * Math.hypot(l.x2 - l.x1, l.y2 - l.y1), 0);

  it("grows from the frame of the change on: the document has it at once, a part of it is seen in the first frame, a quarter of it at most in any", async () => {
    const { doc, frame, now } = await page(1);
    const was = total(now());
    await grown(doc);
    expect(doc.getState().model.atoms).toHaveLength(8);
    // (hits go by the document's drawing)
    expect(now().end!.atoms).toHaveLength(8);
    expect(total({ ...now(), layout: now().end!.layout })).toBeGreaterThan(was + 1.4);
    // (begun one step on: the frame of the change shows that much of it)
    let last = total(now());
    const steps = [last - was];
    for (let i = 0; i < 16; i++) {
      await frame();
      steps.push(total(now()) - last);
      last = total(now());
    }
    const whole = total(now()) - was;
    expect(whole).toBeGreaterThan(1.4);
    expect(steps[0]).toBeGreaterThan(0.1 * whole);
    expect(Math.max(...steps)).toBeLessThan(0.25 * whole);
    expect(now().goingOver).toBe(false);
  });

  it("is drawn once in the frame of the change: it begins one step on, that frame takes no step of its own, and what else moves is told of it", async () => {
    let told = 0;
    const step = () => void told++;
    const Hears = () => (useDrawnClock(true, step), null);
    for (const beside of [null, <Hears key="hears" />]) {
      const { doc, frame, now } = await page(1, beside);
      const was = total(now());
      await grown(doc);
      const first = now();
      expect(first.goingOver).toBe(true);
      expect(total(first)).toBeGreaterThan(was + 0.15);
      told = 0;
      await frame();
      expect(now()).toBe(first);
      expect(told).toBe(beside ? 1 : 0);
      const steps = [total(first) - was];
      for (let i = 0; i < 14; i++) {
        const last = total(now());
        await frame();
        steps.push(total(now()) - last);
      }
      expect(steps[1]).toBeGreaterThan(0.1);
      // (each no longer than the one before it: no step left out, none taken twice)
      expect(steps.every((s, i) => !i || s <= steps[i - 1] + 1e-6)).toBe(true);
      expect(now().goingOver).toBe(false);
    }
  });

  it("draws back as it is undone or deleted, in the middle too, and grows again as it is done again", async () => {
    const { doc, frame, now } = await page(1);
    const was = total(now());
    await grown(doc);
    for (let i = 0; i < 4; i++) await frame();
    const mid = total(now());
    await act(async () => doc.undo());
    expect(doc.getState().model.atoms).toHaveLength(7);
    // (a step on from where it was drawn, as the change is made)
    expect(total(now())).toBeLessThan(mid);
    expect(total(now())).toBeGreaterThan(mid - 0.4);
    await frame();
    expect(total(now())).toBeLessThan(mid);
    expect(total(now())).toBeGreaterThan(was + 0.1);
    const half = total(now());
    await act(async () => doc.redo());
    expect(total(now())).toBeGreaterThan(half);
    expect(total(now())).toBeLessThan(half + 0.4);
    for (let i = 0; i < 16; i++) await frame();
    expect(total(now())).toBeGreaterThan(was + 1.4);
    const gone = newest(doc);
    await act(async () => doc.edit("delete", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.filter((a) => a.id !== gone), bonds: d.model.bonds.filter((b) => b.a !== gone && b.b !== gone) } })));
    expect(total(now())).toBeGreaterThan(was + 1.1);
    // (what marks it is told how far on it is, and where: components/SelectionShade2D)
    expect([...now().goes!.at.keys()]).toEqual([gone]);
    const { e } = now().goes!;
    expect(e).toBeGreaterThan(0);
    for (let i = 0; i < 3; i++) await frame();
    expect(now().goes!.e).toBeGreaterThan(e);
    for (let i = 0; i < 16; i++) await frame();
    expect(total(now())).toBeCloseTo(was, 6);
    expect(now().goes).toBeUndefined();
  });

  it("takes ten atoms put on one after the other at 40 ms each at its own frame, with no jump", async () => {
    const { doc, frame, now } = await page(1);
    let base = ring;
    let last = total(now());
    let most = 0;
    for (let k = 0; k < 10; k++) {
      await grown(doc, base);
      base = newest(doc);
      expect(doc.getState().model.atoms).toHaveLength(8 + k);
      most = Math.max(most, Math.abs(total(now()) - last));
      last = total(now());
      for (let i = 0; i < 2; i++) {
        await frame();
        most = Math.max(most, Math.abs(total(now()) - last));
        last = total(now());
      }
    }
    // (some of them on their way at once: a bond's length in no frame)
    expect(most).toBeLessThan(1);
    for (let i = 0; i < 16; i++) await frame();
    expect(now().goingOver).toBe(false);
  });

  it("is there at once on a page not seen, and while a button is held", async () => {
    let seen = false;
    const { doc, frame, now } = await page(1, null, () => seen);
    const was = total(now());
    await grown(doc);
    expect(now().goingOver).toBe(false);
    expect(total(now())).toBeGreaterThan(was + 1.4);
    seen = true;
    heard({ type: "pointerdown", buttons: 1 });
    await act(async () => doc.undo());
    heard({ type: "pointerup", buttons: 0 });
    expect(now().goingOver).toBe(false);
    expect(total(now())).toBeCloseTo(was, 6);
    await frame();
  });

  it("led out by the pointer grows as it is begun, never short of the pointer, and is there already as it is let go", async () => {
    const { doc, frame, now } = await page(1);
    const store = storeOf(doc);
    const a = doc.getState().model.atoms.find((x) => x.id === ring)!;
    const was = total(now());
    const led = (pointer: { x: number; y: number } | null) =>
      act(async () =>
        store.setState((s) => ({ extend: { ...s.extend, active: pointer != null, atomId: pointer ? ring : null, pointer, stroke: pointer ? { kind: "bond", baseId: ring, nodes: [] } : null, preview: pointer ? { x: a.x, y: a.y + 1.5 } : null } }) as never),
      );
    const out = () => now().atoms.find((x) => x.id < 0)!.y - a.y;
    await led({ x: a.x, y: a.y + 0.1 });
    expect(out()).toBeGreaterThan(0.15);
    expect(out()).toBeLessThan(0.4);
    await led({ x: a.x, y: a.y + 0.9 });
    expect(out()).toBeCloseTo(0.9, 6);
    for (let i = 0; i < 14; i++) await frame();
    expect(out()).toBeCloseTo(1.5, 6);
    const whole = total(now());
    expect(whole).toBeGreaterThan(was + 1.4);
    await act(async () => {
      store.setState((s) => ({ extend: { ...s.extend, active: false, atomId: null, pointer: null, stroke: null, preview: null } }) as never);
      store.getState().addAtomBonded(ring, a.x, a.y + 1.5);
    });
    expect(now().goingOver).toBe(false);
    expect(total(now())).toBeCloseTo(whole, 6);
  });

  it("the first bond on an empty page comes into view as a structure put down does", async () => {
    const { doc } = await page(1);
    const store = storeOf(doc);
    const { nextId } = doc.getState();
    await act(async () => store.getState().addBondedPair({ x: 30, y: 0 }, { x: 31.5, y: 0 }));
    expect(Object.keys(store.getState().appeared).map(Number)).toEqual(expect.arrayContaining([nextId, nextId + 1]));
    expect(doc.getState().model.atoms.slice(-2).map((a) => a.id)).toEqual([nextId, nextId + 1]);
  });
});

describe("an atom dragged across a double bond", () => {
  it("has the bond's second line go across while the drag goes on, the atom where the pointer has it in every frame", async () => {
    const { doc, frame, now } = await page(1);
    const at = (id: number) => doc.getState().model.atoms.find((a) => a.id === id)!;
    await act(async () => doc.edit("butene", (d) => ({ ...d, aromaticRings: {}, model: { ...d.model, atoms: [[1, 0, 0], [2, 1.3, 0.75], [3, 2.6, 0], [4, 3.9, 0.75]].map(([id, x, y]) => ({ ...d.model.atoms[0], id, x, y })), bonds: [[1, 2, 1], [2, 3, 2], [3, 4, 1]].map(([a, b, order], i) => ({ ...d.model.bonds[0], id: i + 1, a, b, order })) as typeof d.model.bonds } })));
    for (let i = 0; i < 40; i++) await frame();
    /** How far off the double bond its two lines are, at their middles. */
    const offs = () => {
      const [a, b] = [now().atoms.find((x) => x.id === 2)!, now().atoms.find((x) => x.id === 3)!];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const part = now().layout.parts![0];
      const k = part.its!.bonds.findIndex((i) => now().bonds[i].order === 2);
      return now().layout.lines.filter((_, i) => part.whose!.lines[i] === k).map((l) => (((l.y1 + l.y2) / 2 - a.y) * dx - ((l.x1 + l.x2) / 2 - a.x) * dy) / Math.hypot(dx, dy));
    };
    const side = () => offs().sort((p, q) => Math.abs(q) - Math.abs(p))[0];
    const was = side();
    const st = () => storeOf(doc).getState();
    await act(async () => st().beginMoveDrag(1, { x: 0, y: 0 }));
    let [seen, most, last] = [0, 0, was];
    for (let k = 1; k <= 24; k++) {
      const y = 0.15 * k;
      await act(async () => st().setMoveDragPreview(at(1).x, y));
      await frame();
      expect(now().atoms.find((x) => x.id === 1)).toMatchObject({ y });
      expect(now().layout.lines.some((l) => Math.min(Math.abs(l.y1 - y), Math.abs(l.y2 - y)) < 1e-6)).toBe(true);
      const s = side();
      if (Math.abs(s - last) > 1e-3) [seen, most] = [seen + 1, Math.max(most, Math.abs(s - last))];
      last = s;
    }
    expect(last * was).toBeLessThan(0);
    expect(seen).toBeGreaterThan(4);
    expect(most).toBeLessThan(0.5 * Math.abs(last - was));
  });
});

describe("a bond deleted under the pointer", () => {
  it("has its band go with it, where it was, not gone at once", async () => {
    let scene!: { traverse(f: (o: { type: string; visible: boolean; material?: { opacity: number }; geometry?: { attributes: { position?: { count: number } } } }) => void): void };
    const Probe = () => ((scene = useThree((s) => s.scene) as never), null);
    const { doc, frame } = await page(1, [<HoverOverlay2D key="band" />, <Probe key="probe" />]);
    const band = () => {
      const out: number[] = [];
      scene.traverse((o) => void (o.type === "Mesh" && o.visible && out.push(o.material!.opacity)));
      return out;
    };
    const st = () => storeOf(doc).getState();
    const id = st().model.bonds[st().model.bonds.length - 1].id;
    await act(async () => storeOf(doc).setState({ hovered: { atomId: null, bondId: id } } as never));
    for (let i = 0; i < 20; i++) await frame();
    const [whole] = band();
    expect(whole).toBeGreaterThan(0.05);
    await act(async () => doc.edit("delete", (d) => ({ ...d, model: { ...d.model, bonds: d.model.bonds.filter((b) => b.id !== id) } })));
    await frame();
    let last = whole;
    let steps = 0;
    for (let i = 0; i < 20 && band().length; i++) {
      expect(band()[0]).toBeLessThanOrEqual(last);
      last = band()[0];
      steps++;
      await frame();
    }
    expect(steps).toBeGreaterThan(3);
    expect(band()).toEqual([]);
  });
});
