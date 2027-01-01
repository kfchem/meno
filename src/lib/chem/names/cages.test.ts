import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { cagesOf, cageWord } from "./cages";
import { readName } from "./read";
import { writeName } from "./write";

const of = (smiles: string) => smilesInput(smiles) as never;
const ids = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => x.identity);
};

/** Names and structures worked out by hand from the rules cited, before the program was asked. */
const BOTH: [rule: string, name: string, smiles: string, preferred: boolean][] = [
  ["P-23.2.2", "bicyclo[2.2.1]heptane", "C1CC2CCC1C2", true],
  ["P-23.2.3", "bicyclo[4.1.0]heptane", "C1CCC2CC2C1", true],
  ["P-31.1.1.1", "bicyclo[2.2.1]hepta-2,5-diene", "C1=CC2C=CC1C2", true],
  ["P-31.1.4.2", "bicyclo[4.2.0]oct-6-ene", "C1CCC2=CCC2C1", true],
  ["P-23.3.1", "7-oxabicyclo[4.1.0]heptane", "C1CCC2OC2C1", true],
  ["P-23.3.1", "1,4-diazabicyclo[2.2.2]octane", "N12CCN(CC1)CC2", true],
  ["P-23.3.2.1", "6,8-dioxabicyclo[3.2.1]octane", "C1CC2COC(C1)O2", true],
  ["P-23.3.2.2", "2-oxa-5-azabicyclo[2.2.1]heptane", "C12OCC(NC1)C2", true],
  ["P-23.7", "1-azabicyclo[2.2.2]octan-3-ol", "OC1CN2CCC1CC2", true],
  ["P-23.7", "adamantane", "C1C2CC3CC1CC(C2)C3", true],
  ["P-23.7", "adamantan-1-amine", "NC12CC3CC(CC(C3)C1)C2", true],
  ["P-23.7", "N-(adamantan-1-yl)acetamide", "CC(=O)NC12CC3CC(CC(C3)C1)C2", true],
  ["P-23.7", "cubane", "C12C3C4C1C5C2C3C45", true],
  ["P-23.2.6.1", "tetracyclo[2.2.0.0^2,6.0^3,5]hexane", "C12C3C1C1C2C31", true],
  ["P-29.3", "4-(bicyclo[2.2.1]heptan-2-yl)phenol", "Oc1ccc(cc1)C2CC3CCC2C3", true],
  ["P-31.1.4", "2-(bicyclo[2.2.1]hept-5-en-2-yl)ethan-1-ol", "OCCC1CC2C=CC1C2", true],
  // (right, and not said to be preferred: a tropane, a terpene, an adamantane with other atoms or a double bond, a benzene ring's double bonds, one group on cubane)
  ["P-101.2.7", "8-methyl-8-azabicyclo[3.2.1]octan-3-ol", "CN1C2CCC1CC(O)C2", false],
  ["P-101.2.7", "1,7,7-trimethylbicyclo[2.2.1]heptan-2-one", "CC1(C)C2CCC1(C)C(=O)C2", false],
  ["P-23.3.1", "1,3,5,7-tetraazatricyclo[3.3.1.1^3,7]decane", "C1N2CN3CN1CN(C2)C3", false],
  ["P-23.7", "tricyclo[3.3.1.1^3,7]dec-1-ene", "C1=C2CC3CC1CC(C2)C3", false],
  ["P-52.2.4.1", "bicyclo[4.2.0]octa-1,3,5-triene", "c1ccc2CCc2c1", false],
  ["P-23.7", "1-ethylcubane", "CCC12C3C4C1C5C2C3C45", false],
];

describe("bridged rings (P-23)", () => {
  it.each(BOTH)("%s: %s", (_, name, smiles, preferred) => {
    expect(ids(name)).toEqual([identity(of(smiles)).text]);
    expect(writeName(of(smiles))).toEqual({ name, preferred });
  });

  it.each([
    ["tricyclo[3.3.1.1(3,7)]decane", "C1C2CC3CC1CC(C2)C3"],
    ["tricyclo[3.3.1.13,7]decane", "C1C2CC3CC1CC(C2)C3"],
    ["tricyclo[5.2.1.0^2,6]decane", "C1CC2C(C1)C3CCC2C3"],
    ["1,8-diazabicyclo[5.4.0]undec-7-ene", "C1CCC2=NCCCN2CC1"],
    ["1-adamantyl acetate", "CC(=O)OC12CC3CC(CC(C3)C1)C2"],
    ["quinuclidin-3-ol", "OC1CN2CCC1CC2"],
  ])("%s is read", (name, smiles) => expect(ids(name)).toEqual([identity(of(smiles)).text]));

  it("keeps the configuration of the bridgeheads", () => {
    const a = writeName(of("O[C@H]1C[C@@H]2CC[C@H]1C2"));
    expect(a).toEqual({ name: "(1S,2S,4R)-bicyclo[2.2.1]heptan-2-ol", preferred: true });
    expect(writeName(of("O[C@@H]1C[C@@H]2CC[C@H]1C2"))).toEqual({ name: "(1S,2R,4R)-bicyclo[2.2.1]heptan-2-ol", preferred: true });
  });

  it.each([
    ["the numbers say other than the chain", "bicyclo[2.2.1]octane"],
    ["the longer way goes first", "bicyclo[1.2.2]heptane"],
    ["three numbers for two rings", "bicyclo[2.2]hexane"],
    ["a place has to be said", "oxabicyclo[2.2.1]heptane"],
    ["the last atom's double bond needs both its places", "bicyclo[2.2.1]hept-7-ene"],
  ])("is not read where %s", (_, name) => expect("stopped" in readName(name)).toBe(true));

  it("gives every place of a double bond that is left out", () => expect(ids("bicyclo[2.2.1]heptene")).toHaveLength(3));

  it("does not say that the name of a fused system with a bridge is preferred (P-25.4)", () => {
    expect(writeName(of("C1CC2C(C1)C3CCC2C3"))).toEqual({ name: "tricyclo[5.2.1.0^2,6]decane", preferred: false });
  });

  it("numbers a secondary bridge from its bridgehead of the higher number (P-23.2.6.3)", () => {
    const [c] = cagesOf("4.2.2.2^2,5", 3);
    expect(c.size).toBe(12);
    expect(c.bonds.filter((b) => b.b === 10 || b.a === 10)).toEqual([{ a: 4, b: 10 }, { a: 10, b: 11 }]);
    expect(cageWord(c)).toBe("tricyclo[4.2.2.2^2,5]");
    expect(cageWord({ size: 6, bonds: [0, 1, 2, 3, 4, 5].map((a) => ({ a, b: (a + 1) % 6 })) })).toBeNull();
  });
});
