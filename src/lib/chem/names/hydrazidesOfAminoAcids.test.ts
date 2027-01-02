import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { readName } from "./read";
import { writeNames } from "./write";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => x.identity);
};
const names = (smiles: string): string[] => {
  const r = writeNames(fromSmiles(smiles) as never) as { names?: { name: string }[] };
  return (r.names ?? []).map((n) => n.name);
};
const isHydrazide = (n: string) => /ohydrazide$/.test(n);

/** Names put together by hand from P-66.3.1.2.4, P-103.2.7 and, for the letters of the nitrogens, P-66.3.3.1. */
describe("the hydrazide of an amino acid by its own ending", () => {
  it.each([
    ["glycinohydrazide", "NCC(=O)NN"],
    ["L-alaninohydrazide", "C[C@H](N)C(=O)NN"],
    ["D-tryptophanohydrazide", "N[C@H](Cc1c[nH]c2ccccc12)C(=O)NN"],
    ["L-prolinohydrazide", "O=C(NN)[C@@H]1CCCN1"],
    ["N'-phenyl-L-alaninohydrazide", "C[C@H](N)C(=O)NNc1ccccc1"],
    ["N2-methyl-L-valinohydrazide", "CC(C)[C@H](NC)C(=O)NN"],
    ["glycyl-L-alaninohydrazide", "NCC(=O)N[C@@H](C)C(=O)NN"],
    ["glycylglycinohydrazide", "NCC(=O)NCC(=O)NN"],
    ["glycyl-N',N'-dimethyl-L-alaninohydrazide", "NCC(=O)N[C@@H](C)C(=O)NN(C)C"],
    ["glycyl-N'-benzylidene-L-alaninohydrazide", "NCC(=O)N[C@@H](C)C(=O)NN=Cc1ccccc1"],
  ])("%s is read and written", (name, smiles) => {
    expect(read(name)).toEqual([identity(fromSmiles(smiles) as never).text]);
    expect(names(smiles)).toContain(name);
  });
  it("reads a group on the nearer nitrogen", () => {
    expect(read("N1-methyl-L-valinohydrazide")).toEqual([identity(fromSmiles("CC(C)[C@H](N)C(=O)N(C)N") as never).text]);
  });
  it.each([
    // (no number is said for that nitrogen of one hydrazide beside N2: P-66.3.3.2)
    ["a group on the nearer nitrogen", "NCC(=O)N[C@@H](C)C(=O)N(C)N"],
    // (P-66.3.3.3)
    ["an acyl group on the far one", "NCC(=O)N[C@@H](C)C(=O)NNC(C)=O"],
    // (an amide goes before a hydrazide, P-41)
    ["an amide beside it", "CC(=O)N[C@@H](C)C(=O)NN"],
    // (the word alone is taken for the L form, P-103.1.3)
    ["no hand", "CC(N)C(=O)NN"],
  ])("with %s has its systematic name alone, and no amino group on an amide", (_, smiles) => {
    const all = names(smiles);
    expect(all.length).toBeGreaterThan(0);
    expect(all.filter((n) => /alanin/.test(n) || (isHydrazide(n) && /glycyl/.test(n)))).toEqual([]);
  });
  it("leaves a nitroso group on an amide, which is no hydrazide", () => {
    expect(names("NCC(=O)N[C@@H](C)C(=O)NN=O")).toContain("glycyl-N1-nitroso-L-alaninamide");
  });
});
