/** Which of a structure's names is given first, and the names of amino acids (P-103) as the first. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { classFirst, nameByClass, writeName, writeNames } from "./write";

/**
 * Amino acids and their simple derivatives with the names they are given first, written by hand from P-103.1 to P-103.2 before the program was asked.
 * A structure is drawn from its nitrogen: N[C@@H](R)C(=O)O is the L form.
 */
const AMINO_FIRST: readonly (readonly [smiles: string, name: string])[] = [
  ["N[C@@H](C)C(=O)O", "L-alanine"],
  ["N[C@H](C)C(=O)O", "D-alanine"],
  ["NCC(=O)O", "glycine"],
  ["N[C@@H](CS)C(=O)O", "L-cysteine"],
  ["N[C@@H]([C@@H](C)CC)C(=O)O", "L-isoleucine"],
  ["N[C@@H]([C@H](C)O)C(=O)O", "L-allothreonine"],
  ["N1CCC[C@H]1C(=O)O", "L-proline"],
  ["NCCC(=O)O", "\u03b2-alanine"],
  ["N[C@@H](CC(=O)N)C(=O)O", "L-asparagine"],
  ["N[C@@H](CCC(=O)O)C(=O)O", "L-glutamic acid"],
  // esters (P-103.2.6)
  ["N[C@@H](C)C(=O)OC", "methyl L-alaninate"],
  ["N[C@@H](CC1=CC=CC=C1)C(=O)OC", "methyl L-phenylalaninate"],
  ["N[C@@H](CC1=CNC2=CC=CC=C12)C(=O)OCC", "ethyl L-tryptophanate"],
  ["N[C@@H](CC(=O)O)C(=O)OC", "1-methyl L-aspartate"],
  ["N[C@@H](CC(=O)OCC1=CC=CC=C1)C(=O)O", "4-benzyl L-aspartate"],
  ["N[C@@H](CCC(=O)OCC)C(=O)OCC", "diethyl L-glutamate"],
  ["N[C@@H](CCC(=O)OCC1=CC=CC=C1)C(=O)OC", "5-benzyl 1-methyl L-glutamate"],
  // amides (P-103.2.7)
  ["N[C@@H](C)C(=O)N", "L-alaninamide"],
  ["NCC(=O)N", "glycinamide"],
  // the alcohol (P-103.2.8)
  ["N[C@@H](CC1=CNC=N1)CO", "L-histidinol"],
  // groups on them (P-103.2.3)
  ["CC(=O)N[C@@H](C)C(=O)OC", "methyl N-acetyl-L-alaninate"],
  ["N[C@@H](CSCC1=CC=CC=C1)C(=O)O", "S-benzyl-L-cysteine"],
  ["CC(C)(C)OC(=O)N[C@@H](C)C(=O)O", "N-(tert-butoxycarbonyl)-L-alanine"],
  ["O=C(C1=CC=CC=C1)NCC(=O)O", "N-benzoylglycine"],
  ["ON(O)CC(=O)O", "N,N-dihydroxyglycine"],
  ["N[C@@H](CCCCNC(=O)OC(C)(C)C)C(=O)O", "N6-(tert-butoxycarbonyl)-L-lysine"],
  ["N1C[C@H](O)C[C@H]1C(=O)O", "(4R)-4-hydroxy-L-proline"],
  // (the acid, not the ester, is the one the name ends in, P-41)
  ["COC(=O)CNCCC(=O)O", "N-(2-methoxy-2-oxoethyl)-\u03b2-alanine"],
  // salts
  ["N[C@@H](CC1=CC=CC=C1)C(=O)OC.Cl", "methyl L-phenylalaninate hydrochloride"],
  ["NCC(=O)OCC.Cl", "ethyl glycinate hydrochloride"],
];

/** What holds an amino acid and is not named by it: lidocaine, an acid with two alike beside nitrogen, a ring the nitrogen is part of, no acid of the table. */
const AMINO_NOT: readonly string[] = [
  // (its hand is not drawn: the word alone is taken for the L form's)
  "NC(C)C(=O)O",
  "CCN(CC)CC(=O)NC1=C(C)C=CC=C1C",
  "OC(=O)CNCC(=O)O",
  "OC(=O)CN1C(=O)CCC1=O",
  "NCCC[C@@H](N)CC(=O)O",
];

