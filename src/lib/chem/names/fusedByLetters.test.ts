/** Rings fused by their letters past the plain ones: rings of four and of more than eight, a carbon that three rings share, rings on rings on rings. Each structure is worked out by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

describe("rings fused by their letters", () => {
  it.each([
    // a ring of four, drawn leaning (P-25.3.2.3): 1,2,2a,3,4,4a,5,6,7,7a,7b
    ["3-methyldecahydro-1H-cyclobuta[e]indene", "C1CC2C1C1CCCC1CC2C"],
    ["5-methyldecahydro-1H-cyclobuta[e]indene", "C1CC2C1C1CCC(C)C1CC2"],
    ["7-methyldecahydro-1H-cyclobuta[g]indene", "C1CC2C1C1C(C)CCC1CC2"],
    // two rings, one of more than eight atoms: numbers by P-25.3.3.1.2 alone
    ["5-methyl-5,6,7,8,9,10,11,12-octahydrobenzo[10]annulene", "CC1CCCCCCCc2ccccc21"],
    ["2-methyl-2,3,4,5,6,7-hexahydro-1H-benzo[b]azonine", "CC1CCCCCc2ccccc2N1"],
    // a carbon that three rings share (P-25.3.1.3: the sides of a last ring are all its bonds at the edge)
    ["decahydrocyclopenta[c]pentalene", "C1CC2CCCC23CCCC13"],
    ["1-methyldecahydrocyclopenta[c]pentalene", "CC1CCC2CCC3CCCC123"],
    ["dicyclopenta[a,d]indene", "C1=CC2=CC34C=CC=C3C=CC=C4C2=C1"],
    // on rings that are on others, two at once, a place where rings meet among the numbers (P-25.3.4.1.1)
    ["benzo[3',4']cyclobuta[1',2':4,5]benzo[1,2-b]furan", "c1ccc2c(c1)-c1cc3occc3cc1-2"],
    ["octahydro-1H-cyclopenta[1,3]cyclopropa[1,2]benzene", "C1CC2C3CCCCC23C1"],
    ["[1,3]dioxolo[4,5-i][1,3]dioxolo[4',5':4,5]benzo[1,2-c]phenanthridine", "C1Oc2ccc3c(c2O1)cnc1c3ccc2cc3OCOc3cc21"],
    ["9,13b-dihydro-1H-dibenzo[c,f]imidazo[1,5-a]azepin-3-amine", "NC1=NCC2c3ccccc3Cc3ccccc3N12"],
    ["9,11,12,13,13a,14-hexahydrodibenzo[f,h]pyrrolo[1,2-b]isoquinoline", "C1CC2Cc3c(CN2C1)c1ccccc1c1ccccc31"],
  ] as [string, string][])("%s", (name, smiles) => expect(read(name)).toContain(of(smiles)));

  it.each([
    // the numbers would hang on how the rings about that carbon are drawn
    ["decahydropentaleno[1,6a-c]pyran", "does not number"],
    ["cyclopropa[c]pyrrolo[3,2-e]indole", "does not number"],
    ["dicyclopenta[c,d]pyran", "does not say how the rings"],
  ])("does not read %s, and says why", (name, why) => expect(read(name)).toContain(why));
});
