import { describe, expect, it } from "vitest";
import { furtherAlong, goneWith, halfAt, roomTaken, rowOfArrow, type RoomBox } from "./schemeRoom";

/** Room for one more step in a scheme (lib/chem/schemeRoom): worked by hand. */

const box = (x: number, y: number, w: number, h: number): RoomBox => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
// (compounds at 0, 14, 30: 4 wide and 3 high, 6 wide and 5 high, 4 by 3; an arrow of 6 from 3 to 9, another from 19 to 25)
const [ONE, TWO, THREE] = [box(0, 0, 4, 3), box(14, 1, 6, 5), box(30, 0, 4, 3)];
const FIRST = { x: 6, y: 0, angle: 0, length: 6 };

describe("the row of an arrow", () => {
  it("is a band as tall as the taller of its two sides, with the gaps the arrow has to them", () => {
    // (the taller: 5 high, from 1.5 under the line to 3.5 over it; 1 from the first to the tail, 2 from the point to the second)
    expect(rowOfArrow(FIRST, [ONE], [TWO])).toEqual({ from: { x: 3, y: 0 }, u: { x: 1, y: 0 }, length: 6, low: -1.5, high: 3.5, tailGap: 1, headGap: 2 });
  });
  it("has its line in it, where both sides are drawn off it", () => {
    const row = rowOfArrow(FIRST, [box(0, 5, 4, 3)], [])!;
    expect([row.low, row.high]).toEqual([0, 6.5]);
  });
  it("has the one gap at both ends where a side is empty, and is none with nothing at either", () => {
    const row = rowOfArrow(FIRST, [ONE], [])!;
    expect([row.tailGap, row.headGap]).toEqual([1, 1]);
    expect(rowOfArrow(FIRST, [], [])).toBeNull();
  });
});

describe("what lies further along", () => {
  const row = rowOfArrow(FIRST, [ONE], [TWO])!;
  const along = (key: string, b: RoomBox, frames?: RoomBox[]) => furtherAlong(row, [{ key, box: b }], frames).length === 1;
  it("is what has its middle in the band past the arrow's point", () => {
    const things = [
      { key: "one", box: ONE },
      { key: "two", box: TWO },
      { key: "second arrow", box: box(22, 0, 6, 0.5) },
      { key: "three", box: THREE },
      // (a table under the row, a title over it, the next row)
      { key: "table", box: box(20, -6, 20, 4) },
      { key: "title", box: box(15, 7, 20, 1) },
      { key: "next row", box: box(14, -14, 6, 5) },
    ];
    expect(furtherAlong(row, things)).toEqual(["two", "second arrow", "three"]);
  });
  it("takes a tall thing half in the band by its middle", () => {
    expect(along("in", box(20, 3.4, 2, 12))).toBe(true);
    expect(along("out", box(20, 3.6, 2, 12))).toBe(false);
  });
  it("leaves what the arrow lies in: a frame round the scheme, its middle past the point", () => {
    expect(along("frame", box(15, 0, 40, 12))).toBe(false);
  });
  it("leaves what stands on another slide", () => {
    const [here, next] = [box(10, 0, 40, 20), box(60, 0, 40, 20)];
    expect(along("here", box(25, 0, 2, 2), [here, next])).toBe(true);
    expect(along("there", box(55, 0, 2, 2), [here, next])).toBe(false);
    // (run past its slide, on none: of the row still)
    expect(along("past", box(35, 0, 2, 2), [here, next])).toBe(true);
  });
});

