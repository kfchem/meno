import { describe, expect, it } from "vitest";
import { bendTop, pushesIn } from "./pushesShown";

// An electron-pushing arrow, or an arrow between atoms, taken by a box or a lasso: its two ends and the top of its bend inside it
// (docs/EDITOR-2D.md, *Selecting*).

// (a curve standing up from (0, 0) to (2, 0): its top at t = 1/2, (1, 1.5))
const arch = { start: { x: 0, y: 0 }, c1: { x: 0, y: 2 }, c2: { x: 2, y: 2 }, end: { x: 2, y: 0 } };

describe("the top of an arrow's bend", () => {
  it("is the point of its curve farthest from the line between its ends", () => {
    expect(bendTop(arch)).toEqual({ x: 1, y: 1.5 });
    // (leaning: past the middle of the line between its ends, at x = 2, as far out as the curve goes)
    const lean = bendTop({ start: { x: 0, y: 0 }, c1: { x: 2, y: 2 }, c2: { x: 4, y: 2 }, end: { x: 4, y: 0 } });
    expect(lean.x).toBeCloseTo(2.75, 6);
    expect(lean.y).toBeCloseTo(1.5, 6);
    // (straight: its middle)
    expect(bendTop({ start: { x: 0, y: 0 }, c1: { x: 1, y: 0 }, c2: { x: 2, y: 0 }, end: { x: 3, y: 0 } })).toEqual({ x: 1.5, y: 0 });
  });
});

describe("a box", () => {
  it("takes an arrow whose two ends and the top of whose bend it holds - not one whose bend goes past it", () => {
    const arrows = [{ id: 1, shape: arch }];
    expect(pushesIn(arrows, "box", [{ x: -0.1, y: -0.1 }, { x: 2.1, y: 1.6 }])).toEqual([1]);
    // (both ends inside, the top of the bend 0.1 out)
    expect(pushesIn(arrows, "box", [{ x: -0.1, y: -0.1 }, { x: 2.1, y: 1.4 }])).toEqual([]);
    // (one end out)
    expect(pushesIn(arrows, "box", [{ x: 0.1, y: -0.1 }, { x: 2.1, y: 1.6 }])).toEqual([]);
  });

  it("as a lasso does", () => {
    const arrows = [{ id: 4, shape: arch }];
    expect(pushesIn(arrows, "lasso", [{ x: -0.5, y: -0.5 }, { x: 2.5, y: -0.5 }, { x: 1, y: 3 }])).toEqual([4]);
    expect(pushesIn(arrows, "lasso", [{ x: -0.5, y: -0.5 }, { x: 2.5, y: -0.5 }, { x: 1, y: 1.4 }])).toEqual([]);
  });
});
