import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

// The names are worked out by hand, by the rule at each.
const written = (smiles: string) => writeName(smilesInput(smiles));

describe("the order of the groups in a name goes by their Roman letters (P-14.5)", () => {
  it.each([
    ["a ring's word that begins with its hydrogen is no isotope", "1-[(1H-indol-5-yl)methyl]-4-methylpyrrolidin-2-one", "O=C1CC(C)CN1Cc1ccc2[nH]ccc2c1"],
    ["with two places for its atoms", "1-[(2H-1,3-benzodioxol-5-yl)methyl]-4-methylpyrrolidin-2-one", "O=C1CC(C)CN1Cc1ccc2OCOc2c1"],
    ["where the lower place hangs on it", "3-[(1H-indol-5-yl)methyl]-5-iodobenzoic acid", "OC(=O)c1cc(Cc2ccc3[nH]ccc3c2)cc(I)c1"],
    ["the letter of a place is none of them", "3-bromo-5-(4a-methyldecahydronaphthalen-1-yl)pyridine", "Brc1cncc(c1)C1CCCC2(C)CCCCC12"],
    ["those of a fusion come after them and before the numbers (P-14.5.3)", "3-(furo[3,2-b]pyridin-2-yl)-5-(furo[2,3-c]pyridin-2-yl)benzoic acid", "OC(=O)c1cc(cc(c1)-c1cc2ccncc2o1)-c1cc2ncccc2o1"],
  ])("%s: %s", (_, name, smiles) => expect(written(smiles)).toMatchObject({ name }));
});

describe("what an ending keeps", () => {
  it.each([
    // (the e goes before a vowel of the ending, not of its number: P-16.7.1 (a), P-93.5.5.2)
    ["dodec-8-ene-1,2,3,4,5,6,7,12-octol", "OCCCC=CC(O)C(O)C(O)C(O)C(O)C(O)CO"],
    ["dodec-8-en-1-ol", "CCCC=CCCCCCCCO"],
    // (the place of a triple bond is said though there is no other: P-14.3.4.4)
    ["prop-2-ynoic acid", "OC(=O)C#C"],
    ["3-phenylprop-2-ynoic acid", "OC(=O)C#Cc1ccccc1"],
    ["3-phenylprop-2-ynenitrile", "N#CC#Cc1ccccc1"],
    ["penta-2,4-diynoic acid", "OC(=O)C#CC#C"],
    ["chlorobutanedioic acid", "OC(=O)CC(Cl)C(=O)O"],
    ["hydroxy(phenyl)acetic acid", "OC(=O)C(O)c1ccccc1"],
  ])("%s", (name, smiles) => expect(written(smiles)).toEqual({ name, preferred: true }));
});

// (by a carbon with a double bond to N the preferred group is an acyl one, "ethanimidoyl", P-65.1.7.2.2; of an aldehyde's oxime the text has the imino one, P-68.3.1.1.2)
it.each([
  [false, "4-(1-iminoethyl)benzoic acid", "CC(=N)c1ccc(C(=O)O)cc1"],
  [false, "4-[1-(hydroxyimino)ethyl]benzoic acid", "CC(=NO)c1ccc(C(=O)O)cc1"],
  [false, "4-[(methylimino)methyl]benzoic acid", "CN=Cc1ccc(C(=O)O)cc1"],
  [true, "4-[(methoxyimino)methyl]benzoic acid", "CON=Cc1ccc(C(=O)O)cc1"],
  [false, "4-{[(methoxyimino)methyl]amino}benzoic acid", "CON=CNc1ccc(C(=O)O)cc1"],
  [true, "4-(hydroxyimino)pentanoic acid", "CC(=NO)CCC(=O)O"],
  [true, "4-(carbamimidoylamino)butanoic acid", "NC(=N)NCCCC(=O)O"],
])("a group with an imine's carbon: preferred %s, %s", (preferred, name, smiles) => expect(written(smiles)).toEqual({ name, preferred }));

// (an amide of nitric acid is senior to an imine and to a ring, P-67.1.2.6.3: "N-(piperidin-2-ylidene)nitramide", not built)
it.each([
  [false, "2-(nitroimino)piperidine", "O=[N+]([O-])N=C1CCCCN1"],
  [true, "1-nitropiperidine", "O=[N+]([O-])N1CCCCC1"],
])("a nitro or nitroso group on nitrogen: preferred %s, %s", (preferred, name, smiles) => expect(written(smiles)).toEqual({ name, preferred }));
