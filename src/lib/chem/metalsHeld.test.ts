import { describe, expect, it } from "vitest";
import { placedAbbreviation } from "./abbreviationPlace";
import { abbreviationOf, abbreviationStructure } from "./abbreviations";
import { NOMINAL_BOND_LENGTH as L } from "./acs";
import { sameStructure, structureFormula, type GroupStructure } from "./ligands";
import { smilesStructure } from "./reagents";
import { measured } from "../../testing/timeouts";

/** The atoms of a structure, each by the number of the piece it is in. */
function pieces(s: GroupStructure): number[] {
  const at = s.atoms.map((_, i) => i);
  const root = (i: number): number => (at[i] === i ? i : root(at[i]));
  for (const b of s.bonds) for (const e of [b.a1, ...(b.endpoints ?? [])]) at[root(e)] = root(b.a2);
  return at.map((_, i) => root(i));
}

const of = (label: string): GroupStructure => {
  const s = abbreviationStructure(label);
  if (!s) throw new Error(`${label} is not read`);
  return s;
};
const METALS = new Set(["Mo", "Rh", "Cu", "Cr", "Al", "Fe", "Ga", "Au", "Mn", "Re", "Ir"]);
const metalsOf = (s: GroupStructure) => s.atoms.flatMap((a, i) => (METALS.has(a.el) ? [i] : []));
/** What is round atom `i`, by element, each with its bond: = double, # triple, $ quadruple, > a pair lent. */
const round = (s: GroupStructure, i: number) =>
  s.bonds
    .flatMap((b) => {
      if (b.a1 !== i && b.a2 !== i) return [];
      const sign = b.quadruple ? "$" : b.coordination ? ">" : ["", "", "=", "#"][b.order];
      return [`${sign}${s.atoms[b.a1 === i ? b.a2 : b.a1].el}`];
    })
    .sort()
    .join(" ");
const charges = (s: GroupStructure) => s.atoms.filter((a) => a.charge).length;

describe("a formula of one compound of two metals", () => {
  // (by hand: each metal four O of four acetates, one bond to each - two of its own, two lent - the other metal, and what is at its end)
  const lanterns: [string, string, string][] = [
    ["Mo2(OAc)4", "C8H12Mo2O8", "$Mo >O >O O O"],
    ["Cr2(OAc)4", "C8H12Cr2O8", "$Cr >O >O O O"],
    ["Cr2(OAc)4(H2O)2", "C8H16Cr2O10", "$Cr >O >O >O O O"],
    ["Rh2(OAc)4", "C8H12O8Rh2", ">O >O O O Rh"],
    ["[Rh2(OAc)4]", "C8H12O8Rh2", ">O >O O O Rh"],
    ["[Rh(OAc)2]2", "C8H12O8Rh2", ">O >O O O Rh"],
    ["Rh2(OPiv)4", "C20H36O8Rh2", ">O >O O O Rh"],
    ["Rh2(OAc)4(MeCN)2", "C12H18N2O8Rh2", ">N >O >O O O Rh"],
    // (no bond between two copper(II))
    ["Cu2(OAc)4", "C8H12Cu2O8", ">O >O O O"],
    ["Cu2(OAc)4(H2O)2", "C8H16Cu2O10", ">O >O >O O O"],
    ["[Cu(OAc)2(H2O)]2", "C8H16Cu2O10", ">O >O >O O O"],
  ];
  it.each(lanterns)("is held by four carboxylates, each on both metals: %s", (label, formula, about) => {
    const s = of(label);
    expect(structureFormula(s)).toBe(formula);
    expect(new Set(pieces(s)).size).toBe(1);
    expect(s.untold).toBeUndefined();
    const metals = metalsOf(s);
    expect(metals.map((m) => round(s, m))).toEqual([about, about]);
    expect(charges(s)).toBe(0);
    // each carboxylate: its two O on two metals, its C between them
    const carbons = s.atoms.flatMap((a, i) => (a.el === "C" && round(s, i) === "=O C O" ? [i] : []));
    expect(carbons).toHaveLength(4);
    for (const c of carbons) {
      const oxygens = s.bonds.flatMap((b) => (b.a1 === c ? [b.a2] : b.a2 === c ? [b.a1] : [])).filter((i) => s.atoms[i].el === "O");
      const on = oxygens.flatMap((o) => s.bonds.flatMap((b) => (b.a1 === o ? [b.a2] : b.a2 === o ? [b.a1] : []))).filter((i) => metals.includes(i));
      expect([...on].sort((p, q) => p - q)).toEqual(metals);
    }
  });

  it("is the compound its SMILES with the bridges written out has", () => {
    const held = (m: string, bond: string, end = "") => `[${m}]${bond}123(OC(C)=O->4)(OC(C)=O->5)${end}.[${m}]${bond}145(OC(C)=O->2)(OC(C)=O->3)${end}`;
    for (const [label, smiles] of [["Mo2(OAc)4", held("Mo", "$")], ["Rh2(OAc)4", held("Rh", "")], ["Cr2(OAc)4(H2O)2", held("Cr", "$", "<-O")]]) {
      const written = smilesStructure(smiles);
      expect(structureFormula(written), label).toBe(structureFormula(of(label)));
      expect(metalsOf(written).map((m) => round(written, m)), label).toEqual(metalsOf(of(label)).map((m) => round(of(label), m)));
      expect(sameStructure({ ...written, attach: [] }, of(label)), label).toBe(true);
    }
  });

  it("is held by two of its halides, Al2Cl6 and its like, or by a bond, Mn2(CO)10", () => {
    for (const [label, about, bridge] of [["Al2Cl6", ">Cl Cl Cl Cl", ">Al Al"], ["Al2Br6", ">Br Br Br Br", ">Al Al"], ["Fe2Cl6", ">Cl Cl Cl Cl", ">Fe Fe"], ["Au2Cl6", ">Cl Cl Cl Cl", ">Au Au"]] as const) {
      const s = of(label);
      expect(metalsOf(s).map((m) => round(s, m)), label).toEqual([about, about]);
      expect(s.atoms.filter((a, i) => !METALS.has(a.el) && round(s, i) === bridge), label).toHaveLength(2);
      expect(s.untold, label).toBeUndefined();
    }
    for (const label of ["Mn2(CO)10", "Re2(CO)10"]) {
      const s = of(label);
      const el = label.slice(0, 2);
      expect(metalsOf(s).map((m) => round(s, m)), label).toEqual(Array(2).fill([">C", ">C", ">C", ">C", ">C", el].join(" ")));
      expect(s.untold, label).toBeUndefined();
    }
  });

  it("is held by two carboxylates, each on both metals by one O each, where a part of one metal and one of them is made twice", () => {
    // (by hand: each metal the O of one, the C=O of the other lent, and its own ligand: two C=C by their stars, a C and an N, an allyl)
    for (const [label, formula, about] of [["[Rh(cod)(OAc)]2", "C20H30O4Rh2", ">* >* >O O"], ["[Pd(OAc)(ppy)]2", "C26H22N2O4Pd2", ">N >O C O"], ["[Pd(OPiv)(allyl)]2", "C16H28O4Pd2", ">* >O O"]] as const) {
      const s = of(label);
      const metals = s.atoms.flatMap((a, i) => (a.el === "Rh" || a.el === "Pd" ? [i] : []));
      expect(structureFormula(s), label).toBe(formula);
      expect(metals.map((m) => round(s, m)), label).toEqual([about, about]);
      const carbons = s.atoms.flatMap((a, i) => (a.el === "C" && round(s, i) === "=O C O" ? [i] : []));
      expect(carbons, label).toHaveLength(2);
      for (const c of carbons) {
        const oxygens = s.bonds.flatMap((b) => (b.a1 === c ? [b.a2] : b.a2 === c ? [b.a1] : [])).filter((i) => s.atoms[i].el === "O");
        expect(oxygens.map((o) => s.bonds.flatMap((b) => (b.a1 === o ? [b.a2] : b.a2 === o ? [b.a1] : [])).filter((i) => metals.includes(i)).length), label).toEqual([1, 1]);
      }
      expect(charges(s), label).toBe(0);
      expect(s.untold, label).toBeUndefined();
    }
    // (an alkoxide has one O for both; one metal is no dimer)
    expect(of("[Rh(cod)OMe]2").atoms.filter((a, i) => a.el === "O" && round(of("[Rh(cod)OMe]2"), i) === ">Rh C Rh")).toHaveLength(2);
    expect(of("[Ru(p-cymene)(OAc)Cl]").atoms.filter((a) => a.el === "Ru")).toHaveLength(1);
  });

  it("is bridged as before by the halide of a part made twice", () => {
    for (const label of ["[Rh(cod)Cl]2", "[Ir(cod)Cl]2", "[Cp*RhCl2]2"]) {
      expect(new Set(pieces(of(label))).size, label).toBe(1);
      expect(of(label).untold, label).toBeUndefined();
    }
  });
});

