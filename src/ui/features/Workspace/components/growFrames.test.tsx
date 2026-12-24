import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout, type LettersWaiting } from "./drawnLayoutContext";
import { APPEAR_FROM, APPEAR_MOST, APPEAR_MS, HELD_MOST_MS, appearLevel, leaveLevel } from "../utils/appear";
import { easeOut } from "../../../theme/motion";
import type { Drawn, Model } from "../store/types";
import { editorModelOf, stackedRead } from "../utils/io";

// A structure put down grows in over the frames the canvas draws of it, from the first one that draws it (utils/appear
// `appearedOnClock`), through the real DrawnLayoutProvider and the canvas's own frames: the first frame that draws it shows it at its
// first size, however long the paste took to get there; every frame after shows the next step, worked out before that frame is drawn
// (not by React after it, which would draw the step before again); and a frame slow to come takes it no further than one on time.
// A structure taken off leaves the same way, from the size it was last drawn at. And one on its way somewhere - after a Clean-up, an undo -
// goes by the frames drawn as well: each frame a step on, none drawn twice, and none leapt over for a drawing slow to lay out.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing, but tells each time it is asked to draw a frame. */
function counted(onFrame: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = {
    render: onFrame,
    getPixelRatio: () => 1,
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

/** Three atoms in a row, made up. */
const row: Model = {
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: 1.3, y: 0.75, r: 0.9, el: "C" },
    { id: 3, x: 2.6, y: 0, r: 0.9, el: "C" },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ],
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
});

/** The page's wall clock (`performance.now()`) put on by `by` ms from now on: time gone by with no frame drawn. */
function later() {
  const real = performance.now.bind(performance);
  let skew = 0;
  vi.spyOn(performance, "now").mockImplementation(() => real() + skew);
  return (by: number) => void (skew += by);
}

/** A page drawn by the real provider; what each frame drawn showed: how large the structure was, as a share of its size. */
async function page(before?: (st: () => ReturnType<ReturnType<typeof storeOf>["getState"]>) => void) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  // (what was done before the drawing was made)
  if (before) await act(async () => before(st));
  const latest: { growing?: ReadonlyMap<number, number>; held?: ReadonlySet<number>; letters?: LettersWaiting; atoms: readonly { id: number; x: number; y: number; magnified?: number }[] } = { atoms: [] };
  function Seen() {
    const drawn = useDrawnLayout();
    useLayoutEffect(() => {
      latest.growing = drawn.growing;
      latest.held = drawn.held;
      latest.letters = drawn.letters;
      latest.atoms = drawn.atoms;
    });
    return null;
  }
  const frames: number[] = [];
  // (whether it was held for its letters as each frame was drawn)
  const held: boolean[] = [];
  // (every atom as each frame was drawn: where it stood, and its structure's size)
  const seen: Map<number, { x: number; k: number; magnified: number }>[] = [];
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  // (the size of the first atom in the drawing as the frame is drawn: 1 where it is at its size, 0 where nothing of it is drawn)
  const onFrame = () => {
    const id = latest.atoms[0]?.id;
    frames.push(id == null ? 0 : (latest.growing?.get(id) ?? 1));
    held.push(id != null && !!latest.held?.has(id));
    seen.push(new Map(latest.atoms.map((a) => [a.id, { x: a.x, k: latest.growing?.get(a.id) ?? 1, magnified: a.magnified ?? 1 }])));
  };
  await act(async () => {
    await root.configure({ gl: counted(onFrame) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Seen />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): never } }>).get(canvas)!.store.getState();
  let t = 0;
  /** A frame of the canvas, `dt` seconds after the last: its useFrame callbacks, then its drawing - React given no time between. */
  const frame = async (dt = 1 / 60) => {
    t += dt;
    await act(async () => void advance(t, true, state));
  };
  return { doc, st, frames, held, seen, frame, latest };
}

const step = 1000 / 60;

