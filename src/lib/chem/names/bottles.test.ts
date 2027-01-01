import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
/** The readings in their order; none where the name is refused. */
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [];
};

// (the structures worked out by hand from the names)
describe("names on bottles that leave out what everyone knows", () => {
  it.each([
    ["Boc-L-alanine", ["C[C@H](NC(=O)OC(C)(C)C)C(=O)O"]],
    ["Boc-glycine", ["OC(=O)CNC(=O)OC(C)(C)C"]],
    ["Cbz-L-proline", ["OC(=O)[C@@H]1CCCN1C(=O)OCc9ccccc9"]],
    ["Fmoc-L-leucine", ["CC(C)C[C@H](NC(=O)OCC9c8ccccc8-c8ccccc89)C(=O)O"]],
    ["tosyl-L-alanine", ["C[C@H](NS(=O)(=O)c9ccc(C)cc9)C(=O)O"]],
    ["trityl-L-serine", ["OC[C@H](NC(c9ccccc9)(c8ccccc8)c7ccccc7)C(=O)O"]],
    ["acetyl-L-cysteine", ["SC[C@H](NC(C)=O)C(=O)O"]],
    ["benzoyl-L-phenylalanine", ["OC(=O)[C@H](Cc1ccccc1)NC(=O)c1ccccc1"]],
    ["Boc-D-alanine", ["C[C@@H](NC(=O)OC(C)(C)C)C(=O)O"]],
    ["Boc-L-lysine", ["NCCCC[C@H](NC(=O)OC(C)(C)C)C(=O)O", "N[C@@H](CCCCNC(=O)OC(C)(C)C)C(=O)O"]],
    ["Fmoc-L-ornithine", ["NCCC[C@H](NC(=O)OCC9c8ccccc8-c8ccccc89)C(=O)O", "N[C@@H](CCCNC(=O)OCC9c8ccccc8-c8ccccc89)C(=O)O"]],
    ["Boc-L-tryptophan", ["OC(=O)[C@H](Cc1c[nH]c2ccccc12)NC(=O)OC(C)(C)C", "OC(=O)[C@@H](N)Cc1cn(C(=O)OC(C)(C)C)c2ccccc12"]],
    ["Boc-L-tyrosine", ["OC(=O)[C@H](Cc1ccc(O)cc1)NC(=O)OC(C)(C)C"]],
    ["N-Boc-L-alanine", ["C[C@H](NC(=O)OC(C)(C)C)C(=O)O"]],
    ["formylglycine", ["OC(=O)CNC=O", "OC(=O)C(N)C=O"]],
    ["methyl acetyl-L-alaninate", ["COC(=O)[C@H](C)NC(C)=O"]],
  ] as [string, string[]][])("a group that protects nitrogen is on the nitrogens of an amino acid only: %s", (name, structures) => {
    expect(read(name)).toEqual(structures.map(key));
  });
});
