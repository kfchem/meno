import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};
const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const PENAM = (six: string, two: string, three: string, one = "4-thia", oxo = "") => `(${[three && "2S", "5R", six && "6R"].filter(Boolean).join()})-${two}7-oxo-${oxo}${six}${one}-1-azabicyclo[3.2.0]heptane${three}`;

describe("names on penam and cepham (P-101.2.7, P-101.6.6, P-101.7.1)", () => {
  /** The systematic names have their own numbers: nitrogen 1, and penam's 3 is 2, its 2 is 3. Hands by the sequence rule on the figure. */
  it.each([
    ["penam", "(5R)-4-thia-1-azabicyclo[3.2.0]heptan-7-one"],
    ["5beta-penam", "(5S)-4-thia-1-azabicyclo[3.2.0]heptan-7-one"],
    ["cepham", "(6R)-5-thia-1-azabicyclo[4.2.0]octan-8-one"],
    ["2,3-didehydropenam", "(5R)-4-thia-1-azabicyclo[3.2.0]hept-2-en-7-one"],
    ["penem", "(5R)-4-thia-1-azabicyclo[3.2.0]hept-2-en-7-one"],
    ["pen-2-em-3-carboxylic acid", "(5R)-7-oxo-4-thia-1-azabicyclo[3.2.0]hept-2-ene-2-carboxylic acid"],
    ["2,2-dimethylpenam-3alpha-carboxylic acid", PENAM("", "3,3-dimethyl-", "-2-carboxylic acid")],
    ["6beta-amino-2,2-dimethylpenam-3alpha-carboxylic acid", PENAM("", "6-amino-3,3-dimethyl-", "-2-carboxylic acid").replace("5R", "5R,6R")],
    ["sodium 2,2-dimethyl-6beta-(2-phenylacetamido)penam-3alpha-carboxylate", "sodium (2S,5R,6R)-3,3-dimethyl-7-oxo-6-(2-phenylacetamido)-4-thia-1-azabicyclo[3.2.0]heptane-2-carboxylate"],
    ["methyl 2,2-dimethylpenam-3alpha-carboxylate", "methyl (2S,5R)-3,3-dimethyl-7-oxo-4-thia-1-azabicyclo[3.2.0]heptane-2-carboxylate"],
    ["7beta-amino-3-methyl-3,4-didehydrocepham-4-carboxylic acid", "(6R,7R)-7-amino-3-methyl-8-oxo-5-thia-1-azabicyclo[4.2.0]oct-2-ene-2-carboxylic acid"],
    ["7beta-amino-3-methyl-3-cephem-4-carboxylic acid", "(6R,7R)-7-amino-3-methyl-8-oxo-5-thia-1-azabicyclo[4.2.0]oct-2-ene-2-carboxylic acid"],
    ["(6R,7R)-7-amino-3-methylceph-3-em-4-carboxylic acid", "(6R,7R)-7-amino-3-methyl-8-oxo-5-thia-1-azabicyclo[4.2.0]oct-2-ene-2-carboxylic acid"],
    ["ceph-2-em", "(6R)-5-thia-1-azabicyclo[4.2.0]oct-3-en-8-one"],
  ])("%s", (name, systematic) => {
    expect(typeof read(systematic)).not.toBe("string");
    expect(read(name)).toEqual(read(systematic));
  });

  /** Carbon or oxygen in place of the sulfur keeps the numbers and how the centre 5 stands (P-101.4.3, P-101.4.4). */
  it.each([
    ["1-carbapenam", "(5R)-1-azabicyclo[3.2.0]heptan-7-one"],
    ["2,3-didehydro-1-carbapenam-3-carboxylic acid", "(5R)-7-oxo-1-azabicyclo[3.2.0]hept-2-ene-2-carboxylic acid"],
    ["carbapenem-3-carboxylic acid", "(5R)-7-oxo-1-azabicyclo[3.2.0]hept-2-ene-2-carboxylic acid"],
    ["1-carbapen-2-em", "(5R)-1-azabicyclo[3.2.0]hept-2-en-7-one"],
    ["1-oxapenam", "(5R)-4-oxa-1-azabicyclo[3.2.0]heptan-7-one"],
  ])("%s", (name, systematic) => {
    expect(typeof read(systematic)).not.toBe("string");
    expect(read(name)).toEqual(read(systematic));
  });

  it("reads the oxides of the sulfur, before the parent and after the name", () => {
    const sulfone = [key("O=C1C[C@@H]2N1[C@@H](C(=O)O)C(C)(C)S2(=O)=O")];
    expect(read("2,2-dimethyl-1,1-dioxidopenam-3alpha-carboxylic acid")).toEqual(sulfone);
    expect(read("2,2-dimethylpenam-3alpha-carboxylic acid 1,1-dioxide")).toEqual(sulfone);
    expect(read("1-oxidopenam")).toEqual(read("penam 1-oxide"));
    expect(typeof read("1,1,1-trioxidopenam")).toBe("string");
  });

  it("does not guess: a cephem whose double bond has no place, carbon for the nitrogen of two rings or for a carbon", () => {
    for (const name of ["cephem", "3-methylcephem-4-carboxylic acid", "4-carbapenam", "2-carbapenam", "1-thiapenam"]) expect(typeof read(name), name).toBe("string");
  });
});
