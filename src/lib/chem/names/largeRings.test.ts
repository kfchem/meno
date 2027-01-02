/** Rings of more than eight atoms fused to others, beside benzene or with one atom inside, and bridges on a ring beside benzene. Each structure is worked out by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

describe("large rings fused to others", () => {
  it.each([
    // the words (P-25.3.2.2.1), two rings: O1, 3a, 4 to 13, 13a
    ["4,5,6,7,8,9,10,11,12,13-decahydrocyclododeca[b]furan", "o1ccc2c1CCCCCCCCCC2"],
    ["4-methyl-5,6,7,8,9,10-hexahydro-4H-cyclonona[b]furan", "o1ccc2c1CCCCCCC2C"],
    // beside benzene, the places before the whole word (P-25.2.2.4)
    ["3,4,5,6,7,8,9,10,11,12-decahydro-1H-2-benzoxacyclotetradecine", "C1OCCCCCCCCCCc2ccccc12"],
    ["3-methyl-3,4,5,6,7,8,9,10,11,12-decahydro-1H-2-benzoxacyclotetradecine", "C1OC(C)CCCCCCCCCc2ccccc12"],
    ["2,3,5,6,8,9-hexahydro-1,4,7,10-benzotetraoxacyclododecine", "C1COCCOc2ccccc2OCCO1"],
    // by its atoms, before the ring it is fused to
    ["4-methylhexadecahydro-2H-oxacyclododecino[2,3-d]isoindole", "O1CCC(C)CCCCCCC2CCCC3CNCC123"],
    // on neighbouring sides of a ring of six: the nitrogen has 2 from the small ring (P-25.3.3.1.2)
    ["10-methyloctadecahydro-1H-cyclotrideca[d]isoindole", "C1NCC2CCCC3CCCC(C)CCCCCCCC123"],
    // on opposite sides, a row of three
    ["8-methyloctadecahydrocycloundeca[f]indene", "C1CCC2CC3CCCC(C)CCCCCC3CC12"],
    ["6-methyl-7,8,15,16-tetrahydro-6H,14H-dibenzo[b,h][1,7]dioxacyclododecine", "c1ccc2c(c1)OC(C)CCc1ccccc1OCCC2"],
    // with one side between them: the small ring is up and to the right
    ["8-methyloctadecahydro-1H-cycloundeca[e]indene", "C1CCC2CCC3CCC(C)CCCCCCC3C12"],
    // three about one atom, the one inside by its letter: O 1,8 and N 12
    ["4-methyltetradecahydro[1,6]dioxacyclododecino[2,3,4-gh]pyrrolizine", "O1CCC(C)CCCOCC2CCN3CCC1C23"],
    ["14b-methyltetradecahydro[1,6]dioxacyclododecino[2,3,4-gh]pyrrolizine", "O1CCCCCCOCC2CCN3CCC1C23C"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

  it.each([
    // which of the two is on top hangs on the shape of the large ring, and the numbers on that
    ["naphtho[1,2-c]oxacyclohexadecine", "Meno does not number the rings of"],
    // the middle ring is one of five, or a large one with the others not opposite
    ["cyclotrideca[b]indole", "Meno does not number the rings of"],
    ["dibenzo[b,f][1,5]dioxacyclododecine", "Meno does not number the rings of"],
    // the oxygen beside benzene at 12 has the place 1
    ["12-benzoxacyclotetradecine", "is no part of a name Meno knows"],
  ])("%s is not read", (name, why) => expect(read(name)).toContain(why));
});

describe("bridges on a ring beside benzene, its places without brackets (P-25.4.3)", () => {
  it.each([
    ["2,3,4,5-tetrahydro-2,5-methano-1-benzoxepine", "C1C2CCC1c1ccccc1O2"],
    ["octahydro-2H-3,9a-methano-1-benzoxepine", "C1OC23CCCCC2CCC1C3"],
    ["1,2,3,4,5,6-hexahydro-2,6-methano-3-benzazocine", "C1C2NCCC(C2)c2ccccc12"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
});
