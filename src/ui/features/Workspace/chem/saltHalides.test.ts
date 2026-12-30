// The halides, oxides and salts of the metals of groups 1 and 2 by their formula: ions, as K2CO3 is; on a bond, and for beryllium, the
// other metals and the organometallics, the metal with its halides on it (docs/CTFILE.md, *A label on its bonds*).
import { describe, expect, it } from "vitest";
import { partFormula } from "./formulasWritten";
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
    // (oxides, hydroxides, and a group twice; a hydrogen difluoride: a fluoride and HF)
    ["MgO", "Mg2+ O2-, 0"], ["CaO", "Ca2+ O2-, 0"], ["BaO", "Ba2+ O2-, 0"], ["CaS", "Ca2+ S2-, 0"], ["Mg(OH)2", "Mg2+ OH1- OH1-, 0"], ["Ca(OH)2", "Ca2+ OH1- OH1-, 0"],
    ["Ba(OH)2\u00b78H2O", "Ba2+ OH1- OH1- OH2 OH2 OH2 OH2 OH2 OH2 OH2 OH2, 0"], ["Mg(OMe)2", "Mg2+ O- C O- C, 2"],
    ["Mg(OTf)2", "Mg2+ O- S O O C F F F O- S O O C F F F, 14"], ["Ca(OTf)2", "Ca2+ O- S O O C F F F O- S O O C F F F, 14"],
    ["KHF2", "K+ F- FH1, 0"], ["NaHF2", "Na+ F- FH1, 0"], ["[HF2]-", "F- FH1, 0"],
  ])("%s of groups 1 and 2 is ions: %s bonds", (text, is) => {
    expect(drawn(text)).toBe(is);
  });

  it.each([
    // (more or fewer halides than the metal's charge)
    ["MgCl", "Mg Cl, 1"], ["CaCl3", "none"],
    // (beryllium's bonds are covalent; tin has two halides as it has four)
    ["BeCl2", "Be Cl Cl, 2"], ["BeF2", "Be F F, 2"], ["BeBr2", "Be Br Br, 2"], ["Cl2Be", "Be Cl Cl, 2"], ["SnCl2", "Sn Cl Cl, 2"], ["SnF2", "Sn F F, 2"],
    ["SnCl2\u00b72H2O", "Sn Cl Cl OH2 OH2, 2"], ["SnCl3", "none"], ["SnMe2", "none"],
    // (an organometallic, a hydride)
    ["MeMgBr", "Mg C Br, 2"], ["PhMgCl", "Mg C C C C C C Cl, 8"], ["n-BuLi", "C C C C Li, 4"], ["MgMe2", "Mg C C, 2"], ["CaH2", "CaH2, 0"], ["Mg(CN)2", "Mg C N C N, 4"],
    // (the other metals)
    ["ZnCl2", "Zn Cl Cl, 2"], ["AlCl3", "Al Cl Cl Cl, 3"], ["FeCl3", "Fe Cl Cl Cl, 3"], ["CuI", "Cu I, 1"], ["SnCl4", "Sn Cl Cl Cl Cl, 4"], ["PdCl2", "Pd Cl Cl, 2"],
  ])("%s has its bonds: %s bonds", (text, is) => {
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

describe("a metal's salt written on a bond", () => {
  /** The metal of `smiles` written `text`, a pair lent to it by the O there is, else on the bonds it has: the formula, bonds and charges. */
  const on = (text: string, smiles: string, lent = false) => {
    const m = drawnFromSmiles(smiles);
    const [o, mg] = [m.atoms.find((a) => a.el === "O"), m.atoms.find((a) => a.el === "Mg")!];
    const bonds = lent ? [...m.bonds, { id: 900, a: o!.id, b: mg.id, order: 1 as const, dative: true }] : m.bonds;
    const out = labelsDrawnOut({ atoms: m.atoms.map((a) => (a === mg ? { ...a, el: text } : a)), bonds });
    return [partFormula(out), out.bonds.length, out.atoms.filter((a) => a.charge).length];
  };

  // (by hand: acetone's 3 bonds, the pair lent, and the salt's own)
  it("has its anions on the metal where an O lends it a pair", () => {
    expect(on("Mg(OTf)2", "CC(C)=O.[Mg]", true)).toEqual(["C5H6F6MgO7S2", 3 + 1 + 16, 0]);
    expect(on("BeCl2", "CC(C)=O.[Mg]", true)).toEqual(["C3H6BeCl2O", 6, 0]);
    expect(on("SnCl2", "CC(C)=O.[Mg]", true)).toEqual(["C3H6Cl2OSn", 6, 0]);
  });

  it("SnCl2 between two carbons is the tin of Bu2SnCl2, and on one is not read, a bond short; nor is PbCl2", () => {
    expect(on("SnCl2", "CC[Mg]CC")).toEqual(["C4H10Cl2Sn", 6, 0]);
    expect(on("SnCl2", "CC[Mg]")).toEqual(["C2H5SnCl2", 2, 0]);
    // (lead's dihalide is its molecule alone, never a lead with two bonds of its own and two more)
    expect(on("PbCl2", "CC[Mg]")).toEqual(["C2H5PbCl2", 2, 0]);
    expect(on("PbCl2", "CC(C)=O.[Mg]", true)).toEqual(["C3H6Cl2OPb", 6, 0]);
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
