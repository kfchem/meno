import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const said = (smiles: string) => {
  const w = writeName(smilesInput(smiles) as never);
  return "name" in w ? w.name : w;
};
const back = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r;
};
/** The name written, and that it is read as the compound it was written of. */
const both = (smiles: string, name: string) => {
  expect(said(smiles)).toBe(name);
  expect(back(name)).toEqual([identity(smilesInput(smiles) as never).text]);
};

describe("hydrazides of the acids of sulfur (P-66.3.1.1)", () => {
  it("has the ending on a ring and on a chain", () => {
    both("CCc1ccc(cc1)S(=O)(=O)NN", "4-ethylbenzene-1-sulfonohydrazide");
    both("CCCCS(=O)(=O)NN", "butane-1-sulfonohydrazide");
    both("CCS(=O)NN", "ethanesulfinohydrazide");
    both("NNS(=O)(=O)CCCS(=O)(=O)NN", "propane-1,3-disulfonohydrazide");
  });

  it("has N for the nitrogen on the sulfur and N' for the other (P-66.3.3.1)", () => {
    both("CCS(=O)(=O)N(C)N", "N-methylethanesulfonohydrazide");
    both("CCS(=O)(=O)NNC", "N'-methylethanesulfonohydrazide");
    both("CCS(=O)(=O)NN=C1CCCCC1", "N'-cyclohexylideneethanesulfonohydrazide");
    both("CNNS(=O)(=O)CCCS(=O)(=O)N(C)N", "N1,N'3-dimethylpropane-1,3-disulfonohydrazide");
  });

  it("is a hydrazide of the senior acid (P-66.3.3.3)", () => {
    both("CCS(=O)(=O)NNC(=O)CCC", "N'-(ethanesulfonyl)butanehydrazide");
    both("CCS(=O)(=O)NNS(=O)CC", "N'-(ethanesulfinyl)ethanesulfonohydrazide");
    expect(writeNames(smilesInput("CCS(=O)(=O)NNS(=O)(=O)CCC") as never)).toMatchObject({ names: [{ preferred: false }] });
  });

  it("comes after an amide and before a nitrile and a ketone (P-41)", () => {
    both("NC(=O)CCCS(=O)(=O)NN", "4-(hydrazinesulfonyl)butanamide");
    both("NS(=O)(=O)c1ccc(cc1)C(=O)NN", "4-(hydrazinecarbonyl)benzene-1-sulfonamide");
    both("N#Cc1ccc(cc1)S(=O)(=O)NN", "4-cyanobenzene-1-sulfonohydrazide");
    both("CCS(=O)(=O)NN=Cc1ccc(cc1)C(C)=O", "N'-[(4-acetylphenyl)methylidene]ethanesulfonohydrazide");
    both("CCS(=O)(=O)NNC(N)=O", "2-(ethanesulfonyl)hydrazine-1-carboxamide");
  });

  it("is a group by the acid of hydrazine (P-66.3.2.1)", () => {
    both("OC(=O)c1ccc(cc1)S(=O)(=O)NN", "4-(hydrazinesulfonyl)benzoic acid");
    both("OC(=O)c1ccc(cc1)S(=O)NN", "4-(hydrazinesulfinyl)benzoic acid");
    both("OC(=O)c1ccc(cc1)C(=O)NN", "4-(hydrazinecarbonyl)benzoic acid");
    both("OC(=O)c1ccc(cc1)S(=O)(=O)NNCC", "4-(2-ethylhydrazine-1-sulfonyl)benzoic acid");
    both("OC(=O)c1ccc(cc1)C(=O)NN=CC", "4-(2-ethylidenehydrazine-1-carbonyl)benzoic acid");
    both("OC(=O)CCC(=O)NN", "4-hydrazinyl-4-oxobutanoic acid");
  });

  it("is a hydrazide on the nitrogen of a ring too, before an amide of carbonic acid is looked for (P-66.3.1.1)", () => {
    both("O=C(NN)N1CCOCC1", "morpholine-4-carbohydrazide");
    both("CCC(=O)NNC(=O)N1CCOCC1", "N'-propanoylmorpholine-4-carbohydrazide");
  });

  it("stays an amide where the second nitrogen is of a ring or has another heteroatom", () => {
    both("CCS(=O)(=O)NN1CCCCC1", "N-(piperidin-1-yl)ethanesulfonamide");
  });
});
