// A label with a symbol for a kind of group - R, Ar, X, PG - stands with the atom bonded at its bond, whichever way it was typed: IUPAC 2008,
// GR-2.1.6 (a label is read outward from its bond). The answers are worked out by hand from the valences: an N on one bond carries two R's,
// an O one, the C of an ester one bond, its O's and the R behind.
import { describe, expect, it } from "vitest";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";
import { readsAsNothing } from "./abbreviations";
import { buildTextLabels, type Atom, type Bond, type TextItem } from "./layout2d";
import { symbolsAsGroups } from "./labelVariables";
import type { AbbreviationStructure } from "./molecule";

/** The label `el` at an end of a bond, as it is drawn: `end`, which end of the bond it is at. A count is written after _, what stands on the atom in < >. */
function drawn(el: string, end: "left" | "right", more: Partial<Atom> = {}, order: 1 | 2 = 1): string {
  const atoms = [{ id: 0, x: 0, y: 0, el, ...more }, { id: 1, x: end === "left" ? L : -L, y: 0, el: "C" }] as Atom[];
  const bonds = [{ a1: 0, a2: 1, order, stereo: "none" }] as Bond[];
  const items: TextItem[] = buildTextLabels(atoms, acsWorldOptions(atoms, bonds, { units: "world" }), bonds);
  const t = items.find((x) => x.atom === 0)!;
  return t.runs!.map((r, k) => (k === (t.anchorRun ?? 0) ? `<${r.text}>` : r.sub ? `_${r.text}` : r.sup || r.mark ? `^${r.text}` : r.text)).join("");
}

describe("a label with a symbol for a kind of group", () => {
  it.each([
    // typed, at a bond's left end, at its right end
    ["R2N", "R_2<N>", "<N>R_2"],
    ["NR2", "R_2<N>", "<N>R_2"],
    ["RO", "R<O>", "<O>R"],
    ["OR", "R<O>", "<O>R"],
    ["CO2R", "RO_2<C>", "<C>O_2R"],
    ["RO2C", "RO_2<C>", "<C>O_2R"],
    ["NHR", "RH<N>", "<N>HR"],
    ["OAr", "Ar<O>", "<O>Ar"],
    ["CONR2", "R_2NO<C>", "<C>ONR_2"],
    ["SO2R", "RO_2<S>", "<S>O_2R"],
    ["CX3", "X_3<C>", "<C>X_3"],
    ["OSiR3", "R_3Si<O>", "<O>SiR_3"],
    // (a P with its =O and two OR's, whichever of them it is typed from)
    ["(RO)2P(O)", "(RO)_2P(O<)>", "<P>(O)(OR)_2"],
    // (symbols of more letters are one unit, never turned letter by letter)
    ["OPG", "PG<O>", "<O>PG"],
    ["NHPG", "PGH<N>", "<N>HPG"],
    ["ONu", "Nu<O>", "<O>Nu"],
    // (two kinds of R, each with its primes, and a count after a prime)
    ["NRR'", "R'R<N>", "<N>RR'"],
    ["R'2N", "R'_2<N>", "<N>R'_2"],
  ])("%s has the atom bonded at its bond at either end", (el, left, right) => {
    expect(drawn(el, "left")).toBe(left);
    expect(drawn(el, "right")).toBe(right);
  });

  it("never parts a sulfonamide's N, H and S as the letters of a name", () => {
    expect(drawn("NHSO2R", "left")).toBe("RO_2SH<N>");
    expect(drawn("RSO2NH", "right")).toBe("<N>HSO_2R");
  });

  it("is drawn as it was typed where no end of it is known for the one bonded: RCO, RCO2, R2O, and words", () => {
    for (const el of ["RCO", "RCO2", "R2O", "XYZ"]) expect(symbolsAsGroups(el, 1), el).toBeNull();
    expect(drawn("RCO", "right")).toBe("<R>CO");
    // (an element whose symbol begins as one does is no symbol for a group; a symbol alone, and a label Meno reads, are as they were)
    for (const el of ["ORf", "R", "Ar", "OMe", "XPhos"]) expect(symbolsAsGroups(el, 1), el).toBeNull();
  });

  it("goes by the bonds it is on: two for NR and SiR2, and a charge at its atom counted", () => {
    expect(symbolsAsGroups("SiR2", 1)).toBeNull();
    expect(symbolsAsGroups("SiR2", 2)?.outward).toBe("SiMe2");
    expect(symbolsAsGroups("NR3", 1, 1)?.outward).toBe("NMe3");
    expect(drawn("NR", "left", {}, 2)).toBe("R<N>");
  });

  it("goes with the group behind it, where there is one: the atom bonded is that group's", () => {
    const over = (at: number): Partial<Atom> => ({
      abbrev: { atoms: [{ el: "N" }, { el: "R" }, { el: "R" }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], attach: [at] } as unknown as AbbreviationStructure,
    });
    expect(drawn("R2N", "right", over(0))).toBe("<N>R_2");
    expect(drawn("R2N", "right", over(1))).toBe("<R>_2N");
  });

  it("says nothing of a structure: the label is still read as nothing, its letters as they were typed", () => {
    for (const el of ["R2N", "OR", "OPG"]) expect(readsAsNothing(el)).toBe(true);
    const atom = { id: 0, x: 0, y: 0, el: "R2N" } as Atom;
    const atoms = [atom, { id: 1, x: -L, y: 0, el: "C" }] as Atom[];
    buildTextLabels(atoms, acsWorldOptions(atoms, [], { units: "world" }), [{ a1: 0, a2: 1, order: 1, stereo: "none" }] as Bond[]);
    expect(atom.el).toBe("R2N");
  });
});