describe("a formula of one compound that does not say what holds its metals", () => {
  const untold = ["Ru2(OAc)4Cl", "Pd3(OAc)6", "[Pd(OAc)2]3", "Al2Me6", "Pd2(dba)3", "Pd2(dba)3\u00b7CHCl3", "Co2(CO)8", "Fe2(CO)9", "Fe3(CO)12", "Zn2(OAc)4", "W2(OtBu)6", "[CpFe(CO)2]2", "Al2Cl7", "K2[Re2Cl8]"];
  it.each(untold)("is counted, and never drawn out as several: %s", (label) => {
    expect(of(label).untold).toBe(true);
    expect(abbreviationOf(label)).toBeDefined();
    expect(placedAbbreviation(label, null, L)).toBeNull();
  });

  it("keeps the formula it is counted by", () => {
    // (by hand, from each formula as it is written)
    for (const [label, formula] of [["Fe3(CO)12", "C12Fe3O12"], ["Pd3(OAc)6", "C12H18O12Pd3"], ["Al2Me6", "C6H18Al2"], ["Ru2(OAc)4Cl", "C8H12ClO8Ru2"], ["Pd2(dba)3", "C51H42O3Pd2"]])
      expect(structureFormula(of(label)), label).toBe(formula);
  });

  it("is not one of parts written apart: a complex's counter-ions, an adduct's, two mercury bonded", () => {
    for (const label of ["[Ru(bpy)3]Cl2", "Rh2(OAc)4\u00b72H2O", "Hg2(OAc)2", "Pd(OAc)2", "[Rh(cod)2]BF4", "Fe2(SO4)3", "Fe2Cl6(\u03bc-O)"]) {
      expect(of(label).untold, label).toBeUndefined();
      expect(placedAbbreviation(label, null, L), label).not.toBeNull();
    }
    // (two of a compound are no formula: its count is not read)
    expect(abbreviationStructure("2 Mo(OAc)2")).toBeNull();
  }, measured(1_100));

  it("is no lantern with a halide at an end, three carboxylates, or a carbonate", () => {
    for (const label of ["Rh2(OAc)4Cl2", "Rh2(OAc)3Cl", "Rh2(OBoc)4", "Rh2(OAc)4(dppe)"]) expect(abbreviationStructure(label)?.untold ?? true, label).toBe(true);
  });
});
