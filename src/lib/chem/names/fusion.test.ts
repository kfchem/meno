import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Names in use for drugs, reagents and their skeletons, each structure worked out by hand from the letters and locants. */
const KNOWN: [string, string][] = [
  ["furo[3,2-b]pyridine", "c1cnc2ccoc2c1"],
  ["furo[2,3-b]pyridine", "c1cnc2occc2c1"],
  ["thieno[2,3-d]pyrimidin-4-amine", "Nc1ncnc2sccc12"],
  ["thieno[3,2-d]pyrimidin-4(3H)-one", "O=C1NC=Nc2ccsc12"],
  ["pyrazolo[1,5-a]pyrimidine", "c1cnc2ccnn2c1"],
  ["imidazo[1,2-a]pyridine", "c1ccn2ccnc2c1"],
  ["1H-pyrrolo[2,3-b]pyridine", "c1cnc2[nH]ccc2c1"],
  ["benzo[b]thiophene", "c1ccc2sccc2c1"],
  ["dibenzo[b,d]furan", "c1ccc2oc3ccccc3c2c1"],
  ["benzo[a]pyrene", "c1ccc2c(c1)cc1ccc3cccc4ccc2c1c34"],
  ["[1,2,4]triazolo[4,3-a]pyridine", "c1ccn2cnnc2c1"],
  ["benzo[d][1,3]dioxole", "c1ccc2OCOc2c1"],
  ["7H-pyrrolo[2,3-d]pyrimidine", "c1ncc2cc[nH]c2n1"],
  ["[1,2,4]triazolo[1,5-a]pyridine", "c1ccn2ncnc2c1"],
  ["[1,2,4]triazolo[1,5-a]pyrimidine", "c1cnc2ncnn2c1"],
  ["3-(trifluoromethyl)-5,6,7,8-tetrahydro-[1,2,4]triazolo[4,3-a]pyrazine", "FC(F)(F)c1nnc2CNCCn12"],
  ["4,5,6,7-tetrahydrothieno[3,2-c]pyridine", "C1NCCc2sccc12"],
  ["1H-pyrazolo[3,4-d]pyrimidin-4-amine", "Nc1ncnc2[nH]ncc12"],
  ["pyrido[2,3-d]pyrimidin-7(8H)-one", "O=C1C=Cc2cncnc2N1"],
  ["imidazo[1,2-b]pyridazine", "c1cnn2ccnc2c1"],
  ["pyrrolo[2,1-f][1,2,4]triazin-4-amine", "Nc1ncnn2cccc12"],
  ["1H-benzo[d]imidazole", "c1ccc2[nH]cnc2c1"],
  ["benzo[d]thiazol-2-amine", "Nc1nc2ccccc2s1"],
  ["benzo[c][1,2,5]thiadiazole", "c1ccc2nsnc2c1"],
  ["1H-benzo[d][1,2,3]triazole", "c1ccc2[nH]nnc2c1"],
  ["2H-benzo[b][1,4]oxazin-3(4H)-one", "O=C1COc2ccccc2N1"],
  ["2,3-dihydrobenzo[b][1,4]dioxine", "C1COc2ccccc2O1"],
  ["1H-benzo[de]isoquinoline-1,3(2H)-dione", "O=C1NC(=O)c2cccc3cccc1c23"],
  ["thieno[3,2-b]thiophene", "c1cc2sccc2s1"],
  ["dithieno[3,2-b:2',3'-d]thiophene", "c1cc2sc3ccsc3c2s1"],
  ["benzo[h]quinoline", "c1ccc2c(c1)ccc1cccnc12"],
  ["benzo[f]quinoline", "c1ccc2c(c1)ccc1ncccc12"],
  ["8-chloro-11-(4-methylpiperazin-1-yl)-5H-dibenzo[b,e][1,4]diazepine", "CN1CCN(CC1)C1=Nc2cc(Cl)ccc2Nc2ccccc12"],
  ["10,11-dihydro-5H-dibenzo[b,f]azepine", "C1Cc2ccccc2Nc2ccccc12"],
  ["11-(piperazin-1-yl)dibenzo[b,f][1,4]thiazepine", "C1CN(CCN1)C1=Nc2ccccc2Sc2ccccc12"],
  ["8-chloro-1-methyl-6-phenyl-4H-benzo[f][1,2,4]triazolo[4,3-a][1,4]diazepine", "Cc1nnc2CN=C(c3ccccc3)c3cc(Cl)ccc3n12"],
  ["8-chloro-1-methyl-6-phenyl-4H-[1,2,4]triazolo[4,3-a][1,4]benzodiazepine", "Cc1nnc2CN=C(c3ccccc3)c3cc(Cl)ccc3n12"],
  ["5H-pyrido[4,3-b]indole", "c1ccc2c(c1)[nH]c1ccncc12"],
  ["9H-pyrido[3,4-b]indole", "c1ccc2c(c1)[nH]c1cnccc12"],
  ["2-(cyclohexylcarbonyl)-1,2,3,6,7,11b-hexahydro-4H-pyrazino[2,1-a]isoquinolin-4-one", "O=C(C1CCCCC1)N1CC2c3ccccc3CCN2C(=O)C1"],
  ["dibenz[a,h]anthracene", "c1ccc2c(c1)ccc1cc3c(ccc4ccccc34)cc12"],
  ["1,2,5,6-tetrahydro-4H-pyrrolo[3,2,1-ij]quinoline", "C1CC2=CC=CC3=C2N(C1)CC3"],
  ["2-methyl-4-(4-methylpiperazin-1-yl)-10H-thieno[2,3-b][1,5]benzodiazepine", "CN1CCN(CC1)C1=Nc2ccccc2Nc2sc(C)cc12"],
  ["1-(2-methylpropyl)-1H-imidazo[4,5-c]quinolin-4-amine", "CC(C)Cn1cnc2c(N)nc3ccccc3c12"],
  ["6H-benzo[c]chromene", "C1Oc2ccccc2-c2ccccc12"],
  ["11H-benzo[a]carbazole", "c1ccc2c(c1)ccc1c3ccccc3[nH]c12"],
  ["7H-furo[3,2-g]chromen-7-one", "O=c1ccc2cc3ccoc3cc2o1"],
];

