import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const of = (...smiles: string[]) => smiles.map((s) => identity(fromSmiles(s) as never).text);

describe("a group right before an acyl word is on the acyl group", () => {
  it.each([
    ["N-chloroacetylglycine", "OC(=O)CNC(=O)CCl"],
    ["N-phenylacetylglycine", "OC(=O)CNC(=O)Cc1ccccc1"],
    ["N-chloroacetyl-L-leucine", "CC(C)C[C@@H](C(=O)O)NC(=O)CCl"],
    ["phenylacetylglycine", "OC(=O)CNC(=O)Cc1ccccc1"],
    ["trifluoroacetyl-L-proline", "OC(=O)[C@@H]1CCCN1C(=O)C(F)(F)F"],
    ["4-chlorobenzoyl-L-alanine", "C[C@@H](C(=O)O)NC(=O)c1ccc(Cl)cc1"],
    ["4-methoxyphenylacetyl-L-alanine", "C[C@@H](C(=O)O)NC(=O)Cc1ccc(OC)cc1"],
    ["N-chloroacetylaniline", "ClCC(=O)Nc1ccccc1"],
    ["1-phenylacetylpiperidine", "O=C(Cc1ccccc1)N1CCCCC1"],
    ["4-trifluoroacetylpyridine", "FC(F)(F)C(=O)c1ccncc1"],
    ["2-bromoacetylpyridine", "BrCC(=O)c1ccccn1"],
    ["chloroacetylbenzene", "ClCC(=O)c1ccccc1"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(of(smiles)));

  it("is each way the places of the ring allow", () => {
    expect(read("trifluoroacetylthiophene")).toEqual(of("FC(F)(F)C(=O)c1cccs1", "FC(F)(F)C(=O)c1ccsc1"));
    expect(read("trifluoroacetylimidazole")).toEqual(of("FC(F)(F)C(=O)n1ccnc1", "FC(F)(F)C(=O)c1ncc[nH]1", "FC(F)(F)C(=O)c1c[nH]cn1", "FC(F)(F)C(=O)c1cnc[nH]1"));
  });
});

it("has a number that the acyl group's own ring needs: 4-nitrobenzoyl, on each place of the parent", () => {
  const on = ["N1CCCCC1", "C1CCCCN1", "C1CCCNC1", "C1CCNCC1"];
  expect(read("4-nitrobenzoylpiperidine")).toEqual(of(...on.map((ring) => `O=[N+]([O-])c2ccc(cc2)C(=O)${ring}`)));
});

describe("both groups on the parent", () => {
  it("is how a name with brackets, places or hyphens says it", () => {
    for (const name of ["N-acetyl-N-chloroglycine", "N-chloro-N-acetylglycine"]) expect(read(name)).toEqual(of("OC(=O)CN(Cl)C(C)=O"));
    expect(read("3-chloro-4-acetylpyridine")).toEqual(of("CC(=O)c1ccncc1Cl"));
  });
  it("is the one reading where the group would have made the acyl chain longer", () => expect(read("N-methylacetylglycine")).toEqual(of("OC(=O)CN(C)C(C)=O")));
  it("stands beside, after the other, where a name can be meant so", () => {
    expect(read("4-bromoacetylbenzene")).toEqual(of("BrCC(=O)c1ccccc1", "CC(=O)c1ccc(Br)cc1", "CC(=O)c1cccc(Br)c1", "CC(=O)c1ccccc1Br"));
    const first = [["aminobenzoylpyridine", "Nc1ccccc1C(=O)c1ccccn1", "Nc1cnccc1C(=O)c1ccccc1"], ["N-methylbenzoylaniline", "O=C(Nc1ccccc1)c1ccccc1C", "CN(c1ccccc1)C(=O)c1ccccc1"], ["dimethoxyacetylbenzene", "COC(OC)C(=O)c1ccccc1", "COc1cc(C(C)=O)ccc1OC"]];
    for (const [name, whole, apart] of first) {
      const all = read(name);
      expect(all[0]).toBe(of(whole)[0]);
      expect(all.slice(1)).toContain(of(apart)[0]);
    }
  });
  it("is never given for a halogen without a number, whatever the order of letters", () => {
    expect(read("trifluoromethanesulfonylimidazole")).toEqual(of("FC(F)(F)S(=O)(=O)n1ccnc1", "FC(F)(F)S(=O)(=O)c1ncc[nH]1", "FC(F)(F)S(=O)(=O)c1c[nH]cn1", "FC(F)(F)S(=O)(=O)c1cnc[nH]1"));
  });
  it("is never given on an amino acid beside the other without N-", () => expect(read("aminobenzoylglycine")).toEqual(of("Nc1ccccc1C(=O)NCC(=O)O", "Nc1cccc(c1)C(=O)NCC(=O)O", "Nc1ccc(cc1)C(=O)NCC(=O)O")));
});

describe("N- before a group and an acyl word that has more than one place for it", () => {
  const on = (x: string, n: string) => ["c1ccccc1" + x, "c1cccc(c1)" + x, "c1ccc(cc1)" + x].map((ring) => `${n}C(=O)${ring}`);
  it("is the nitrogen's first for a hydrocarbon group, and the ring's after", () => {
    expect(read("N-methylbenzoylglycine")).toEqual(of("CN(CC(=O)O)C(=O)c1ccccc1", ...on("C", "OC(=O)CN")));
    expect(read("N-ethylbenzoylglycine")).toEqual(of("CCN(CC(=O)O)C(=O)c1ccccc1", ...on("CC", "OC(=O)CN")));
    expect(read("N-cyclohexylbenzoylglycine")[0]).toBe(of("C1CCCCC1N(CC(=O)O)C(=O)c1ccccc1")[0]);
  });
  it("is the ring's first for any other group", () => {
    expect(read("N-aminobenzoylglycine")).toEqual(of(...on("N", "OC(=O)CN"), "NN(CC(=O)O)C(=O)c1ccccc1"));
    expect(read("N-chlorobenzoylglycine")).toEqual(of(...on("Cl", "OC(=O)CN"), "ClN(CC(=O)O)C(=O)c1ccccc1"));
  });
  it("is the ring's alone where the nitrogen has no room for both", () => expect(read("N-methylbenzoyl-L-proline")).toEqual(of(...["c2ccccc2C", "c2cccc(C)c2", "c2ccc(C)cc2"].map((r) => `OC(=O)[C@@H]1CCCN1C(=O)${r}`))));
});

describe("a group before a word in use that begins with an acyl word is on that word", () => {
  it.each([
    ["chloroacetylacetone", "CC(=O)C(Cl)C(C)=O", "ClCC(=O)CC(C)=O"],
    ["3-chloroacetylacetone", "CC(=O)C(Cl)C(C)=O"],
    ["methylacetylacetone", "CC(=O)C(C)C(C)=O", "CCC(=O)CC(C)=O"],
    ["trifluoroacetylacetone", "FC(F)(F)C(=O)CC(C)=O"],
    ["hexafluoroacetylacetone", "FC(F)(F)C(=O)CC(=O)C(F)(F)F"],
    ["ethyl chloroacetoacetate", "CCOC(=O)C(Cl)C(C)=O", "CCOC(=O)CC(=O)CCl"],
    ["5-chloroacetylsalicylic acid", "CC(=O)Oc1ccc(Cl)cc1C(=O)O"],
  ])("%s", (name, ...smiles) => expect(read(name)).toEqual(of(...smiles)));
});
