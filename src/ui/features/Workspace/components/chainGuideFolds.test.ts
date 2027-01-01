import { describe, expect, it } from "vitest";
import { foldingAt } from "./ChainGuide2D";

describe("the chain's guide as the chain is done", () => {
  it("its middle sets off from the chain's end, where it was, and comes to where the chain started", () => {
    const [end, start] = [{ x: 8, y: 1 }, { x: 0, y: -1 }];
    expect(foldingAt(end, start, 1)).toEqual(end);
    expect(foldingAt(end, start, 0)).toEqual(start);
    expect(foldingAt(end, start, 0.5).x).toBeCloseTo(7, 12);
  });
});