/** Names the rules number themselves, or give for a rule: the hydrogen said fits no other numbering. */
const NUMBERED: [string, string, string][] = [
  ["P-25.3.3.1.2", "2H,4H-[1,3]dioxolo[4,5-d]imidazole", "C1OC2=C(O1)N=CN2"],
  ["P-25.3.3.1.2", "2H,4H-[1,3]oxathiolo[5,4-b]pyrrole", "C1OC2=C(S1)C=CN2"],
  ["P-25.3.3.1.2", "1H-thieno[2,3-d]imidazole", "c1nc2sccc2[nH]1"],
  ["P-25.3.3.1.2", "imidazo[1,2-b][1,2,4]triazine", "c1cnc2nccnn12"],
  ["P-25.3.1.3", "6H-pyrrolo[3,2,1-de]acridine", "C1c2ccccc2-n2ccc3cccc1c23"],
  ["P-25.3.3.1.1", "dipyrido[1,2-a:2',1'-c]pyrazine-6,7-dione", "O=C1C(=O)N2C=CC=CC2=C2C=CC=CN12"],
  ["P-25.3.2.1.1", "5H-benzo[7]annulene", "C1C=CC=Cc2ccccc12"],
];

/** A part on a part that is itself on the last, each structure worked out by hand from the letters and places before the name was read. */
const DEEPER: [string, string][] = [
  ["benzo[4,5]imidazo[1,2-a]pyridine", "c1ccn2c(c1)nc1ccccc12"],
  ["pyrido[3',2':4,5]thieno[3,2-d]pyrimidine", "c1ncc2sc3ncccc3c2n1"],
  ["pyrido[2',3':4,5]thieno[2,3-d]pyrimidine", "c1ncc2c(n1)sc1cccnc12"],
  ["pyrido[3',2':4,5]furo[3,2-d]pyrimidine", "c1ncc2oc3ncccc3c2n1"],
  ["cyclopenta[4,5]pyrrolo[2,3-c]pyridine", "C1=CC2=Nc3cnccc3C2=C1"],
  ["benzo[4,5]thieno[2,3-d]pyrimidine", "c1ncc2c(n1)sc1ccccc12"],
  ["benzo[4,5]imidazo[2,1-b][1,3]thiazole", "c1csc2n1c1ccccc1n2"],
  ["benzo[4,5]imidazo[1,2-a]pyrimidine", "c1cnc2nc3ccccc3n2c1"],
  ["benzo[4,5]imidazo[1,2-c]quinazoline", "c1ccc2c(c1)ncn1c2nc2ccccc21"],
  ["pyrido[2',1':2,3]imidazo[4,5-c]isoquinoline", "c1ccc2c(c1)cnc1c2nc2ccccn12"],
  ["pyrido[2',1':2,3]imidazo[4,5-b]quinoline", "c1ccc2nc3c(cc2c1)nc1ccccn13"],
  ["pyrido[1',2':1,2]imidazo[4,5-b]pyrazine", "c1ccn2c(c1)nc1nccnc12"],
  ["thieno[2',3':4,5]pyrrolo[1,2-a]pyrazine", "c1cn2c(cn1)cc1sccc12"],
  ["6,11-dihydro-5H-benzo[5,6]cyclohepta[1,2-b]pyridine", "C1Cc2cccnc2Cc2ccccc12"],
  ["10H-furo[3',2':5,6]pyrido[3,4-a]carbazole", "c1ccc2c(c1)[nH]c1c2ccc2c1cnc1occc12"],
  ["pyrano[3',2':4,5]cyclohepta[1,2-d]oxepine", "O1C=CC2=CC=C3OC=CC=C3C=C2C=C1"],
  ["pyrrolo[3',2':4,5]cyclohepta[1,2-b]quinoline", "c1ccc2nc3c(cc2c1)C=C1C=CN=C1C=C3"],
  ["pyrido[1',2':1,2]imidazo[4,5-b]quinoxaline", "c1ccn2c(c1)nc1nc3ccccc3nc12"],
  ["furo[3',4':5,6]pyrazino[2,3-c]pyridazine", "c1cnnc2nc3cocc3nc12"],
];

