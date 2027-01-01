import { describe, expect, it } from "vitest";
import type { RoomBox } from "../../../../lib/chem/schemeRoom";
import { waysOut } from "./stepClear";

/** Where what a longer row runs into may go in the frame it lies in (docs/EDITOR-2D.md, *A step put in*, *What it runs into*), worked by hand from boxes; a bond is 1.8. */
const box = (x0: number, x1: number, y0: number, y1: number): RoomBox => ({ x0, x1, y0, y1 });
/** A row 30 long and 4 high about y = 0, in a frame 40 wide. */
const ROW = [box(0, 30, -2, 2)];
const area = (y0: number, y1: number) => box(0, 40, y0, y1);
const ways = (groups: RoomBox[][], frame: RoomBox | null, { put = ROW, scheme = [] as RoomBox[], stays = [] as RoomBox[] } = {}) =>
  [...waysOut(put, groups, scheme, stays, frame, { upright: false, line: 0 })].map((way) => way.map(({ x, y }) => [x, y].map((v) => +v.toFixed(6) + 0)));
/** Words 10 by 2, 1 into the row from under it, and others 2 under those. */
const WORDS = [box(20, 30, -3, -1)];
const NEXT = [box(20, 30, -7, -5)];

describe("the ways out of a longer row's way", () => {
  it("is across the row alone where the frame has room for that, or there is no frame", () => {
    // (2.8 down, to -5.8; the next, 0.8 and 1.8 on)
    for (const frame of [area(-9.6, 10), null]) expect(ways([WORDS, NEXT], frame)).toEqual([[[0, -2.8], [0, -2.6]]]);
  });

  it("is first, where one would leave the frame, to the nearest place there for what is run into, the rest staying", () => {
    // (down, the next would reach -9.6. Over the row, from 3.8 up: 6.8 further than it stands)
    const [first, ...rest] = ways([WORDS, NEXT], area(-9.5, 10));
    expect(first).toEqual([[0, 6.8], [0, 0]]);
    // (then only the next so, 1.8 over the row, from -7 to 3.8; last, both down and out)
    expect(rest).toEqual([[[0, -2.8], [0, 10.8]], [[0, 6.8], [0, 0]], [[0, -2.8], [0, 10.8]], [[0, -2.8], [0, -2.6]]]);
  });

  it("is then for what would leave the frame alone, where what is run into has no place", () => {
    // (4 high: over the row there are 3.8 and it, 7.8; 2 high, 5.8)
    const high = [box(5, 35, -5, -1)];
    expect(ways([high, [box(20, 30, -9, -7)]], area(-11, 6))[0]).toEqual([[0, -2.8], [0, 12.8]]);
  });

  it("is beside a row of the scheme only where there is no place clear of the whole of it", () => {
    // (the scheme's second row, 10 long, under the first: right of it, 1.8 off, though that is nearer than over the row)
    const put = [...ROW, box(0, 10, -8, -4)];
    const words = [box(5, 15, -7, -5)];
    expect(ways([words], area(-9, 10), { put })[0]).toEqual([[0, 10.8]]);
    expect(ways([words], area(-9, 5), { put })[0]).toEqual([[6.8, 0]]);
  });

  it("is a bond clear of what stays, and of the scheme's other rows; and out of the frame where nothing in it is free", () => {
    // (left of a thing that stays over the row, nearer than over that; but over the whole of a scheme)
    expect(ways([WORDS], area(-5, 10), { stays: [box(24, 40, 5, 6)] })[0]).toEqual([[-7.8, 6.8]]);
    expect(ways([WORDS], area(-5, 10), { scheme: [box(24, 40, 5, 6)] })[0]).toEqual([[0, 10.8]]);
    expect(ways([WORDS], area(-5, 5))).toEqual([[[0, -2.8]]]);
  });
});
