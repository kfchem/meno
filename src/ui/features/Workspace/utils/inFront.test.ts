import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { atomInFront, bondInFront } from "./inFront";

const atom = (id: number, x: number, y: number) => ({ id, x: x * L, y: y * L, element: "C" });
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 });
const drawn = (atoms: ReturnType<typeof atom>[], bonds: ReturnType<typeof bond>[], sel: { atoms?: number[]; bonds?: number[] } = {}) => ({
  model: { atoms, bonds },
  sel: { atoms: new Set(sel.atoms ?? []), bonds: new Set(sel.bonds ?? []) },
});

// (a bond from 1 to 2, and a copy of it from 4 to 5 put down over it, a hundredth of a bond off and drawn the other way round)
const over = (sel?: { atoms?: number[]; bonds?: number[] }) => drawn([atom(1, 0, 0), atom(2, 1, 0), atom(4, 1.01, 0), atom(5, 0.01, 0)], [bond(3, 1, 2), bond(6, 4, 5)], sel);

describe("the atom in front of those at one place", () => {
  it("is the one selected, whichever was drawn first", () => {
    expect(atomInFront(over({ atoms: [4, 5] }), 1)).toBe(5);
    expect(atomInFront(over({ atoms: [1, 2] }), 5)).toBe(1);
  });
  it("is the last drawn where none is selected, or both are", () => {
    expect(atomInFront(over(), 1)).toBe(5);
    expect(atomInFront(over({ atoms: [1, 5] }), 1)).toBe(5);
  });
  it("is itself where it lies alone: an atom only near it, though selected, is another place's", () => {
    const near = drawn([atom(1, 0, 0), atom(2, 0.2, 0)], [], { atoms: [2] });
    expect(atomInFront(near, 1)).toBe(1);
  });
});

describe("the bond in front of those under the pointer", () => {
  it("of a copy over what it is of, is the one selected - by itself, or by its two atoms - else the last drawn", () => {
    const p = { x: 0.5 * L, y: 0.05 * L };
    expect(bondInFront(over({ bonds: [3] }), [3, 6], p)).toBe(3);
    expect(bondInFront(over({ atoms: [1, 2] }), [3, 6], p)).toBe(3);
    expect(bondInFront(over({ bonds: [6] }), [6, 3], p)).toBe(6);
    expect(bondInFront(over(), [3, 6], p)).toBe(6);
  });
  it("of two that cross, is the one whose line the pointer is nearer, selected or not - and at the crossing itself the last drawn", () => {
    const cross = (sel?: { bonds?: number[] }) => drawn([atom(1, -1, 0), atom(2, 1, 0), atom(4, 0, -1), atom(5, 0, 1)], [bond(3, 1, 2), bond(6, 4, 5)], sel);
    expect(bondInFront(cross(), [3, 6], { x: 0.1 * L, y: 0.02 * L })).toBe(3);
    expect(bondInFront(cross(), [3, 6], { x: 0.02 * L, y: 0.1 * L })).toBe(6);
    expect(bondInFront(cross({ bonds: [6] }), [3, 6], { x: 0.1 * L, y: 0.02 * L })).toBe(3);
    expect(bondInFront(cross(), [3, 6], { x: 0, y: 0 })).toBe(6);
  });
  it("is the one bond there, or none", () => {
    expect(bondInFront(over(), [3], { x: 0, y: 0 })).toBe(3);
    expect(bondInFront(over(), [], { x: 0, y: 0 })).toBeNull();
  });
});
