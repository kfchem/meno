import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};

describe("a nitrogen's place said with its parent's (P-62.2.4.1.2)", () => {
  it.each([
    ["4-N-ethyl-1-N-phenylbenzene-1,4-diamine", "CCNc1ccc(cc1)Nc1ccccc1"],
    ["2-N-butylpyrimidine-2,4-diamine", "CCCCNc1nccc(N)n1"],
    ["4-N-butylpyrimidine-2,4-diamine", "CCCCNc1ccnc(N)n1"],
    ["1-N,1-N,3-N-trimethylpropane-1,3-diamine", "CN(C)CCCNC"],
    ["1-N'-ethyl-1-N-phenylcyclobutane-1,1-dicarboxamide", "CCNC(=O)C1(CCC1)C(=O)Nc1ccccc1"],
    ["N3-ethyl-N1,N'3-dimethylhexane-1,3,3-triamine", "CNCCC(CCC)(NC)NCC"],
    ["3'-N-methyl-3-N-phenyl[1,1'-biphenyl]-3,3'-diamine", "CNc1cccc(c1)c1cccc(c1)Nc1ccccc1"],
    ["2-amino-4-N-methylpyridine-3,4-dicarboxamide", "CNC(=O)c1ccnc(N)c1C(N)=O"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([key(smiles)]));

  it("does not take the place of a whole group for its nitrogen's", () => {
    expect(readName("4-N,N-dimethylaminopyridine")).not.toHaveProperty("readings.1");
    expect("stopped" in readName("5-N-methylbenzene-1,4-diamine")).toBe(true);
  });
});

describe("rings held by their nitrogen, in the older way", () => {
  it.each([
    ["4-morpholinobenzoic acid", "OC(=O)c1ccc(cc1)N1CCOCC1"],
    ["4-(2,6-dimethylmorpholino)phenol", "Oc1ccc(cc1)N1CC(C)OC(C)C1"],
    ["4-(3-methylthiomorpholino)phenol", "Oc1ccc(cc1)N1CCSCC1C"],
    ["3-(2-pyrrolidinoethyl)pyridine", "C1CCN(C1)CCc1cccnc1"],
    ["4-(4-ethylpiperazino)benzonitrile", "CCN1CCN(CC1)c1ccc(cc1)C#N"],
  ])("%s", (name, smiles) => expect(read(name)).toBe(key(smiles)));
});

describe("azo compounds (P-68.3.1.3.2)", () => {
  it.each([
    ["3-(phenylazo)pyridine", "c1ccccc1N=Nc1cccnc1"],
    ["4-(4-chlorophenylazo)phenol", "Oc1ccc(cc1)N=Nc1ccc(Cl)cc1"],
    ["2,7-bis(phenylazo)naphthalene", "c1ccccc1N=Nc1ccc2ccc(cc2c1)N=Nc1ccccc1"],
    ["4,4'-azobis(benzoic acid)", "OC(=O)c1ccc(cc1)N=Nc1ccc(cc1)C(=O)O"],
    ["azobenzene", "c1ccccc1N=Nc1ccccc1"],
    ["4-aminoazobenzene", "Nc1ccc(cc1)N=Nc1ccccc1"],
    ["3-methylazobenzene", "Cc1cccc(c1)N=Nc1ccccc1"],
    ["4'-hydroxyazobenzene-3-carboxylic acid", "Oc1ccc(cc1)N=Nc1cccc(c1)C(=O)O"],
  ])("%s", (name, smiles) => expect(read(name)).toBe(key(smiles)));
  it("has one reading where the group before is not held by carbon, or is a chain", () => {
    for (const name of ["4-aminoazobenzene", "3-methylazobenzene"]) expect(all(name)).toHaveLength(1);
  });
});

describe("hydrazinecarboxamides (P-68.3.1.2.4, P-68.3.1.2.5)", () => {
  it.each([
    ["hydrazinecarboxamide", "NNC(N)=O"],
    ["2-benzylhydrazinecarboxamide", "c1ccccc1CNNC(N)=O"],
    ["N-ethylhydrazinecarboxamide", "CCNC(=O)NN"],
    ["N,1-diethylhydrazine-1-carboxamide", "CCNC(=O)N(CC)N"],
    ["2-(butan-2-ylidene)hydrazinecarboxamide", "CCC(C)=NNC(N)=O"],
    ["ethyl 2-phenylhydrazinecarboxylate", "CCOC(=O)NNc1ccccc1"],
    ["N,N'-dibenzylhydrazine", "c1ccccc1CNNCc1ccccc1"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([key(smiles)]));
});

describe("sulfonimidoyl (P-65.3.2.2.2)", () => {
  it.each([
    ["4-(S-ethylsulfonimidoyl)pyridine", "CCS(=O)(=N)c1ccncc1"],
    ["4-(ethylsulfonimidoyl)pyridine", "CCS(=O)(=N)c1ccncc1"],
    ["4-(ethanesulfonimidoyl)pyridine", "CCS(=O)(=N)c1ccncc1"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([key(smiles)]));
});

describe("phenylene with groups on it (P-29.6.2.3, P-62.2.4.1.1)", () => {
  it.each([
    ["2-bromo-1,4-phenylenediamine", "Nc1ccc(N)cc1Br"],
    ["N,N-diethyl-1,4-phenylenediamine", "CCN(CC)c1ccc(N)cc1"],
    ["para-phenylenediamine", "Nc1ccc(N)cc1"],
    ["o-bromo-p-phenylenediamine", "Nc1ccc(N)cc1Br"],
    ["p-chloro-o-phenylenediamine", "Nc1ccc(Cl)cc1N"],
    ["o-chloro-o-phenylenediamine", "Nc1cccc(Cl)c1N"],
    ["4-ethyl-m-phenylene diacetate", "CCc1ccc(OC(C)=O)cc1OC(C)=O"],
    ["2-nitro-1,4-phenylene dibenzoate", "O=C(c1ccccc1)Oc1ccc(OC(=O)c2ccccc2)c([N+](=O)[O-])c1"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([key(smiles)]));
  it("leaves m-chloro-o-phenylenediamine, whose place is not one", () => expect("stopped" in readName("m-chloro-o-phenylenediamine")).toBe(true));
});