describe("a structure put down grows in over the frames that draw it, from the first", () => {
  it("shows at its first size in the first frame that draws it, the next step in each frame after: none drawn twice, none skipped", async () => {
    const { st, frames, frame } = await page();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    for (let i = 0; i < 16; i++) await frame();
    // (known answers: 0.05, then 0.05 + 0.95 * (1 - (1 - n * 16.67 / 220)^3) at the n-th frame after the first - 0.2500, 0.4197 ...)
    expect(frames[0]).toBe(APPEAR_FROM);
    expect(frames[1]).toBeCloseTo(appearLevel(0, step), 10);
    expect(frames[1]).toBeCloseTo(0.25, 4);
    expect(frames[2]).toBeCloseTo(0.4197, 4);
    for (let n = 1; n < 14; n++) expect(frames[n]).toBeCloseTo(appearLevel(0, n * step), 10);
    // (fourteen frames on the way - 220 ms at 60 a second - then at its size)
    expect(frames.slice(0, 14).every((k) => k < 1)).toBe(true);
    expect(frames[14]).toBe(1);
    // (no step larger than the first, a fifth of its size: the whole way, a step a frame)
    for (let n = 1; n < 15; n++) expect(frames[n] - frames[n - 1]).toBeGreaterThan(0);
    for (let n = 1; n < 15; n++) expect(frames[n] - frames[n - 1]).toBeLessThanOrEqual(0.2);
  });

  it("is held, the whole of it, while its letters are asked for and not drawn: none of its time taken, its first size in the first frame after", async () => {
    const { st, frames, held, frame, latest } = await page();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    // (its labels' letters asked for, not drawn yet: told in the commit that asks for them, as the labels do)
    const ids = latest.atoms.map((a) => a.id);
    await act(async () => void latest.letters!.set(new Set([ids[0]])));
    for (let i = 0; i < 3; i++) await frame();
    expect(frames.slice(0, 3)).toEqual([APPEAR_FROM, APPEAR_FROM, APPEAR_FROM]);
    expect(held.slice(0, 3)).toEqual([true, true, true]);
    // (every atom of it held, not only the one whose letters wait)
    expect(ids.every((id) => latest.held!.has(id))).toBe(true);
    // (drawn: the next frame shows it at its first size, no longer held, and on a step a frame from there)
    await act(async () => void latest.letters!.set(new Set()));
    for (let i = 0; i < 3; i++) await frame();
    expect(frames.slice(3, 6)).toEqual([APPEAR_FROM, expect.closeTo(appearLevel(0, step), 10), expect.closeTo(appearLevel(0, 2 * step), 10)]);
    expect(held.slice(3, 6)).toEqual([false, false, false]);
  });

  it("is held as long as its letters are on their way - the first at a start, well past a frame or two: never shown without them", async () => {
    const by = later();
    const { st, frames, held, frame, latest } = await page();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    await act(async () => void latest.letters!.set(new Set([latest.atoms[0].id])));
    await frame();
    // (a second, then two and a half, gone by and its letters not set yet: still held, nothing of it drawn - the bonds no more than the letters)
    by(1000);
    await frame();
    by(1500);
    await frame();
    expect(held.slice(0, 3)).toEqual([true, true, true]);
    expect(frames.slice(0, 3)).toEqual([APPEAR_FROM, APPEAR_FROM, APPEAR_FROM]);
    // (its letters drawn: the next frame shows it at its first size with them, a step a frame from there)
    await act(async () => void latest.letters!.set(new Set()));
    for (let i = 0; i < 3; i++) await frame();
    expect(held.slice(3)).toEqual([false, false, false]);
    expect(frames.slice(3)).toEqual([APPEAR_FROM, expect.closeTo(appearLevel(0, step), 10), expect.closeTo(appearLevel(0, 2 * step), 10)]);
  });

  it("comes in without its letters only past its longest - a text library that has stopped answering - rather than not at all", async () => {
    const by = later();
    const { st, frames, held, frame, latest } = await page();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    await act(async () => void latest.letters!.set(new Set([latest.atoms[0].id])));
    await frame();
    by(HELD_MOST_MS + 20);
    for (let i = 0; i < 3; i++) await frame();
    expect(held[0]).toBe(true);
    expect(held.slice(1)).toEqual([false, false, false]);
    expect(frames[1]).toBe(APPEAR_FROM);
    expect(frames[2]).toBeCloseTo(appearLevel(0, step), 10);
  });

  it("is not held where it was put down before the drawing was made and is seen past its way in: in view already", async () => {
    const by = later();
    const { frames, held, frame, latest } = await page((st) => {
      st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn);
      by(APPEAR_MS + 50);
    });
    // (the drawing made again: its letters all set anew)
    await act(async () => void latest.letters!.set(new Set([latest.atoms[0].id])));
    for (let i = 0; i < 2; i++) await frame();
    expect(held).toEqual([false, false]);
    expect(frames).toEqual([1, 1]);
  });

  it("is not held again once its way in is done: its letters set anew are drawn as they come, the structure kept in view", async () => {
    const { st, frames, held, frame, latest } = await page();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    for (let i = 0; i < 16; i++) await frame();
    expect(frames[15]).toBe(1);
    // (its letters set anew - the view zoomed, the typeface changed - its put-down still the last)
    await act(async () => void latest.letters!.set(new Set([latest.atoms[0].id])));
    for (let i = 0; i < 3; i++) await frame();
    expect(held.slice(16)).toEqual([false, false, false]);
    expect(frames.slice(16)).toEqual([1, 1, 1]);
  });

  it("takes none of its time in the frames before the first that draws it - a long paste, a slow first frame", async () => {
    const { st, frames, frame } = await page();
    const before = performance.now();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    // (the paste marked its atoms some time ago: still its first size in the first frame, well after)
    while (performance.now() - before < 40) {
      /* a paste's work */
    }
    await frame(0.2);
    await frame();
    expect(frames[0]).toBe(APPEAR_FROM);
    expect(frames[1]).toBeCloseTo(appearLevel(0, step), 10);
  });

  it("goes no further for a frame slow to come than for one on time", async () => {
    const { st, frames, frame } = await page();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    await frame();
    await frame();
    await frame(0.1);
    await frame();
    expect(frames[2]).toBeCloseTo(appearLevel(0, 2 * step), 10);
    expect(frames[3]).toBeCloseTo(appearLevel(0, 3 * step), 10);
  });
});

