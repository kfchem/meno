/** Names written of a ring of more than ten atoms, not all carbon, fused to small ones. Each structure is made for this file and its name worked out by the rule. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { LARGE_STEMS } from "./table/fusion";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as IdentityInput;
const written = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "names" in w ? w.names.map((n) => `${n.name}${n.preferred ? "" : " (not said to be preferred)"}`) : [w.none];
};
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [r.stopped.said];
};

const named = (smiles: string, name: string) => {
  expect(written(smiles)).toEqual([name]);
  expect(read(name.replace(/ \(not said.*$/, ""))).toEqual([identity(input(smiles)).text]);
};

// P-25.2.2.4: the places of the whole before "benzo", the lowest to all the atoms together, then by the order of table 2.4; the "a" stays before "aza"
describe("beside one benzene ring", () => {
  it.each([
    ["C1OCCCCCCCCCCc2ccccc12", "3,4,5,6,7,8,9,10,11,12-decahydro-1H-2-benzoxacyclotetradecine"],
    // 1,5,10 and not 1,6,10; oxygen is cited before sulfur, sulfur before nitrogen
    ["S1CCCNCCCCOc2ccccc12", "2,3,4,5,6,7,8,9-octahydro-10,1,5-benzoxathiaazacyclododecine"],
    // 1,6,9 and not 2,5,10; beside the ketone at 10 the lowest place with hydrogen that lets all others be in pairs is 7 (P-31.1.4.3.4)
    ["C1(=O)NCCOCCCCOc2ccccc12", "2,3,4,5,8,9-hexahydro-1,6,9-benzodioxaazacyclododecin-10(7H)-one"],
  ])("%s", (smiles, name) => named(smiles, name));
});

// P-25.3.1.3, P-25.3.2.4: the large ring is the last part where it has nitrogen or the small one has none
describe("from its parts", () => {
  it.each([
    // 1,4,10 both ways round, so the letter decides: c and not j (P-25.3.4.2.4). Numbers from N beside the nitrogen that both rings have: 1,2,5,8,14
    ["O1CCNCCCCCn2nncc2C1", "6,7,8,9,10,11,12,13-octahydro-4H-[1,2,3]triazolo[5,1-c][1,4,10]oxadiazacyclododecine"],
    // the one place of a ring of more than ten atoms is said, as the text has it: "[1]azacycloundecine" (P-25.2.2.4)
    ["C1CCCCCOCCCC2CCCC12", "tetradecahydrocyclopenta[e][1]oxacyclododecine"],
    // benzene on opposite sides, a row of three; the methyl at 6 and not at 8, 14 or 16
    ["c1ccc2c(c1)OC(C)CCc1ccccc1OCCC2", "6-methyl-7,8,15,16-tetrahydro-6H,14H-dibenzo[b,h][1,7]dioxacyclododecine (not said to be preferred)"],
    // two benzene rings with one side between them: 6 and 10 from either, so oxygen has the 6; every hydrogen in pairs
    ["C1OCCCNCc2ccccc2-c2ccccc12", "5,7,8,9,10,11-hexahydrodibenzo[g,i][1,5]oxaazacycloundecine (not said to be preferred)"],
    // benzene and the large ring are the last part, two rings as indole, and the larger (P-25.3.2.4 (c)); a row of indole and the large ring, benzene on top
    ["C1OCCCNCc2c(c3ccccc3[nH]2)-c2ccccc12", "7,8,9,10,11,12-hexahydro-5H-indolo[2,3-h][2,6]benzoxaazacycloundecine (not said to be preferred)"],
    // more than twenty atoms: 1,10 of the large ring, the side between 10 and 11 is j
    ["C1CCOCCCCCCCCN2CCCC2CCCCCCCC1", "docosahydro-1H-pyrrolo[1,2-j][1,10]oxaazacyclodocosine"],
  ])("%s", (smiles, name) => named(smiles, name));

  // benzene and a ring of five: the upright axis may cut the one and not the other, and the one it does not cut is then on top
  it("gives the descriptor's name where the two rings on the large one differ in size", () => expect(written("C1OCCCNCc2ccccc2C2CCCC12")).toEqual(["8-oxa-12-azatricyclo[12.4.0.0^2,6]octadeca-1(18),14,16-triene (not said to be preferred)"]));
  // oxygen at 5 and 16 both ways round, and the lower fusion places only where the two are no row of three, or are one: that hangs on the shape
  it("gives the descriptor's name where the numbers hang on the shape of the large ring", () => expect(written("c1ccc2c(c1)OCc1ccccc1CCCCCO2")).toEqual(["2,15-dioxatricyclo[14.4.0.0^4,9]icosa-1(20),4,6,8,16,18-hexaene (not said to be preferred)"]));
});

// P-25.2.2.1.2: the word is that of the saturated ring with "ine" for "ane"
it("says the size of a large ring as its cycloalkane does", () => {
  expect(LARGE_STEMS.map((s) => s.size)).toEqual(Array.from({ length: 29 }, (_, i) => i + 11));
  const carbons = (name: string) => {
    const r = readName(name);
    return "readings" in r ? r.readings[0].smiles.replace(/[^C]/g, "").length : r.stopped.said;
  };
  for (const { word, size } of LARGE_STEMS) expect(carbons(word.replace(/in$/, "ane"))).toBe(size);
});
