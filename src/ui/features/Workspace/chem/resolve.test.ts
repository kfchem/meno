import { describe, expect, it } from "vitest";
import { compoundBeforeSmiles, isLetterLine, isPeptideLine, isWrittenMolecule, resolve, ringReading, wholeByName, sameFormula, type Reading, type Where } from "./resolve";
import { abbreviationOf } from "../../../../lib/chem/abbreviations";

/** A reading as the table says it: how it reads, and as what - its label (or element) and formula. */
function said(r: Reading): string {
  return r.as === "element" ? `element ${r.formula}` : `${r.as} ${r.label} ${r.formula}`;
}

/** Each string where it is typed, and what it reads as there, the place's own reading first; [] where it reads as nothing. */
const TABLE: [string, Where, string[]][] = [
  // an R group or a substituent
  ["Me", "group", ["label Me CH3"]],
  ["otbs", "group", ["label OTBS C6H15OSi"]],
  ["Cl", "group", ["element Cl"]],
  ["13C", "group", ["element 13C"]],
  ["*C(=O)N(C)C", "group", ["smiles *C(=O)N(C)C C3H6NO"]],
  // (an element's symbol that is a group's name too is the group, as on the canvas)
  ["Ac", "group", ["label Ac C2H3O"]],
  ["Ts", "group", ["label Ts C7H7O2S"]],
  // (no "*": never a SMILES)
  ["CO", "group", []],
  ["DMF", "group", []],
  ["Qqx", "group", []],
  // a whole molecule, from Quick Add
  ["CC(=O)O", "molecule", ["smiles CC(=O)O C2H4O2"]],
  ["c1ccccc1", "molecule", ["smiles c1ccccc1 C6H6"]],
  ["c1ccncc1", "molecule", ["smiles c1ccncc1 C5H5N"]],
  // (a compound chemists write so, then what the letters are as a SMILES: carbon monoxide, and methanol)
  ["CO", "molecule", ["label CO CO", "smiles CO CH4O"]],
  ["NO", "molecule", ["label NO NO", "smiles NO H3NO"]],
  // (and after it the peptide its one-letter symbols write)
  ["DMF", "molecule", ["label DMF C3H7NO", "peptide H-Asp-Met-Phe-OH C18H25N3O6S"]],
  ["dmf", "molecule", ["label DMF C3H7NO"]],
  ["Et3N", "molecule", ["label Et3N C6H15N"]],
  ["PdCl2", "molecule", ["label PdCl2 Cl2Pd"]],
  ["THF", "molecule", ["label THF C4H8O", "peptide H-Thr-His-Phe-OH C19H25N5O5"]],
  ["NBS", "molecule", ["label NBS C4H4BrNO2", "smiles NBS BH4NS"]],
  ["PCC", "molecule", ["label PCC C5H6ClCrNO3", "smiles PCC C2H7P"]],
  ["BrCN", "molecule", ["label BrCN CBrN", "smiles BrCN CH4BrN"]],
  ["ICl", "molecule", ["label ICl ClI", "smiles ICl ClI"]],
  // (a formula read by rule alone, which nobody writes so: the SMILES first)
  ["ClOI", "molecule", ["smiles ClOI ClIO", "label ClOI ClIO"]],
  // (an aromatic atom in no ring is no SMILES: BnBr is benzyl bromide)
  ["BnBr", "molecule", ["label BnBr C7H7Br"]],
  // (a group is no molecule; nor is what reads as neither)
  ["Me", "molecule", []],
  ["Qqx", "molecule", []],
  ["c1cccc1", "molecule", []],
  // (pyrrole without its [nH]: the n would carry an H nobody wrote - no SMILES reading; the plugin says why)
  ["c1ccnc1", "molecule", []],
  ["c1cc[nH]c1", "molecule", ["smiles c1cc[nH]c1 C4H5N"]],
  ["*CC", "molecule", []],
];

describe("a typed string read where it is typed", () => {
  it.each(TABLE)("%s as a %s", (typed, where, readings) => {
    expect(resolve(typed, where).readings.map(said)).toEqual(readings);
  });

  it("where it reads as nothing an R group can be, why - said as what it is", () => {
    expect(resolve("Qqx", "group").problem).toBe('"Qqx" is not a group, an element or a SMILES with "*"');
    expect(resolve("DMF", "group").problem).toBe("DMF is a whole molecule, not a group: it is attached by none of its atoms");
    expect(resolve("*=C", "group").problem).toBe('The "*" is bonded by one single bond to the atom the group is attached by.');
    // (a place in the SMILES counted in the text as the person typed it, not as it is trimmed)
    expect(resolve("  *CC=", "group").problem).toBe("The SMILES cannot be read: the = at character 6 joins no atom");
  });

  it("a molecule the dictionary has is named; a formula read by rule and a complex's formula only by their label", () => {
    const [dmf] = resolve("DMF", "molecule").readings;
    expect(dmf).toMatchObject({ as: "label", name: "N,N-dimethylformamide" });
    for (const typed of ["Et3N", "PdCl2", "CuI"]) expect(resolve(typed, "molecule").readings[0]).not.toHaveProperty("name");
  });

  it("typed as written or in small letters, as a label is on the canvas - a formula in capitals is not the dictionary's", () => {
    const labels = (typed: string) => resolve(typed, "molecule").readings.map((r) => (r.as === "element" ? r.el : r.label));
    expect([labels("dmf"), labels("Thf"), labels("et3n"), labels("pdcl2")]).toEqual([["DMF"], ["THF"], ["Et3N"], ["PdCl2"]]);
    // (its elements' case is what a formula says: ET3N and PDCL2 are left to the plugin that reads SMILES; NAH is
    //  no sodium hydride, but a peptide in one-letter symbols)
    expect([labels("ET3N"), labels("PDCL2"), labels("NAH")]).toEqual([[], [], ["H-Asn-Ala-His-OH"]]);
  });

  it("a molecule is attached by none of its atoms, a ligand's donors given up", () => {
    for (const typed of ["DMF", "THF", "c1ccccc1"]) {
      const [r] = resolve(typed, "molecule").readings;
      expect(r.as !== "element" && r.group.attach).toEqual([]);
    }
  });

  it("an empty string reads as nothing, and says no problem", () => {
    expect(resolve("  ", "molecule")).toEqual({ readings: [] });
  });
});

