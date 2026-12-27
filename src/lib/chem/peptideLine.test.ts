/**
 * Lines of residues against answers worked out by hand: a formula from the residues' own (the free amino acid less H2O each, and what
 * its ends add), and R or S at every centre by its substituents - an L amino acid's alpha carbon S, but cysteine's R, its CH2S coming
 * before its C=O; threonine's beta carbon R and isoleucine's S; a D residue's turned over.
 */
import { describe, expect, it } from "vitest";
import { cipOf } from "./cip/testdata/cipFrom";
import { structureFormula } from "./ligands";
import { peptideOfLetters, peptideRead } from "./peptideLine";
import { readSmiles } from "./smiles";
import { kekuleOrders } from "./kekulize";

const read = (line: string) => {
  const r = peptideRead(line);
  if (!r || "problem" in r) throw new Error(`${line}: ${r ? r.problem : "no line"}`);
  return r;
};
const formula = (smiles: string) => {
  const s = readSmiles(smiles);
  const orders = kekuleOrders(s.atoms, s.bonds);
  return structureFormula({ atoms: s.atoms, bonds: s.bonds.map((b, i) => ({ a1: b.a1, a2: b.a2, order: orders[i] })), attach: [] });
};
/** How many centres are R and how many S. */
const hands = (smiles: string) => {
  const all = cipOf(smiles).map((c) => c.split(":")[1]);
  return `${all.filter((c) => c === "R").length}R ${all.filter((c) => c === "S").length}S`;
};
const problem = (line: string) => {
  const r = peptideRead(line);
  return r && "problem" in r ? r.problem : r;
};

const B_CHAIN = "FVNQHLCGSHLVEALYLVCGERGFFYTPKT";

/** Typed, as it is written with its ends, its formula, its centres. */
const KNOWN: [string, string, string, string][] = [
  ["Ala-Gly", "H-Ala-Gly-OH", "C5H10N2O3", "0R 1S"],
  ["H-Ala-Gly-OH", "H-Ala-Gly-OH", "C5H10N2O3", "0R 1S"],
  ["Gly-Ala", "H-Gly-Ala-OH", "C5H10N2O3", "0R 1S"],
  ["Boc-Ala-OH", "Boc-Ala-OH", "C8H15NO4", "0R 1S"],
  ["Fmoc-Gly-OH", "Fmoc-Gly-OH", "C17H15NO4", "0R 0S"],
  ["Ac-Ala-NH2", "Ac-Ala-NH2", "C5H10N2O2", "0R 1S"],
  ["Z-Gly-OH", "Z-Gly-OH", "C10H11NO4", "0R 0S"],
  ["H-Gly-OMe", "H-Gly-OMe", "C3H7NO2", "0R 0S"],
  ["cyclo(Ala-Gly)", "cyclo(Ala-Gly)", "C5H8N2O2", "0R 1S"],
  // oxytocin's line, its two SH free: C43H66N12O12S2 and the two H its S-S takes
  ["H-Cys-Tyr-Ile-Gln-Asn-Cys-Pro-Leu-Gly-NH2", "H-Cys-Tyr-Ile-Gln-Asn-Cys-Pro-Leu-Gly-NH2", "C43H68N12O12S2", "2R 7S"],
  // glutathione, its Glu by the side chain
  ["H-Glu(Cys-Gly-OH)-OH", "H-Glu(Cys-Gly-OH)-OH", "C10H17N3O6S", "1R 1S"],
  // angiotensin II
  ["Asp-Arg-Val-Tyr-Ile-His-Pro-Phe", "H-Asp-Arg-Val-Tyr-Ile-His-Pro-Phe-OH", "C50H71N13O12", "0R 9S"],
  ["H-Aib-MeAla-OH", "H-Aib-MeAla-OH", "C8H16N2O3", "0R 1S"],
  // Met- and Leu-enkephalin, and an analogue with two D residues
  ["H-Tyr-Gly-Gly-Phe-Met-OH", "H-Tyr-Gly-Gly-Phe-Met-OH", "C27H35N5O7S", "0R 3S"],
  ["H-Tyr-Gly-Gly-Phe-Leu-OH", "H-Tyr-Gly-Gly-Phe-Leu-OH", "C28H37N5O7", "0R 3S"],
  ["H-Tyr-D-Ala-Gly-Phe-D-Leu-OH", "H-Tyr-D-Ala-Gly-Phe-D-Leu-OH", "C29H39N5O7", "2R 2S"],
  // thyroliberin, bradykinin, aspartame
  ["pGlu-His-Pro-NH2", "H-pGlu-His-Pro-NH2", "C16H22N6O4", "0R 3S"],
  ["Arg-Pro-Pro-Gly-Phe-Ser-Pro-Phe-Arg", "H-Arg-Pro-Pro-Gly-Phe-Ser-Pro-Phe-Arg-OH", "C50H73N15O11", "0R 8S"],
  ["H-Asp-Phe-OMe", "H-Asp-Phe-OMe", "C14H18N2O5", "0R 2S"],
  // groups on side chains, in place of an H and of an acid's OH; and a line there, by its C=O
  ["Boc-Lys(Fmoc)-OH", "Boc-Lys(Fmoc)-OH", "C26H32N2O6", "0R 1S"],
  ["Fmoc-Arg(Pbf)-OH", "Fmoc-Arg(Pbf)-OH", "C34H40N4O7S", "0R 1S"],
  ["Fmoc-Asp(OtBu)-OH", "Fmoc-Asp(OtBu)-OH", "C23H25NO6", "0R 1S"],
  ["H-Thr(tBu)-OtBu", "H-Thr(tBu)-OtBu", "C12H25NO3", "1R 1S"],
  ["Ac-Cys-NH2", "Ac-Cys-NH2", "C5H10N2O2S", "1R 0S"],
  ["H-Lys(H-Gly)-OH", "H-Lys(H-Gly)-OH", "C8H17N3O3", "0R 1S"],
  // a ring of five with one D residue, written with the hyphens of its ring's bond
  ["cyclo(-Arg-Gly-Asp-D-Phe-Val-)", "cyclo(Arg-Gly-Asp-D-Phe-Val)", "C26H38N8O7", "1R 3S"],
];

