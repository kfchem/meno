// The halides of the metals of groups 1 and 2 by their formula: ions, as K2CO3 is; on a bond, and for the other metals and the
// organometallics, the metal with its halides on it, as before (docs/CTFILE.md, *A label on its bonds*).
import { describe, expect, it } from "vitest";
import { partFormula } from "./cleanUp";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";
import { drawnFromSmiles } from "./testdata/identityCases";

/** What a formula typed at a point is drawn as: its atoms with their charges, and how many bonds. */
const drawn = (text: string): string => {
  const r = resolve(text, "molecule").readings.find((x) => x.as === "label");
  if (r?.as !== "label") return "none";
  const sign = (q = 0) => (q ? `${Math.abs(q) > 1 ? Math.abs(q) : ""}${q > 0 ? "+" : "-"}` : "");
  return `${r.group.atoms.map((a) => a.el + (a.hs ? `H${a.hs}` : "") + sign(a.charge)).join(" ")}, ${r.group.bonds.length}`;
};

describe("a metal's halide by its formula", () => {
  // (written by hand: one cation of the metal's charge, and a halide for each)
  it.each([
    ["NaCl", "Na+ Cl-, 0"], ["LiCl", "Li+ Cl-, 0"], ["KBr", "K+ Br-, 0"], ["CsF", "Cs+ F-, 0"], ["KI", "K+ I-, 0"], ["RbCl", "Rb+ Cl-, 0"],
    ["CaCl2", "Ca2+ Cl- Cl-, 0"], ["MgCl2", "Mg2+ Cl- Cl-, 0"], ["MgBr2", "Mg2+ Br- Br-, 0"], ["MgI2", "Mg2+ I- I-, 0"], ["CaF2", "Ca2+ F- F-, 0"],
    ["SrCl2", "Sr2+ Cl- Cl-, 0"], ["BaCl2", "Ba2+ Cl- Cl-, 0"], ["Cl2Ca", "Ca2+ Cl- Cl-, 0"], ["MgClBr", "Mg2+ Cl- Br-, 0"],
    ["CaCl2\u00b72H2O", "Ca2+ Cl- Cl- OH2 OH2, 0"], ["MgBr2\u00b7OEt2", "Mg2+ Br- Br- O C C C C, 4"],
  ])("%s of groups 1 and 2 is ions: %s bonds", (text, is) => {
    expect(drawn(text)).toBe(is);
  });

  it.each([
    // (more or fewer halides than the metal's charge)
    ["MgCl", "Mg Cl, 1"], ["CaCl3", "none"],
    // (an organometallic, a hydride, an oxide)
    ["MeMgBr", "Mg C Br, 2"], ["PhMgCl", "Mg C C C C C C Cl, 8"], ["n-BuLi", "C C C C Li, 4"], ["MgMe2", "Mg C C, 2"], ["CaH2", "CaH2, 0"], ["MgO", "Mg O, 1"],
    // (the other metals)
    ["ZnCl2", "Zn Cl Cl, 2"], ["AlCl3", "Al Cl Cl Cl, 3"], ["FeCl3", "Fe Cl Cl Cl, 3"], ["CuI", "Cu I, 1"], ["SnCl4", "Sn Cl Cl Cl Cl, 4"], ["PdCl2", "Pd Cl Cl, 2"],
  ])("%s is what it was: %s bonds", (text, is) => {
    expect(drawn(text)).toBe(is);
  });

  it("on a bond that is a pair lent, is the metal with its halides on it, as it was: a ketone's O on MgBr2", () => {
    const ketone = drawnFromSmiles("CC(C)=O.[Mg]");
    const [o, mg] = [ketone.atoms.find((a) => a.el === "O")!, ketone.atoms.find((a) => a.el === "Mg")!];
    const on = { atoms: ketone.atoms.map((a) => (a === mg ? { ...a, el: "MgBr2" } : a)), bonds: [...ketone.bonds, { id: 900, a: o.id, b: mg.id, order: 1 as const, dative: true }] };
    const out = labelsDrawnOut(on);
    expect(partFormula(out)).toBe("C3H6Br2MgO");
    expect(out.atoms.filter((a) => a.charge)).toEqual([]);
    expect(out.bonds.length).toBe(6);
  });
});

describe("the identity of a group 2 halide", () => {
  const key = (smiles: string) => identityOfDrawn(drawnFromSmiles(smiles)).text;
  const label = (text: string) => identityOfDrawn(labelsDrawnOut({ atoms: [{ id: 1, x: 0, y: 0, el: text, r: 0 }], bonds: [] })).text;

  it("by its formula is that of its ions, as sodium chloride's is; drawn with two bonds, as a file may hold it, it is another", () => {
    for (const [text, ions, bonds] of [["CaCl2", "[Ca+2].[Cl-].[Cl-]", "Cl[Ca]Cl"], ["MgBr2", "[Mg+2].[Br-].[Br-]", "Br[Mg]Br"], ["NaCl", "[Na+].[Cl-]", "[Na]Cl"]]) {
      expect(label(text), text).toBe(key(ions));
      expect(key(bonds), text).not.toBe(key(ions));
    }
  });
});
