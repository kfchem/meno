/** What is drawn of a surface frame by frame (surfaceShape): the steps of its way asked ahead of their frames, and what is seen between them. */
import { describe, expect, it, vi } from "vitest";
import type { Grid } from "../../../../lib/calc/results";
import { COLOURED_OPACITY, SURFACE_OPACITY } from "./surfaceMesh";
import { opacityOf, SurfaceShape } from "./surfaceShape";
import { between, isWay, ways, type Drawn, type Seen, type Shape } from "./surfaceWay";
import type { PlacedGrid } from "./surfaces";

const placed = (id: number): PlacedGrid => ({ id, grid: {} as Grid, centre: [0, 0, 0] });
const A = placed(1);
const B = placed(2);
const at = (iso: number, grid = A, more: Partial<Shape<PlacedGrid>> = {}): Shape<PlacedGrid> => ({ grid, iso, signed: true, ...more });
const FRAME = 1 / 60;
const last = <T>(of: T[]): T => of[of.length - 1];
const settle = async () => {
  for (let k = 0; k < 4; k++) await Promise.resolve();
};

/** A surface whose every step is a triangle at the height of its value - a mixture's at how far it is gone -, there at once, or as `give` says. */
function shape(byHand = false) {
  const asked: { seen: Seen<PlacedGrid>; signal: AbortSignal; give: () => Promise<void>; fail: () => Promise<void> }[] = [];
  const valueOf = (s: Seen<PlacedGrid>): number => (!s ? 1 : !isWay(s) ? s.iso : s.is && !isWay(s.was) && (!s.was || s.was.grid === s.is.grid) ? between(s.was?.iso ?? 1, s.is.iso, s.e) : s.is ? s.e : between(valueOf(s.was), 1, s.e));
  const work = (seen: Seen<PlacedGrid>, pair: { plus: number[] }, look: number[], signal: AbortSignal) =>
    new Promise<Drawn | null>((done, not) => {
      const z = valueOf(seen);
      const one = !isWay(seen) || !seen.is || !seen.was || (!isWay(seen.was) && seen.was.grid === seen.is.grid);
      const drawn: Drawn = { positions: Float32Array.of(0, 0, z, 1, 0, z, 0, 1, z), normals: new Float32Array(9), colours: Float32Array.from([...pair.plus, ...pair.plus, ...pair.plus]), index: Uint32Array.of(0, 1, 2), split: 3, drawsIn: 2, ...(one ? { iso: z } : {}) };
      asked.push({ seen, signal, give: async () => (done(drawn), settle()), fail: async () => (not(new Error("no")), settle()) });
      if (!byHand) done(drawn);
      void look;
    });
  const wake = vi.fn();
  const s = new SurfaceShape(work, wake, "#ff0000", "#0000ff");
  const z = () => (s.geometry ? +s.geometry.getAttribute("position").array[2].toFixed(4) : null);
  const frames = async (n = 1, dt = FRAME) => {
    const out: (number | null)[] = [];
    for (let i = 0; i < n; i++) {
      await settle();
      s.step(dt);
      out.push(z());
    }
    return out;
  };
  return { s, asked, z, frames, wake };
}
/** One at rest at 0.05. */
async function resting(byHand = false) {
  const p = shape(byHand);
  p.s.become(at(0.05), false, true);
  if (byHand) await p.asked[0].give();
  await p.frames();
  expect(p.z()).toBe(0.05);
  p.asked.length = 0;
  return p;
}

