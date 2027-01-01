import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

/** Spiro names by their rules (P-24.2), the structures worked out by hand from the descriptors. */
const of = (s: string) => smilesInput(s) as never;
const PAIRS: [rule: string, name: string, smiles: string][] = [
  ["P-24.2.1", "spiro[4.5]decane", "C1CCC2(C1)CCCCC2"],
  ["P-24.2.2", "dispiro[3.2.3^7.2^4]dodecane", "C1CC2(C1)CCC1(CCC1)CC2"],
  ["P-24.2.2", "trispiro[2.2.2.2^9.2^6.2^3]pentadecane", "C1CC12CCC1(CC2)CCC2(CC2)CC1"],
  ["P-24.2.2.1", "dispiro[4.1.4^7.2^5]tridecane", "C12(CCCC1)CC1(CCCC1)CC2"],
  ["P-24.2.4.1.1", "1,4-dioxaspiro[4.5]decan-8-one", "O=C1CCC2(CC1)OCCO2"],
  ["P-24.2.4.1.2", "9-oxa-6-azaspiro[4.5]decane", "C1CCC2(C1)NCCOC2"],
  ["P-24.2.4.1.2", "7-thia-9-azaspiro[4.5]decane", "C1CCC2(C1)CSCNC2"],
  ["P-24.2.1", "(spiro[3.3]heptan-2-yl)acetic acid", "OC(=O)CC1CC2(C1)CCC2"],
  ["P-31.1.5.1.1", "spiro[5.5]undeca-1,8-diene", "C1=CC2(CCC1)CC=CCC2"],
  ["P-31.1.5.1.3", "1-azaspiro[4.5]dec-3-ene", "C1CCC2(CC1)C=CCN2"],
  ["P-31.1.5.1.3", "1,4,7-trithiaspiro[4.5]dec-9-ene", "C1CSC2(S1)CSCC=C2"],
  // (two rings alike: the ring of the group taken first goes before the other for the second pair too)
  ["P-93.5.3.2", "(5S)-spiro[4.4]nonane-1,6-dione", "O=C1CCC[C@]12CCCC2=O"],
  ["P-93.5.3.2", "(5R)-1,6-diazaspiro[4.4]nonane-4,9-dione", "O=C1CCN[C@@]12NCCC2=O"],
];
const READ: [name: string, smiles: string][] = [
  ["dispiro[5.2.5.2]hexadecane", "C1CCC2(CC1)CCC1(CC2)CCCCC1"],
  ["dispiro[5.2.59.26]hexadecane", "C1CCC2(CC1)CCC1(CC2)CCCCC1"],
  ["dispiro[5.2.5(9).2(6)]hexadecane", "C1CCC2(CC1)CCC1(CC2)CCCCC1"],
  // (branched, P-24.2.3)
  ["trispiro[2.2.2^6.2.2^11.2^3]pentadecane", "C1CC12CCC1(CC1)CCC1(CC1)CC2"],
  ["trispiro[2.0.2^4.0.2^7.0^3]nonane", "C1CC12C1(CC1)C21CC1"],
  ["bicyclo[2.2.1]hept-2-yl acetate", "CC(=O)OC1CC2CCC1C2"],
  ["5-azaspiro[4.5]decan-5-ium bromide", "C1CC[N+]2(C1)CCCCC2.[Br-]"],
];
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

describe("spiro names (P-24)", () => {
  it.each(PAIRS)("%s: %s", (_, name, smiles) => {
    expect(writeName(of(smiles))).toEqual({ name, preferred: true });
    expect(read(name)).toEqual([identity(of(smiles)).text]);
  });
  it.each(READ)("reads %s", (name, smiles) => {
    expect(read(name)).toEqual([identity(of(smiles)).text]);
  });
  it.each([
    ["spiro[5.4]decane", /after "spiro"/],
    ["spiro[4.5]undecane", /undec/],
    ["spiro[cyclohexane-1,1'-indene]", /after "spiro"/],
    ["spiro[4.5]dec-5-ene", /Carbon 5 would have too many bonds/],
    ["5-azaspiro[4.5]decane", /Nitrogen 5 would have too many bonds/],
    ["1-oxabicyclo[2.2.1]heptane", /Oxygen 1 would have too many bonds/],
  ])("does not read %s", (name, why) => {
    expect(read(name)).toMatch(why);
  });
  it("does not name branched rows or a ring system of more rings as a spiro one", () => {
    expect(writeName(of("C1CC12CCC1(CC1)CCC1(CC1)CC2"))).toEqual({ none: expect.any(String) });
    expect(writeName(of("C1CCC2(CC1)OC1CCCCC1O2"))).toEqual({ none: expect.any(String) });
  });
});

