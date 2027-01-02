/** Chains and rings of atoms that are not carbon, and bonding numbers that are not the usual ones: names made by the rules, each with its structure worked out by hand. */
import { describe, expect, test } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const key = (s: string) => identity(smilesInput(s)).text;
const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const NAMES: [string, string, string][] = [
  // hydrides of one atom, and chains of like atoms
  ["P-21.1.1.1", "trimethylazane", "CN(C)C"],
  ["P-21.1.1.1", "ethyl(methyl)sulfane", "CCSC"],
  ["P-21.2.2", "diazane", "NN"],
  ["P-21.2.2", "1-ethyl-3-methyltriazane", "CCNNNC"],
  ["P-21.2.2", "1,4-dimethyltetrasulfane", "CSSSSC"],
  ["P-21.2.2", "1,1,2,2-tetramethyldiphosphane", "CP(C)P(C)C"],
  ["P-21.2.2", "hexamethyldisilane", "C[Si](C)(C)[Si](C)(C)C"],
  ["P-21.2.2", "2,2-dimethyltrisilane", "[SiH3][Si](C)(C)[SiH3]"],
  ["P-22.2.3.1", "hexamethylcyclotrisilane", "C[Si]1(C)[Si](C)(C)[Si]1(C)C"],
  // with double bonds
  ["P-31.1.4", "diethyldiazene", "CCN=NCC"],
  ["P-31.1.4", "ethyl(phenyl)diazene", "CCN=Nc1ccccc1"],
  ["P-68.3.1.4.1", "3-methyl-1-phenyltriaz-1-ene", "CNN=Nc1ccccc1"],
  ["P-68.3.1.4.1", "1,4-dimethyltetraaz-2-ene", "CNN=NNC"],
  ["P-31.1.4", "diphenyldiphosphene", "c1ccccc1P=Pc1ccccc1"],
  ["P-91.2.1.1", "(E)-dimethyldiazene", "C/N=N/C"],
  // suffixes, and as groups
  ["P-66.1.6", "2-phenyldiazene-1-carboxamide", "NC(=O)N=Nc1ccccc1"],
  ["P-29.3.2.2", "4-(3-methyltriazan-1-yl)benzoic acid", "CNNNc1ccc(cc1)C(=O)O"],
  ["P-29.3.2.2", "3-(methyltrisulfanyl)propanoic acid", "CSSSCCC(=O)O"],
  ["P-68.3.1.2.1", "4-(2-phenylhydrazinylidene)cyclohexan-1-one", "O=C1CCC(=NNc2ccccc2)CC1"],
  ["P-15.3.2.1", "4,4'-(diazene-1,2-diyl)dibenzoic acid", "OC(=O)c1ccc(cc1)N=Nc1ccc(cc1)C(=O)O"],
  // two elements in turn
  ["P-21.2.3.1", "1,5-dimethyltrisiloxane", "C[SiH2]O[SiH2]O[SiH2]C"],
  ["P-21.2.3.1", "1,3-dimethyldistannathiane", "C[SnH2]S[SnH2]C"],
  // (chalcogens at the ends, the later element of table 2.4: no ring, whose senior atom is said first)
  ["P-21.2.3.1", "ethyldithioxane", "CCSOS"],
  ["P-21.2.3.1", "1-ethyl-3-phenyldithioxane", "CCSOSc1ccccc1"],
  ["P-21.2.3.1", "diethyldiselenathiane", "CC[Se]S[Se]CC"],
  ["P-21.2.3.1", "1,5-dimethyltrithioxane", "CSOSOSC"],
  ["P-21.2.3.1", "4-(ditelluroxan-1-yl)benzoic acid", "[TeH]O[Te]c1ccc(cc1)C(=O)O"],
  ["P-15.3.2.1", "3,3'-dithioxanediyldibenzoic acid", "OC(=O)c1cccc(c1)SOSc1cccc(c1)C(=O)O"],
  ["P-22.2.2.1.3", "2-ethyl-1,3,5-oxadithiane", "CCC1OCSCS1"],
  ["P-22.2.2.1.3", "5,5-dimethyl-1,2,4-dithiaselenane", "CC1(C)CSSC[Se]1"],
  ["P-22.2.5", "hexamethylcyclotrisiloxane", "C[Si]1(C)O[Si](C)(C)O[Si](C)(C)O1"],
  // bonding numbers
  ["P-21.1.2.1", "pentaphenyl-\u03bb5-phosphane", "c1ccccc1P(c1ccccc1)(c1ccccc1)(c1ccccc1)c1ccccc1"],
  ["P-21.1.2.1", "trimethyl-lambda(5)-phosphanone", "CP(C)(C)=O"],
  // (an oxide's phosphorus keeps its hydrogen: no aldehyde, as the C=O at a chain's end is)
  ["P-74.2.1.4", "diphenyl-\u03bb5-phosphanone", "O=[PH](c1ccccc1)c1ccccc1"],
  ["P-74.2.1.4", "diphenylphosphine oxide", "O=[PH](c1ccccc1)c1ccccc1"],
  ["P-68.3.2.3.1", "phenylphosphanone", "O=Pc1ccccc1"],
  ["P-21.1.2.1", "dichloro(phenyl)-lambda^3-iodane", "ClI(Cl)c1ccccc1"],
  ["P-21.1.2.1", "hexafluoro-lambda6-sulfane", "FS(F)(F)(F)(F)F"],
  ["P-14.1.3", "3-[methyl(oxo)-\u03bb4-sulfanyl]propanoic acid", "CS(=O)CCC(=O)O"],
  ["P-14.1.3", "1-hydroxy-1\u03bb5-phospholan-1-one", "O=P1(O)CCCC1"],
  ["P-15.4.3.2.1", "4-hydroxy-4-oxo-3,5-dioxa-4lambda(5)-phosphaheptan-1-ol", "CCOP(=O)(O)OCCO"],
  ["P-15.4.3.2.1", "5-hydroxy-5-oxo-4,6-dioxa-9-aza-5\u03bb5-phosphadecan-1-oic acid", "CNCCOP(=O)(O)OCCC(=O)O"],
  ["P-23.3.1", "3-methyl-3-oxo-2,4-dioxa-3lambda^5-phosphabicyclo[3.2.1]octane", "CP1(=O)OC2CCC(C2)O1"],
  ["P-14.1.3", "1\u03bb6,2-thiazinane-1,1-dione", "O=S1(=O)CCCCN1"],
  ["P-22.2.3.1", "1-oxo-1\u03bb4-thiacyclododecane", "O=S1CCCCCCCCCCC1"],
  // carbolines: the letter says where the second nitrogen is
  ["P-25.2.1", "1-methyl-9H-\u03b2-carboline", "Cc1nccc2c1[nH]c1ccccc12"],
  ["P-25.2.1", "beta-carboline", "c1nccc2c1[nH]c1ccccc12"],
  ["P-31.1.4", "1-methyl-2,3,4,9-tetrahydro-1H-beta-carboline", "CC1NCCc2c1[nH]c1ccccc12"],
  ["P-31.1.4", "1,2,3,4-tetrahydro-beta-carboline-3-carboxylic acid", "OC(=O)C1NCc2[nH]c3ccccc3c2C1"],
  ["P-25.2.1", "2-methyl-9H-alpha-carboline", "Cc1ccc2c(n1)[nH]c1ccccc12"],
  ["P-31.1.4", "2,3,4,5-tetrahydro-1H-gamma-carboline", "C1NCCc2c1c1ccccc1[nH]2"],
  ["P-25.2.1", "5H-delta-carboline", "c1cnc2c(c1)[nH]c1ccccc12"],
];
describe("read", () => {
  for (const [rule, name, smiles] of NAMES) test(`${rule} ${name}`, () => expect(first(name)).toBe(key(smiles)));
});

