import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

/** Dicarbonic acid's esters (P-65.2.3), carbonic acid with one group and one hydrogen (P-65.6.3.3.5), and O, S or N on the nitrogen of carbamic acid and urea (P-65.2.1.1, P-66.1.6.1.1). */
const WRITTEN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-65.2.3", "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C", "di-tert-butyl dicarbonate", true],
  ["P-65.2.3", "COC(=O)OC(=O)OCC", "ethyl methyl dicarbonate", true],
  ["P-65.6.3.3.5", "CCCOC(=O)O", "propyl hydrogen carbonate", false],
  ["P-65.6.3.3.5", "CCOC(=S)S", "O-ethyl hydrogen carbonodithioate", false],
  ["P-65.6.3.3.5", "COC(=O)c1ccc(cc1)OC(=O)O", "4-(methoxycarbonyl)phenyl hydrogen carbonate", false],
  ["P-65.6.3.3.5", "[Na+].CCCOC(=O)[O-]", "sodium propyl carbonate", false],
  ["P-65.6.3.3.7.2.1", "[K+].CC(C)OC(=S)[S-]", "potassium O-(propan-2-yl) carbonodithioate", false],
  // (the one nitrogen of carbamic acid has no letter, its acid's neither)
  ["P-65.2.1.1", "CCNC(=O)O", "ethylcarbamic acid", true],
  ["P-65.2.1.2", "CN(C)C(=S)S", "dimethylcarbamodithioic acid", false],
  ["P-65.2.1.1", "CC(C)(C)OC(=O)NO", "tert-butyl hydroxycarbamate", false],
  ["P-65.2.1.1", "CCOC(=O)NOCc1ccccc1", "ethyl (benzyloxy)carbamate", false],
  ["P-65.2.1.1", "CCOC(=O)N(CC)N=O", "ethyl ethyl(nitroso)carbamate", false],
  ["P-65.2.1.1", "CC(C)(C)OC(=O)NS(=O)(=O)C", "tert-butyl (methanesulfonyl)carbamate", false],
  ["P-66.1.6.1.1", "ONC(=O)NC", "N-hydroxy-N'-methylurea", false],
  ["P-66.1.6.1.1", "CCN(N=O)C(N)=O", "N-ethyl-N-nitrosourea", false],
];

describe("dicarbonates, half esters of carbonic acid, and groups on the nitrogen of its amides", () => {
  it.each(WRITTEN)("%s: %s is %s", (_rule, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred });
  });

  // (whether the hydrogen is on the O or on the S the name does not say: P-65.2.1.2)
  it.each(["CCOC(=S)O", "CCOC(=O)S"])("%s has no name: the hydrogen could be on either element", (smiles) => {
    expect(writeName(smilesInput(smiles))).toHaveProperty("none");
  });

  it("reads the acid of carbamic acid with both oxygens sulfur", () => {
    expect(readName("diethylcarbamodithioic acid")).toMatchObject({ readings: [{ smiles: expect.stringMatching(/^SC\(=S\)N/) }] });
  });
});