describe("a line of residues", () => {
  it.each(KNOWN)("%s is %s, %s, its centres %s", (typed, line, is, centres) => {
    const r = read(typed);
    expect([r.line, formula(r.smiles), hands(r.smiles)]).toEqual([line, is, centres]);
  });
  it("runs from its N end to its C end: the order is the compound's", () => {
    // (alanine's carbon beside the NH2 in one and beside the acid in the other)
    expect(read("Ala-Gly").smiles).toBe("N[C@@H](C)C(=O)NCC(=O)O");
    expect(read("Gly-Ala").smiles).toBe("NCC(=O)N[C@@H](C)C(=O)O");
    expect(cipOf(read("D-Ala-Gly").smiles)[0]).toMatch(/:R$/);
  });
  it("joins the N of each residue's own: glutathione's Cys to the side chain of Glu, not to its alpha acid", () => {
    expect(read("H-Glu(Cys-Gly-OH)-OH").smiles).toBe("N[C@@H](CCC(=O)N[C@@H](CS)C(=O)NCC(=O)O)C(=O)O");
    expect(formula(read("H-Glu-Cys-Gly-OH").smiles)).toBe("C10H17N3O6S");
    expect(read("H-Glu-Cys-Gly-OH").smiles).not.toBe(read("H-Glu(Cys-Gly-OH)-OH").smiles);
  });
  it("counts the residues of a side chain's line too", () => {
    expect([read("Ala-Gly").residues, read("H-Glu(Cys-Gly-OH)-OH").residues, read("Boc-Lys(Fmoc)-OH").residues]).toEqual([2, 3, 1]);
  });
  it("is read in small letters, and while its last hyphen waits for what follows", () => {
    expect(read("h-ala-gly-oh").line).toBe("H-Ala-Gly-OH");
    expect(read("Ala-Gly-").line).toBe("H-Ala-Gly-OH");
    expect(read("1-Nal-D-2-Nal").line).toBe("H-1-Nal-D-2-Nal-OH");
  });
  it("is refused whole where a symbol of it is not known, and that symbol said", () => {
    const unknown = (x: string) => `${x} is neither a residue nor a group Meno knows`;
    expect(problem("Ala-Xyz-Gly")).toBe(unknown("Xyz"));
    expect(problem("Qq-Ala-OH")).toBe(unknown("Qq"));
    expect(problem("Ala-Gly-Qq")).toBe(unknown("Qq"));
    expect(problem("Ala-Ser(Qq)-Gly")).toBe(unknown("Qq"));
    expect(problem("Ala-Boc-Gly")).toBe(unknown("Boc"));
  });
  it("is refused where it says no one compound", () => {
    expect([problem("D-Gly"), problem("Ala-D-Aib-Gly")]).toEqual(["Gly takes no D- or L-", "Aib takes no D- or L-"]);
    expect([problem("Asx"), problem("Ala-Glx")]).toEqual(["Asx may be Asp or Asn: write the one meant", "Glx may be Glu or Gln: write the one meant"]);
    expect(problem("Gly-Xaa-Gly")).toBe("Xaa is any residue: it has no formula");
  });
  it("is refused where a group cannot stand where it is written", () => {
    expect([problem("NH2-Ala-OH"), problem("Ala-Ph"), problem("Asp(tBu)"), problem("Ser(OMe)")]).toEqual(["NH2 is no group at the N end", "Ph is no group at the C end", "tBu is no group on Asp", "OMe is no group on Ser"]);
    expect([problem("Ala(Boc)-Gly"), problem("Ala-MePro")]).toEqual(["Ala has no place for a group in brackets", "MePro has no H on its N to be bonded by"]);
    expect([problem("cyclo(H-Ala-Gly-OH)"), problem("cyclo(Ala)")]).toEqual(["H is no residue, and a ring has no ends", "A ring takes two residues or more"]);
  });
  it("is none for a residue alone, another word with a hyphen, a SMILES, or a chain of nucleosides", () => {
    for (const text of ["Ala", "ala", "D-Ala", "MeAla", "Ala-", "-Ala", "-Phe-OMe", "pro-drug", "tert-butyl", "C-C-C", "dA-dT", "Ala-(Gly", "Ala--Gly", ""]) expect(peptideRead(text), text).toBeNull();
  });
});

