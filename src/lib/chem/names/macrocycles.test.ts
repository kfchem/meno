import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { fragmentOf } from "./table";
import { MACROCYCLES } from "./table/macrocycles";
import { writeName } from "./write";

const input = (smiles: string) => smilesInput(smiles) as IdentityInput;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};
const PH = "(-c2ccccc2)";
const F5 = "(-c2c(F)c(F)c(F)c(F)c2F)";
const meso = (r: string) => `c1${r}c2ccc([nH]2)c${r}c2ccc(n2)c${r}c2ccc([nH]2)c${r}c2ccc1n2`;

/** Structures drawn by hand from the places the compounds are known by, and from the figures of the tetrapyrrole rules (TP-1.1, TP-1.6, TP-4.1, TP-5.3). */
const KNOWN: [string, string][] = [
  ["dibenzo-p-dioxin", "c1ccc2c(c1)Oc1ccccc1O2"],
  ["dibenzo-1,4-dioxin", "c1ccc2c(c1)Oc1ccccc1O2"],
  ["2,3,7,8-tetrachlorodibenzo-p-dioxin", "Clc1cc2Oc3cc(Cl)c(Cl)cc3Oc2cc1Cl"],
  ["12-crown-4", "C1COCCOCCOCCO1"],
  ["15-crown-5", "C1COCCOCCOCCOCCO1"],
  ["18-crown-6", "C1COCCOCCOCCOCCOCCO1"],
  ["2-(hydroxymethyl)-18-crown-6", "OCC1COCCOCCOCCOCCOCCO1"],
  ["benzo-15-crown-5", "C1COCCOc2ccccc2OCCOCCO1"],
  ["4'-nitrobenzo-15-crown-5", "C1COCCOc2ccc([N+](=O)[O-])cc2OCCOCCO1"],
  ["benzo-18-crown-6", "C1COCCOCCOc2ccccc2OCCOCCO1"],
  ["dibenzo-18-crown-6", "C1COc2ccccc2OCCOCCOc2ccccc2OCCO1"],
  ["dibenzo-24-crown-8", "C1COCCOc2ccccc2OCCOCCOCCOc2ccccc2OCCO1"],
  ["dicyclohexano-18-crown-6", "C1COC2CCCCC2OCCOCCOC2CCCCC2OCCO1"],
  ["1-aza-18-crown-6", "C1COCCOCCOCCOCCOCCN1"],
  ["cyclam", "C1CNCCNCCCNCCNC1"],
  ["1,4,8,11-tetramethylcyclam", "CN1CCCN(C)CCN(C)CCCN(C)CC1"],
  ["cyclen", "C1CNCCNCCNCCN1"],
  ["[2.2.2]cryptand", "N1(CCOCCOCC2)CCOCCOCCN2CCOCCOCC1"],
  ["[2.2.1]cryptand", "N1(CCOCCOCC2)CCOCCOCCN2CCOCC1"],
  ["calix[4]arene", "C1c2cccc(c2O)Cc2cccc(c2O)Cc2cccc(c2O)Cc2cccc1c2O"],
  ["calix[4]arene-25,26,27,28-tetrol", "C1c2cccc(c2O)Cc2cccc(c2O)Cc2cccc(c2O)Cc2cccc1c2O"],
  ["p-tert-butylcalix[4]arene", "C1c2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc1c2O"],
  ["4-tert-butylcalix[4]arene", "C1c2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc1c2O"],
  ["5,11,17,23-tetra-tert-butylcalix[4]arene-25,26,27,28-tetrol", "C1c2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc(c2O)Cc2cc(C(C)(C)C)cc1c2O"],
  ["[2.2]paracyclophane", "C1Cc2ccc(CCc3ccc1cc3)cc2"],
  // (on one ring, or on both where a ring turned about its axis is the same)
  ["4,7-dibromo[2.2]paracyclophane", "C1Cc2c(Br)cc(CCc3ccc1cc3)c(Br)c2"],
  ["4,5,7,8-tetrafluoro-12-bromo[2.2]paracyclophane", "C1Cc2c(F)c(F)c(CCc3c(Br)cc1cc3)c(F)c2F"],
  ["4-bromo[2.2]paracyclophane", "C1Cc2c(Br)cc(CCc3ccc1cc3)cc2"],
  ["porphyrin", "c1cc2cc3ccc([nH]3)cc3ccc(n3)cc3ccc([nH]3)cc1n2"],
  ["21H,23H-porphyrin", "c1cc2cc3ccc([nH]3)cc3ccc(n3)cc3ccc([nH]3)cc1n2"],
  ["5,10,15,20-tetraphenylporphyrin", meso(PH)],
  ["5,10,15,20-tetraphenyl-21H,23H-porphine", meso(PH)],
  ["5,10,15,20-tetrakis(pentafluorophenyl)porphyrin", meso(F5)],
  ["2,3,7,8,12,13,17,18-octaethylporphyrin", "CCc1c(CC)c2cc3[nH]c(cc4nc(cc5[nH]c(cc1n2)c(CC)c5CC)c(CC)c4CC)c(CC)c3CC"],
  // (hydrogen stated of nitrogen goes before what the word says; the two carbons keep theirs)
  ["22H,24H-chlorin", "C1Cc2cc3ccc([nH]3)cc3nc(cc4ccc([nH]4)cc1n2)C=C3"],
  ["bacteriochlorin", "C1CC2=NC1=CC1=CC=C(N1)C=C1CCC(=N1)C=C1C=CC(=C2)N1"],
  ["corrole", "c1cc2cc3ccc([nH]3)cc3ccc([nH]3)cc3ccc(n3)c1[nH]2"],
  ["phthalocyanine", "c1ccc2c(c1)-c1nc-2nc2[nH]c(nc3nc(nc4[nH]c(n1)c1ccccc41)-c1ccccc1-3)c1ccccc21"],
  ["29H,31H-phthalocyanine", "c1ccc2c(c1)-c1nc-2nc2[nH]c(nc3nc(nc4[nH]c(n1)c1ccccc41)-c1ccccc1-3)c1ccccc21"],
  ["2,3,9,10,16,17,23,24-octachlorophthalocyanine", "Clc1cc2c(cc1Cl)-c1nc-2nc2[nH]c(nc3nc(nc4[nH]c(n1)c1cc(Cl)c(Cl)cc41)-c1cc(Cl)c(Cl)cc1-3)c1cc(Cl)c(Cl)cc21"],
  ["protoporphyrin IX", "Cc1c(C=C)c2cc3nc(cc4[nH]c(cc5nc(cc1[nH]2)c(C)c5CCC(O)=O)c(CCC(O)=O)c4C)c(C=C)c3C"],
  ["deuteroporphyrin", "C15=C(C=C(C=C4C(=CC(C=C3C(=C(C(=CC=2C(=C(C(=C1)N=2)C)CCC(=O)O)N3)CCC(=O)O)C)=N4)C)N5)C"],
  ["deuteroporphyrin IX", "C15=C(C=C(C=C4C(=CC(C=C3C(=C(C(=CC=2C(=C(C(=C1)N=2)C)CCC(=O)O)N3)CCC(=O)O)C)=N4)C)N5)C"],
  ["hexahelicene", "c1ccc2c(c1)ccc1ccc3ccc4ccc5ccccc5c4c3c12"],
  ["[6]helicene", "c1ccc2c(c1)ccc1ccc3ccc4ccc5ccccc5c4c3c12"],
  ["2-bromohexahelicene", "Brc1ccc2ccc3ccc4ccc5ccc6ccccc6c5c4c3c2c1"],
  ["[7]helicene", "c1ccc2c(c1)ccc1ccc3ccc4ccc5ccc6ccccc6c5c4c3c12"],
];