describe("a structure taken off leaves over the frames that draw it, from the size it was last drawn at", () => {
  it("is drawn at its last size in the first frame after it is taken, then smaller a step a frame, then gone", async () => {
    const { st, frames, frame } = await page();
    await act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    for (let i = 0; i < 4; i++) await frame();
    // (taken off as it showed at the fourth frame of its way in)
    const shown = frames[3];
    expect(shown).toBeCloseTo(appearLevel(0, 3 * step), 10);
    await act(async () => void st().deleteSelection());
    const at = frames.length;
    for (let i = 0; i < 16; i++) await frame();
    expect(frames[at]).toBeCloseTo(shown, 10);
    expect(frames[at + 1]).toBeCloseTo(leaveLevel(0, step, shown), 10);
    for (let n = 1; n < 14; n++) expect(frames[at + n]).toBeCloseTo(leaveLevel(0, n * step, shown), 10);
    expect(frames[at + 14]).toBe(0);
  });
});

describe("a structure's way in and out is counted by the frames alone, whatever time the page's own clock says went by", () => {
  const put = (st: Awaited<ReturnType<typeof page>>["st"]) => act(async () => void st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));

  it("goes on a step a frame as another is put down beside it, two slow frames in: it does not leap to its size", async () => {
    const by = later();
    const { st, seen, frame } = await page();
    await put(st);
    await frame();
    await frame();
    by(300);
    await put(st);
    for (let i = 0; i < 3; i++) await frame();
    // (atoms 1 to 3, then the second's)
    const second = [...seen[2].keys()].find((id) => !seen[1].has(id))!;
    for (let n = 0; n < 5; n++) expect(seen[n].get(1)!.k).toBeCloseTo(appearLevel(0, n * step), 10);
    for (let n = 2; n < 5; n++) expect(seen[n].get(second)!.k).toBeCloseTo(appearLevel(0, (n - 2) * step), 10);
  });

  it("goes out a step a frame as the page is changed two slow frames on: it does not vanish", async () => {
    const by = later();
    const { st, seen, frame } = await page();
    await put(st);
    for (let i = 0; i < 16; i++) await frame();
    by(16 * step);
    await act(async () => void st().deleteSelection());
    await frame();
    await frame();
    by(300);
    await put(st);
    for (let i = 0; i < 3; i++) await frame();
    for (let n = 0; n < 5; n++) expect(seen[16 + n].get(1)?.k).toBeCloseTo(leaveLevel(0, n * step), 10);
  });

  it("comes in from its first size where the drawing takes longer to work it out than its way in lasts", async () => {
    const by = later();
    const { st, frames, frame } = await page();
    await act(async () => {
      st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn);
      by(APPEAR_MS + 80);
    });
    for (let i = 0; i < 3; i++) await frame();
    expect(frames).toEqual([APPEAR_FROM, expect.closeTo(appearLevel(0, step), 10), expect.closeTo(appearLevel(0, 2 * step), 10)]);
  });

  it("turns back from the size it had come to where its deletion is undone at once: neither at its size nor from nothing", async () => {
    const by = later();
    const { doc, st, frames, frame } = await page();
    await put(st);
    for (let i = 0; i < 16; i++) await frame();
    by(16 * step);
    await act(async () => void st().deleteSelection());
    for (let i = 0; i < 12; i++) await frame();
    const low = frames[frames.length - 1];
    expect(low).toBeCloseTo(leaveLevel(0, 11 * step), 10);
    await act(async () => void doc.undo());
    for (let i = 0; i < 14; i++) await frame();
    const back = frames.slice(28);
    expect(back[0]).toBeCloseTo(low, 6);
    for (let n = 1; n < back.length; n++) expect(back[n]).toBeGreaterThanOrEqual(back[n - 1]);
    expect(back[1] - back[0]).toBeLessThan(0.2);
    expect(back[13]).toBe(1);
  });

  it("one too large to be laid out at each size comes in at its size, by its strength alone, a step a frame - and leaves so", async () => {
    const by = later();
    const { st, seen, frame, latest } = await page();
    const many = Array.from({ length: APPEAR_MOST + 2 }, (_, i) => ({ id: i + 1, x: (i % 30) * 1.3, y: Math.floor(i / 30) * 1.3, r: 0.9, el: "C" }));
    const model = { atoms: many, bonds: many.slice(1).flatMap((a, i) => (a.y === many[i].y ? [{ id: 5000 + i, a: a.id, b: many[i].id, order: 1 }] : [])) };
    await act(async () => void st().pasteModel({ ...model, arrows: [], pluses: [] } as unknown as Drawn));
    const lists = new Set<unknown>();
    for (let i = 0; i < 4; i++) {
      await frame();
      lists.add(latest.atoms);
    }
    const [a, b] = [latest.atoms[0].id, latest.atoms[1].id];
    for (let n = 0; n < 4; n++) {
      expect(seen[n].get(a)!.k).toBeCloseTo(appearLevel(0, n * step), 10);
      expect(seen[n].get(a)!.magnified).toBe(1);
      expect(Math.abs(seen[n].get(b)!.x - seen[n].get(a)!.x)).toBeCloseTo(1.3, 6);
    }
    // (the same list of atoms at each frame: laid out once)
    expect(lists.size).toBe(1);
    for (let i = 0; i < 14; i++) await frame();
    expect(seen[17].get(a)!.k).toBe(1);
    by(18 * step);
    await act(async () => void (st().selectAll(), st().deleteSelection()));
    for (let i = 0; i < 16; i++) await frame();
    for (let n = 0; n < 14; n++) expect(seen[18 + n].get(a)!.k).toBeCloseTo(leaveLevel(0, n * step), 10);
    expect(seen[18 + 14].size).toBe(0);
  });
});

