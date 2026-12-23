/**
 * The atoms a row kept with a molecule in 3D names (chem/placesSaid): by the molecule's own order, its kind said, whatever numbers the
 * drawing shows; no element joined to a number.
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { ownOrder } from "../utils/drawnNumbers";
import { placesSaid } from "./placesSaid";

/** A chain of the elements given, its atoms by id from 11. */
const chain = (els: string[]): Model => ({
  atoms: els.map((el, i) => ({ id: 11 + i, el, x: 1.5 * i, y: 0, r: 0.9 })),
  bonds: els.slice(1).map((_, i) => ({ id: 50 + i, a: 11 + i, b: 12 + i, order: 1 as const })),
});
const atom = (i: number) => ({ of: "atom" as const, atoms: [i] });

describe("the atoms and bonds a kept row names", () => {
  it("one, two and three atoms; a double bond, an axis and a run by their two ends; the kind of number once", () => {
    const part = chain(["C", "N", "C", "C", "C", "C"]);
    expect(placesSaid([atom(1)], part)).toBe("atom 2 (atom order)");
    expect(placesSaid([atom(1), atom(3)], part)).toBe("atoms 2 and 4 (atom order)");
    expect(placesSaid([atom(1), atom(3), atom(5)], part)).toBe("atoms 2, 4 and 6 (atom order)");
    expect(placesSaid([atom(1), { of: "double bond", atoms: [2, 3] }], part)).toBe("atom 2 and the double bond 3=4 (atom order)");
    expect(placesSaid([{ of: "axis", atoms: [2, 3] }], part)).toBe("the axis 3\u20134 (atom order)");
    expect(placesSaid([{ of: "cumulated double bonds", atoms: [2, 5] }], part)).toBe("the cumulated double bonds 3\u20136 (atom order)");
    expect(placesSaid([atom(4)])).toBe("atom 5 (atom order)");
  });

  it("the number Atom order shows, a star of a haptic bond counted in none", () => {
    const part = chain(["C", "*", "C", "N"]);
    expect(placesSaid([atom(3)], part)).toBe(`atom ${ownOrder(part).get(14)} (atom order)`);
    expect(ownOrder(part).get(14)).toBe(3);
  });

  it("a map number the drawing shows is not in it: the map may go, the row stays", () => {
    const part = chain(["C", "N", "C"]);
    const mapped = { ...part, atoms: part.atoms.map((a, i) => ({ ...a, map: 23 - i, numberShown: "map" as const, numberText: { base: String(23 - i) } })) };
    expect(placesSaid([atom(1)], mapped)).toBe("atom 2 (atom order)");
  });
});
