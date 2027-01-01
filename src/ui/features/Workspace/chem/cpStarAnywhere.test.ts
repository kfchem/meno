// Cp* as the group it is on an atom that is no metal, wherever it is written, and the metal's on a metal's sign; and three donors on
// palladium(II) or platinum(II), whose compounds are flat squares of four. The structures by hand, from the names.
import { describe, expect, it } from "vitest";
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { structureFormula } from "../../../../lib/chem/ligands";
import type { Model } from "../store/types";
import { smilesToCopy } from "./drawnSmiles";
import { labelsReadOtherwise } from "./labelsSince";
import { resolve } from "./resolve";
import { filesOf } from "./testdata/labelPlaces";

/** `label` on `on`, by a plain bond. */
const bonded = (on: string, label: string) =>
  ({ atoms: [{ id: 1, el: on, x: 0, y: 0, r: 0.9 }, { id: 2, el: label, x: NOMINAL_BOND_LENGTH, y: 0, r: 0.9 }], bonds: [{ id: 3, a: 1, b: 2, order: 1, stereo: "none" }] }) as unknown as Model;
const alone = (label: string) => ({ atoms: [{ id: 1, el: label, x: 0, y: 0, r: 0.9 }], bonds: [] }) as unknown as Model;
/** 1,2,3,4,5-Pentamethylcyclopenta-2,4-dien-1-yl, by its sp3 carbon. */
const PENTAMETHYL = "C1(C)C(C)=C(C)C(C)=C1C";
const inField = (text: string) => {
  const [r] = resolve(text, "molecule").readings;
  return r?.as === "label" ? { formula: r.formula, group: r.group } : null;
};

describe("Cp* on what is no metal", () => {
  it.each(["R", "*", "X", "Ar"])("on %s is copied in one piece, bound by the carbon that bears its methyl, as Cp is by its CH", (on) => {
    for (const label of ["Cp*", "C5Me5"]) expect(smilesToCopy(bonded(on, label)).smiles, label).toBe(`*${PENTAMETHYL}`);
    expect(smilesToCopy(bonded(on, "Cp")).smiles).toBe("*C1C=CC=C1");
  });

  it.each(["M", "[M]", "PdL2", "LnPd", "Ln"])("on %s, a metal's sign, it is the metal's by its ring, as on iron, and one piece", (on) => {
    const { smiles, why } = smilesToCopy(bonded(on, "Cp*"));
    expect(why).toBeUndefined();
    expect(smiles).not.toContain(".");
    // (the metal, bound to each of five carbons)
    expect(smiles).toBe(smilesToCopy(bonded("Fe", "Cp*")).smiles.replace("[Fe]", "*"));
  });

  it("in every file is one compound on R: ten carbons and the R", () => {
    for (const [kind, text] of Object.entries(filesOf(bonded("R", "Cp*")))) {
      const atoms = text.split("\n").flatMap((l) => /^M {2}V30 \d+ ([A-Z*][a-z#]*) -?\d/.exec(l)?.[1] ?? /^(?: *-?\d+\.\d{4}){3} (\S+)/.exec(l)?.[1] ?? []);
      expect(atoms.filter((a) => a === "C"), kind).toHaveLength(10);
      expect(atoms, kind).toHaveLength(11);
    }
  });

  // (Cp*, C10H15, and the rest of it)
  it.each([
    ["Cp*SiMe3", "C13H24Si"],
    ["Cp*-SiMe3", "C13H24Si"],
    ["Me3SiCp*", "C13H24Si"],
    ["C5Me5SiMe3", "C13H24Si"],
    ["Cp*H", "C10H16"],
    ["C5Me5H", "C10H16"],
    ["Cp*BCl2", "C10H15BCl2"],
  ])("%s typed whole is %s, one molecule, in the field and as a label", (text, formula) => {
    expect(inField(text)?.formula).toBe(formula);
    expect(structureFormula(abbreviationStructure(text)!)).toBe(formula);
    const { smiles, why } = smilesToCopy(alone(text));
    expect(why).toBeUndefined();
    expect(smiles).not.toContain(".");
  });

  it("with a metal is the metal's, as before, and on tin, where the name does not say how it is held, not read", () => {
    expect(inField("Cp*2ZrCl2")?.formula).toBe("C20H30Cl2Zr");
    expect(inField("Cp*Li")?.group.atoms.filter((a) => a.el === "Li")).toEqual([expect.objectContaining({ charge: 1 })]);
    for (const text of ["Cp*SnMe3", "Cp*2Sn"]) expect(inField(text), text).toBeNull();
  });
});

/** A complex's metal, by what is on it, and its ions apart, each by its element: "Pt+ on N N N Cl, Cl-". */
function said(text: string): string | null {
  const s = inField(text)?.group;
  if (!s) return null;
  const sign = (q = 0) => (!q ? "" : `${Math.abs(q) > 1 ? Math.abs(q) : ""}${q > 0 ? "+" : "-"}`);
  const m = s.atoms.findIndex((a) => a.el === "Pt" || a.el === "Pd");
  const on = s.bonds.flatMap((b) => (b.a1 === m ? [b.a2] : b.a2 === m ? [b.a1] : []));
  const apart = s.atoms.flatMap((a, i) => (/^(?:Cl|Br)$/.test(a.el) && !on.includes(i) ? [`, ${a.el}${sign(a.charge)}`] : []));
  return `${s.atoms[m].el}${sign(s.atoms[m].charge)} on ${on.map((i) => s.atoms[i].el).sort().join(" ")}${apart.join("")}`;
}

describe("three donors on palladium(II) or platinum(II)", () => {
  it.each([
    ["[Pt(NH3)3]Cl2", "Pt+ on Cl N N N, Cl-"],
    ["[Pd(NH3)3]Br2", "Pd+ on Br N N N, Br-"],
    ["[Pd(PPh3)3]Cl2", "Pd+ on Cl P P P, Cl-"],
    // (as it is written out)
    ["[PtCl(NH3)3]Cl", "Pt+ on Cl N N N, Cl-"],
    // (two donors, and four: as before)
    ["[Pd(dppe)]Cl2", "Pd on Cl Cl P P"],
    ["[Pt(NH3)4]Cl2", "Pt2+ on N N N N, Cl-, Cl-"],
  ])("%s is %s", (text, is) => {
    expect(said(text)).toBe(is);
  });

  it("[Pd(terpy)]Cl2, a ligand Meno has no name of, is words, and never a metal of three donors", () => {
    expect(inField("[Pd(terpy)]Cl2")).toBeNull();
    expect(abbreviationStructure("[Pd(terpy)]Cl2")).toBeNull();
  });
});

it("a page of an earlier version with one of these as a label alone is marked once as read otherwise; what is read as before is not", () => {
  const otherwise = (label: string) => labelsReadOtherwise(alone(label))(alone(label).atoms[0]);
  for (const label of ["Cp*SiMe3", "Cp*H", "[Pt(NH3)3]Cl2"]) expect(otherwise(label), label).toBe(true);
  for (const label of ["Cp-SiMe3", "Cp*", "Cp*2ZrCl2", "[Pt(NH3)4]Cl2", "[Pd(dppe)]Cl2", "[Pt(NH3)3Cl]Cl"]) expect(otherwise(label), label).toBe(false);
});
