import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { drafted, writeName } from "./write";

const written = (smiles: string) => writeName(smilesInput(smiles));
/** The one compound a name is read as, or what stopped it. */
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const same = (smiles: string) => [identity(smilesInput(smiles)).text];

/** Like rings joined in a row (P-28), each name worked out by hand from its rule. */
const PREFERRED: [string, string, string][] = [
  ["P-28.2.1", "1,1'-biphenyl", "c1ccc(-c2ccccc2)cc1"],
  ["P-28.2.1", "1,1'-bi(cyclohexane)", "C1CCC(C2CCCCC2)CC1"],
  ["P-28.2.1", "1,2'-binaphthalene", "c1ccc2cc(-c3cccc4ccccc34)ccc2c1"],
  ["P-28.2.1", "4,4'-bipiperidine", "C1CC(C2CCNCC2)CCN1"],
  ["P-28.2.1", "4,4'-di-tert-butyl-2,2'-bipyridine", "CC(C)(C)c1ccnc(-c2cc(C(C)(C)C)ccn2)c1"],
  // (hydrogen only where the junctions leave it needed, at the front)
  ["P-28.2.3", "1,1'-bipyrrole", "c1ccn(-n2cccc2)c1"],
  ["P-28.2.3", "1H,1'H-2,2'-bipyrrole", "c1c[nH]c(-c2ccc[nH]2)c1"],
  ["P-28.2.3", "1H,1'H-1,1'-biindene", "C1(C2C=Cc3ccccc23)C=Cc2ccccc12"],
  // (three and more: the lowest places, then the lowest in the order they are cited)
  ["P-28.3.1", "1^2,2^2:2^6,3^2-terpyridine", "c1ccnc(-c2cccc(-c3ccccn3)n2)c1"],
  ["P-28.3.1", "1^3,2^3:2^5,3^4-terpyridine", "c1cncc(-c2cncc(-c3ccncc3)c2)c1"],
  ["P-28.3.1", "1^1,2^1:2^2,3^1-tercyclopropane", "C1CC1C1CC1C1CC1"],
  ["P-28.3.2", "1^1,2^1:2^3,3^1:3^3,4^1-quaterphenyl", "c1ccc(-c2cccc(-c3cccc(-c4ccccc4)c3)c2)cc1"],
  // (of two rings the one joined at the lower place has no primes, wherever the suffix is)
  ["P-28.2.1", "[1,2'-binaphthalen]-3'-ol", "c1ccc2c(-c3cc4ccccc4cc3O)cccc2c1"],
  // (an ending stands after square brackets, and a vowel is given up inside them)
  ["P-63.1.2", "[1,1'-bi(cyclohexan)]-1-ol", "OC1(C2CCCCC2)CCCCC1"],
  ["P-63.1.2", "[1,1'-binaphthalene]-2,2'-diol", "Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12"],
  ["P-63.1.2", "[1^1,2^1:2^4,3^1-terphenyl]-1^2,1^6,2^3,2^5-tetrol", "Oc1cccc(O)c1-c1cc(O)c(-c2ccccc2)c(O)c1"],
  ["P-65.1.2.2.2", "[2,2'-bipyridine]-4,4'-dicarboxylic acid", "OC(=O)c1ccnc(-c2cc(C(=O)O)ccn2)c1"],
  ["P-66.5.1.1.3", "4'-hydroxy[1,1'-biphenyl]-4-carbonitrile", "N#Cc1ccc(-c2ccc(O)cc2)cc1"],
  ["P-29.3.5", "([1,1'-biphenyl]-4-yl)acetic acid", "OC(=O)Cc1ccc(-c2ccccc2)cc1"],
  ["P-29.3.5", "2-(2-fluoro[1,1'-biphenyl]-4-yl)propanoic acid", "CC(C(=O)O)c1ccc(-c2ccccc2)c(F)c1"],
];

describe("like rings joined in a row", () => {
  it.each(PREFERRED)("%s: %s is written and read", (_, name, smiles) => {
    expect(written(smiles)).toEqual({ name, preferred: true });
    expect(read(name)).toEqual(same(smiles));
  });

  it.each([
    ["biphenyl", "c1ccc(-c2ccccc2)cc1"],
    ["biphenyl-4-ol", "Oc1ccc(-c2ccccc2)cc1"],
    ["4'-chloro-[1,1'-biphenyl]-4-ol", "Oc1ccc(-c2ccc(Cl)cc2)cc1"],
    ["2,2'-bipyridyl", "c1ccnc(-c2ccccn2)c1"],
    ["1,1'-bi(cyclopropyl)", "C1CC1C1CC1"],
    ["1,1':4',1''-terphenyl", "c1ccc(-c2ccc(-c3ccccc3)cc2)cc1"],
    ["2,2'-bi-1,3-thiazole", "c1csc(-c2nccs2)n1"],
    ["2,2'-bipyrrole", "c1c[nH]c(-c2ccc[nH]2)c1"],
    ["[2,3'-bipyridin]-2'(1'H)-one", "O=c1[nH]cccc1c1ccccn1"],
  ])("%s is read", (name, smiles) => expect(read(name)).toEqual(same(smiles)));

  it("does not read places that join no row", () => {
    for (const name of ["1,2-biphenyl", "1,1'-terphenyl", "1,7'-biphenyl", "1',1-biphenyl", "bipyridine"]) expect(typeof read(name), name).toBe("string");
  });

  it("is not said to be preferred beside another ring, nor where rings hydrogenated in part are named each by itself", () => {
    expect(written("c1ccc(Oc2ccccc2-c2ccccc2)cc1")).toEqual({ name: "2-phenoxy-1,1'-biphenyl", preferred: false });
    expect(written("O=C(Nc1ccc(-c2ccccc2)cc1)c1ccccc1")).toMatchObject({ preferred: false });
    // (hydrogenated in part, with no name as a row: each ring by itself)
    expect(written("C1(C2=CCCCC2)=CCCCC1")).toEqual({ name: "1-(cyclohex-1-en-1-yl)cyclohex-1-ene", preferred: false });
    // (rings of two kinds are a parent and its group)
    expect(written("c1ccc(C2CCCCC2)cc1")).toEqual({ name: "cyclohexylbenzene", preferred: true });
  });
});
