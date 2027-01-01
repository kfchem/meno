import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";
import { fusionWord } from "./writeFusion";

/** Worked out by hand from the rules before they were written. */
const NAMES: [string, string, string][] = [
  ["nitrogen first, P-25.3.2.4 (a)", "4H-furo[3,2-b]pyrrole", "c1cc2occc2[nH]1"],
  ["more rings, (b)", "5H-pyrido[4,3-b]indole", "c1ccc2c(c1)[nH]c1ccncc12"],
  ["the larger ring, (c)", "2,3,4,6,7,8,9,10-octahydropyrimido[1,2-a]azepine", "C1CCC2=NCCCN2CC1"],
  ["more heteroatoms before more kinds, (d)", "8H-[1,4]oxazino[2,3-e][1,2,4]triazine", "c1nnc2c(n1)OC=CN2"],
  ["more heteroatoms of one kind", "pyrido[2,3-d]pyrimidine", "c1cnc2ncncc2c1"],
  ["lower places, (h)", "pyrimido[4,5-d]pyridazine", "c1nncc2cncnc12"],
  ["an atom both have, P-25.3.2.5.1", "imidazo[2,1-b][1,3]thiazole", "c1cn2ccsc2n1"],
  ["benzene and a ring as one part, P-25.3.5", "8-chloro-1-methyl-6-phenyl-4H-[1,2,4]triazolo[4,3-a][1,4]benzodiazepine", "Cc1nnc2CN=C(c3ccccc3)c3cc(Cl)ccc3n12"],
  ["and put on another", "[1]benzofuro[3,2-b]pyridine", "c1ccc2c(c1)oc1cccnc12"],
  ["not where two are alike, P-25.3.5", "10,11-dihydro-5H-dibenzo[b,f]azepine", "C1Cc2ccccc2Nc2ccccc12"],
  ["nor of naphthalene, P-25.3.5.4", "naphtho[2,3-b][1]benzofuran", "c1ccc2cc3oc4ccccc4c3cc2c1"],
  ["nor one that is in naphthalene", "naphtho[2,3-b]furan", "c1ccc2cc3occc3cc2c1"],
  ["three on one side and the next, P-25.3.1.3", "1,2,5,6-tetrahydro-4H-pyrrolo[3,2,1-ij]quinoline", "C1CC2=CC=CC3=C2N(C1)CC3"],
  ["by the alphabet, P-25.3.4.2.3.1", "furo[3,2-b]thieno[2,3-e]pyridine", "o1ccc2nc3ccsc3cc12"],
  ["two alike, P-25.3.4.1.2", "difuro[3,2-b:2',3'-e]pyridine", "o1ccc2nc3ccoc3cc12"],
  ["a ring of carbon, P-25.3.8.1", "7H-benzo[7]annulene", "C1C=Cc2ccccc2C=C1"],
  ["and two on it", "5H-dibenzo[a,d][7]annulene", "C1c2ccccc2C=Cc2ccccc12"],
  ["hydrogen that a suffix asks for", "pyrido[2,3-d]pyrimidin-7(8H)-one", "O=C1C=Cc2cncnc2N1"],
  ["its own brackets do not count among those round a group, P-16.5.4.1.2", "(imidazo[1,2-a]pyridin-3-yl)methanol", "OCc1cnc2ccccn12"],
  ["nor in the next pair", "4-[(dibenzo[b,d]furan-4-yl)methyl]pyridine", "C(c1ccncc1)c1cccc2c1oc1ccccc12"],
];

describe("a fused system named from its parts", () => {
  it.each(NAMES)("%s: %s", (_, name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true }));

  it("takes oxygen before sulfur, P-25.3.2.4 (f)", () => {
    const bonds = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [2, 6]].map(([a, b]) => ({ a, b }));
    expect(fusionWord(["C", "N", "C", "S", "C", "N", "C", "O"], bonds, () => undefined, (n) => ["", "", "di"][n])).toEqual({ word: "[1,3]thiazolo[5,4-d][1,3]oxazol(e)", sure: true });
  });

  it.each([
    ["another may be the last part (tetraphene has no row)", "benzo[a]pyrene", "c1ccc2c(c1)cc1ccc3cccc4ccc2c1c34"],
    ["the longer row, P-25.3.2.4 (g); carbon alone", "dibenzo[a,h]anthracene", "c1ccc2c(c1)ccc1cc3c(ccc4ccccc34)cc12"],
    ["more kinds of them, (e); four atoms apart are doubted elsewhere (P-51.4)", "2H,5H-[1,3]dioxolo[4,5-d][1,3]oxathiole", "C1OC2=C(O1)OCS2"],
    ["more of the senior kind, (f); four atoms apart are doubted elsewhere (P-51.4)", "[1,3]thiazolo[5,4-d][1,3]oxazole", "c1nc2ocnc2s1"],
    ["like rings in a row", "dithieno[3,2-b:2',3'-d]thiophene", "c1cc2sc3ccsc3c2s1"],
    ["5 for the nitrogen where rings meet and 6 for the other, by P-25.3.3.1.2 (d), which has more than one reading", "indolo[1,2-b]cinnoline", "N1=C2C=CC=CC2=CC2=CC3=C(C=CC=C3)N12"],
    ["the same rule with two rings: N 1,4,6,9 either way round, 4 or 6 where they meet", "7-methyl-5H-imidazo[2,1-b][1,3,5]triazepine", "C1N=C(C)C=NC2=NC=CN12"],
    ["a name of its own that has no row", "dibenzo[b,e][1,4]dioxine", "c1ccc2c(c1)Oc1ccccc1O2"],
  ])("not said to be preferred - %s: %s", (_, name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: false }));

  it.each([
    ["two last parts about one ring (P-25.3.7)", "c1cc2cc3occc3cc2o1"],
    ["a part on a part that is put on the last", "c1cc2c(cn1)[nH]c1c2C=CC1"],
  ])("not written: %s", (_, smiles) => expect(writeName(smilesInput(smiles))).toHaveProperty("none"));
});
