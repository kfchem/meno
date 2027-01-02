import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles) as never).text;
const ways = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const one = (rows: [name: string, smiles: string][]) => it.each(rows)("%s", (name, smiles) => expect(ways(name)).toEqual([id(smiles)]));

describe("names as bottles have them, each structure written by hand before the program was asked", () => {
  describe("hyphens and full stops in a branched group", () => one([
    ["iso-butyl acetate", "CC(C)COC(C)=O"], ["di-iso-propyl ether", "CC(C)OC(C)C"], ["iso-amyl alcohol", "CC(C)CCO"],
    ["tert.-butanol", "CC(C)(C)O"], ["tert. butyl alcohol", "CC(C)(C)O"], ["sec.-butanol", "CCC(C)O"], ["secondary butyl alcohol", "CCC(C)O"],
  ]));
  describe("a space or a hyphen inside one word", () => one([
    ["triphenyl phosphine", "P(c1ccccc1)(c1ccccc1)c1ccccc1"], ["benzyl triethyl ammonium chloride", "CC[N+](CC)(CC)Cc1ccccc1.[Cl-]"],
    ["tert-butyl dimethyl silyl chloride", "CC(C)(C)[Si](C)(C)Cl"], ["benzoyl hydrazine", "NNC(=O)c1ccccc1"],
    ["N-phenyl maleimide", "O=C1C=CC(=O)N1c1ccccc1"], ["N-benzyl acetamide", "CC(=O)NCc1ccccc1"],
    ["2-(4-chloro-phenyl)-ethylamine", "NCCc1ccc(Cl)cc1"], ["N-acetyl p-aminophenol", "CC(=O)Nc1ccc(O)cc1"], ["N-Boc ethanolamine", "OCCNC(=O)OC(C)(C)C"], ["tri-sodium citrate", "[Na+].[Na+].[Na+].[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)[O-]"],
  ]));
  describe("one letter for a Greek one", () => one([["b-alanine", "NCCC(=O)O"], ["g-butyrolactone", "O=C1CCCO1"], ["a-methylstyrene", "C=C(C)c1ccccc1"], ["e-caprolactam", "O=C1CCCCCN1"]]));
  describe("places said of the whole compound", () => one([
    ["o-phthalaldehyde", "O=Cc1ccccc1C=O"], ["p-tolylboronic acid", "Cc1ccc(cc1)B(O)O"], ["N,N'-carbonyldiimidazole", "O=C(n1ccnc1)n1ccnc1"],
    ["4,4'-diaminodiphenylmethane", "Nc1ccc(cc1)Cc1ccc(N)cc1"], ["4,4'-diaminodiphenyl sulfone", "Nc1ccc(cc1)S(=O)(=O)c1ccc(N)cc1"],
    ["4-aminodiphenylamine", "Nc1ccc(cc1)Nc1ccccc1"], ["p-xylylene dibromide", "BrCc1ccc(CBr)cc1"],
  ]));
  describe("older names", () => one([
    ["p-chloranil", "O=C1C(Cl)=C(Cl)C(=O)C(Cl)=C1Cl"], ["o-chloranil", "O=C1C(=O)C(Cl)=C(Cl)C(Cl)=C1Cl"], ["o-vanillin", "COc1cccc(C=O)c1O"],
    ["o-tolidine", "Cc1cc(ccc1N)-c1ccc(N)c(C)c1"], ["o-dianisidine", "COc1cc(ccc1N)-c1ccc(N)c(OC)c1"], ["3,3'-diaminobenzidine", "Nc1ccc(cc1N)-c1ccc(N)c(N)c1"],
    ["p-acetaminophenol", "CC(=O)Nc1ccc(O)cc1"], ["aniline.HCl", "Nc1ccccc1.Cl"],
  ]));
});

it("a racemate by the word is the one by its sign", () => expect(ways("racemic 1-phenylethanol")).toEqual(ways("rac-1-phenylethanol")));

describe("the one a name is used for comes first", () => it.each([
  ["phenyl-3-methylpyrazolone", "CC1=NN(C(=O)C1)c1ccccc1"],
  ["1-phenyl-3-methyl-5-pyrazolone", "CC1=NN(C(=O)C1)c1ccccc1"],
  ["acetylphenylhydrazine", "CC(=O)NNc1ccccc1"],
  ["4-acetyl-amino-benzoic acid", "CC(=O)Nc1ccc(cc1)C(=O)O"],
  ["4-methyl-amino-phenol", "CNc1ccc(O)cc1"],
  ["4-benzyl-amino-piperidine", "C1CC(CCN1)NCc1ccccc1"],
  ["4-hydroxy-methyl-phenol", "OCc1ccc(O)cc1"],
  ["4-chloro-methyl-benzoic acid", "OC(=O)c1ccc(CCl)cc1"],
  ["acetylsulfanilamide", "CC(=O)Nc1ccc(cc1)S(N)(=O)=O"],
])("%s", (name, smiles) => expect(ways(name)[0]).toBe(id(smiles))));

describe("a grade, a strength or the word for dry is no part of a name", () => it.each(["anhydrous ethanol", "ethanol 95%", "4-nitrophenol, 98%", "acetonitrile HPLC grade", "glacial acetic acid", "37% formaldehyde solution"])("%s", (name) =>
  expect(ways(name)).toMatch(/no part of a name/)));
