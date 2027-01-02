/** Peptides written with groups on their residues, of any length, and with ends of their own: structures made here, names worked out by the rules. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as never;
const byClass = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "names" in w ? w.names.filter((n) => n.kind === "class").map((n) => [n.name, n.preferred]) : w.none;
};
const reads = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

describe("peptides with groups on them (P-103.2.1, P-103.3)", () => {
  it.each([
    // P-103.3.4: a residue of unknown configuration
    ["CC(N)C(=O)NCC(=O)O", "\u03be-alanylglycine"],
    ["CC(=O)NC(CC(C)C)C(=O)N[C@@H](C)C(=O)O", "N-acetyl-\u03be-leucyl-L-alanine"],
    // P-103.2.1: a group on N-5 by a double bond; the same atoms as arginine with the double bond drawn at the chain
    ["CC(=O)N[C@@H](CCCN=C(N)N)C(=O)NCC(=O)O", "N2-acetyl-N5-(diaminomethylidene)-L-ornithylglycine"],
    ["CC(=O)N[C@@H](CCCCN=C(C)C)C(=O)NCC(=O)O", "N2-acetyl-N6-(propan-2-ylidene)-L-lysylglycine"],
    // two methyl groups on C-2 leave no centre
    ["NCC(=O)NC(C)(C)C(=O)N[C@@H](C)C(=O)O", "glycyl-2-methylalanyl-L-alanine"],
    // 3AA-15.2.6
    ["O=C1CC[C@@H](C(=O)NCC(=O)O)N1", "5-oxo-L-prolylglycine"],
    // P-103.1.3.2.1: R and S for the centres other than C-2
    ["NCC(=O)N1C[C@H](O)C[C@H]1C(=O)NCC(=O)O", "glycyl-(4R)-4-hydroxy-L-prolylglycine"],
    // P-103.2.8
    ["NCC(=O)N[C@@H](C(C)C)CO", "glycyl-L-valinol"],
    ["NCC(=O)N[C@@H](C(C)C)C=O", "glycyl-L-valinal"],
    ["CC(=O)N[C@@H](CCC(N)=O)C(=O)N[C@@H](CC(C)C)CO", "N2-acetyl-L-glutaminyl-L-leucinol"],
    ["NCC(=O)N[C@@H](C)C(=O)NCCO", "glycyl-N1-(2-hydroxyethyl)-L-alaninamide"],
    // N1 would be the indole's nitrogen
    ["NCC(=O)N[C@@H](Cc1c[nH]c2ccccc12)C(=O)NC", "glycyl-3-(1H-indol-3-yl)-N1-methyl-L-alaninamide"],
    // rings that are not the ones of phenylalanine
    ["NCC(=O)N[C@@H](CC1CCCCC1)C(=O)NCC(=O)O", "glycyl-3-cyclohexyl-L-alanylglycine"],
    ["NCC(=O)N[C@@H](Cc1ccc2ccccc2c1)C(=O)NCC(=O)O", "glycyl-3-(naphthalen-2-yl)-L-alanylglycine"],
    // groups on nitrogen, oxygen and sulfur, and an amine at the end
    ["CN[C@@H](C(C)C)C(=O)N(C)[C@@H](C(C)C)C(=O)NCCCCN", "N-methyl-L-valyl-N1-(4-aminobutyl)-N2-methyl-L-valinamide"],
    ["CC(=O)NCSC[C@H](NC(=O)CN)C(=O)NCC(=O)O", "glycyl-S-(acetamidomethyl)-L-cysteinylglycine"],
    ["NCC(=O)N[C@@H](COP(=O)(O)O)C(=O)NCC(=O)O", "glycyl-O-phosphono-L-serylglycine"],
  ])("%s", (smiles, name) => {
    expect(byClass(smiles)).toEqual([[name, false]]);
    expect(reads(name)).toEqual([identity(input(smiles)).text]);
  });
  it.each([
    ["NCC(=O)N[C@@H](Cc1c[nH]c2ccccc12)CO", "glycyl-L-tryptophanol"],
    ["NCC(=O)N[C@H](Cc1c[nH]c2ccccc12)CO", "glycyl-D-tryptophanol"],
    ["NCC(=O)N[C@@H](Cc1c[nH]c2ccccc12)C=O", "glycyl-L-tryptophanal"],
    ["NCC(=O)N[C@@H](Cc1ccccc1)CO", "glycyl-L-phenylalaninol"],
    ["NCC(=O)N[C@@H](Cc1ccc(O)cc1)CO", "glycyl-L-tyrosinol"],
    ["NCC(=O)N[C@@H]([C@@H](C)O)CO", "glycyl-L-threoninol"],
    ["NCC(=O)N1CCC[C@H]1CO", "glycyl-L-prolinol"],
  ])("the alcohol and the aldehyde of an amino acid at the end keep its name, tryptophan's too (P-103.2.8): %s", (smiles, name) => {
    expect((byClass(smiles) as unknown[][]).map(([n]) => n)).toContain(name);
    expect(reads(name)).toEqual([identity(input(smiles)).text]);
  });

  it("a long chain is named residue by residue, whatever its parent's numbers would be", () => {
    const name = `${"L-leucyl-".repeat(39)}L-leucine`;
    expect(byClass(`${"N[C@@H](CC(C)C)C(=O)".repeat(40)}O`)).toEqual([[name, false]]);
  });
  it("isoleucine with a centre not stated is no isoleucine, whose word says how its two centres stand, but valine with a methyl group", () => {
    expect(byClass("CCC(C)C(N)C(=O)NCC(=O)O")).toEqual([["4-methyl-\u03be-valylglycine", false]]);
    expect(byClass("CCC(C)[C@H](N)C(=O)NCC(=O)O")).toEqual([["4-methyl-L-valylglycine", false]]);
  });
  it("xi is read as the letter, and not of a residue without a centre", () => {
    expect(reads("glycyl-xi-alanylglycine")).toEqual([identity(input("NCC(=O)NC(C)C(=O)NCC(=O)O")).text]);
    expect(typeof reads("\u03be-glycylglycine")).toBe("string");
  });
});

describe("the alcohol and the nitrile of an amino acid, and nothing more, have both names, and neither is said to be the preferred one (P-103.2.8, P-100)", () => {
  const all = (smiles: string) => {
    const w = writeNames(input(smiles));
    return "names" in w ? w.names.map((n) => [n.name, n.preferred]) : w.none;
  };
  it.each([
    // the rule's own example, and its mirror image
    ["N[C@@H](C(C)C)CO", "L-valinol", "(2S)-2-amino-3-methylbutan-1-ol"],
    ["N[C@H](C(C)C)CO", "D-valinol", "(2R)-2-amino-3-methylbutan-1-ol"],
    ["OC[C@@H]1CCCN1", "L-prolinol", "[(2S)-pyrrolidin-2-yl]methanol"],
    ["N[C@@H](Cc1c[nH]c2ccccc12)CO", "L-tryptophanol", "(2S)-2-amino-3-(1H-indol-3-yl)propan-1-ol"],
    ["N[C@@H](Cc1ccc(O)cc1)CO", "L-tyrosinol", "4-[(2S)-2-amino-3-hydroxypropyl]phenol"],
    // (C-2 has the two carbons with one O each on it: 2R with the OH on the one that goes on, 3R)
    ["N[C@@H]([C@@H](C)O)CO", "L-threoninol", "(2R,3R)-2-aminobutane-1,3-diol"],
    ["N[C@@H]([C@H](C)CC)CO", "L-alloisoleucinol", "(2S,3R)-2-amino-3-methylpentan-1-ol"],
    ["N[C@@H](C(C)C)C#N", "L-valinonitrile", "(2S)-2-amino-3-methylbutanenitrile"],
    ["N#C[C@@H]1CCCN1", "L-prolinonitrile", "(2S)-pyrrolidine-2-carbonitrile"],
    // the rule's own example, without a centre
    ["NCC#N", "glycinonitrile", "aminoacetonitrile"],
  ])("%s", (smiles, name, system) => {
    expect(all(smiles)).toEqual([[name, false], [system, false]]);
    expect(writeName(input(smiles))).toEqual({ name: system, preferred: false });
    for (const one of [name, system]) expect(reads(one)).toEqual([identity(input(smiles)).text]);
  });
  it.each([
    ["NC(C(C)C)CO", "2-amino-3-methylbutan-1-ol"],
    ["NC(Cc1ccccc1)CO", "2-amino-3-phenylpropan-1-ol"],
    ["NC([C@H](C)CC)CO", "(3R)-2-amino-3-methylpentan-1-ol"],
    ["NC(C)C#N", "2-aminopropanenitrile"],
  ])("drawn without its hand it has the systematic name alone: %s", (smiles, system) => {
    expect(all(smiles)).toEqual([[system, false]]);
  });
  it.each([
    // no centre to say; a group on N, on O or on carbon 2
    ["NCCO", "2-aminoethan-1-ol"],
    ["NC(CO)CO", "2-aminopropane-1,3-diol"],
    ["CN[C@@H](C)CO", "(2S)-2-(methylamino)propan-1-ol"],
    ["N[C@@H](C(C)C)COC", "(2S)-1-methoxy-3-methylbutan-2-amine"],
    ["NC(C)(C)CO", "2-amino-2-methylpropan-1-ol"],
  ])("another amino alcohol, and one with a group on it, keeps the systematic name alone, the preferred one: %s", (smiles, system) => {
    expect(all(smiles)).toEqual([[system, true]]);
  });
});

describe("a residue whose carbon 2 has two groups alike is no centre, and is read without a hand", () => {
  it.each([
    ["glycyl-2-(propan-2-yl)valylglycine", "NCC(=O)NC(C(C)C)(C(C)C)C(=O)NCC(=O)O"],
    ["glycyl-2-(propan-2-yl)valine", "NCC(=O)NC(C(C)C)(C(C)C)C(=O)O"],
    ["glycyl-2-(2-methylpropyl)leucyl-L-alanine", "NCC(=O)NC(CC(C)C)(CC(C)C)C(=O)N[C@@H](C)C(=O)O"],
    ["glycyl-2-(hydroxymethyl)serylglycine", "NCC(=O)NC(CO)(CO)C(=O)NCC(=O)O"],
  ])("%s", (name, smiles) => {
    expect(reads(name)).toEqual([identity(input(smiles)).text]);
  });
  it.each(["glycyl-2-(propan-2-yl)-L-valylglycine", "glycyl-2-(propan-2-yl)-D-valylglycine", "glycyl-2-methyl-L-alanylglycine", "glycyl-2-(propan-2-yl)-L-valine"])("a hand written there is refused: %s", (name) => {
    expect(typeof reads(name)).toBe("string");
  });
  it("and with two groups not alike it is a centre, L where no hand is said (P-103.3.4)", () => {
    expect(reads("glycyl-2-ethylalanylglycine")).toEqual(reads("glycyl-2-ethyl-L-alanylglycine"));
  });
  it("nor is a hand that the word and a letter say against each other dropped", () => {
    expect(typeof reads("glycyl-(2R)-2-methylvalylglycine")).toBe("string");
  });
});
