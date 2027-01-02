/**
 * Carotenoids by the carotenoid nomenclature (rules approved 1974, Car-3 to Car-12). Each answer is a structure worked out by hand from the rule's
 * numbers: 1 to 6 the end group, 16 and 17 the methyl groups on 1, 18 on 5, 19 on 9, 20 on 13, and every double bond of the chain trans.
 */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { inputOf } from "./letters";
import { readName } from "./read";

const ofName = (name: string): string[] => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [];
};
const ofSmiles = (smiles: string) => identity(inputOf(smiles)).text;

/** From 7 to 7', all trans. */
const CHAIN = "/C=C/C(C)=C/C=C/C(C)=C/C=C/C=C(C)/C=C/C=C(C)/C=C/";
const TO_10 = "/C=C/C(C)=C/C=C/C(C)=C/C=C/C=C(C)/C=C/C=C(C)";

describe("a carotene by its two end groups", () => {
  it.each([
    ["beta,beta-carotene", `CC1=C(C(C)(C)CCC1)${CHAIN}C1=C(C)CCCC1(C)C`],
    ["\u03b2,\u03b5-carotene", `CC1=C(C(C)(C)CCC1)${CHAIN}C1C(C)=CCCC1(C)C`],
    ["gamma,gamma-carotene", `C=C1C(C(C)(C)CCC1)${CHAIN}C1C(=C)CCCC1(C)C`],
    ["beta,kappa-caroten-6'-one", `CC1=C(C(C)(C)CCC1)${CHAIN}C(=O)C1(C)CCCC1(C)C`],
    // (phi has its methyl groups beside the chain and next to one of them, chi in a row from the chain)
    ["chi,chi-carotene", `Cc1c(C)c(C)ccc1${CHAIN}c1ccc(C)c(C)c1C`],
    ["phi,chi-carotene", `Cc1ccc(C)c(C)c1${CHAIN}c1ccc(C)c(C)c1C`],
    ["chi,chi-caroten-18-ol", `Cc1c(C)c(CO)ccc1${CHAIN}c1ccc(C)c(C)c1C`],
    ["phi,phi-carotene", `Cc1ccc(C)c(C)c1${CHAIN}c1c(C)ccc(C)c1C`],
    ["beta-caroten-4-ol", `CC1=C(C(C)(C)CCC1O)${CHAIN}C1=C(C)CCCC1(C)C`],
    ["all-trans-alpha-carotene", `CC1=C(C(C)(C)CCC1)${CHAIN}C1C(C)=CCCC1(C)C`],
    ["7,8-didehydro-beta,beta-carotene", `CC1=C(C(C)(C)CCC1)C#C${CHAIN.slice(4)}C1=C(C)CCCC1(C)C`],
    ["5,6-epoxy-5,6-dihydro-beta,beta-carotene", `CC12OC1(C(C)(C)CCC2)${CHAIN}C1=C(C)CCCC1(C)C`],
    ["2,2'-dinor-beta,beta-carotene", `CC1=C(C(C)(C)CC1)${CHAIN}C1=C(C)CCC1(C)C`],
  ])("%s", (name, smiles) => expect(ofName(name)[0]).toBe(ofSmiles(smiles)));

  it.each([
    ["8'-apo-beta-caroten-8'-al", `CC1=C(C(C)(C)CCC1)${TO_10}/C=O`],
    ["9'-cis-8'-apo-beta-caroten-8'-al", `CC1=C(C(C)(C)CCC1)${TO_10}\\C=O`],
    ["8'-apo-beta-carotene", `CC1=C(C(C)(C)CCC1)${TO_10}C`],
    ["8,8'-diapocarotene-8,8'-dioic acid", "OC(=O)/C(C)=C/C=C/C(C)=C/C=C/C=C(C)/C=C/C=C(C)/C(=O)O"],
    ["6,6'-diapocarotene-6,6'-dioic acid", `OC(=O)${CHAIN}C(=O)O`],
    ["14'-apo-beta-caroten-14'-al", "CC1=C(C(C)(C)CCC1)/C=C/C(C)=C/C=C/C(C)=C/C=C/C=O"],
  ])("with what is beyond a place cut off (Car-10): %s", (name, smiles) => expect(ofName(name)[0]).toBe(ofSmiles(smiles)));

  it.each([
    ["zeta-carotene", "CC(C)=CCC/C(C)=C/CC/C(C)=C/C=C/C(C)=C/C=C/C=C(C)/C=C/C=C(C)/CC/C=C(C)/CCC=C(C)C"],
    ["5,8-epoxy-5,8-dihydro-beta,beta-carotene", `CC1(CCCC2(C)C)C2=CC(O1)/C(C)=C/C=C/C(C)=C/C=C/C=C(C)/C=C/C=C(C)/C=C/C1=C(C)CCCC1(C)C`],
  ])("with hydrogen added, its other double bonds set anew (Car-6, Car-7.3): %s", (name, smiles) => expect(ofName(name)[0]).toBe(ofSmiles(smiles)));

  it("with its double bonds shifted (Car-9)", () => {
    expect(ofName("4',11-retro-beta,psi-carotene")[0]).toBe(ofSmiles(`CC1=C(C(C)(C)CCC1)/C=C/C(C)=C/CC=C(C)C=CC=CC(C)=CC=CC(C)=CC=CC(C)=CCC=C(C)C`.replace("CC=C(C)C=CC=CC(C)=CC=CC(C)=CC=CC(C)=CCC=C(C)C", "C/C=C(C)/C=C/C=C/C(C)=C/C=C/C(C)=C/C=C/C(C)=C/CC=C(C)C")));
  });

  it("hands and a cis bond are said at their places (Car-12)", () => {
    expect(ofName("(3R,3'R)-beta,beta-carotene-3,3'-diol")[0]).toBe(ofName("(3R,3'R)-3,3'-dihydroxy-beta,beta-carotene")[0]);
    expect(ofName("9'-cis-beta,psi-carotene")[0]).toBe(ofName("(9'Z)-beta,psi-carotene")[0]);
    expect(ofName("(9'Z)-beta,psi-carotene")[0]).not.toBe(ofName("beta,psi-carotene")[0]);
    expect(ofName("psi,psi-carotene")[0]).toBe(ofName("lycopene")[0]);
  });

  it("an end group whose figure is not at hand, a place there is not, and one letter without its end are not read", () => {
    for (const name of ["16-apo-beta,beta-carotene", "4'-apo-beta-carotene", "1,6-seco-beta,beta-carotene"]) expect(ofName(name)).toEqual([]);
  });
});
