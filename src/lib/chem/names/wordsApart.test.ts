import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
/** The readings in their order, all of them. */
const are = (rows: [string, ...string[]][]) => it.each(rows)("%s", (name, ...smiles) => expect(read(name)).toEqual(smiles.map(of)));
const refused = (names: string[]) => it.each(names)("%s", (name) => expect("stopped" in readName(name)).toBe(true));

describe("what is made of an acid, after the acid's own name", () => {
  // P-65.6.2.1 (salts), P-66.1.1, P-66.1.1.3.1 and P-66.3.1 (amides, anilides, hydrazides), P-65.5.1 (halides), P-65.7.1 (anhydrides)
  are([
    ["3-methylbenzoic acid potassium salt", "[K+].[O-]C(=O)c1cccc(C)c1"],
    ["citric acid calcium salt (2:3)", "[Ca+2].[Ca+2].[Ca+2].[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)[O-].[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)[O-]"],
    ["carbonic acid sodium salt (1:1)", "[Na+].OC(=O)[O-]"],
    ["3-methylbenzoic acid amide", "NC(=O)c1cccc(C)c1"],
    ["phthalic acid diamide", "NC(=O)c1ccccc1C(N)=O"],
    ["hexanoic acid anilide", "CCCCCC(=O)Nc1ccccc1"],
    // the hydrazide of an amino acid or a peptide is no amide: the word alone is hydrazine's, and the residues are on the amine
    ["L-alanine hydrazide", "C[C@H](N)C(=O)NN"],
    ["glycine hydrazide", "NCC(=O)NN"],
    ["glycine 2-phenylhydrazide", "NCC(=O)NNc1ccccc1"],
    ["glycine 1-methylhydrazide", "NCC(=O)N(C)N"],
    ["L-glutamic acid 5-hydrazide", "N[C@@H](CCC(=O)NN)C(=O)O"],
    ["glycyl-L-alanine hydrazide", "NCC(=O)N[C@@H](C)C(=O)NN"],
    ["L-prolyl-L-leucine hydrazide", "CC(C)C[C@H](NC(=O)[C@@H]1CCCN1)C(=O)NN"],
    ["hexanoic acid hydrazide", "CCCCCC(=O)NN"],
    ["hexanoic acid phenylhydrazide", "CCCCCC(=O)NNc1ccccc1"],
    ["hexanoic acid 1-methylhydrazide", "CCCCCC(=O)N(C)N"],
    ["hexanoic acid 2-methylhydrazide", "CCCCCC(=O)NNC"],
    ["3-cyanobenzoic acid chloride", "ClC(=O)c1cccc(C#N)c1"],
    ["carbonic acid dichloride", "ClC(Cl)=O"],
    ["hexanoic acid anhydride", "CCCCCC(=O)OC(=O)CCCCC"],
  ]);
  // (which of two acid groups it is, the name does not say)
  refused(["succinic acid amide", "succinic acid chloride", "hexanoic acid diamide"]);
});

describe("a base and an acid", () => {
  // P-77.1: the other count, where the acid has two groups, comes after
  are([
    ["3-methylaniline HCl", "Cc1cccc(N)c1.Cl"],
    ["3-methylaniline maleate", "Cc1cccc(N)c1.OC(=O)/C=C\\C(=O)O", "Cc1cccc(N)c1.Cc1cccc(N)c1.OC(=O)/C=C\\C(=O)O"],
    ["3-methylaniline maleate (1:1)", "Cc1cccc(N)c1.OC(=O)/C=C\\C(=O)O"],
    ["3-methylaniline sulfate", "Cc1cccc(N)c1.Cc1cccc(N)c1.OS(=O)(=O)O", "Cc1cccc(N)c1.OS(=O)(=O)O"],
    ["benzene-1,4-diamine sulfate", "Nc1ccc(N)cc1.OS(=O)(=O)O", "Nc1ccc(N)cc1.Nc1ccc(N)cc1.OS(=O)(=O)O"],
    ["piperazine dimaleate", "C1CNCCN1.OC(=O)/C=C\\C(=O)O.OC(=O)/C=C\\C(=O)O"],
    ["calcium citrate (3:2)", "[Ca+2].[Ca+2].[Ca+2].[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)[O-].[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)[O-]"],
  ]);
  // (on its oxygen or on its nitrogen)
  refused(["2-aminophenol sulfate"]);
});

describe("groups and what they stand on", () => {
  // P-63.2.2, P-63.3.1, P-64.2.2.1, P-66.1.6.1.3
  are([
    ["hexyl disulfide", "CCCCCCSSCCCCCC"],
    ["3-hydroxypropyl disulfide", "OCCCSSCCCO"],
    ["hexylmercaptan", "CCCCCCS"],
    ["3-methylphenylisocyanate", "Cc1cccc(N=C=O)c1"],
    ["di(3-pyridyl)disulfide", "c1cncc(c1)SSc1cccnc1"],
    ["methylhexylsulfide", "CSCCCCCC"],
    ["ethyl-n-hexyl ketone", "CCCCCCC(=O)CC"],
    ["1-hexyl-2-thiourea", "CCCCCCNC(N)=S"],
    ["octanoylcholine", "CCCCCCCC(=O)OCC[N+](C)(C)C"],
    ["N-octanoyl ethanolamine", "CCCCCCCC(=O)NCCO"],
    ["ethylene glycol hexyl ether", "CCCCCCOCCO"],
    ["triethylene glycol monoethyl ether", "CCOCCOCCOCCO"],
    ["diethylene glycol diethyl ether", "CCOCCOCCOCC"],
  ]);
});

describe("a group without a place before an oxoalkyl", () => {
  // P-65.6.3.2.3, P-66.1.1.4: the ester or the amide first
  are([
    ["(ethoxy-2-oxoethyl)benzene", "CCOC(=O)Cc1ccccc1", "CCOC(C=O)c1ccccc1"],
    ["(amino-2-oxoethyl)benzene", "NC(=O)Cc1ccccc1", "NC(C=O)c1ccccc1"],
    ["4-{[(2,5-dioxopyrrolidin-1-yl)oxy]-2-oxoethyl}benzoic acid", "OC(=O)c1ccc(cc1)CC(=O)ON1C(=O)CCC1=O", "OC(=O)c1ccc(cc1)C(C=O)ON1C(=O)CCC1=O"],
    ["(chloro-2-oxoethyl)benzene", "ClC(C=O)c1ccccc1"],
  ]);
  it("(anilino-3-oxopropyl)benzene", () => expect(read("(anilino-3-oxopropyl)benzene")[0]).toBe(of("O=C(Nc1ccccc1)CCc1ccccc1")));
});
