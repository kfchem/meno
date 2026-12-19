import { describe, expect, it } from "vitest";
import { dragDotPoints } from "./dragDots";

describe("the rings of a drag: where", () => {
  it("one at each end of the lines, none twice where two lines share an end", () => {
    const ends = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 0 },
    ];
    expect(dragDotPoints(ends)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 0 },
    ]);
  });
  it("none at a place that is not a number", () => {
    expect(dragDotPoints([{ x: NaN, y: 0 }, { x: 1, y: Infinity }, { x: 3, y: 4 }])).toEqual([{ x: 3, y: 4 }]);
  });
});