/** Hydrogen added to rings, in the newer and the older forms, and the everyday words for such rings; only the first name of a structure is written. */
const HYDRO: [smiles: string, ...names: string[]][] = [
  ["C1CCc2ccccc2C1", "1,2,3,4-tetrahydronaphthalene", "tetralin"],
  ["C1Cc2ccccc2N1", "2,3-dihydro-1H-indole", "2,3-dihydroindole", "indoline"],
  ["C1Cc2ccccc2C1", "2,3-dihydro-1H-indene", "indane"],
  ["O=C1CCc2ccccc12", "2,3-dihydro-1H-inden-1-one", "2,3-dihydroinden-1-one", "indan-1-one", "1-indanone"],
  ["O=C1C=Cc2ccccc2N1", "quinolin-2(1H)-one", "1,2-dihydroquinolin-2-one", "2(1H)-quinolinone"],
  ["O=C1CCCc2ccccc12", "3,4-dihydronaphthalen-1(2H)-one", "1,2,3,4-tetrahydronaphthalen-1-one", "3,4-dihydro-1(2H)-naphthalenone", "1-tetralone"],
  ["O=C1CCc2ccccc2C1", "3,4-dihydronaphthalen-2(1H)-one", "2-tetralone"],
  ["O=C1NC=Nc2ccccc12", "quinazolin-4(3H)-one", "3,4-dihydroquinazolin-4-one", "4(3H)-quinazolinone"],
  ["O=C1Cc2ccccc2N1", "1,3-dihydro-2H-indol-2-one", "2,3-dihydro-1H-indol-2-one", "indolin-2-one"],
  ["O=C1NC(=O)c2ccccc12", "1H-isoindole-1,3(2H)-dione", "isoindoline-1,3-dione"],
  ["C1COc2ccccc2C1", "3,4-dihydro-2H-1-benzopyran", "chromane"],
  ["C1CCC2CCCCC2C1", "decahydronaphthalene", "decalin"],
  ["C1C2C3CC1CC23", "tricyclo[2.2.1.0^2,6]heptane", "tricyclo[2.2.1.02,6]heptane"],
  ["C1CC2CCC1C2", "bicyclo[2.2.1]heptane", "norbornane"],
  ["C1=CC2CCC1C2", "bicyclo[2.2.1]hept-2-ene", "norbornene"],
  ["C1=CC2C=CC1C2", "bicyclo[2.2.1]hepta-2,5-diene", "norbornadiene"],
  ["N12CCN(CC1)CC2", "1,4-diazabicyclo[2.2.2]octane", "DABCO"],
];
const PLACED: [name: string, smiles: string][] = [
  // (fused rings, which have no name here to write yet)
  ["DBU", "C1CCC2=NCCCN2CC1"],
  ["1,8-diazabicyclo[5.4.0]undec-7-ene", "C1CCC2=NCCCN2CC1"],
  ["DBN", "C1CC2=NCCCN2C1"],
  ["camphor", "CC1(C)C2CCC1(C)C(=O)C2"],
  ["5-bromoindoline", "C1Cc2cc(Br)ccc2N1"],
  ["4-methylisoindoline-1,3-dione", "Cc1cccc2C(=O)NC(=O)c12"],
  ["7-methoxychroman-4-one", "O=C1CCOc2cc(OC)ccc12"],
  ["isochroman-1-one", "O=C1OCCc2ccccc12"],
  ["6-methoxy-1-tetralone", "COc1ccc2C(=O)CCCc2c1"],
  ["6-bromo-2-tetralone", "O=C1CCc2cc(Br)ccc2C1"],
  ["5-chloro-1-indanone", "O=C1CCc2cc(Cl)ccc12"],
  ["1-methyl-2-indanone", "CC1C(=O)Cc2ccccc12"],
  ["6-methyltetralin", "Cc1ccc2CCCCc2c1"],
  ["norbornan-2-one", "O=C1CC2CCC1C2"],
];

describe("hydrogen added to rings (P-14.7.2, P-31.2.3), and everyday words", () => {
  it.each(HYDRO)("%s: %s", (smiles, ...names) => {
    expect(writeName(of(smiles))).toMatchObject({ name: names[0] });
    for (const n of names) expect([n, read(n)]).toEqual([n, [identity(of(smiles)).text]]);
  });
  it.each(PLACED)("reads %s", (name, smiles) => {
    expect(read(name)).toEqual([identity(of(smiles)).text]);
  });
});