describe("a stack of drawings laid out as a grid", () => {
  it("has each record that was out of sight grow as it goes from the stack to its place, none of them at its size on another", async () => {
    // (five records of a C and an O, 1.5 apart, on one place, the first shown)
    const atoms = [0, 1, 2, 3, 4].flatMap((k) => [
      { id: 2 * k + 1, x: 10 * k, y: 0, r: 0.9, el: "C" },
      { id: 2 * k + 2, x: 10 * k + 1.5, y: 0, r: 0.9, el: "O" },
    ]);
    const bonds = [0, 1, 2, 3, 4].map((k) => ({ id: 100 + k, a: 2 * k + 1, b: 2 * k + 2, order: 1 as const }));
    const read = stackedRead({ model: { atoms, bonds }, centroid: { x: 20.75, y: 0 }, records: [0, 1, 2, 3, 4].map((k) => ({ atoms: [2 * k + 1, 2 * k + 2], title: `record ${k + 1}` })) });
    const { st, seen, frame } = await page((s) => s().openModel(editorModelOf(read.model)));
    await frame();
    expect([...seen[0].keys()]).toEqual([1, 2]);
    await act(async () => void st().spreadRecords(1));
    for (let i = 0; i < 16; i++) await frame();
    const first = seen[1];
    expect(first.size).toBe(10);
    // (the one in view stays at its size; each of the others starts at the first size, and goes on with every frame)
    for (const s of seen.slice(1)) expect([s.get(1)!.k, s.get(1)!.magnified]).toEqual([1, 1]);
    for (const id of [3, 5, 7, 9]) {
      expect(first.get(id)!.k).toBe(APPEAR_FROM);
      expect(first.get(id)!.magnified).toBeCloseTo(APPEAR_FROM, 10);
      for (let n = 1; n < 14; n++) expect(seen[1 + n].get(id)!.k).toBeCloseTo(appearLevel(0, n * step), 10);
    }
    // (there: each at its size, in its place in the grid)
    const last = seen[seen.length - 1];
    for (const a of st().model.atoms) expect(last.get(a.id)).toMatchObject({ x: a.x, k: 1, magnified: 1 });
  });
});

