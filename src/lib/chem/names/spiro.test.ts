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