describe("not read", () => {
  // ("l5" is not the sign, nitrogen has no five bonds here, and six is no bonding number of phosphorus)
  for (const name of ["l5-phosphane", "trimethyl-\u03bb5-azanone", "\u03bb6-phosphane", "1-methyl-3-oxo-3\u03bb6-phosphabutane", "4-hydroxy-4-oxido-3-oxa-4\u03bb5-phosphaheptane", "3-(oxido-\u03bb4-sulfanyl)propanoic acid", "3-(dioxido-\u03bb6-sulfanyl)propanoic acid", "trisulf-1-ene-5-ol"])
    test(name, () => expect("stopped" in readName(name)).toBe(true));
  test("the anions of phosphinic and sulfinic acids, which have hydrogen on the atom and =O, are", () => {
    expect(first("phenylphosphinate")).toBe(key("O=P([O-])c1ccccc1"));
  });
  test("a ring of carbon and oxygen is still that", () => {
    expect(first("1,3,5-trioxane")).toBe(key("C1OCOCO1"));
    expect(first("1,3-dithiane")).toBe(key("C1SCCCS1"));
  });
});

test("two elements in turn: the later one at both ends is the chain and no ring, the senior one said first a ring and no chain (P-21.2.3.1, P-22.2.2.1.3)", () => {
  const all = (name: string) => {
    const r = readName(name);
    return "stopped" in r ? [] : r.readings.map((x) => x.identity);
  };
  expect(all("propyldithioxane")).toEqual([key("CCCSOS")]);
  expect(all("dithiaselenane").length).toBeGreaterThan(1);
  expect(all("dithiaselenane")).not.toContain(key("S[Se]S"));
});