describe("a ring's size, read where it is asked for (Quick Add's field)", () => {
  // (the known answers: IUPAC's names of the cycloalkanes and their groups, CnH2n and CnH2n-1 - undec- for eleven, icos- for twenty)
  it.each([
    [3, "cyclopropane", "C3H6", "cyclopropyl", "C3H5"],
    [8, "cyclooctane", "C8H16", "cyclooctyl", "C8H15"],
    [11, "cycloundecane", "C11H22", "cycloundecyl", "C11H21"],
    [20, "cycloicosane", "C20H40", "cycloicosyl", "C20H39"],
  ])("%i: whole, the cycloalkane by its name and formula; joined to an atom, the cycloalkyl", (n, whole, formula, group, groupFormula) => {
    expect(resolve(String(n), "molecule", "molecule").readings).toEqual([ringReading(String(n), "molecule")]);
    expect(ringReading(String(n), "molecule")).toMatchObject({ typed: String(n), as: "ring", label: String(n), size: n, name: whole, formula });
    expect(ringReading(String(n), "group")).toMatchObject({ as: "ring", label: String(n), size: n, name: group, formula: groupFormula });
  });

  it("is a ring of single-bonded carbons: whole, attached by none of its atoms; as a group, by one", () => {
    const whole = ringReading("6", "molecule")!;
    expect(whole.group.atoms.map((a) => a.el)).toEqual(Array(6).fill("C"));
    expect(whole.group.bonds.map((b) => [b.a1, b.a2, b.order])).toEqual([0, 1, 2, 3, 4, 5].map((i) => [i, (i + 1) % 6, 1]));
    expect(whole.group.attach).toEqual([]);
    expect(ringReading("6", "group")!.group.attach).toEqual([0]);
  });

  it("only a whole number alone from 3 to 20, and only where it is asked for: a label 8 on the canvas is no ring, nor in the dictionary", () => {
    for (const typed of ["2", "21", "8C", "C8", "cyclooctane"]) expect(resolve(typed, "molecule", "molecule").readings.some((r) => r.as === "ring"), typed).toBe(false);
    expect(ringReading("\uff18", "molecule")?.size).toBe(8);
    for (const where of ["molecule", "group"] as const) expect(resolve("8", where).readings.some((r) => r.as === "ring")).toBe(false);
    expect(abbreviationOf("8")).toBeUndefined();
  });
});

describe("two formulas the same", () => {
  it("the same atoms in any order, never a label or a charge", () => {
    expect(sameFormula("PdCl2", "Cl2Pd")).toBe(true);
    expect(sameFormula("CuI", "CuI")).toBe(true);
    expect(sameFormula("PdCl2", "ClPd")).toBe(false);
    expect(sameFormula("CH3Cl", "CH4Cl")).toBe(false);
    expect(sameFormula("Et3N", "C6H15N")).toBe(false);
    expect(sameFormula("NH4+", "H4N+")).toBe(false);
  });
});

describe("a word read as a molecule written otherwise than a SMILES", () => {
  it("is asked once for a name, a peptide's line and its letters, as each asked apart", () => {
    const words = { toluene: true, THF: true, K2CO3: true, "Boc-Ala-OMe": true, RGD: true, KLVFF: true, CCQ: false, "CC(=O)Nc1ccc(O)cc": false, C1CCCCC: false, overnight: false };
    for (const [word, is] of Object.entries(words)) {
      expect(isWrittenMolecule(word), word).toBe(is);
      expect(!!wholeByName(word) || isPeptideLine(word) || isLetterLine(word), word).toBe(is);
    }
  });

  it("is none with a line's end in it, and asks nothing of what is on each line", () => {
    for (const text of ["CC\nO", "toluene\nTHF", "a\r\nb", "-Phe-\n-Ala-", "\n"]) {
      expect(wholeByName(text), JSON.stringify(text)).toBeNull();
      expect([compoundBeforeSmiles(text), isPeptideLine(text), isWrittenMolecule(text)], JSON.stringify(text)).toEqual([false, false, false]);
    }
    expect(wholeByName("toluene\n")).toMatchObject({ named: true });
  });
});