describe("a surface's way, frame by frame", () => {
  it("takes thirteen frames to another value, each a surface between, the last the one it is", async () => {
    const p = await resting();
    p.s.become(at(0.02));
    const seen = (await p.frames(16)) as number[];
    // (`DURATION.move` is 13.2 frames; what is asked for at once is there for the first)
    expect(seen[0]).toBeLessThan(0.05);
    expect(seen.findIndex((z) => z === 0.02)).toBe(12);
    for (let k = 1; k < 13; k++) expect(seen[k]).toBeLessThan(seen[k - 1]);
    // (half the time, half the way: as many times the last)
    expect(Math.abs(Math.log(seen[6] / 0.05) / Math.log(0.02 / 0.05) - 0.5)).toBeLessThan(0.06);
    expect(last(p.asked).seen).toEqual(at(0.02));
    expect(p.asked).toHaveLength(13);
    expect(p.s.step(FRAME)).toBe(false);
  });

  it("asks for no more than two steps ahead of what is seen, one at a time", async () => {
    const p = await resting(true);
    p.s.become(at(0.02));
    expect(p.asked).toHaveLength(1);
    await p.asked[0].give();
    await p.asked[1].give();
    expect(p.asked).toHaveLength(2);
    await p.frames();
    expect(p.asked).toHaveLength(3);
  });

  it("waits for a step that is late, what is seen staying; and one that takes long is asked for further on", async () => {
    const p = await resting(true);
    const clock = vi.spyOn(performance, "now");
    let now = 0;
    clock.mockImplementation(() => now);
    p.s.become(at(0.02));
    expect(await p.frames(5)).toEqual([0.05, 0.05, 0.05, 0.05, 0.05]);
    // (the first had its grids to read: it says nothing of the next)
    now += 100;
    await p.asked[0].give();
    now += 40;
    await p.asked[1].give();
    await p.frames();
    const e = (k: number) => (p.asked[k].seen as { e: number }).e;
    // (the second a frame on, the third 40 ms on)
    const near = e(1) - e(0);
    expect(near).toBeLessThan(0.05);
    expect(e(2) - e(1)).toBeGreaterThan(2 * near);
    clock.mockRestore();
  });

  it("sets off from what is seen, asked for another in the middle of its way", async () => {
    const p = await resting();
    p.s.become(at(0.02));
    const midway = last(await p.frames(6))!;
    p.s.become(at(0.05));
    const back = (await p.frames(14)) as number[];
    // (on the move already: a fifth of the way in its first frame, 1 - (1 - 1 / 13.2) ** 3, not a hundredth)
    expect(back[0]).toBeCloseTo(between(midway, 0.05, 0.2105), 3);
    expect(last(back)).toBe(0.05);
  });

  it("goes on from one way in another three times at most: of those asked for then, the last sets off as it is there", async () => {
    const p = await resting();
    for (const [k, g] of [B, A, B].entries()) {
      p.s.become(at(0.03 + k / 1000, g));
      await p.frames(3);
    }
    expect(ways(last(p.asked).seen)).toBe(3);
    p.s.become(at(0.01, A));
    p.s.become(at(0.02, A));
    await p.frames(9);
    expect(Math.max(...p.asked.map((a) => ways(a.seen)))).toBe(3);
    // (there, at 0.032 of the other grid, and off again from there, by steps)
    p.asked.length = 0;
    await p.frames(20);
    expect(p.z()).toBe(0.02);
    expect(p.asked.filter((a) => ways(a.seen) === 1).length).toBeGreaterThan(9);
    expect(last(p.asked).seen).toEqual(at(0.02, A));
  });

  it("is where a hand has it at once, the last asked for winning; a hand that takes it up on its way is where the way goes", async () => {
    const p = await resting(true);
    for (const iso of [0.04, 0.03, 0.02]) p.s.become(at(iso), true);
    await p.asked[0].give();
    expect(await p.frames()).toEqual([0.04]);
    await p.asked[1].give();
    expect(await p.frames()).toEqual([0.02]);
    expect(p.asked.map((a) => a.seen)).toEqual([at(0.04), at(0.02)]);
    const q = await resting();
    q.s.become(at(0.02));
    const before = last(await q.frames(4))!;
    q.s.become(at(0.021), true);
    const seen = (await q.frames(9)) as number[];
    expect(before).toBeGreaterThan(0.04);
    expect(before - seen[0]).toBeLessThan(0.006);
    expect(last(seen)).toBe(0.021);
    // (taken up as its last step was asked for already)
    q.s.become(at(0.02));
    await q.frames(12);
    q.s.become(at(0.04), true);
    expect(last(await q.frames(4))).toBe(0.04);
  });

  it("goes in the next frame, drawn in along its normals till a shape of its way is there, and is gone at its end", async () => {
    const p = await resting(true);
    p.s.become(null);
    await p.frames();
    expect(p.z()).toBe(0.05);
    // (a frame of 13.2 gone, on `EASE_LEAVE`: 1.4 % of the way, of the 2 it draws in for the whole)
    const first = p.s.uniforms.drawnIn.value;
    expect(first).toBeGreaterThan(0.005);
    expect(first).toBeLessThan(0.05);
    await p.frames(8);
    const held = p.s.uniforms.drawnIn.value;
    expect(held).toBeLessThan(0.3);
    const q = await resting();
    q.s.become(null);
    const seen = await q.frames(13);
    expect(last(seen)).toBeNull();
    expect(seen[seen.length - 2]).toBeGreaterThan(0.5);
    expect(q.s.uniforms.drawnIn.value).toBe(0);
    expect(q.s.gone).toBe(true);
  });

  it("is there, another and gone at once in a talk", async () => {
    const p = await resting();
    p.s.become(at(0.02, B), false, true);
    expect(await p.frames()).toEqual([0.02]);
    p.s.become(null, false, true);
    expect(await p.frames()).toEqual([null]);
  });

  it("stays as it is seen where another cannot be worked out, and goes where it was going", async () => {
    const p = await resting(true);
    p.s.become(at(0.02));
    await p.asked[0].fail();
    expect(await p.frames(3)).toEqual([0.05, 0.05, 0.05]);
    p.s.become(null);
    await p.asked[1].fail();
    expect(await p.frames()).toEqual([null]);
  });

  it("is in the style's colours, one changed while a step was worked out among them; what a grid colours stays", async () => {
    const p = await resting(true);
    const red = () => Array.from(p.s.geometry!.getAttribute("color").array.slice(0, 3));
    p.s.become(at(0.02), true);
    p.s.colours("#00ff00", "#0000ff");
    expect(red()).toEqual([0, 1, 0]);
    await p.asked[0].give();
    await p.frames();
    expect(red()).toEqual([0, 1, 0]);
    p.s.become(at(0.02, A, { signed: false, colour: { grid: B, from: 0, to: 1 } }), false, true);
    await p.asked[1].give();
    await p.frames();
    p.s.colours("#ff0000", "#0000ff");
    expect(red()).toEqual([0, 1, 0]);
  });

  it("is seen through as much as its share of a colouring that is not says", () => {
    const coloured = at(0.05, A, { colour: { grid: B, from: 0, to: 1 } });
    expect(opacityOf(at(0.05))).toBe(SURFACE_OPACITY);
    expect(opacityOf(coloured)).toBe(COLOURED_OPACITY);
    expect(opacityOf({ was: at(0.05), is: coloured, e: 0.25 })).toBeCloseTo(0.7, 10);
    expect(opacityOf({ was: null, is: at(0.05), e: 0.1 })).toBe(SURFACE_OPACITY);
  });
});
