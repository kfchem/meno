/** Amino acids whose hand is not drawn (P-103.1.3): structures made here, names worked out by the rules. The word alone is taken for the L form's, so it is not given. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as never;
const written = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "names" in w ? w.names.map((n) => [n.name, n.kind, n.preferred]) : w.none;
};
const classOf = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "names" in w ? w.names.filter((n) => n.kind === "class").map((n) => n.name) : [];
};
const reads = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

describe("an amino acid whose hand is not drawn has its systematic name alone, not said to be the preferred one", () => {
  it.each([
    ["CC(N)C(=O)O", "2-aminopropanoic acid"],
    ["CC(N)C(=O)OC", "methyl 2-aminopropanoate"],
    ["COC(=O)CCC(N)C(=O)OC", "dimethyl 2-aminopentanedioate"],
    ["COC(=O)CC(N)C(=O)OC", "dimethyl aminobutanedioate"],
    ["CC(N)C(N)=O", "2-aminopropanamide"],
    ["CC(N)C(=O)[O-]", "2-aminopropanoate"],
    ["CC(NC(C)=O)C(=O)O", "2-acetamidopropanoic acid"],
    ["CNC(C)C(=O)O", "2-(methylamino)propanoic acid"],
    ["NC(CCl)C(=O)O", "2-amino-3-chloropropanoic acid"],
    ["CC(=O)NC(CC(C)C)C=O", "N-(4-methyl-1-oxopentan-2-yl)acetamide"],
    ["CC(N)C(=O)OC.Cl", "methyl 2-aminopropanoate hydrochloride"],
    ["NC(Cc1cc(I)c(Oc2cc(I)c(O)c(I)c2)c(I)c1)C(=O)O", "2-amino-3-[4-(4-hydroxy-3,5-diiodophenoxy)-3,5-diiodophenyl]propanoic acid"],
    ["OC(=O)C1CCCN1", "pyrrolidine-2-carboxylic acid"],
    // one of two places open
    ["O[C@H]1CNC(C(=O)O)C1", "(4R)-4-hydroxypyrrolidine-2-carboxylic acid"],
    ["OC1CN[C@H](C(=O)O)C1", "(2S)-4-hydroxypyrrolidine-2-carboxylic acid"],
    ["CCC(C)[C@H](N)C(=O)O", "(2S)-2-amino-3-methylpentanoic acid"],
    ["CC[C@H](C)C(N)C(=O)O", "(3S)-2-amino-3-methylpentanoic acid"],
    ["CC(O)[C@H](N)C(=O)O", "(2S)-2-amino-3-hydroxybutanoic acid"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual([[name, "systematic", false]]));
  it("a sugar on one is named on the systematic name", () =>
    expect(classOf("NC(CO[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O)C(=O)O")).toEqual(["2-amino-3-(\u03b2-D-glucopyranosyloxy)propanoic acid"]));
});

describe("its word stays", () => {
  it.each([
    ["the hand drawn", "C[C@H](N)C(=O)OC", "methyl L-alaninate"],
    ["an open centre in a group on it", "CCC(C)N[C@@H](C)C(=O)O", "N-(butan-2-yl)-L-alanine"],
    ["no centre", "NCC(=O)OC", "methyl glycinate"],
    ["two groups alike, so no centre", "CC(C)(N)C(=O)O", "2-methylalanine"],
    ["two larger groups alike", "CC(C)C(N)(C(C)C)C(=O)O", "2-(propan-2-yl)valine"],
  ])("with %s", (_, smiles, name) => expect(classOf(smiles)).toEqual([name]));
  it("for both hands in equal parts, said so", () => {
    const m = { ...smilesInput("N[C@@H](C)C(=O)OC")!, groups: [{ kind: "and" as const, atoms: [1] }] };
    const w = writeNames(m);
    expect("names" in w && w.names[0].name).toBe("methyl DL-alaninate");
  });
  it("in reading, with the hand open", () => {
    expect(reads("alanine")).toEqual([identity(input("CC(N)C(=O)O")).text]);
    expect(reads("methyl alaninate")).toEqual([identity(input("CC(N)C(=O)OC")).text]);
  });
});

describe("in a peptide each residue whose hand is open has the letter xi, and none without a centre (P-103.3.4)", () => {
  it.each([
    ["CC(N)C(=O)NC(C)C(=O)NC(C)C(=O)O", "\u03be-alanyl-\u03be-alanyl-\u03be-alanine"],
    ["NCC(=O)NC(C)C(=O)OC", "methyl glycyl-\u03be-alaninate"],
    ["NCC(=O)NC(C)C(N)=O", "glycyl-\u03be-alaninamide"],
    ["NCC(=O)N1CCCC1C(=O)O", "glycyl-\u03be-proline"],
    ["O=C1CCC(C(=O)NCC(=O)O)N1", "5-oxo-\u03be-prolylglycine"],
    ["NCC(=O)NC(C(C)C)CO", "glycyl-\u03be-valinol"],
    ["NC(CCC(=O)NCC(=O)O)C(=O)O", "\u03be-\u03b3-glutamylglycine"],
    ["NCC(=O)NC(C)(C)C(=O)NC(C)C(=O)O", "glycyl-2-methylalanyl-\u03be-alanine"],
  ])("%s", (smiles, name) => {
    expect(classOf(smiles)).toEqual([name]);
    expect(reads(name)).toEqual([identity(input(smiles)).text]);
  });
  it("two larger groups alike on a residue's carbon leave it no centre, so no letter", () =>
    expect(classOf("CC(C)C(N)(C(C)C)C(=O)NCC(=O)O").join()).not.toMatch(/\u03be/));
});
