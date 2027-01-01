import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;

// P-91.2.1.2.1, P-93.5.1.4.2: one of two double bonds at one carbon has no cis or trans
describe("cis and trans are not said of cumulated double bonds", () => {
  it.each([
    ["trans,trans-hexadienoic acid", ["OC(=O)/C=C/C=C/C"]],
    ["cis,trans-hexadienoic acid", ["OC(=O)/C=C\\C=C\\C"]],
    ["trans-2-butenoic acid", ["OC(=O)/C=C/C"]],
  ])("%s", (name, all) => expect(read(name)).toEqual(all.map(of)));
  it.each(["trans-butadiene", "trans-buta-1,2-diene"])("%s has no such double bond", (name) => expect(read(name)).toEqual(['"trans" does not say which two groups it is about here.']));
  it("of a pentadiene only the one with its double bonds apart has it", () => expect(read("trans-pentadiene")).toEqual([of("C=C/C=C/C")]));
});

// P-16.5.1.1, P-31.1.4.2.4
describe("places general use leaves out, on nitrogen", () => {
  it.each([
    ["N,N-dihydroxyethyl-1-dodecanamine", "CCCCCCCCCCCCN(CCO)CCO"],
    ["N,N-dihydroxyethylaniline", "OCCN(CCO)c1ccccc1"],
    ["hydroxyethyltheophylline", "Cn1c(=O)c2c(ncn2CCO)n(C)c1=O"],
    ["hydroxypropyltheophylline", "CC(O)Cn1cnc2c1c(=O)n(C)c(=O)n2C"],
    ["dihydroxypropyltheophylline", "OCC(O)Cn1cnc2c1c(=O)n(C)c(=O)n2C"],
    ["carboxymethyltheophylline", "Cn1c(=O)c2c(ncn2CC(=O)O)n(C)c1=O"],
  ])("%s", (name, first) => expect(read(name)[0]).toBe(of(first)));
  it("the other places come after it", () => expect(read("hydroxyethyltheophylline").slice(1)).toContain(of("Cn1c(=O)c2[nH]c(CCO)nc2n(C)c1=O")));
  it("a place that is said is the one", () => expect(read("8-(2-hydroxyethyl)theophylline")).toEqual([of("Cn1c(=O)c2[nH]c(CCO)nc2n(C)c1=O")]));
});
