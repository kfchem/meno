import { describe, expect, it } from "vitest";
import { givenWay } from "./schemeClear";
import type { RoomBox } from "./schemeRoom";

/** What a row runs into goes out of its way (docs/EDITOR-2D.md, *A step put in*, *What it runs into*), worked by hand from boxes. */
const box = (x0: number, x1: number, y0: number, y1: number): RoomBox => ({ x0, x1, y0, y1 });
/** A row 30 long and 4 high about y = 0. */
const ROW = [box(0, 30, -2, 2)];
const way = { upright: false, line: 0, gap: 1.8 };

describe("what gives way to a row", () => {
  it("goes to the side its middle is on, by what clears the row and the gap; what is not run into, near as it is, stays", () => {
    // (reaching 1 into the row from under it, 0.5 from over it; a tenth clear of it)
    expect(givenWay(ROW, [[box(25, 35, -5, -1)], [box(0, 5, 1.5, 6)], [box(10, 12, -6, -2.1)]], way)).toEqual([expect.closeTo(-2.8, 9), expect.closeTo(2.3, 9), 0]);
  });

  it("goes as one, by the part of it that reaches in farthest", () => {
    expect(givenWay(ROW, [[box(25, 28, -5, -1.5), box(28, 35, -9, 0), box(50, 60, -9, -5)]], way)).toEqual([expect.closeTo(-3.8, 9)]);
  });

  it("takes what it then runs into on with it, one after another, the same way", () => {
    // (the first goes 2.8, to -7.8; the second, from -6, 1.8 and 1.8 more, 3.6, to -11.6; the third, from -10, 1.6 and 1.8; the fourth is clear of it)
    const groups = [[box(25, 35, -5, -1)], [box(34, 44, -8, -6)], [box(40, 50, -12, -10)], [box(60, 70, -30, -1)]];
    expect(givenWay(ROW, groups, way)).toEqual([-2.8, -3.6, -1.8 - 1.6, 0].map((v) => (v ? expect.closeTo(v, 9) : 0)));
  });

  it("goes the way of what ran into it, whichever side of the row it is on, and past the row it would come to lie on", () => {
    // (the first, over the row, goes up 2.8, to 9.8; the second, its middle under the line, up from 9 with it, 0.8 and 1.8)
    expect(givenWay(ROW, [[box(25, 35, 1, 7)], [box(34, 36, 9, 12), box(60, 62, -40, -38)]], way)).toEqual([expect.closeTo(2.8, 9), expect.closeTo(2.6, 9)]);
    // (the first goes down 2.8, to -7.8; the second, from -7, would reach from -9.6 to -11.6, into the second row at -11 to -15: on under that)
    expect(givenWay([...ROW, box(36, 60, -15, -11)], [[box(25, 35, -5, -1)], [box(34, 44, -9, -7)]], way)).toEqual([expect.closeTo(-2.8, 9), expect.closeTo(-(15 + 1.8 - 7), 9)]);
  });

  it("goes past a second row of the scheme it would come to lie on", () => {
    // (1.9 down it would reach from -3.8 to -7.9, into the row at -7 to -11: on under that, its top at -12.8)
    expect(givenWay([...ROW, box(0, 30, -11, -7)], [[box(5, 9, -6, -1.9)]], way)).toEqual([expect.closeTo(-10.9, 9)]);
  });

  it("goes on past what stays, a gap clear of it; from what it stood nearer already only off it, and what it lay on does not hold it", () => {
    const from = (stays: RoomBox[]) => givenWay(ROW, [[box(25, 35, -5, -1)]], { ...way, stays })[0];
    // (2.8 down it would reach from -3.8 to -7.8: into the first; within 1.8 of the second; clear of the third by just that)
    expect(from([box(20, 26, -12, -7.5)])).toBeCloseTo(-(12 + 1.8 - 1), 9);
    expect(from([box(20, 26, -12, -8)])).toBeCloseTo(-(12 + 1.8 - 1), 9);
    expect(from([box(20, 26, -12, -9.6)])).toBeCloseTo(-2.8, 9);
    // (one 1 to its left, which it slides down by; one a unit under it, which it would come to lie on; one it lies on)
    expect(from([box(20, 24, -12, -4)])).toBeCloseTo(-2.8, 9);
    expect(from([box(20, 26, -8, -6)])).toBeCloseTo(-(8 - 1), 9);
    expect(from([box(20, 26, -12, -4)])).toBeCloseTo(-2.8, 9);
  });

  it("goes to a side of a row that goes down the page", () => {
    expect(givenWay([box(-2, 2, -30, 0)], [[box(1, 6, -20, -15)], [box(-9, -1, -5, -3)]], { upright: true, line: 0, gap: 1.8 })).toEqual([expect.closeTo(2.8, 9), expect.closeTo(-2.8, 9)]);
  });
});
