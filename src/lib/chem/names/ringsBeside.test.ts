import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/**
 * A ring put on a side that ends where the last one's own rings meet (P-25.3.1.1.1, P-25.3.1.3): the atom there has four ring bonds and no
 * double bond. Chromene's side e is 4a,5: with oxirene on it the whole is O1, 1a, 2, 3, 4, 4a, O5, 6, 7, 8 and 8a, the atom of four.
 */
describe("a ring beside the place where two others meet", () => {
  it.each([
    ["2,3,4,4a,7,8-hexahydro-1aH,6H-oxireno[2,3-e]chromene", "O1C2CCCC3OCCCC123"],
    ["2-methyl-2,3,4,4a,7,8-hexahydro-1aH,6H-oxireno[2,3-e]chromene", "O1C2C(C)CCC3OCCCC123"],
    ["6,6-dimethyl-2,3,4,4a,7,8-hexahydro-1aH-oxireno[2,3-e]chromen-7-ol", "O1C2CCCC3OC(C)(C)C(O)CC123"],
    ["4a-methyl-2,3,4,4a,5,6,7,8-octahydro-1H,1aH-cyclopropa[e]naphthalene", "C1C2CCCC3(C)CCCCC123"],
    ["1H,1aH,2H,3H,4H,4aH,5H,6H,7H,8H-cyclopropa[e]naphthalene", "C1C2CCCC3CCCCC123"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

  it.each([
    // (the figure's ring of five leaves the numbers open)
    ["pentaleno[1,6a-c]pyran", "does not number the rings"],
    // (two rings on sides next to each other where no rings meet)
    ["dibenzo[a,b]pyrene", "does not say how the rings"],
  ])("does not read %s, and says why", (name, why) => expect(read(name)).toContain(why));
  // (in use with other numbers than the rings' shapes give)
  it.each(["3a,5,7,11b-tetrahydrofuro[3,2-b]furo[3'',2'':1',2']indeno[4',5':5,6]cyclohepta[1,2-c]furan", "1H-cyclopropa[5',6']benzo[1',2':7,8]azuleno[5,6-b]oxirene"])("does not read %s", (name) =>
    expect(typeof read(name)).toBe("string"));
});

/** No places where the ring has one side only that fits, the same from both its ends. */
describe("a ring with one side that fits needs no places", () => {
  it.each([
    ["oxireno[b]pyridine", "O1C2=NC=CC=C21"],
    ["7-methyl-2,3,4,4a,7,8-hexahydro-1aH,6H-oxireno[e]chromene", "O1C2CCCC3OCC(C)CC123"],
    ["5H-[1,3]dioxolo[d]imidazole", "O1COC2=NCN=C12"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it.each(["furo[b]pyridine", "[1,2]dioxolo[d]imidazole", "pyrazolo[b]pyridine"])("does not read %s", (name) => expect(read(name)).toContain("does not say how the rings"));
});

it("does not blame the rings of a name that is read for what comes after it", () => {
  expect(read("dibenzo[b,f]thiepin wrongword")).not.toContain("how the rings");
});