describe("a line copied out of a page, and one with its acid", () => {
  it("is read with the hyphens print has as with those typed: the hyphen, the one no line breaks at, the figure and the en dash, the minus", () => {
    for (const [typed] of KNOWN) for (const dash of ["\u2010", "\u2011", "\u2012", "\u2013", "\u2212"]) expect(peptideRead(typed.replace(/-/g, dash)), typed).toEqual(peptideRead(typed));
    // (no other dash)
    expect(peptideRead("Ala\u2014Gly")).toBeNull();
  });

  // (by hand: the line's formula and the acid's; how many N have an H more, and their anions)
  it.each<[string, string, string, string]>([
    ["H-Phe-OMe.HCl", "H-Phe-OMe\u00b7HCl", "C10H14ClNO2", "1 [Cl-]"],
    ["HCl.H-Phe-OMe", "H-Phe-OMe\u00b7HCl", "C10H14ClNO2", "1 [Cl-]"],
    ["HCl \u00b7 H\u2010Phe\u2010OMe", "H-Phe-OMe\u00b7HCl", "C10H14ClNO2", "1 [Cl-]"],
    ["H-Phe-OMe hbr", "H-Phe-OMe\u00b7HBr", "C10H14BrNO2", "1 [Br-]"],
    ["H-Phe-OMe TFA", "H-Phe-OMe\u00b7TFA", "C12H14F3NO4", "1 [O-]C(=O)C(F)(F)F"],
    ["H-Phe-OMe TFA salt", "H-Phe-OMe\u00b7TFA", "C12H14F3NO4", "1 [O-]C(=O)C(F)(F)F"],
    ["H-Gly-OEt.p-TsOH", "H-Gly-OEt\u00b7TsOH", "C11H17NO5S", "1 CC1=CC=C(C=C1)S(=O)(=O)[O-]"],
    ["H-Pro-NH2.HOAc", "H-Pro-NH2\u00b7AcOH", "C7H14N2O3", "1 CC(=O)[O-]"],
    ["H-Lys-OMe.2HCl", "H-Lys-OMe\u00b72HCl", "C7H18Cl2N2O2", "2 [Cl-].[Cl-]"],
    ["2 HCl.H-His-OMe", "H-His-OMe\u00b72HCl", "C7H13Cl2N3O2", "2 [Cl-].[Cl-]"],
    ["H-Arg-OMe.2HCl", "H-Arg-OMe\u00b72HCl", "C7H18Cl2N4O2", "2 [Cl-].[Cl-]"],
    ["H-Arg(Pbf)-OMe.HCl", "H-Arg(Pbf)-OMe\u00b7HCl", "C20H33ClN4O5S", "1 [Cl-]"],
    ["H-Lys(Boc)-OMe.HCl", "H-Lys(Boc)-OMe\u00b7HCl", "C12H25ClN2O4", "1 [Cl-]"],
    // (which of two N has the H is not said: the acid whole beside it)
    ["H-Lys-OH.HCl", "H-Lys-OH\u00b7HCl", "C6H15ClN2O2", "0 Cl"],
    ["H-Arg-OMe TFA", "H-Arg-OMe\u00b7TFA", "C9H17F3N4O4", "0 OC(=O)C(F)(F)F"],
  ])("%s is %s, %s: %s", (typed, line, sum, acids) => {
    const r = read(typed);
    expect([r.line, formula(r.smiles)]).toEqual([line, sum]);
    const [taken, beside] = acids.split(" ");
    expect((r.smiles.match(/\[NH?\d?\+\]/g) ?? []).length).toBe(Number(taken));
    expect(r.smiles.endsWith(`.${beside}`)).toBe(true);
  });

  it("is refused, and why is said, with more acid than it takes up, or none it can; and an acid it does not know is no part of it", () => {
    expect(problem("Boc-Ala-OH.HCl")).toBe("Boc-Ala-OH has no N that takes up HCl");
    expect(problem("Ac-Trp-NH2.HCl")).toBe("Ac-Trp-NH2 has no N that takes up HCl");
    expect(problem("H-Phe-OMe.2HCl")).toBe("H-Phe-OMe takes up 1 HCl at most");
    expect(problem("H-Phe-OMe.H2O")).toBe("OMe.H2O is neither a residue nor a group Meno knows");
    expect(["Ala.HCl", "HCl", "HCl.Et3N", "TFA salt"].map((t) => peptideRead(t))).toEqual([null, null, null, null]);
  });
});

