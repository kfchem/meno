/**
 * The atoms a row kept with a molecule in 3D names (chem/placesSaid): by the molecule's own order, its kind said, whatever numbers the
 * drawing shows; no element joined to a number.
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { ownOrder } from "../utils/drawnNumbers";
import { blockOf } from "./blocks3d";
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

describe("a label bound to a metal through its ring or pi system is no atom of the molecule", () => {
  const drawn = (els: string[], bonds: [number, number][]): Model => ({
    atoms: els.map((el, i) => ({ id: 11 + i, el, x: 3 * Math.cos(i), y: 3 * i, r: 0.9 })),
    bonds: bonds.map(([a, b], i) => ({ id: 50 + i, a: 11 + a, b: 11 + b, order: 1 as const })),
  });
  /** Each drawn atom's place among the atoms the plugin is asked about, the stars of its block left out: its number in 3D, 0 for none. */
  const inBlock = (part: Model) => {
    const lines = blockOf(part).molblock.split("\n");
    const atoms = lines.slice(lines.findIndex((l) => l.includes("BEGIN ATOM")) + 1, lines.findIndex((l) => l.includes("END ATOM"))).map((l) => l.trim().split(/\s+/)[3]);
    let k = 0;
    return part.atoms.map((_, i) => (atoms[i] === "*" ? 0 : ++k));
  };

  it("Cp drawn before a stereocentre: the centre is atom 2 in the row, on the drawing and in 3D", () => {
    const part = drawn(["Cp", "Fe", "C", "F", "Cl", "Br"], [[0, 1], [1, 2], [2, 3], [2, 4], [2, 5]]);
    expect(placesSaid([atom(2)], part)).toBe("atom 2 (atom order)");
    expect(ownOrder(part).get(13)).toBe(2);
    expect(inBlock(part)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it.each(["Cp", "Cp*", "cod", "allyl", "Bn", "CO", "PPh3", "Me", "Ph", "OAc", "NH3"])("%s on a metal, and on carbon: numbered as the block it is made in 3D from holds it", (label) => {
    // (CO, and a whole molecule, on carbon: no group, and nothing made in 3D)
    for (const at of ["CO", "PPh3", "NH3"].includes(label) ? ["Rh"] : ["Rh", "C"]) {
      const part = drawn([label, at, "Cl", label], [[0, 1], [1, 2], [1, 3]]);
      const known = inBlock(part);
      expect(part.atoms.map((a) => ownOrder(part).get(a.id) ?? 0), at).toEqual(known);
      expect(placesSaid([atom(2)], part), at).toBe(`atom ${known[2]} (atom order)`);
    }
  });
});
