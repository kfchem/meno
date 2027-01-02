/**
 * Lignans by the lignan nomenclature of 2000 (LG-1 to LG-4), methylenedioxy on a flavonoid, and sugars on flavonoids and their cations. Each
 * answer is a structure worked out by hand from the rule's numbers, or the same compound by a systematic name that is read without these rules.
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

describe("a lignan by its parent, the places joined, and its groups", () => {
  it.each([
    ["lignane", "CC(Cc1ccccc1)C(C)Cc1ccccc1"],
    ["3,3'-neolignane", "CCCc1cccc(c1)-c1cccc(CCC)c1"],
    ["8,4'-oxyneolignane", "CCCc1ccc(OC(C)Cc2ccccc2)cc1"],
    ["2,7'-cyclolignane", "CC1Cc2ccccc2C(c2ccccc2)C1C"],
    ["7,9'-epoxylignane", "CC1C(Cc2ccccc2)COC1c1ccccc1"],
    ["7,9':7',9-diepoxylignane", "C1OC(c2ccccc2)C2C1C(OC2)c1ccccc1"],
    ["lign-7-ene-9,9'-diol", "OCC(=Cc1ccccc1)C(CO)Cc1ccccc1"],
    ["3,3'-neoligna-8,8'-diene-4,4'-diol", "C=CCc1ccc(O)c(c1)-c1cc(CC=C)ccc1O"],
    ["9,9'-dinorlignane", "C(CCc1ccccc1)Cc1ccccc1"],
    ["4,4'-dihydroxy-3,3'-dimethoxylignano-9,9'-lactone", "O=C1OCC(Cc2ccc(O)c(OC)c2)C1Cc1ccc(O)c(OC)c1"],
    ["3,4:3',4'-bis(methylenedioxy)lignano-9,9'-lactone", "O=C1OCC(Cc2ccc3OCOc3c2)C1Cc1ccc2OCOc2c1"],
  ])("%s", (name, smiles) => expect(ofName(name)[0]).toBe(ofSmiles(smiles)));

  it("has its hands by their places", () => {
    expect(ofName("(8R,8'R)-4,4'-dihydroxy-3,3'-dimethoxylignane-9,9'-diol")).toEqual(ofName("(2R,3R)-2,3-bis[(4-hydroxy-3-methoxyphenyl)methyl]butane-1,4-diol"));
    expect(ofName("(8R,8'R)-lignane-9,9'-diol")).toHaveLength(1);
  });

  it.each(["1,1'-neolignane", "3,3'-epoxy-3,3'-neolignane", "9-lignane"])("%s is not read: there is no such parent", (name) => expect(ofName(name)).toEqual([]));
});

describe("methylenedioxy on two places of a flavonoid", () => {
  it.each([
    ["3',4'-methylenedioxyflavone", "O=C1C=C(c2ccc3OCOc3c2)Oc2ccccc12"],
    ["7-hydroxy-3',4'-(methylenedioxy)isoflavone", "O=C1C(c2ccc3OCOc3c2)=COc2cc(O)ccc12"],
    ["isoflavanol", "OC1C(c2ccccc2)COc2ccccc12"],
    ["3'-(gamma,gamma-dimethylallyl)flavan", "CC(C)=CCc1cccc(c1)C1CCc2ccccc2O1"],
  ])("%s", (name, smiles) => expect(ofName(name)[0]).toBe(ofSmiles(smiles)));
});

describe("sugars on a compound with a name of its own", () => {
  it.each([
    ["quercetin 3-O-(beta-D-glucopyranoside)", "3-(beta-D-glucopyranosyloxy)-5,7,3',4'-tetrahydroxyflavone"],
    ["quercetin 3,7-di-O-beta-D-glucopyranoside", "3,7-bis(beta-D-glucopyranosyloxy)-5,3',4'-trihydroxyflavone"],
    ["apigenin 8-C-beta-D-glucopyranoside", "8-(beta-D-glucopyranosyl)-5,7,4'-trihydroxyflavone"],
    ["kaempferol 3-O-beta-D-glucopyranoside 7-O-alpha-L-rhamnopyranoside", "3-(beta-D-glucopyranosyloxy)-7-(alpha-L-rhamnopyranosyloxy)-5,4'-dihydroxyflavone"],
    ["quercetin 3-O-rutinoside", "rutin"],
    ["quercetin 3-glucoside", "quercetin 3-O-D-glucoside"],
    ["cyanidin 3-O-beta-D-glucopyranoside", "3-(beta-D-glucopyranosyloxy)-5,7,3',4'-tetrahydroxyflavylium"],
    ["cyanidin 3,5-di-O-beta-D-glucopyranoside chloride", "3,5-bis(beta-D-glucopyranosyloxy)-7,3',4'-trihydroxyflavylium chloride"],
  ])("%s", (name, same) => {
    expect(ofName(same).length).toBeGreaterThan(0);
    expect(ofName(name)[0]).toBe(ofName(same)[0]);
  });

  it("leaves the place of its own group to the sugar: methyl is no aglycone with a place", () => {
    expect(ofName("methyl 1-thio-beta-D-glucopyranoside")[0]).toBe(ofSmiles("CS[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"));
  });

  it("is the cation that a structure drawn by hand is", () => {
    expect(ofName("cyanidin 3-O-beta-D-glucopyranoside")[0]).toBe(ofSmiles("OC[C@H]1O[C@@H](Oc2cc3c(O)cc(O)cc3[o+]c2-c2ccc(O)c(O)c2)[C@H](O)[C@@H](O)[C@@H]1O"));
  });
});