describe("large rings by the names they are known by", () => {
  it.each(KNOWN)("%s", (name, smiles) => expect(read(name)).toEqual([identity(input(smiles)).text]));

  // (hydrogen on the nitrogens of the rings that are not reduced first, then on 21 and 23)
  it.each([
    ["chlorin", "C1Cc2cc3ccc([nH]3)cc3nc(cc4ccc([nH]4)cc1n2)C=C3", "C1CC2=CC3=NC(=CC4=CC=C(N4)C=C4C=CC(=N4)C=C1N2)C=C3"],
    ["isobacteriochlorin", "C1CC2=NC1=CC1=NC(=CC3=CC=C(N3)C=C3C=CC(=C2)N3)CC1", "C1CC2=CC3=NC(CC3)=CC3=CC=C(N3)C=C3C=CC(=N3)C=C1N2"],
  ])("%s has two forms", (name, ...forms) => expect(read(name)).toEqual(forms.map((s) => identity(input(s)).text)));

  it("each atom of a row has a place of its own", () => {
    for (const row of MACROCYCLES) {
      const locants = fragmentOf(row, row.structure).atoms.map((a) => a.locant).filter(Boolean);
      expect(new Set(locants).size, row.word).toBe(locants.length);
    }
  });

  it("a ring fused to one of them is not read: its numbers are not known here", () => {
    for (const name of ["benzo[b]porphyrin", "tetrabenzo[b,g,l,q]porphyrin"]) expect(typeof read(name), name).toBe("string");
  });

  it("hexahelicene is written with the numbers of the figure (P-25.3.3.1.1)", () => {
    for (const [name, smiles] of KNOWN.filter(([n]) => /^(2-bromo)?hexahelicene$/.test(n))) expect(writeName(input(smiles))).toMatchObject({ name });
  });
});

describe("groups on both of the two rings that face each other", () => {
  // (4 is beside 3; 12 and 16 are both beside 11, one above 4's side and one on the other: two compounds, one structure without their heights)
  it.each(["4,12-dibromo[2.2]paracyclophane", "4,16-dibromo[2.2]paracyclophane", "16-bromo[2.2]paracyclophan-4-ol", "4,12-bis(diphenylphosphino)[2.2]paracyclophane"])("does not read %s, and says why", (name) => {
    const r = readName(name);
    expect("stopped" in r && r.stopped.said).toMatch(/both of the rings that face each other/);
  });
});
