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

  it.each([
    ["3-pyridinemethanol", ["OCc1cccnc1"]],
    ["pyridine-3-methanol", ["OCc1cccnc1"]],
    ["2-thiopheneacetic acid", ["OC(=O)Cc1cccs1"]],
    ["4-thiazoleethanol", ["OCCc1cscn1"]],
    ["cyclohexanemethanol", ["OCC1CCCCC1"]],
    ["1H-indole-3-acetic acid", ["OC(=O)Cc1c[nH]c2ccccc12"]],
    ["naphthalene-2-propanol", ["OCCCc1ccc2ccccc2c1"]],
    ["1,3-thiazole-2-acetic acid", ["OC(=O)Cc1nccs1"]],
    ["5,6-dimethyl-2H-isoindole-2-acetic acid", ["OC(=O)Cn1cc2cc(C)c(C)cc2c1"]],
    ["naphthalene-2,3-diacetic acid", ["OC(=O)Cc1cc2ccccc2cc1CC(=O)O"]],
    ["1,4-benzenedimethanol", ["OCc1ccc(CO)cc1"]],
    ["4-methylbenzeneacetic acid", ["OC(=O)Cc1ccc(C)cc1"]],
    ["ethyl 2-thiopheneacetate", ["CCOC(=O)Cc1cccs1"]],
    ["2-furanmethanethiol", ["SCc1ccco1"]],
    ["4-morpholineethanesulfonic acid", ["OS(=O)(=O)CCN1CCOCC1"]],
    ["4-morpholineethanol", ["OCCN1CCOCC1"]],
    ["2-thiopheneethylamine", ["NCCc1cccs1"]],
    ["3-pyridineacetonitrile", ["N#CCc1cccnc1"]],
    ["N,N-dimethylbenzenemethanamine", ["CN(C)Cc1ccccc1"]],
    ["2-oxo-1-pyrrolidineacetamide", ["NC(=O)CN1CCCC1=O"]],
    ["benzene-1,3,5-triacetic acid", ["OC(=O)Cc1cc(CC(=O)O)cc(CC(=O)O)c1"]],
    ["pyridinemethanol", ["OCc1ccccn1", "OCc1cccnc1", "OCc1ccncc1"]],
    ["ethanemethanol", []],
  ] as [string, string[]][])("a ring and a chain with its group, each by its own name (P-15.6.1): %s", (name, structures) => {
    expect(read(name)).toEqual(structures.map(key));
  });

  it.each([
    ["isoxazole-4-boronic acid", ["OB(O)c1cnoc1"]],
    ["pyridine-3-boronic acid", ["OB(O)c1cccnc1"]],
    ["7-azaindole", ["c1cnc2[nH]ccc2c1"]],
    ["4-azaindole", ["c1cnc2cc[nH]c2c1"]],
    ["5-azaindole", ["c1cc2[nH]ccc2cn1"]],
    ["6-azaindole", ["c1cc2cc[nH]c2cn1"]],
    ["3-bromo-7-azaindole", ["Brc1c[nH]c2ncccc12"]],
    ["N,O-dimethylhydroxylamine", ["CNOC"]],
    ["phenyl isothiocyanate", ["S=C=Nc1ccccc1"]],
    ["methyl isothiocyanate", ["CN=C=S"]],
    ["4-chlorophenyl isocyanate", ["O=C=Nc1ccc(Cl)cc1"]],
  ] as [string, string[]][])("boronic acid as an ending, the azaindoles, and words of their own: %s", (name, structures) => {
    expect(read(name)).toEqual(structures.map(key));
  });
});

describe("short words on bottles", () => {
  it.each([
    ["indole-3-carboxaldehyde", "O=Cc1c[nH]c2ccccc12"],
    ["cyclopropanecarboxaldehyde", "O=CC1CC1"],
    ["2-thiopheneacetyl chloride", "O=C(Cl)Cc1cccs1"],
    ["benzenepropionyl chloride", "O=C(Cl)CCc1ccccc1"],
    ["phenylacetyl chloride", "O=C(Cl)Cc1ccccc1"],
    ["Ac-L-alanine", "C[C@H](NC(C)=O)C(=O)O"],
    ["Bz-glycine", "O=C(NCC(=O)O)c1ccccc1"],
    ["Ms-glycine", "CS(=O)(=O)NCC(=O)O"],
    ["Ts-glycine", "Cc1ccc(cc1)S(=O)(=O)NCC(=O)O"],
    ["Trt-glycine", "OC(=O)CNC(c1ccccc1)(c1ccccc1)c1ccccc1"],
  ])("%s", (name, structure) => expect(read(name)).toEqual([key(structure)]));
  it("the letters of a group are read before an amino acid only", () => {
    expect(read("Ac-benzene")).toEqual([]);
    expect(read("1-Ts-piperidine")).toEqual([]);
  });
});
