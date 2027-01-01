/** Acids by their names in general use and by older ways of writing a chain, by themselves and as the acyl groups on coenzyme A (P-65.1.1.2.2, P-65.1.7.3.1, P-105). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const one = (name: string): string => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.length === 1 ? r.readings[0].identity : `${r.readings.length} readings`;
};
const is = (smiles: string) => identity(smilesInput(smiles)).text;
const only = (names: readonly (readonly [string, string])[]) => it.each(names.map(([n, s]) => [n, s]))("%s", (name, smiles) => expect(one(name)).toBe(is(smiles)));

describe("acids by their names in general use, with what is named after them", () => {
  only([
    ["methyl melissate", `COC(=O)${"C".repeat(29)}`],
    ["lacceroic acid", `OC(=O)${"C".repeat(31)}`],
    ["ethyl phytanate", "CCOC(=O)CC(C)CCCC(C)CCCC(C)CCCC(C)C"],
    ["pristanic acid", "OC(=O)C(C)CCCC(C)CCCC(C)CCCC(C)C"],
    // (11E; cis-vaccenic acid is the other one)
    ["vaccenic acid", "OC(=O)CCCCCCCCC/C=C/CCCCCC"],
    ["methyl cis-vaccenate", "COC(=O)CCCCCCCCC/C=C\\CCCCCC"],
    ["clupanodonic acid", "OC(=O)CCCCC/C=C\\C/C=C\\C/C=C\\C/C=C\\C/C=C\\CC"],
    // (12R: of OH, the chain with the double bond, the hexyl group and H, as castor oil has it)
    ["ricinoleoyl chloride", "ClC(=O)CCCCCCC/C=C\\C[C@H](O)CCCCCC"],
    ["methyl geranate", "COC(=O)/C=C(C)/CCC=C(C)C"],
    ["(2Z)-geranic acid", "OC(=O)/C=C(C)\\CCC=C(C)C"],
    ["neric acid", "OC(=O)/C=C(C)\\CCC=C(C)C"],
    // (as farnesol, a mixture of four by its word alone)
    ["farnesoic acid", "OC(=O)C=C(C)CCC=C(C)CCC=C(C)C"],
    ["methyl all-trans-farnesoate", "COC(=O)/C=C(C)/CC/C=C(C)/CCC=C(C)C"],
    ["citramalic acid", "OC(=O)C(C)(O)CC(=O)O"],
    ["N-methylmalonamic acid", "OC(=O)CC(=O)NC"],
    ["ethyl dihydroferulate", "CCOC(=O)CCc1cc(OC)c(O)cc1"],
    ["hydrocaffeic acid", "OC(=O)CCc1cc(O)c(O)cc1"],
    ["hydrosinapoyl chloride", "ClC(=O)CCc1cc(OC)c(O)c(OC)c1"],
  ]);
  it("reads vaccenoyl on glycerol, whose side the word leaves out, as the cis group first and then the trans one", () => {
    const r = readName("2-vaccenoylglycerol");
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([is("OCC(CO)OC(=O)CCCCCCCCC/C=C\\CCCCCC"), is("OCC(CO)OC(=O)CCCCCCCCC/C=C/CCCCCC")]);
    expect(one("2-trans-vaccenoylglycerol")).toBe(is("OCC(CO)OC(=O)CCCCCCCCC/C=C/CCCCCC"));
  });
  // (the amine is on the carbon the letter says; the alanine with a phenyl group there is the other meaning)
  it("reads (S)-beta-phenylalanine as the beta-amino acid first", () => {
    const r = readName("(S)-beta-phenylalanine");
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([is("OC(=O)C[C@H](N)c1ccccc1"), is("N[C@@H](Cc1ccccc1)C(=O)O")]);
  });
});

describe("a chain with a methyl group on its last carbon but one, by all its carbons", () => {
  only([
    ["isotetradecanoic acid", "OC(=O)CCCCCCCCCCC(C)C"],
    ["methyl 3-hydroxyisoundecanoate", "COC(=O)CC(O)CCCCCC(C)C"],
    ["isostearoyl chloride", "ClC(=O)CCCCCCCCCCCCCCC(C)C"],
    ["(E)-isododec-2-enoic acid", "OC(=O)/C=C/CCCCCCC(C)C"],
  ]);
  it.each(["isooctanoic acid", "isodecanoic acid", "isohexadecane"])("a mixture or another compound in commerce is not read: %s", (name) => expect(readName(name)).toHaveProperty("stopped"));
});

describe("the sides and letters of a chain's double bonds as older names write them", () => {
  only([
    ["2E-octenoic acid", "OC(=O)/C=C/CCCCC"],
    ["E-hept-2-enal", "O=C/C=C/CCCC"],
    ["2-trans-octenal", "O=C/C=C/CCCCC"],
    ["2-trans,4-cis-octadienoic acid", "OC(=O)/C=C/C=C\\CCC"],
    ["(2-trans,6-trans)-nona-2,6-dienoic acid", "OC(=O)/C=C/CC/C=C/CC"],
    ["trans-2,cis-6-nonadienal", "O=C/C=C/CC/C=C\\CC"],
    ["cis,trans-3,5-decadienoyl chloride", "ClC(=O)C/C=C\\C=C\\CCCC"],
    ["3-oxo-(9Z)-tetradec-9-enoic acid", "OC(=O)CC(=O)CCCCC/C=C\\CCCC"],
    ["cyclohex-1,3-diene", "C1=CC=CCC1"],
    ["cyclohept-1,4-diene-1-carboxylic acid", "OC(=O)C1=CCC=CCC1"],
  ]);
  it("a ring's cis and trans are no double bond's", () => expect(readName("2-trans-cyclohexene")).toHaveProperty("stopped"));
});

describe("the steroids' acids without the place of the acid group", () => {
  const same = (name: string, placed: string) => it(`${name} is ${placed}`, () => {
    expect(readName(placed)).toHaveProperty("readings");
    expect(one(name)).toBe(one(placed));
  });
  same("3alpha-hydroxy-5beta-cholestanoic acid", "3alpha-hydroxy-5beta-cholestan-26-oic acid");
  same("methyl 3beta-hydroxycholest-5-enoate", "methyl 3beta-hydroxycholest-5-en-26-oate");
  same("3alpha,6alpha-dihydroxy-5beta-cholanoyl chloride", "3alpha,6alpha-dihydroxy-5beta-cholan-24-oyl chloride");
  same("3alpha-hydroxy-5beta-cholanamide", "3alpha-hydroxy-5beta-cholan-24-amide");
});

describe("these acyl groups on coenzyme A", () => {
  const coa = (acyl: string) => `O(C[C@H]9O[C@@H](n7cnc8c(N)ncnc78)[C@H](O)[C@@H]9OP(=O)(O)O)P(=O)(O)OP(=O)(O)OCC(C)(C)[C@@H](O)C(=O)NCCC(=O)NCCS${acyl}`;
  it.each([
    ["phytanoyl-CoA", "C(=O)CC(C)CCCC(C)CCCC(C)CCCC(C)C"],
    ["3-hydroxyisododecanoyl-CoA", "C(=O)CC(O)CCCCCCC(C)C"],
    ["2-trans-nonenoyl-CoA", "C(=O)/C=C/CCCCCC"],
    ["dihydroferuloyl-coenzyme A", "C(=O)CCc1cc(OC)c(O)cc1"],
    ["cyclohex-1,3-dienecarbonyl-CoA", "C(=O)C1=CC=CCC1"],
    ["malonamoyl-CoA", "C(=O)CC(=O)N"],
    // (the thiol is on the carboxyl group that is not beside the carbon with OH)
    ["(3S)-citramalyl-CoA", "C(=O)C[C@](C)(O)C(=O)O"],
    // (OH, then the free acid on the carbon, then the arm with the thioester, whose S goes before the other arm's O)
    ["(3S)-Citryl-CoA", "C(=O)C[C@](O)(C(=O)O)CC(=O)O"],
    ["benzoyl acetyl-CoA", "C(=O)CC(=O)c1ccccc1"],
    ["benzoylformyl-CoA", "C(=O)C(=O)c1ccccc1"],
    ["salicoyl-CoA", "C(=O)c1c(O)cccc1"],
    ["biotinyl-CoA", "C(=O)CCCC[C@@H]1SC[C@@H]2NC(=O)N[C@H]12"],
  ])("%s", (name, acyl) => expect(one(name)).toBe(is(coa(acyl))));
  it("with the steroid's acid", () => {
    expect(readName("3alpha-hydroxy-5beta-cholestan-26-oyl-CoA")).toHaveProperty("readings");
    expect(one("3alpha-hydroxy-5beta-cholestanoyl-CoA")).toBe(one("3alpha-hydroxy-5beta-cholestan-26-oyl-CoA"));
  });
});