const names = (m: IdentityInput) => { const w = writeNames(m); return "names" in w ? w.names : []; };
const order = (smiles: string) => names(smilesInput(smiles)!).map((n) => n.kind);

describe("amino acids", () => {
  it.each(AMINO_FIRST)("%s is %s first, and its systematic name second", (smiles, name) => {
    const m = smilesInput(smiles)!;
    const read = readName(name);
    expect("stopped" in read ? read.stopped.said : read.readings[0].identity).toBe(identity(m).text);
    expect(names(m)[0]).toEqual({ name, preferred: false, kind: "class" });
    expect(names(m).slice(1)).toEqual([{ ...writeName(m), preferred: false, kind: "systematic" }]);
  });
  it("writes the letter of \u03b2-alanine after another residue with its hyphen", () => {
    expect(names(smilesInput("NCC(=O)NCCC(=O)O")!)[0].name).toBe("glycyl-\u03b2-alanine");
    expect(names(smilesInput("NCCC(=O)N[C@@H](CC1=CNC=N1)C(=O)O")!)[0].name).toBe("\u03b2-alanyl-L-histidine");
  });
  it.each(AMINO_NOT)("%s has its systematic name only", (smiles) => expect(order(smiles)).toEqual(["systematic"]));
  it("says DL of the two hands in equal parts alone", () => {
    const m = { ...smilesInput("N[C@@H](C)C(=O)O")!, groups: [{ kind: "and" as const, atoms: [1] }] };
    expect(names(m)[0].name).toBe("DL-alanine");
    expect(names({ ...m, groups: [{ kind: "or" as const, atoms: [1] }] }).map((n) => n.kind)).toEqual(["systematic"]);
  });
});

describe("the order", () => {
  it("has a peptide's name as its class's, and the systematic one after it", () => {
    const m = smilesInput("N[C@@H](C)C(=O)NCC(=O)O")!;
    expect(names(m).map((n) => [n.kind, n.name])).toEqual([["class", "L-alanylglycine"], ["systematic", "[(2S)-2-aminopropanamido]acetic acid"]]);
    expect(writeName(m)).toEqual({ name: "L-alanylglycine", preferred: false });
  });
  it.each([
    ["a sugar", "OC[C@H]1OC(O)[C@H](O)[C@@H](O)[C@@H]1O"],
    ["testosterone, on a parent of the table", "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O"],
    ["norethisterone, one atom taken out", "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@H]34)[C@@H]1CC[C@@]2(O)C#C"],
  ])("has the class's name first for %s", (_, smiles) => expect(order(smiles)).toEqual(["class", "systematic"]));
  it.each([
    ["testosterone", "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O", "steroid", 0],
    ["levonorgestrel, 19 taken out", "CC[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@H]34)[C@@H]1CC[C@@]2(O)C#C", "steroid", 1],
    ["morphine, whose epoxy bridge is no change of the skeleton", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O", "terpene or alkaloid", 0],
    ["morphine hydrochloride", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O.Cl", "terpene or alkaloid", 0],
  ])("counts the changes of the skeleton of %s", (_, smiles, of, operations) => expect(nameByClass(smilesInput(smiles)!)).toMatchObject({ of, operations }));
  it("has the class's name first up to one change of the skeleton, and for sugars and amino acids always", () => {
    expect([0, 1, 2].map((operations) => classFirst({ of: "steroid", operations }))).toEqual([true, true, false]);
    expect([0, 1, 2].map((operations) => classFirst({ of: "terpene or alkaloid", operations }))).toEqual([true, true, false]);
    expect((["sugar", "amino acid"] as const).map((of) => classFirst({ of, operations: 2 }))).toEqual([true, true]);
  });
  it("says neither to be the preferred name, P-100, where there is one of its class", () => {
    const thio = smilesInput("CS[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O")!;
    expect(names(thio).map((n) => [n.kind, n.preferred])).toEqual([["class", false], ["systematic", false]]);
    expect(names(smilesInput("OC(=O)c1ccccc1")!).map((n) => [n.kind, n.preferred])).toEqual([["systematic", true]]);
  });
});
