import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [];
};
const rows = (all: [string, string][]) => it.each(all)("reads %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));
const none = (...names: string[]) => it.each(names)("refuses %s", (name) => expect(read(name)).toEqual([]));

describe("an ester of one of two carboxyl groups", () => {
  rows([
    ["L-aspartic acid 4-tert-butyl ester", "N[C@@H](CC(=O)OC(C)(C)C)C(=O)O"],
    // (a place the acid does not have is the group's own)
    ["propanoic acid, 1-methylethyl ester", "CC(C)OC(=O)CC"],
    ["(3-chlorophenyl)carbamic acid 1-methylethyl ester", "CC(C)OC(=O)Nc1cccc(Cl)c1"],
    ["L-aspartic acid beta-tert-butyl ester", "N[C@@H](CC(=O)OC(C)(C)C)C(=O)O"],
    ["4-tert-butyl L-aspartate", "N[C@@H](CC(=O)OC(C)(C)C)C(=O)O"],
    ["L-aspartic acid 1-methyl ester", "N[C@@H](CC(=O)O)C(=O)OC"],
    ["1-methyl L-aspartate", "N[C@@H](CC(=O)O)C(=O)OC"],
    ["L-glutamic acid gamma-benzyl ester", "N[C@@H](CCC(=O)OCc1ccccc1)C(=O)O"],
    ["L-glutamic acid alpha-tert-butyl ester", "N[C@@H](CCC(=O)O)C(=O)OC(C)(C)C"],
    ["5-benzyl N-Boc-L-glutamate", "CC(C)(C)OC(=O)N[C@@H](CCC(=O)OCc1ccccc1)C(=O)O"],
    ["1-tert-butyl 4-methyl L-aspartate", "N[C@@H](CC(=O)OC)C(=O)OC(C)(C)C"],
    ["5-benzyl L-alanyl-L-glutamate", "N[C@@H](C)C(=O)N[C@@H](CCC(=O)OCc1ccccc1)C(=O)O"],
  ]);
  // (no such place on the acid; or the number is the group's own, and which acid group is not said; or one place twice)
  none("L-glutamic acid beta-methyl ester", "L-aspartic acid 5-methyl ester", "5-methyl L-aspartate", "L-aspartic acid 4-nitrobenzyl ester", "L-aspartic acid 4-methylbenzyl ester", "1-naphthyl L-aspartate", "L-aspartic acid 1-methyl 1-ethyl ester", "L-aspartic acid 1-methyl alpha-ethyl ester", "L-alanine 4-methyl ester", "L-glutamic acid 5-chloropropyl ester");
});

describe("an amide of an amino acid or a peptide named by its amine", () => {
  rows([
    ["L-phenylalanine anilide", "N[C@@H](Cc1ccccc1)C(=O)Nc1ccccc1"],
    ["L-leucine 4-nitroanilide", "N[C@@H](CC(C)C)C(=O)Nc1ccc([N+](=O)[O-])cc1"],
    ["L-alanyl-L-alanine 4-nitroanilide", "N[C@@H](C)C(=O)N[C@@H](C)C(=O)Nc1ccc([N+](=O)[O-])cc1"],
    ["L-glutamic acid gamma-(4-nitroanilide)", "N[C@@H](CCC(=O)Nc1ccc([N+](=O)[O-])cc1)C(=O)O"],
    ["L-glutamic acid 1-methylamide", "N[C@@H](CCC(=O)O)C(=O)NC"],
    ["L-leucine 2-naphthylamide", "N[C@@H](CC(C)C)C(=O)Nc1ccc2ccccc2c1"],
    ["L-alanine amide", "N[C@@H](C)C(=O)N"],
  ]);
  none("L-aspartic acid anilide", "L-aspartic acid 4-nitroanilide", "L-aspartic acid 4-methylanilide", "L-glutamic acid gamma-(nitroanilide)");
});

describe("the hand of an amino acid before the groups on it", () => {
  rows([
    ["D-4-hydroxyphenylglycine", "N[C@H](c1ccc(O)cc1)C(=O)O"],
    ["L-4-fluorophenylglycine", "N[C@@H](c1ccc(F)cc1)C(=O)O"],
    ["L-4-nitrophenylalanine", "N[C@@H](Cc1ccc([N+](=O)[O-])cc1)C(=O)O"],
    ["L-3-(2-naphthyl)alanine", "N[C@@H](Cc1ccc2ccccc2c1)C(=O)O"],
    ["D-4-hydroxyphenylglycine methyl ester", "N[C@H](c1ccc(O)cc1)C(=O)OC"],
    ["N-Boc-D-4-hydroxyphenylglycine", "CC(C)(C)OC(=O)N[C@H](c1ccc(O)cc1)C(=O)O"],
  ]);
  none("D-4-hydroxyglycine");
});