/** Last parts alike about one in the middle, worked out by hand in the same way; the older forms without round brackets too. */
const ABOUT: [string, string][] = [
  ["benzo[1,2-b:4,5-b']difuran", "c1cc2cc3occc3cc2o1"],
  ["benzo[1,2-b:5,4-b']difuran", "c1cc2cc3ccoc3cc2o1"],
  ["benzo[1,2-b:3,4-b']difuran", "c1cc2c(o1)ccc1ccoc12"],
  ["benzo[1,2-b:4,5-b']dithiophene", "c1cc2cc3sccc3cc2s1"],
  ["1,5-dihydrobenzo[1,2-d:4,5-d']diimidazole", "c1nc2cc3[nH]cnc3cc2[nH]1"],
  ["1H,3H-benzo[1,2-c:4,5-c']difuran-1,3,5,7-tetrone", "O=C1OC(=O)c2cc3C(=O)OC(=O)c3cc12"],
  ["2H,6H-benzo[1,2-d:4,5-d']bis([1,3]dioxole)", "C1Oc2cc3OCOc3cc2O1"],
  ["benzo[1,2-c:3,4-c']bis([1,2,5]oxadiazole)", "c1cc2nonc2c2nonc12"],
  ["2H,6H-benzo[1,2-d:4,5-d']bis[1,3]dioxole", "C1Oc2cc3OCOc3cc2O1"],
  ["benzo[1,2-d:4,5-d']bisthiazole", "c1nc2cc3scnc3cc2s1"],
  ["benzo[1,2-b:3,4-b':5,6-b'']trithiophene", "s1ccc2c1c1ccsc1c1ccsc12"],
  ["furo[3,2-b:4,5-b']difuran", "o1c2ccoc2c2occc12"],
  ["phenanthro[4,5-bcd:1,2-c']difuran", "c1occ2c1c1ccc3cccc4oc(c2)c1c34"],
];

