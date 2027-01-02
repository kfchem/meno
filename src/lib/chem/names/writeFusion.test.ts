import { measured } from "../../../testing/timeouts";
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
  ["three about a ring of seven", "9H-tribenzo[b,d,f]azepine", "N1c2ccccc2-c2ccccc2-c2ccccc12"],
  ["two last parts about one, P-25.3.7.1", "benzo[1,2-b:4,5-b']difuran", "c1cc2cc3occc3cc2o1"],
  ["places in order after the set", "benzo[1,2-b:5,4-b']difuran", "c1cc2cc3ccoc3cc2o1"],
  ["the lower letter cited first, P-25.3.4.2.4 (b)", "benzo[1,2-b:4,5-c']difuran", "c1cc2cc3cocc3cc2o1"],
  ["places that run the other way", "benzo[2,1-b:3,4-b']difuran", "c1cc2c(o1)c1occc1cc2"],
  ["three about one", "benzo[1,2-b:3,4-b':5,6-b'']trithiophene", "c1cc2c(s1)c1ccsc1c1ccsc12"],
  ["bis before a name with places", "benzo[1,2-c:3,4-c']bis([1,2,5]oxadiazole)", "c1cc2nonc2c2nonc12"],
  ["like rings in a row are last parts too", "thieno[3,2-b:4,5-b']dithiophene", "c1cc2sc3ccsc3c2s1"],
  ["the senior rings last, a junior one between", "furo[2,3-b:5,4-b']dipyridine", "c1cnc2c(c1)c1cccnc1o2"],
  ["a part on a part, P-25.3.4.1.1", "thieno[2',3':4,5]pyrrolo[1,2-a]pyrazine", "c1cn2c(cn1)cc1sccc12"],
  ["of carbon at the end, P-25.3.8.2", "cyclopenta[4,5]pyrrolo[2,3-c]pyridine", "C1=CC2=Nc3cnccc3C2=C1"],
  ["the senior one on the last, naphthalene before indene, P-25.3.4.2.2 (a)", "8H-cyclopenta[3,4]naphtho[1,2-d][1,3]oxazole", "n1coc2c1c1ccccc1c1c2C=CC1"],
  ["the lower set on the one between, P-25.3.4.2.4 (e)", "pyrano[3',2':4,5]cyclohepta[1,2-d]oxepine", "O1C=CC2=CC=C3OC=CC=C3C=C2C=C1"],
  ["the lower in order, P-25.3.4.2.4 (f)", "pyrrolo[3',2':4,5]cyclohepta[1,2-b]quinoline", "c1ccc2nc3c(cc2c1)C=C1C=CN=C1C=C3"],
  ["hydrogen that a suffix asks for", "pyrido[2,3-d]pyrimidin-7(8H)-one", "O=C1C=Cc2cncnc2N1"],
  ["its own brackets do not count among those round a group, P-16.5.4.1.2", "(imidazo[1,2-a]pyridin-3-yl)methanol", "OCc1cnc2ccccn12"],
  ["nor in the next pair", "4-[(dibenzo[b,d]furan-4-yl)methyl]pyridine", "C(c1ccncc1)c1cccc2c1oc1ccccc12"],
];

describe("a fused system named from its parts", () => {
  it.each(NAMES)("%s: %s", (_, name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true }), measured(3000));

  it("takes oxygen before sulfur, P-25.3.2.4 (f)", () => {
    const bonds = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0], [2, 6]].map(([a, b]) => ({ a, b }));
    expect(fusionWord(["C", "N", "C", "S", "C", "N", "C", "O"], bonds, () => undefined, (n) => ["", "", "di"][n])).toEqual({ word: "[1,3]thiazolo[5,4-d][1,3]oxazol(e)", sure: true });
  });

  it.each([
    ["nitrogen before phosphorus, P-25.3.2.4 (a)", "1H-phospholo[3,2-b]pyridine", "C1=Cc2ncccc2P1"],
    ["nitrogen before silicon, P-25.3.2.4 (a)", "1H-silolo[3,2-b]pyridine", "C1=Cc2ncccc2[SiH2]1"],
    ["sulfur before phosphorus, P-25.3.2.4 (b)", "6H-phospholo[2,3-b]thiophene", "C1=Cc2ccsc2P1"],
    ["three rings in a row before two, P-25.3.2.4 (g)", "benzo[pqr]tetraphene", "c1ccc2c(c1)cc1ccc3cccc4ccc2c1c34"],
    ["more rings, P-25.3.2.4 (b); carbon alone", "benzo[k]tetraphene", "c1ccc2c(c1)ccc1cc3c(ccc4ccccc34)cc12"],
    ["5 for the nitrogen where rings meet and 6 for the other, by P-25.3.3.1.2 (d), which has more than one reading", "indolo[1,2-b]cinnoline", "N1=C2C=CC=CC2=CC2=CC3=C(C=CC=C3)N12"],
    ["the same rule with two rings: N 1,4,6,9 either way round, 4 or 6 where they meet", "7-methyl-5H-imidazo[2,1-b][1,3,5]triazepine", "C1N=C(C)C=NC2=NC=CN12"],
    ["numbers that hang on a ring of seven with one side upright, which the figure of P-25.3.2.3.1 does not show", "4H-dinaphtho[2,1-d:1',2'-f][1,3]dioxepine", "C1Oc2ccc3ccccc3c2-c2c(O1)ccc1ccccc12"],
  ])("not said to be preferred - %s: %s", (_, name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: false }));

  it.each([
    // (the benzene ring beside the quinoline is a part alone, though it makes a naphthalene with the one of the quinoline: P-25.2.2.4, P-25.3.5.2)
    ["benzene and a ring of other atoms are one part beside a senior one", "[1,2]benzoxazolo[6,5-g]quinoline", "o1ncc2cc3cc4ncccc4cc3cc12"],
    // (two benzene rings on the pyran, one of them with the furan on it: not two alike, and [1]benzopyran is senior to [2]benzopyran by (h))
    ["two benzene rings that are not alike", "5H-benzo[c]furo[3,2-g][1]benzopyran", "o1ccc2cc3c(cc12)OCc1ccccc13"],
    ["two benzene rings that are alike stay so, P-25.3.6.1", "dibenzo[b,d]furan", "c1ccc2c(c1)oc1ccccc12"],
    // (numbered by their orientation alone: P-25.3.2.4 (b) and P-25.3.4.2.2 (a))
    ["a last part of three rings", "4H-pyrano[2,3-b]oxanthrene", "C1=COc2cc3Oc4ccccc4Oc3cc2C1"],
    ["the senior part of four rings", "tetrapheno[9,10-c]furan", "o1cc2cc3cc4ccc5ccccc5c4cc3cc2c1"],
  ])("%s: %s", (_, name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true }));

  it("a hyphen between the bridge and s-indacene", () => expect(writeName(smilesInput("O1C2C3C4C1CC(C1CCCC12)C3CC4"))).toMatchObject({ name: "dodecahydro-2H-2,5-methano-s-indaceno[8,1-bc]furan" }));

  // (by hand: 19 atoms in the two bridges' ring, the furan and the two benzene rings closed by the three others; a fused name there is none for yet)
  it("two parts on a part that is put on the last: by von Baeyer's descriptor, not said to be preferred", () =>
    expect(writeName(smilesInput("c1occ2c1-c1ccccc1C=Cc1ccccc1-2"))).toEqual({ name: "4-oxatetracyclo[13.4.0.0^2,6.0^7,12]nonadeca-1(19),2,5,7,9,11,13,15,17-nonaene", preferred: false }));
});
