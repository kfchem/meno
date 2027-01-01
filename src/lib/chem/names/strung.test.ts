import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const of = (...smiles: string[]) => smiles.map((s) => identity(fromSmiles(s) as never).text);

// (the rules put a group on a group in brackets, P-16.5.1.1, and two groups on one place too, P-16.5.1.3: without, each is meant for the next one)
describe("groups strung together without their brackets: each on the one right after it", () => {
  it.each([
    ["3-(carboxymethylamino)pentanoic acid", "CCC(CC(=O)O)NCC(=O)O", "CCC(CC(=O)O)N(C)C(=O)O"],
    ["hydroxymethylcarbamic acid", "OCNC(=O)O", "CN(O)C(=O)O"],
    ["5-hydroxymethyl-2-methylpyridine", "Cc1ccc(CO)cn1", "Cc1ncc(O)cc1C"],
    ["2-chloroethylbenzene", "ClCCc1ccccc1", "CCc1ccccc1Cl"],
    ["S-carboxymethylcysteine", "NC(CSCC(=O)O)C(=O)O", "CNC(CSC(=O)O)C(=O)O"],
  ])("%s, and both on the parent after that", (name, first, later) => {
    const all = read(name);
    expect(all[0]).toBe(of(first)[0]);
    expect(all.slice(1)).toContain(of(later)[0]);
  });
  it.each([
    ["methylaminoacetic acid", "CNCC(=O)O"],
    ["phenylmethoxyacetic acid", "OC(=O)COCc1ccccc1"],
    ["(phenylmethoxycarbonylamino)acetic acid", "OC(=O)CNC(=O)OCc1ccccc1"],
    ["4-(phenylcarbamoylamino)pyridine", "O=C(Nc1ccccc1)Nc1ccncc1"],
    ["4-methylmercaptophenol", "CSc1ccc(O)cc1"],
    ["4-[(4-methylpiperazin-1-yl)iminomethyl]phenol", "CN1CCN(CC1)N=Cc1ccc(O)cc1"],
    ["3-[(4-hydroxyphenyl)methylamino]pyridine", "Oc1ccc(cc1)CNc1cccnc1"],
  ])("%s", (name, smiles) => expect(read(name)[0]).toBe(of(smiles)[0]));
  it("has the group at the end of a chain first", () => expect(read("4-(hydroxyethylamino)pyridine")).toEqual(of("OCCNc1ccncc1", "CC(O)Nc1ccncc1", "CCN(O)c1ccncc1")));
  it("has a group on an amide's carbon first, its nitrogen being said", () => {
    expect(read("3-[(3-hydroxyphenyl)formamido]pyridine")).toEqual(of("Oc1cccc(c1)C(=O)Nc1cccnc1", "O=CN(c1cccc(O)c1)c1cccnc1"));
    expect(read("3-(phenylacetamido)pyridine")).toEqual(of("O=C(Cc1ccccc1)Nc1cccnc1", "CC(=O)N(c1ccccc1)c1cccnc1"));
    expect(read("3-(methylformamido)pyridine")).toEqual(of("CN(C=O)c1cccnc1"));
    expect(read("3-(trifluoroacetamido)pyridine")).toEqual(of("FC(F)(F)C(=O)Nc1cccnc1"));
  });
});

describe("groups in a row that are each on the parent", () => {
  it.each([
    ["4-(ethylmethylamino)pyridine", "CCN(C)c1ccncc1"],
    ["4-[carboxy(methyl)amino]pyridine", "CN(C(=O)O)c1ccncc1"],
    ["3-[(carboxymethyl)amino]pentanoic acid", "CCC(CC(=O)O)NCC(=O)O"],
    ["4-bromoaminobenzene", "Nc1ccc(Br)cc1"],
    ["N-methylphenylacetamide", "CN(C(C)=O)c1ccccc1"],
    ["N-(pyridin-4-yl)phenylacetamide", "CC(=O)N(c1ccccc1)c1ccncc1"],
    ["(2-chlorophenyl)(4-chlorophenyl)phenylmethanol", "OC(c1ccccc1)(c1ccccc1Cl)c1ccc(Cl)cc1"],
    ["cyclohexyl(hydroxy)phenylacetic acid", "OC(=O)C(O)(C1CCCCC1)c1ccccc1"],
    ["dimethylphenylphosphine", "CP(C)c1ccccc1"],
    ["benzylethyldimethylammonium chloride", "CC[N+](C)(C)Cc1ccccc1.[Cl-]"],
  ])("%s", (name, smiles) => expect(read(name)[0]).toBe(of(smiles)[0]));
});