describe("the room taken", () => {
  const row = rowOfArrow(FIRST, [ONE], [TWO])!;
  it("is the new compound's width, the arrow's length and its two gaps", () => {
    // (5 + 6 + 1 + 2; the compound, its middle at (40, 7), to begin 2 past the point at 9 - its middle at 13.5 - on the line)
    expect(roomTaken(row, box(40, 7, 5, 2))).toEqual({ by: { x: 14, y: 0 }, compound: { x: -26.5, y: -7 } });
  });
  it("stands a copy as far from the line as what it is of", () => {
    const { compound } = roomTaken(row, box(0, 0.5, 4, 3), true);
    expect(compound).toEqual({ x: 13, y: 0 });
  });
  it("goes the arrow's way: upright, down the page", () => {
    // (down from (0, -3) to (0, -9): the one over it ends 1 from the tail, the one under it begins 1 from the point)
    const down = rowOfArrow({ x: 0, y: -6, angle: -Math.PI / 2, length: 6 }, [box(0, 0, 4, 4)], [box(0, -12, 4, 4)])!;
    const { by, compound } = roomTaken(down, box(20, 0, 4, 3));
    // (3 + 6 + 1 + 1 down; the compound's middle at (0, -11.5))
    expect(by.x).toBeCloseTo(0, 9);
    expect(by.y).toBeCloseTo(-11, 9);
    expect(compound.x).toBeCloseTo(-20, 9);
    expect(compound.y).toBeCloseTo(-11.5, 9);
    expect(furtherAlong(down, [{ key: "beside", box: box(9, -12, 2, 2) }, { key: "under", box: box(1, -12, 4, 4) }])).toEqual(["under"]);
  });
  it("goes the arrow's way: up at a slope of 3 in 4", () => {
    const u = { x: 0.8, y: 0.6 };
    const slope = rowOfArrow({ x: 0, y: 0, angle: Math.atan2(3, 4), length: 10 }, [box(-u.x * 8, -u.y * 8, 2, 2)], [])!;
    // (a box of 2 by 2 reaches 1.4 each way along it, 8 - 5 - 1.4 from the tail; 2.8 + 10 + 1.6 + 1.6)
    expect(slope.tailGap).toBeCloseTo(1.6, 9);
    const { by } = roomTaken(slope, box(0, 0, 2, 2));
    expect(by.x).toBeCloseTo(16 * 0.8, 9);
    expect(by.y).toBeCloseTo(16 * 0.6, 9);
  });
  it("puts a compound before the arrow's words over its tail half, after them over the other", () => {
    expect([halfAt(row, { x: 5.9, y: 2 }), halfAt(row, { x: 6.1, y: -2 })]).toEqual(["tail", "head"]);
  });
});

describe("what goes on with the row, by the arrows' sides", () => {
  const step = (arrow: number, tail: number[], heads: number[]) => ({ arrow, tail, heads });
  const from = (compounds: number[], arrows: number[] = []) => ({ compounds: new Set(compounds), arrows: new Set(arrows) });
  const ids = ({ arrows, compounds, parted }: ReturnType<typeof goneWith>) => ({ arrows: [...arrows].sort(), compounds: [...compounds].sort(), parted: parted.map((s) => s.arrow) });
  const never = () => false;

  it("is every compound at an arrow that goes, and every arrow at one of those, on to the end", () => {
    // (1 to 2 has the step put in: 2 goes on. 2 gives 3 and 4; 4 gives 5; 8 gives 9, a scheme of its own)
    const steps = [step(10, [2], [3, 4]), step(11, [4], [5]), step(12, [8], [9])];
    expect(ids(goneWith(steps, from([2]), new Set([1]), never))).toEqual({ arrows: [10, 11], compounds: [2, 3, 4, 5], parted: [] });
    // (an arrow in the row takes its own along though none of them is in it)
    expect(ids(goneWith(steps, from([2], [12]), new Set([1]), never)).compounds).toEqual([2, 3, 4, 5, 8, 9]);
  });

  it("is all of what is on one catalytic cycle with any of it", () => {
    expect(ids(goneWith([step(10, [2], [3])], from([2]), new Set([1]), never, [[3, 6, 7], [8, 9]])).compounds).toEqual([2, 3, 6, 7]);
  });

  it("is, on a way round to where the step begins, what lies past it, an arrow with what it starts from; the arrow that parts is said", () => {
    // (1 gives 2, the step put in there, and 3; both give 4, and 4 gives 5: 3 beside the new step, 4 and 5 past it)
    const steps = [step(10, [1], [3]), step(11, [2], [4]), step(12, [3], [4]), step(13, [4], [5])];
    const beyond = (c: number) => c >= 4;
    expect(ids(goneWith(steps, from([2]), new Set([1]), beyond))).toEqual({ arrows: [11, 13], compounds: [2, 4, 5], parted: [12] });
    // (3 past it as well: gone, and the arrow from 1, which stands, is the one that parts)
    expect(ids(goneWith(steps, from([2]), new Set([1]), () => true))).toEqual({ arrows: [11, 12, 13], compounds: [2, 3, 4, 5], parted: [10] });
  });

  it("leaves an arrow with the one of its two starting compounds that stays", () => {
    // (1 gives 3 and, by way of the new step, 2; 2 gives 4; 3 and 4 give 5: 3 beside the new step)
    const steps = [step(10, [1], [3]), step(11, [2], [4]), step(12, [3, 4], [5])];
    expect(ids(goneWith(steps, from([2]), new Set([1]), (c) => c >= 4))).toEqual({ arrows: [11], compounds: [2, 4], parted: [12] });
  });

  it("never moves what holds its place, further along or not", () => {
    expect(ids(goneWith([step(10, [2], [3])], from([2, 3]), new Set([3]), () => true))).toEqual({ arrows: [10], compounds: [2], parted: [10] });
  });
});
