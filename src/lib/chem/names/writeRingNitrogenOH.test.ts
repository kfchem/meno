import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/** OH on the nitrogen of a ring is the ending "ol" as on carbon (P-63.1.3), before an amine and after every class senior to the hydroxy compounds (P-41). */
const WRITTEN: [rule: string, smiles: string, name: string][] = [
  ["P-63.1.3", "ON1CCCCCC1", "azepan-1-ol"],
  ["P-63.1.3", "On1nnc2ccc(Br)cc12", "6-bromo-1H-1,2,3-benzotriazol-1-ol"],
  ["P-63.1.3", "On1nnc2cccnc12", "3H-[1,2,3]triazolo[4,5-b]pyridin-3-ol"],
  ["P-63.1.3", "ON1CCOCC1", "morpholin-4-ol"],
  // (with an OH on carbon both are the ending)
  ["P-63.1.3", "OC1CCN(O)CC1", "piperidine-1,4-diol"],
  ["P-41", "NCC1CCN(O)CC1", "4-(aminomethyl)piperidin-1-ol"],
  ["P-44.1.1", "OCCC1CCN(O)CC1", "4-(2-hydroxyethyl)piperidin-1-ol"],
  // (after a ketone, an acid and the like it is a prefix)
  ["P-41", "ON1C(=O)CCCC1=O", "1-hydroxypiperidine-2,6-dione"],
  ["P-41", "ON1C(=O)c2cc(Cl)ccc2C1=O", "5-chloro-2-hydroxy-1H-isoindole-1,3(2H)-dione"],
  ["P-41", "ON1CCCC(C1)C(=O)O", "1-hydroxypiperidine-3-carboxylic acid"],
];

describe("OH on a ring's nitrogen", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name) => {
    expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true });
  });
});
