import { describe, expect, it } from "vitest";
import { markAtoms, markDrawn, marksDrawn } from "./marksHeld";

// The marks over a drawing of a structure on its way into view: held back while it grows, drawn once it is at its size.

const ends = (bond: number) => (bond === 7 ? [3, 4] : undefined);

describe("a mark's atoms", () => {
  it("are its atom's, for a valence problem, an unsure centre, an R or S", () => {
    expect(markAtoms("valence-12", ends)).toEqual([12]);
    expect(markAtoms("unsure-12", ends)).toEqual([12]);
    expect(markAtoms("centre-12", ends)).toEqual([12]);
  });
  it("are its bond's two, for an unsure double bond and an E or Z", () => {
    expect(markAtoms("unsure-bond-7", ends)).toEqual([3, 4]);
    expect(markAtoms("bond-7", ends)).toEqual([3, 4]);
  });
});

describe("a mark of a structure coming into view", () => {
  it("is not drawn while any of its atoms is drawn under its size, and is once it is at it", () => {
    expect(markDrawn([1], new Map([[1, 0.05]]))).toBe(false);
    expect(markDrawn([1], new Map([[1, 0.999]]))).toBe(false);
    expect(markDrawn([3, 4], new Map([[4, 0.5]]))).toBe(false);
    expect(markDrawn([1], new Map([[2, 0.05]]))).toBe(true);
    expect(markDrawn([1], new Map())).toBe(true);
    expect(markDrawn([1], undefined)).toBe(true);
  });
  it("is left out of the marks drawn, the others kept as they are", () => {
    const marks = [{ key: "valence-1" }, { key: "valence-9" }, { key: "bond-7" }];
    expect(marksDrawn(marks, new Map([[1, 0.25], [4, 0.25]]), ends).map((m) => m.key)).toEqual(["valence-9"]);
    expect(marksDrawn(marks, undefined, ends)).toBe(marks);
  });
});