describe("the drawing on its way somewhere goes by the frames drawn", () => {
  /** The row in view, its last atom taken a bond's length off, not by a hand: drawn there over the frames after. */
  const moving = async () => {
    const p = await page();
    await act(async () => void p.st().pasteModel({ ...row, arrows: [], pluses: [] } as Drawn));
    for (let i = 0; i < 16; i++) await p.frame();
    const at = p.seen[15].get(3)!.x;
    await act(async () => p.doc.edit("clean up", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 3 ? { ...a, x: a.x + 1.3 } : a)) } })));
    const from = p.seen.length;
    return { ...p, share: () => p.seen.slice(from).map((s) => (s.get(3)!.x - at) / 1.3) };
  };
  const GLIDE = 220;
  const at = (ms: number) => easeOut(Math.min(1, ms / GLIDE));

  it("a step on in every frame from the first, none drawn twice, there in as many as the time it takes", async () => {
    const by = later();
    const p = await moving();
    for (let i = 0; i < 16; i++) {
      by(step);
      await p.frame();
    }
    const share = p.share();
    // (straight there: one atom of three goes, the rest where they are - the share of its way it has come)
    for (let n = 1; n < 14; n++) expect(share[n]).toBeGreaterThan(share[n - 1]);
    expect(share[0]).toBeGreaterThan(0.1);
    expect(share[13]).toBeCloseTo(1, 10);
    expect(share[0]).toBeLessThan(at(step) + 0.02);
  });

  it("does not leap along for a drawing slow to lay out: its first frame is its first step, however long that took", async () => {
    const by = later();
    const p = await moving();
    // (planned, then laid out: the first frame that long after)
    by(150);
    await p.frame(0.2);
    by(step);
    await p.frame();
    expect(p.share()[0]).toBeLessThan(at(step) + 0.02);
    expect(p.share()[1]).toBeLessThan(at(2 * step) + 0.02);
  });

  it("goes further in a frame slow to come, so that a large drawing is not slower to get there than it was - a fifteenth of a second at most", async () => {
    const p = await moving();
    await p.frame();
    await p.frame(0.05);
    await p.frame(1);
    const share = p.share();
    expect(share[1]).toBeGreaterThan(at(step + 45) - 0.02);
    expect(share[2]).toBeLessThan(1);
    await p.frame(1);
    await p.frame(1);
    expect(p.share()[4]).toBeCloseTo(1, 10);
  });
});
