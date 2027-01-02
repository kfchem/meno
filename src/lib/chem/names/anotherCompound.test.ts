import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const is = (smiles: string) => identity(smilesInput(smiles) as never).text;
const readings = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const first = (name: string, smiles: string) => expect(readings(name)[0]).toBe(is(smiles));

describe("groups on a parent of one atom, which needs no places (P-14.3.4.2, P-16.5.1.1)", () => {
  it.each([
    ["dimethylphenylmethanol", "CC(C)(O)c1ccccc1"],
    ["diethylphenylmethanol", "CCC(O)(CC)c1ccccc1"],
    ["dimethylphenylmethanamine", "CC(C)(N)c1ccccc1"],
    ["dimethylphenylsilane", "C[SiH](C)c1ccccc1"],
    ["methylphenylsilane", "C[SiH2]c1ccccc1"],
    ["dichlorophenylsilane", "Cl[SiH](Cl)c1ccccc1"],
    ["dimethylphenylsilanol", "C[Si](C)(O)c1ccccc1"],
    ["dimethylphenylstannane", "C[SnH](C)c1ccccc1"],
  ])("%s", (name, smiles) => first(name, smiles));
  it("the other way about is still offered", () => expect(readings("dimethylphenylmethanol")).toContain(is("OCc1cccc(C)c1C")));
  it.each([
    ["methylphenylmethanol", "OCc1ccccc1C"],
    ["dichlorophenylmethanol", "OCc1cccc(Cl)c1Cl"],
    ["trimethylphenylmethanol", "OCc1ccc(C)c(C)c1C"],
    ["(2,6-dimethylphenyl)methanol", "OCc1c(C)cccc1C"],
    ["2,6-dimethylphenylmethanol", "OCc1c(C)cccc1C"],
    ["(4-methylphenyl)silane", "[SiH3]c1ccc(C)cc1"],
  ])("as before: %s", (name, smiles) => first(name, smiles));
});

describe("E and Z without places", () => {
  it("are each on a double bond of its own (P-91.2.1.1): no reading has fewer of them than the name says", () => {
    expect(readings("(E,E)-hexadienoic acid")).toEqual([is("OC(=O)/C=C/C=C/C")]);
    expect(readings("(Z,Z)-hexadienoic acid")).toEqual([is("OC(=O)/C=C\\C=C/C")]);
  });
  it("one of them leaves the other bond open", () => expect(readings("(E)-hexadienoic acid")).toContain(is("OC(=O)/C=C/CC=C")));
});

describe("an acyl group without a place, before an acid with a hydroxy group that has one", () => {
  it.each([
    ["3-hydroxybutanoyl-3-hydroxybutanoate", "CC(O)CC(=O)OC(C)CC(=O)[O-]"],
    ["3-hydroxyoctanoyl-3-hydroxyoctanoic acid", "CCCCCC(O)CC(=O)OC(CCCCC)CC(=O)O"],
    ["acetyl-3-hydroxybutanoic acid", "CC(=O)OC(C)CC(=O)O"],
    ["3-hydroxyhexanoyl-3-hydroxyhexanoate(1-)", "CCCC(O)CC(=O)OC(CCC)CC(=O)[O-]"],
  ])("%s is the ester", (name, smiles) => first(name, smiles));
  it("with a place it stays there", () => first("2-acetyl-3-hydroxybutanoic acid", "CC(O)C(C(C)=O)C(=O)O"));
});

describe("an acyl group on a nucleoside's phosphate, with the charge said", () => {
  it.each(["acetyl-adenosine monophosphate(1-)", "butanoyl-adenosine monophosphate(1-)"])("%s", (name) =>
    first(name, `C${name.startsWith("but") ? "CC" : ""}C(=O)OP(=O)([O-])OC[C@H]1O[C@H]([C@H](O)[C@@H]1O)n1cnc2c(N)ncnc12`));
});

describe("an ester of an acid that is half an ester itself", () => {
  it("is one compound with a base's hydroxy group too (P-65.6.3.3.1)", () => {
    const r = readName("quinidine methyl carbonate");
    expect("readings" in r && r.readings.map((x) => x.smiles.includes("."))).toEqual([false]);
    expect("readings" in r && r.readings[0].input.atoms.length).toBe(28);
  });
  it("as before: quinine acetate is the salt", () => {
    const r = readName("quinine acetate");
    expect("readings" in r && r.readings[0].smiles.includes(".")).toBe(true);
  });
});

describe("an alkyl group, thio and phenyl", () => {
  // (thiophene's group would have the place it is held by, P-29.3.4; the sulfide on phenyl says all there is to say)
  it.each([
    ["1-(4-methylthiophenyl)ethanone", "CC(=O)c1ccc(SC)cc1"],
    ["2-(4-isopropylthiophenyl)ethanol", "OCCc1ccc(SC(C)C)cc1"],
    ["1-(4-ethylthiophenyl)-2-butylaminopropanol", "CCCCNC(C)C(O)c1ccc(SCC)cc1"],
  ])("%s has it in brackets too", (name, smiles) => first(name, smiles));
  it("as before with the place", () => first("1-(4-methylthiophen-2-yl)ethanone", "CC(=O)c1cc(C)cs1"));
});

describe("words whose places general use leaves out", () => {
  it.each([
    ["tetrabromofluorescein", "2',4',5',7'-tetrabromofluorescein"],
    ["tetraiodofluorescein", "2',4',5',7'-tetraiodofluorescein"],
    ["dibromofluorescein", "4',5'-dibromofluorescein"],
    ["dichlorofluorescein", "2',7'-dichlorofluorescein"],
    ["trifluoroalanine", "3,3,3-trifluoroalanine"],
    ["trifluoro-L-leucine", "5,5,5-trifluoro-L-leucine"],
    ["trifluoro-D-methionine", "S-(trifluoromethyl)-D-homocysteine"],
    ["methylhippuric acid", "2-methylhippuric acid"],
    ["allylthio-urea", "allylthiourea"],
    ["fructosyl-L-lysine", "N6-[(3S,4R,5R)-3,4,5,6-tetrahydroxy-2-oxohexyl]-L-lysine"],
    ["N6-(D-ribulosyl)-L-lysine", "N6-[(3R,4R)-3,4,5-trihydroxy-2-oxopentyl]-L-lysine"],
    ["N6-(3-O-phospho-D-ribulosyl)-L-lysine", "N6-[(3R,4R)-4,5-dihydroxy-3-(phosphonooxy)-2-oxopentyl]-L-lysine"],
  ])("%s is %s", (name, whole) => {
    expect("readings" in readName(whole)).toBe(true);
    expect(readings(name)[0]).toBe(readings(whole)[0]);
  });
  it.each([
    ["2-tetrazolylacetic acid", "OC(=O)Cn1ncnn1"],
    ["1-tetrazolylacetic acid", "OC(=O)Cn1cnnn1"],
    ["5-tetrazolylacetic acid", "OC(=O)Cc1nnn[nH]1"],
    ["geranyllinalool", "C=CC(C)(O)CC/C=C(\\C)CC/C=C(\\C)CCC=C(C)C"],
    ["(E,E)-geranyllinalool", "C=CC(C)(O)CC/C=C(\\C)CC/C=C(\\C)CCC=C(C)C"],
    ["diselenium", "[Se]=[Se]"],
    ["ditellurium", "[Te]=[Te]"],
  ])("%s", (name, smiles) => first(name, smiles));
});
