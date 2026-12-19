import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout, type LettersWaiting } from "./drawnLayoutContext";
import { APPEAR_FROM, APPEAR_MS, HELD_MOST_MS, appearLevel, leaveLevel } from "../utils/appear";
import type { Drawn, Model } from "../store/types";

// A structure put down grows in over the frames the canvas draws of it, from the first one that draws it (utils/appear
// `appearedOnClock`), through the real DrawnLayoutProvider and the canvas's own frames: the first frame that draws it shows it at its
// first size, however long the paste took to get there; every frame after shows the next step, worked out before that frame is drawn
// (not by React after it, which would draw the step before again); and a frame slow to come takes it no further than one on time.
// A structure taken off leaves the same way, from the size it was last drawn at.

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
  const latest: { growing?: ReadonlyMap<number, number>; held?: ReadonlySet<number>; letters?: LettersWaiting; atoms: readonly { id: number }[] } = { atoms: [] };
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
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  // (the size of the first atom in the drawing as the frame is drawn: 1 where it is at its size, 0 where nothing of it is drawn)
  const onFrame = () => {
    const id = latest.atoms[0]?.id;
    frames.push(id == null ? 0 : (latest.growing?.get(id) ?? 1));
    held.push(id != null && !!latest.held?.has(id));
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
  return { st, frames, held, frame, latest };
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
