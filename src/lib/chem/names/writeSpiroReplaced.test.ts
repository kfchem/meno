import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

/** Spiro names of ring systems with other atoms than carbon in a bridged or a large ring (P-24.3.4, P-24.5.2, P-24.5.4): numbered as the hydrocarbon, the shared atom low, then those atoms. Worked out by hand. */
const of = (s: string) => smilesInput(s) as never;
const WRITTEN: [name: string, smiles: string, preferred: boolean][] = [
  ["3-oxaspiro[bicyclo[2.2.1]heptane-2,9'-fluorene]", "O1C2CCC(C2)C13c2ccccc2-c2ccccc23", true],
  ["8-methyl-8-azaspiro[bicyclo[3.2.1]octane-3,2'-oxirane]", "CN1C2CCC1CC1(C2)CO1", true],
  ["3,3'-dioxa-2,2'-spirobi[bicyclo[2.2.1]heptane]", "O1C2CCC(C2)C13OC2CCC3C2", true],
  ["2',13'-dioxaspiro[bicyclo[2.2.1]heptane-2,1'-cyclotridecane]", "C1CC2CC1CC23OCCCCCCCCCCO3", true],
  ["6'-oxa-3-thiaspiro[bicyclo[2.2.2]octane-2,3'-bicyclo[3.2.1]octane]", "S1C2CCC(CC2)C13CC2COC(C3)C2", true],
  // (each of the two has its oxygen at 5 or 8, 6 or 7: both together low, and the lower one without a prime)
  ["5,6'-dioxa-2,2'-spirobi[bicyclo[2.2.2]octane]", "C1C2OCC(CC2)C13CC2CCC3OC2", true],
  ["6,6'-dioxa-2,2'-spirobi[bicyclo[2.2.2]octane]", "C1C2COC(CC2)C13CC2CCC3OC2", true],
  // (a bridged ring system of three rings with another atom: right, not said to be the preferred name)
  ["8'-oxaspiro[oxirane-2,12'-tricyclo[7.2.1.0^2,7]dodecan]-5'-ene", "C1CC=CC2C1C1CCC(O2)C13CO3", false],
];

describe("spiro names with atoms in place of carbon before the whole", () => {
  it.each(WRITTEN)("writes %s", (name, smiles, preferred) => {
    expect(writeName(of(smiles))).toEqual({ name, preferred });
  });
  it.each(WRITTEN)("reads %s", (name, smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(of(smiles)).text]);
  });
  it.each([
    "4'-oxaspiro[bicyclo[2.2.1]heptane-2,9'-fluorene]",
    "9-oxaspiro[bicyclo[2.2.1]heptane-2,9'-fluorene]",
    "1-oxaspiro[bicyclo[2.2.1]heptane-2,9'-fluorene]",
  ])("does not read %s: no such atom of a ring named as a hydrocarbon, or one with too many bonds", (name) => {
    expect("stopped" in readName(name)).toBe(true);
  });
});