/** Parts alike: two whose names have places of their own, or three. */
const ALIKE: [string, string][] = [
  ["2H,6H-bis([1,3]dioxolo)[4,5-b:4',5'-e]pyridine", "C1Oc2cc3OCOc3nc2O1"],
  ["2H,6H-bis[1,3]dioxolo[4,5-b:4',5'-e]pyridine", "C1Oc2cc3OCOc3nc2O1"],
  ["tribenzo[a,c,h]phenazine", "c1ccc2c(c1)c1ccccc1c1nc3c4ccccc4ccc3nc21"],
  ["triimidazo[1,2-a:1',2'-c:1'',2''-e][1,3,5]triazine", "c1cn2c(n1)n1ccnc1n1ccnc21"],
];

describe("rings fused by a name that says of what (P-25.3.1.3)", () => {
  // (numbers of its own: the same name, its final e dropped before a vowel; testosterone, cholesterol, each hand written down from its known descriptors)
  it.each([
    ["(8R,9S,10R,13S,14S,17S)-17-hydroxy-10,13-dimethyl-1,2,6,7,8,9,10,11,12,13,14,15,16,17-tetradecahydro-3H-cyclopenta[a]phenanthren-3-one", "C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2O)CCC4=CC(=O)CC[C@]34C"],
    ["(3S,8S,9S,10R,13R,14S,17R)-10,13-dimethyl-17-[(2R)-6-methylheptan-2-yl]-2,3,4,7,8,9,10,11,12,13,14,15,16,17-tetradecahydro-1H-cyclopenta[a]phenanthren-3-ol", "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C"],
  ])("with numbers of their own before a suffix: %s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it.each(KNOWN)("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it.each(NUMBERED)("%s: %s", (_, name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it.each(DEEPER)("one on another, P-25.3.4.1.1: %s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it.each(ABOUT)("about one in the middle, P-25.3.7.1: %s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it.each(ALIKE)("alike, P-25.3.6.1: %s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it("gives each place of hydrogen that is not said", () => expect(read("pyrrolo[2,3-d]pyrimidine")).toEqual(expect.arrayContaining([of("c1ncc2cc[nH]c2n1")])));
  it.each([
    // (a third in the row, one beside the two, two alike on the ring between)
    ["pyrido[1'',2'':1',2']imidazo[4',5':5,6]pyrazino[2,3-b]phenazine", "fused to a ring that is itself fused"],
    ["furo[2',3':4,5]pyrrolo[2,3-b]imidazo[4,5-e]pyrazine", "fused to a ring that is itself fused"],
    ["dibenzo[4,5:6,7]cycloocta[1,2-c]furan", "fused to a ring that is itself fused"],
    ["dithieno[2',3':3,4;2'',3'':6,7]cyclohepta[1,2-d]imidazole", "fused to a ring that is itself fused"],
    // (the ring between without its places, the one at the end without its own, no primes, primes on the wrong one)
    ["benzo[5,6]cyclohepta[b]pyridine", "does not say how the rings"],
    ["furo[4,5]pyrrolo[2,3-c]pyridine", "does not say how the rings"],
    ["naphtho[4,5]imidazo[1,2-a]pyridine", "does not say how the rings"],
    ["pyrido[3,2:4,5]thieno[3,2-d]pyrimidine", "does not say how the rings"],
    ["pyrido[3',2':4',5']thieno[3,2-d]pyrimidine", "does not say how the rings"],
    ["pyrido[3',2':4,5]thieno[3',2'-d]pyrimidine", "does not say how the rings"],
    // (one prime too few, one too many, primes on the middle one's places; sides and last parts not as many)
    ["benzo[1,2-b:4,5-b]difuran", "does not say how the rings"],
    ["benzo[1,2-b:4,5-b]bis(thiophene)", 'the rings of "benzo[1,2-b:4,5-b]bis(thiophene)"'],
    ["benzo[1,2-b':4,5-b']difuran", "does not say how the rings"],
    ["benzo[1,2-b:4',5'-b']difuran", "does not say how the rings"],
    ["benzo[1,2-b:4,5-b']furan", "does not say how the rings"],
    ["benzo[1,2-b:4,5-b':3,6-b'']difuran", "does not say how the rings"],
    ["benzo[1,2-b:4,5-b']trifuran", "does not say how the rings"],
    ["benzo[1,2-b:4,6-b']difuran", "does not say how the rings"],
    ["benzo[1,2-a:4,5-b']difuran", "does not say how the rings"],
    // (an atom of the middle one that three rings share: a name the rules have, P-25.3.7.1)
    ["cyclopenta[1,2-b:5,1-b']bis([1,4]oxathiine)", `does not number the rings of "cyclopenta[1,2-b:5,1-b']bis([1,4]oxathiine)"`],
    // (one ring by its atoms, or two)
    ["benzo[1,2-d:4,5-d']dithiazole", "needs the places of its atoms"],
    ["benzo[1,2-b:4,5-b']dioxole", "needs the places of its atoms"],
    ["dioxolo[4,5-b:4',5'-e]pyridine", "needs the places of its atoms"],
    ["bis([1,3]dioxolo[4,5-b:4',5'-e]pyridine", "is not closed"],
    // (the brackets named are those that do not fit)
    ["benzo[5,6]cyclohepta[b]pyridine", '"b" does not say'],
    ["benzo[3,5]imidazo[1,2-a]pyridine", '"3,5" does not say'],
    ["benzo[4,5]imidazo[1,2-z]pyridine", '"1,2-z" does not say'],
    // (no side of the ring between; carbon on nitrogen; the side that the last ring is on)
    ["benzo[3,5]imidazo[1,2-a]pyridine", "does not say how the rings"],
    ["pyrido[2',3':1,2]imidazo[4,5-b]pyrazine", "does not say how the rings"],
    ["benzo[2,3]thieno[2,3-b]pyridine", "does not say how the rings"],
    // (three rings about one of seven are put together, and not laid out to be numbered)
    ["tribenzo[b,d]azepine", "does not say how the rings"],
    ["tribenzo[b,c,f]azepine", "does not say how the rings"],
    ["triimidazo[1,2-a:1',2'-c:1',2'-e][1,3,5]triazine", "does not say how the rings"],
    ["trithiolo[2,3-b:2',3'-d:2'',3''-f]azepine", "needs the places of its atoms"],
    ["tetrabenzo[a,c,h,j]phenazine", "or more than three, are fused"],
    ["benzo[b]furo[2,3-d]thieno[2,3-f]azepine", "Three different rings"],
    ["triazolo[4,5-d]pyrimidine", "needs the places of its atoms"],
    ["7H-imidazo[4,5-d]pyrimidine", "numbers of their own"],
    ["5H-benzo[b]indole", "numbers of their own"],
    ["furo[b]pyridine", "does not say how the rings"],
    ["naphtho[b]furan", "does not say how the rings"],
    ["naphtho[1-b]furan", "does not say how the rings"],
    ["1H-benzo[df]isoquinoline", "does not say how the rings"],
    ["furo[3,4,5-b]pyridine", "does not say how the rings"],
    ["furo[1,2-b]pyridine", "does not say how the rings"],
    ["benzo[a]imidazole", "does not say how the rings"],
    ["benzo[z]furan", "does not say how the rings"],
    ["dibenzo[a,b]pyrene", "does not say how the rings"],
    ["4,7-methanobenzo[b]thiophene", "no part of a name"],
  ])("does not read %s, and says why", (name, why) => expect(read(name)).toContain(why));
});
