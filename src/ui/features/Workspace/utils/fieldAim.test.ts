import { describe, expect, it } from "vitest";
import { fieldAimOf } from "./fieldAim";

/** A six-membered ring's atoms 1 to 6 and bonds 101 to 106, round it (no places: the aim reads none). */
const six = {
  atoms: [1, 2, 3, 4, 5, 6].map((id) => ({ id })),
  bonds: [1, 2, 3, 4, 5, 6].map((k) => ({ id: 100 + k, a: k, b: (k % 6) + 1 })),
};

describe("what Quick Add's field adds to", () => {
  const none = { atoms: new Set<number>(), bonds: new Set<number>() };
  it("is the one bond or atom selected, else the atom or bond under the pointer, else the pointer's point", () => {
    // (a bond selected, the pointer over another: the bond selected - the maintainer's rule)
    expect(fieldAimOf({ model: six, hovered: { atomId: null, bondId: 101 }, sel: { atoms: new Set([3, 4]), bonds: new Set([103]) } }, { x: 1, y: 1 })).toEqual({ bond: 103 });
    expect(fieldAimOf({ model: six, hovered: { atomId: 2, bondId: null }, sel: none }, { x: 1, y: 1 })).toEqual({ atom: 2 });
    expect(fieldAimOf({ model: six, hovered: { atomId: null, bondId: 103 }, sel: none }, { x: 1, y: 1 })).toEqual({ bond: 103, pointer: { x: 1, y: 1 } });
    expect(fieldAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: { atoms: new Set([3, 4]), bonds: new Set([103]) } }, { x: 1, y: 1 })).toEqual({ bond: 103 });
    expect(fieldAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: { atoms: new Set([5]), bonds: new Set() } }, null)).toEqual({ atom: 5 });
    // (more than one thing selected: none of them)
    expect(fieldAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: { atoms: new Set([1, 2, 3]), bonds: new Set([101, 102]) } }, { x: 9, y: 9 })).toEqual({ at: { x: 9, y: 9 } });
    expect(fieldAimOf({ model: six, hovered: { atomId: null, bondId: null }, sel: none }, null)).toBeUndefined();
  });
});
