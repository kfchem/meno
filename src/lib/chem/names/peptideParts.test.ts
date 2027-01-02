/** The nitrogens of amino acids and their amides by a plain N, residues as groups of other compounds, and rings of residues: names made by the rules, structures worked by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const idOf = (smiles: string) => identity(smilesInput(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

describe("N without a number (P-103.2.7, P-66.1.1.3)", () => {
  it.each([
    ["N-acetyl-L-histidine", ["CC(=O)N[C@@H](Cc1c[nH]cn1)C(=O)O"]],
    ["N2-acetyl-L-arginine", ["CC(=O)N[C@@H](CCCNC(=N)N)C(=O)O"]],
    ["N~2~-acetyl-L-lysine", ["CC(=O)N[C@@H](CCCCN)C(=O)O"]],
    ["N-acetyl-L-lysine", ["CC(=O)N[C@@H](CCCCN)C(=O)O", "N[C@@H](CCCCNC(C)=O)C(=O)O"]],
    // (on an amide the amide's own first, but an acyl group first on the other)
    ["N-phenylglycinamide", ["NCC(=O)Nc1ccccc1", "NC(=O)CNc1ccccc1"]],
    ["N-acetylglycinamide", ["CC(=O)NCC(N)=O", "NCC(=O)NC(C)=O"]],
    // (the nitrogen the name has by its own place is not the plain one too)
    ["N2,N2-dimethyl-N-phenylglycinamide", ["CN(C)CC(=O)Nc1ccccc1"]],
    ["N2-acetyl-N-methyl-L-lysine", ["CC(=O)N[C@@H](CCCCNC)C(=O)O"]],
    ["N(6)-(L-alanyl)-L-lysine", ["N[C@@H](CCCCNC(=O)[C@H](C)N)C(=O)O"]],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(smiles.map(idOf)));
});

describe("residues as groups of another compound (P-103.2.5)", () => {
  it.each([
    ["4-(glycylamino)butanoic acid", "NCC(=O)NCCCC(=O)O"],
    ["(L-alanylamino)acetic acid", "C[C@H](N)C(=O)NCC(=O)O"],
    ["1-(L-prolyl)piperidine", "O=C([C@@H]1CCCN1)N1CCCCC1"],
    ["N-(beta-alanyl)aniline", "NCCC(=O)Nc1ccccc1"],
    ["4-(N-benzoyl-L-alanylamino)benzoic acid", "C[C@H](NC(=O)c1ccccc1)C(=O)Nc1ccc(cc1)C(=O)O"],
    // (each group is on the residue it stands before)
    ["4-[(N-acetyl-3-cyclohexyl-L-alanyl-L-seryl)amino]benzoic acid", "CC(=O)N[C@@H](CC1CCCCC1)C(=O)N[C@@H](CO)C(=O)Nc1ccc(cc1)C(=O)O"],
    ["4-[(alanylleucyl)amino]benzoic acid", "C[C@H](N)C(=O)N[C@@H](CC(C)C)C(=O)Nc1ccc(cc1)C(=O)O"],
    ["histidinyl-tyrosine", "N[C@@H](Cc1c[nH]cn1)C(=O)N[C@@H](Cc1ccc(O)cc1)C(=O)O"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([idOf(smiles)]));
  it("phenylalanyl is not a phenyl group and alanyl, and N is the amine's", () => expect(read("N-phenylalanyl-2-aminonaphthalene")).toEqual([idOf("NC(Cc1ccccc1)C(=O)Nc1ccc2ccccc2c1")]));
});

describe("rings of residues (P-103.3.5.4)", () => {
  it.each([
    ["cyclo(glycylglycyl)", "O=C1CNC(=O)CN1"],
    ["cyclo(L-alanyl-D-alanyl)", "C[C@@H]1NC(=O)[C@@H](C)NC1=O"],
    ["cyclo(L-prolyl-L-alanyl)", "C[C@@H]1NC(=O)[C@@H]2CCCN2C1=O"],
    ["cyclo-(N-methyl-L-alanylglycylglycyl)", "C[C@H]1C(=O)NCC(=O)NCC(=O)N1C"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([idOf(smiles)]));
  it.each(["cyclo(L-alanyl)", "cyclo(L-alanylglycine)"])("%s is not read", (name) => expect(typeof read(name)).toBe("string"));
});

describe("the letter of a centre right before the acid's word (P-91.3)", () => {
  it.each([
    ["O-butanoyl-(R)-carnitine", "CCCC(=O)O[C@H](CC(=O)[O-])C[N+](C)(C)C"],
    ["O-4-methylpentanoyl-R-carnitine", "CC(C)CCC(=O)O[C@H](CC(=O)[O-])C[N+](C)(C)C"],
    ["O-3-hydroxybutanoyl-(S)-carnitine", "CC(O)CC(=O)O[C@@H](CC(=O)[O-])C[N+](C)(C)C"],
    ["N-acetyl-(S)-alanine", "CC(=O)N[C@@H](C)C(=O)O"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([idOf(smiles)]));
});
