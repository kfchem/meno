import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/** The acid on a nitrogen of hydrazine is hydrazinecarboxylic acid (P-65.2.1.4, P-68.3.1.2.4), and its esters are named as those of any acid of a suffix (P-65.6.3.3.2.1), not as esters of carbamic acid. */
const WRITTEN: [rule: string, smiles: string, name: string][] = [
  ["P-65.2.1.4", "NNC(=O)O", "hydrazinecarboxylic acid"],
  ["P-65.2.1.4", "CN(N)C(=O)O", "1-methylhydrazine-1-carboxylic acid"],
  ["P-65.6.3.3.2.1", "CCOC(=O)NN", "ethyl hydrazinecarboxylate"],
  ["P-65.6.3.3.2.1", "NNC(=O)OC(C)(C)C", "tert-butyl hydrazinecarboxylate"],
  ["P-65.6.3.3.2.1", "COC(=O)NNC(=O)OC", "dimethyl hydrazine-1,2-dicarboxylate"],
  ["P-65.6.3.3.2.1", "CC(C)(C)OC(=O)NNC(=O)OC", "1-tert-butyl 2-methyl hydrazine-1,2-dicarboxylate"],
  ["P-65.6.3.3.2.1", "CCOC(=O)NNc1ccccc1", "ethyl 2-phenylhydrazine-1-carboxylate"],
  ["P-65.6.3.3.2.1", "CCOC(=O)N(C)N", "ethyl 1-methylhydrazine-1-carboxylate"],
  ["P-65.6.3.3.2.1", "CCC=NNC(=O)OCC", "ethyl 2-propylidenehydrazine-1-carboxylate"],
  ["P-65.6.3.3.2.1", "CCOC(=O)NNC(C)=O", "ethyl 2-acetylhydrazine-1-carboxylate"],
  // (an ester is senior to an amide, P-41)
  ["P-65.6.3.3.2.1", "CCOC(=O)NNC(N)=O", "ethyl 2-carbamoylhydrazine-1-carboxylate"],
  // (with sulfur for oxygen: P-65.6.3.3.7.1)
  ["P-65.6.3.3.7.1", "CCSC(=O)NN", "S-ethyl hydrazinecarbothioate"],
  ["P-65.6.3.3.7.1", "CSC(=S)NN", "methyl hydrazinecarbodithioate"],
  // (beside a senior acid it is a group)
  ["P-65.6.3.2.3", "CCOC(=O)NNCCC(=O)O", "3-[2-(ethoxycarbonyl)hydrazin-1-yl]propanoic acid"],
];

describe("the acid of hydrazine and its esters", () => {
  it.each(WRITTEN)("%s: %s is %s", (_rule, smiles, name) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name });
  });
});
