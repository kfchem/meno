/**
 * Names of cages and of rings that share an atom, as texts have them: the atoms of secondary bridges by their bridgeheads (P-23.2.6.3), and the
 * letters of two bridgeheads, which stand one way to each other. The structures are worked out by hand from the rule given with each.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles)).text;
const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};

describe("the atoms of secondary bridges", () => {
  it.each([
    // (main ring 1-16, main bridge 17 and 18; 19 is on 12, the higher bridgehead, though 1^3,7 is cited first)
    ["15,17-dioxatetracyclo[12.2.2.1^3,7.1^8,12]icosa-3(20),12(19)-diene", "C12CC3=CC(CCC3)C4C=C(CCC4)CC(OC1)CO2", "P-23.2.6.3"],
    ["15,19-dioxatetracyclo[12.2.2.13,7.18,12]icosane", "C12CC3CC(CCC3)C4OC(CCC4)CC(OC1)CC2", "P-23.2.6.3"],
    // (both on 6: the one that goes to 3 before the one that goes to 2)
    ["15-oxatetracyclo[6.3.3.2^2,6.1^3,6]heptadecane", "C12C3C4CCC(O4)(CC3)CC(CCC1)CCC2", "P-23.2.6.4.1"],
    // (the same two ends: the longer first)
    ["19-oxatetracyclo[7.4.3.2^3,7.1^3,7]nonadecane", "C12CC34CCCC(CC3)(O4)CC(CCCC1)CCC2", "P-23.2.6.4.2"],
  ])("%s", (name, smiles) => {
    expect(first(name)).toBe(id(smiles));
  });
});

describe("the letters of a bridge's two ends", () => {
  it("are settled where more of them are said than all ways can be tried", () => {
    // (the two ends of the peroxide on a cholestane's rings, and seven more)
    const got = first("(1S,2R,5R,6R,9R,10R,13S,15S)-6,10-dimethyl-5-[(2R)-6-methylheptan-2-yl]-16,17-dioxapentacyclo[13.2.2.01,9.02,6.010,15]nonadec-18-en-13-ol");
    expect(got).toBe(id("[H][C@@]12CC[C@]([H])([C@H](C)CCCC(C)C)[C@@]1(C)CC[C@]1([H])[C@@]3(C)CC[C@H](O)C[C@]34C=C[C@]21OO4"));
  });
  it("are still refused where no ring system can be built with them", () => {
    expect(first("(1R,4R)-1,4-dimethyl-2,3-dioxabicyclo[2.2.2]oct-5-ene")).toMatch(/no ring system can be built so/);
  });
});

describe("rings with their own double bonds and hydrogen in a spiro name", () => {
  it.each([
    // (the cage's pairs of places, "9(13)", and its hydrogen as the whole needs it)
    ["spiro[oxolane-2,7'-bicyclo[2.2.1]hepta-2,5-diene]", "C1COC2(C1)C1C=CC2C=C1", "P-24.5.2"],
    ["spiro[2,4-dioxatricyclo[7.3.1.05,13]trideca-1(12),5,7,9(13),10-pentaene-3,2'-1,3-dithiolane]", "C1CSC2(S1)Oc1cccc3cccc(O2)c13", "P-24.5.2"],
    ["spiro[1H-indole-3,2'-bicyclo[2.2.1]hept-5-ene]-2-one", "O=C1Nc2ccccc2C13CC4CC3C=C4", "P-24.5.2"],
    ["spiro[2,3-dihydronaphthalene-4,2'-1,3-dioxolane]-1-one", "O=C1CCC2(OCCO2)c2ccccc12", "P-31.1.4.2.4"],
  ])("%s", (name, smiles) => {
    expect(first(name)).toBe(id(smiles));
  });
  it("a double bond between two atoms that are not joined is not read", () => {
    expect("stopped" in readName("spiro[oxolane-2,7'-bicyclo[2.2.1]hepta-2(4),5-diene]")).toBe(true);
  });
});
