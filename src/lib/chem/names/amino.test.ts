import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { cipLabels } from "../cip";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const idOf = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings : [];
};
const only = (name: string) => {
  const all = read(name);
  expect(all.length, name).toBe(1);
  return all[0];
};
/** The labels of the N's carbon and the one after it, worked out from the structure read. */
const labels = (name: string) => {
  const { input } = only(name);
  const centres = input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
  const l = cipLabels(input, { centres, bonds: [] });
  return centres.map((i) => (l.centres.get(i) as { label: string }).label).join("");
};

// The L form of each, R or S worked out by hand: N, then the acid's carbon (O,O,O), then the side chain, but for sulfur on the side chain's first carbon.
const TWENTY: [string, string, string][] = [
  ["alanine", "N[C@@H](C)C(=O)O", "S"],
  ["arginine", "N[C@@H](CCCNC(=N)N)C(=O)O", "S"],
  ["asparagine", "N[C@@H](CC(=O)N)C(=O)O", "S"],
  ["aspartic acid", "N[C@@H](CC(=O)O)C(=O)O", "S"],
  ["cysteine", "N[C@@H](CS)C(=O)O", "R"],
  ["glutamine", "N[C@@H](CCC(=O)N)C(=O)O", "S"],
  ["glutamic acid", "N[C@@H](CCC(=O)O)C(=O)O", "S"],
  ["histidine", "N[C@@H](CC1=CNC=N1)C(=O)O", "S"],
  ["isoleucine", "N[C@@H]([C@@H](C)CC)C(=O)O", "SS"],
  ["leucine", "N[C@@H](CC(C)C)C(=O)O", "S"],
  ["lysine", "N[C@@H](CCCCN)C(=O)O", "S"],
  ["methionine", "N[C@@H](CCSC)C(=O)O", "S"],
  ["phenylalanine", "N[C@@H](CC1=CC=CC=C1)C(=O)O", "S"],
  ["proline", "N1CCC[C@H]1C(=O)O", "S"],
  ["serine", "N[C@@H](CO)C(=O)O", "S"],
  ["threonine", "N[C@@H]([C@@H](C)O)C(=O)O", "SR"],
  ["tryptophan", "N[C@@H](CC1=CNC2=CC=CC=C12)C(=O)O", "S"],
  ["tyrosine", "N[C@@H](CC1=CC=C(O)C=C1)C(=O)O", "S"],
  ["valine", "N[C@@H](C(C)C)C(=O)O", "S"],
  ["ornithine", "N[C@@H](CCCN)C(=O)O", "S"],
  ["citrulline", "N[C@@H](CCCNC(=O)N)C(=O)O", "S"],
  ["homoserine", "N[C@@H](CCO)C(=O)O", "S"],
  ["homocysteine", "N[C@@H](CCS)C(=O)O", "S"],
  ["norvaline", "N[C@@H](CCC)C(=O)O", "S"],
  ["norleucine", "N[C@@H](CCCC)C(=O)O", "S"],
  ["alloisoleucine", "N[C@@H]([C@H](C)CC)C(=O)O", "SR"],
  ["allothreonine", "N[C@@H]([C@H](C)O)C(=O)O", "SS"],
];
const other = (s: string) => s.replace(/[RS]/g, (c) => (c === "R" ? "S" : "R"));
const mirrored = (smiles: string) => smiles.replace(/@@?/g, (c) => (c === "@" ? "@@" : "@"));
const flat = (smiles: string) => smiles.replace(/\[C@@?H\]/g, "C");