describe("a line in one-letter symbols", () => {
  it("is each letter's residue, from two on", () => {
    const four = peptideOfLetters("GGGG");
    expect(four).toMatchObject({ line: "H-Gly-Gly-Gly-Gly-OH", residues: 4 });
    expect(formula((four as { smiles: string }).smiles)).toBe("C8H14N4O5");
    expect(["G", "gg", "GX", "AGB", "G-G"].map((t) => peptideOfLetters(t))).toEqual([null, null, null, null, null]);
  });
  it("has every letter of the twenty its own residue", () => {
    // (the twenty free amino acids' formulas added, less nineteen H2O)
    const all = peptideOfLetters("ACDEFGHIKLMNPQRSTVWY") as { line: string; smiles: string };
    expect(all.line).toBe("H-Ala-Cys-Asp-Glu-Phe-Gly-His-Ile-Lys-Leu-Met-Asn-Pro-Gln-Arg-Ser-Thr-Val-Trp-Tyr-OH");
    expect(formula(all.smiles)).toBe("C107H159N29O30S2");
  });
  it("thirty residues, insulin's B chain with its SH free: C158H234N40O42S2, 29 centres", () => {
    const b = peptideOfLetters(B_CHAIN) as { residues: number; smiles: string };
    expect([b.residues, formula(b.smiles), hands(b.smiles)]).toEqual([30, "C158H234N40O42S2", "4R 25S"]);
  });
});