describe("amino acids by their own names (P-103.1)", () => {
  it.each(TWENTY)("%s: L, D and the systematic name agree with what was worked out by hand", (name, smiles, hand) => {
    expect(only(`L-${name}`).identity).toBe(idOf(smiles));
    expect(labels(`L-${name}`)).toBe(hand);
    expect(only(`D-${name}`).identity).toBe(idOf(mirrored(smiles)));
    expect(labels(`D-${name}`)).toBe(other(hand));
    // (written by the rules: right, and not said to be a preferred name, P-100)
    const w = writeName(smilesInput(smiles) as IdentityInput);
    expect("name" in w && only(w.name).identity).toBe(idOf(smiles));
    expect("preferred" in w && w.preferred).toBe(false);
  });
  it.each(TWENTY.filter(([, , hand]) => hand.length === 1))("%s without a hand: the centre is not stated", (name, smiles) => {
    expect(only(name).identity).toBe(idOf(flat(smiles)));
    const both = only(`DL-${name}`);
    expect(both.input.groups).toMatchObject([{ kind: "and" }]);
  });
  it("two centres without a hand stand to each other as the name says", () => {
    expect(only("threonine").input.groups).toMatchObject([{ kind: "or" }]);
    expect(only("threonine").identity).toBe(only("rel-(2R,3S)-2-amino-3-hydroxybutanoic acid").identity);
    expect(only("allothreonine").identity).toBe(only("rel-(2R,3R)-2-amino-3-hydroxybutanoic acid").identity);
    expect(only("(2S)-threonine").identity).toBe(only("L-threonine").identity);
    expect(read("(2S,3S)-threonine")).toEqual([]);
  });
  it.each([
    ["glycine", "NCC(=O)O"],
    ["sarcosine", "CNCC(=O)O"],
    ["\u03b2-alanine", "NCCC(=O)O"],
    ["(S)-alanine", "N[C@@H](C)C(=O)O"],
    // a hand is how the groups stand, not R or S: chlorine and sulfur turn the letter, not the structure
    ["3-chloro-L-alanine", "N[C@@H](CCl)C(=O)O"],
    ["S-benzyl-L-cysteine", "N[C@@H](CSCC1=CC=CC=C1)C(=O)O"],
    ["(4R)-4-hydroxy-L-proline", "C1[C@H](CN[C@@H]1C(=O)O)O"],
    ["trans-4-hydroxy-L-proline", "C1[C@H](CN[C@@H]1C(=O)O)O"],
    ["2-methyl-L-serine", "N[C@@](C)(CO)C(=O)O"],
    ["N-acetyl-L-alanine", "CC(=O)N[C@@H](C)C(=O)O"],
    ["N-(tert-butoxycarbonyl)-L-phenylalanine", "CC(C)(C)OC(=O)N[C@@H](CC1=CC=CC=C1)C(=O)O"],
    ["N-(tert-butoxycarbonyl)-L-proline", "CC(C)(C)OC(=O)N1CCC[C@H]1C(=O)O"],
    ["N2-(tert-butoxycarbonyl)-L-lysine", "CC(C)(C)OC(=O)N[C@@H](CCCCN)C(=O)O"],
    ["N6-acetyl-L-lysine", "N[C@@H](CCCCNC(C)=O)C(=O)O"],
    ["N\u03c4-methyl-L-histidine", "N[C@@H](CC1=CN(C)C=N1)C(=O)O"],
    ["4-fluoro-L-phenylalanine", "N[C@@H](CC1=CC=C(F)C=C1)C(=O)O"],
    ["5-hydroxytryptophan", "NC(CC1=CNC2=CC=C(O)C=C12)C(=O)O"],
    ["methyl L-alaninate", "N[C@@H](C)C(=O)OC"],
    ["methyl N-acetyl-L-alaninate", "CC(=O)N[C@@H](C)C(=O)OC"],
    ["dimethyl L-glutamate", "N[C@@H](CCC(=O)OC)C(=O)OC"],
    ["ethyl L-tryptophanate", "N[C@@H](CC1=CNC2=CC=CC=C12)C(=O)OCC"],
    ["glycinamide", "NCC(=O)N"],
    ["L-prolinamide", "N1CCC[C@H]1C(=O)N"],
    ["N2-acetyl-L-alaninamide", "CC(=O)N[C@@H](C)C(=O)N"],
  ])("%s", (name, smiles) => expect(only(name).identity).toBe(idOf(smiles)));
  it.each(["l-alanine", "L-glycine", "(2R)-L-alanine", "(3R)-3-hydroxy-DL-proline", "2-methyl-L-alanine", "N-methyl-L-lysine", "L-butanoic acid"])("%s is not read", (name) => expect(read(name)).toEqual([]));
  it("a group on N without its place is not put on carbon only", () => expect(read("acetylglycine").map((r) => r.identity)).toContain(idOf("CC(=O)NCC(=O)O")));
});
