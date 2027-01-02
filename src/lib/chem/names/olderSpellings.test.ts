import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const all = (rows: [string, string][]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

describe("older and everyday words", () => {
  // (umbelliferone is 7-hydroxychromen-2-one, P-65.6.3.5.1)
  all([
    ["umbelliferyl acetate", "CC(=O)Oc1ccc2C=CC(=O)Oc2c1"],
    ["4-methylumbelliferyl acetate", "CC(=O)Oc1ccc2C(C)=CC(=O)Oc2c1"],
    ["beta-methylumbelliferyl acetate", "CC(=O)Oc1ccc2C(C)=CC(=O)Oc2c1"],
    ["4-methylumbelliferyl beta-D-glucopyranoside", "CC1=CC(=O)Oc2cc(ccc12)O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"],
  ]);
  // (the five-carbon groups, P-29.6.3)
  all([
    ["amyl acetate", "CCCCCOC(C)=O"],
    ["n-amyl alcohol", "CCCCCO"],
    ["isoamyl nitrite", "CC(C)CCON=O"],
    ["tert-amyl alcohol", "CCC(C)(C)O"],
    ["N-amylaniline", "CCCCCNc1ccccc1"],
  ]);
  // (methanol with the groups: each word before it is on the one carbon)
  all([
    ["vinyl carbinol", "C=CCO"],
    ["triphenylcarbinol", "OC(c1ccccc1)(c1ccccc1)c1ccccc1"],
    ["dimethylcarbinol", "CC(C)O"],
    ["diphenyl carbinol", "OC(c1ccccc1)c1ccccc1"],
    ["methyl ethyl carbinol", "CCC(C)O"],
    ["dimethylvinylcarbinol", "C=CC(C)(C)O"],
    ["propylamylcarbinol", "CCCCCC(O)CCC"],
    ["ethyl n-tridecyl carbinol", "CCCCCCCCCCCCCC(O)CC"],
    ["2-phenylethyl carbinol", "OCCCc1ccccc1"],
    ["(R)-phenylacetylcarbinol", "CC(=O)[C@H](O)c1ccccc1"],
  ]);
  it("does not take one group that is held twice for two", () => expect(read("diphenylene carbinol")[0]).toMatch(/^Not read/));
  // P-22.1.2: one ring of alternate double bonds; the name says nothing of how they stand
  all([
    ["[10]annulene", "C1=CC=CC=CC=CC=C1"],
    ["[18]annulene", "C1=CC=CC=CC=CC=CC=CC=CC=CC=C1"],
    ["1H-[7]annulene", "C1C=CC=CC=C1"],
    ["bromo[14]annulene", "BrC1=CC=CC=CC=CC=CC=CC=C1"],
  ]);
  all([
    ["benzocyclobutene", "C1Cc2ccccc12"],
    ["4-bromobenzocyclobutene", "C1Cc2cc(Br)ccc12"],
    ["benzocyclobutenone", "O=C1Cc2ccccc12"],
    ["N-succinimidyl acetate", "CC(=O)ON1C(=O)CCC1=O"],
    ["N-hydroxysuccinimidyl acetate", "CC(=O)ON1C(=O)CCC1=O"],
  ]);
  // P-66.4.1.2.1: from one end to the other
  all([
    ["biguanide", "NC(=N)NC(N)=N"],
    ["butylbiguanide", "CCCCNC(=N)NC(N)=N"],
    ["(4-chlorophenyl)biguanide", "Clc1ccc(cc1)NC(=N)NC(N)=N"],
    ["dimethylbiguanide", "CN(C)C(=N)NC(N)=N"],
    ["1-methyl-5-phenylbiguanide", "CNC(=N)NC(=N)Nc1ccccc1"],
    ["4-ureidobenzoic acid", "NC(=O)Nc1ccc(cc1)C(O)=O"],
    ["4-(3-methylureido)benzoic acid", "CNC(=O)Nc1ccc(cc1)C(O)=O"],
    ["5-ureidohydantoin", "NC(=O)NC1NC(=O)NC1=O"],
  ]);
  // (the acyl group of 4-{[(2-amino-4-oxo-3,4-dihydropteridin-6-yl)methyl]amino}benzoic acid, and with hydrogens on its ring)
  const GLU = "N[C@@H](CCC(=O)O)C(=O)O";
  all([
    ["pteroic acid", "OC(=O)c1ccc(cc1)NCC1=CN=C2N=C(N)NC(=O)C2=N1"],
    ["pteroyl-L-glutamic acid", `O=C(${GLU})c1ccc(cc1)NCC1=CN=C2N=C(N)NC(=O)C2=N1`],
    ["7,8-dihydrofolic acid", `O=C(${GLU})c1ccc(cc1)NCC1=NC2=C(NC1)N=C(N)NC2=O`],
    ["10-formyltetrahydrofolic acid", `O=C(${GLU})c1ccc(cc1)N(C=O)CC1CNC2=C(N1)C(=O)NC(N)=N2`],
    ["5-methyltetrahydropteroylglutamic acid", `O=C(${GLU})c1ccc(cc1)NCC1CNC2=C(N1C)C(=O)NC(N)=N2`],
  ]);
});

describe("older words for rings", () => {
  all([
    ["2-benzopyrone", "O=C1C=Cc2ccccc2O1"],
    ["4-benzopyrone", "O=C1C=COc2ccccc12"],
  ]);
  it("does not say where the oxygen of a benzopyrone is", () => expect(read("benzopyrone")).toHaveLength(1));
  // P-16.5.1.1: brackets stand about a group with its hydrogens, and are meant where what follows has no room for them
  all([
    ["tetrahydro-2-furanylmethanol", "OCC1CCCO1"],
    ["tetrahydro-2-furanyl acetate", "CC(=O)OC1CCCO1"],
    ["2-(tetrahydro-2H-pyran-2-yloxy)ethanol", "OCCOC1CCCCO1"],
    ["tetrahydro-5-methyl-2-furanylmethanol", "OCC1CCC(C)O1"],
    ["2,3-dihydro-1,4-benzodioxin-2-ylmethanol", "OCC1COc2ccccc2O1"],
    ["(8aS)-octahydroindolizin-3-ylmethanol", "OCC1CC[C@@H]2CCCCN12"],
    ["2,3-dihydro-1H-inden-1-yl acetate", "CC(=O)OC1CCc2ccccc12"],
  ]);
  it("leaves the hydrogens to the ring that has room for them", () => expect(read("tetrahydro-2-furanylpyridine")).not.toContain(of("c1ccncc1C1CCCO1")));
  // P-14.1.3: sulfur with two oxo groups has the bonding number six
  all([
    ["1,1-dioxothiolan", "O=S1(=O)CCCC1"],
    ["3-methyl-1,1-dioxothiolane", "CC1CCS(=O)(=O)C1"],
    ["1,1-dioxotetrahydrothiophen-3-yl acetate", "CC(=O)OC1CCS(=O)(=O)C1"],
    ["4,4-dioxo-1,4-oxathiane", "O=S1(=O)CCOCC1"],
    ["1,1-dioxo-1,2-benzothiazol-3(2H)-one", "O=C1NS(=O)(=O)c2ccccc12"],
  ]);
  all([
    ["benzo[1,3]dioxol-5-ylmethanol", "OCc1ccc2OCOc2c1"],
    ["2-phenylbenzo[1,3]dioxole", "c1ccccc1C1Oc2ccccc2O1"],
    ["2,3-dihydrobenzo[1,4]dioxin", "C1COc2ccccc2O1"],
    ["6-nitro-1,4-benzodioxane", "O=[N+]([O-])c1ccc2OCCOc2c1"],
  ]);
  // (one double bond in a ring of five, by the atom it begins at)
  all([
    ["2-methyl-2-imidazoline", "CC1=NCCN1"],
    ["2-methylimidazolin", "CC1=NCCN1"],
    ["1-pyrroline-5-carboxylic acid", "OC(=O)C1CCC=N1"],
    ["3-pyrrolin-2-one", "O=C1NCC=C1"],
    ["3-methyl-1-phenyl-2-pyrazolin-5-one", "CC1=NN(C(=O)C1)c1ccccc1"],
    ["2-amino-2-thiazoline", "NC1=NCCS1"],
  ]);
  it("does not choose one of the pyrrolines", () => expect(read("pyrroline")[0]).toMatch(/^Not read/));
});

// P-16.7: the last "e" goes before a vowel and stays before a consonant and at the end
describe("a last e left out or one too many", () => {
  all([
    ["pentan-2,4-dione", "CC(=O)CC(C)=O"],
    ["benzen-1,4-diol", "Oc1ccc(O)cc1"],
    ["but-2-yn-1,4-diol", "OCC#CCO"],
    ["dodeca-2,4-dien-8,10-diyn-1-ol", "CC#CC#CCCC=CC=CCO"],
    ["furane", "c1ccoc1"],
    ["tetrahydrofurane", "C1CCOC1"],
    ["2-chlorothiophen", "Clc1cccs1"],
    ["pyridin hydrochloride", "c1ccncc1.Cl"],
  ]);
  // (the acids of cholane, by the place of the double bond before the whole word: P-31.1.4.2.4 has it in the name)
  // (the rings and the hands of cholesterol, without its hydroxy group and with the acid at 24)
  const CHOLENIC = (acid: string) => `C[C@H](CC${acid})[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CCCC4)C)C`;
  all([
    ["5-cholenate", CHOLENIC("C(=O)[O-]")],
    ["5-cholenoic acid", CHOLENIC("C(=O)O")],
  ]);
  it("leaves words alone that no name ends with", () => expect(read("penicillin")[0]).toMatch(/penicillin/));
});

// (a hyphen, a comma between places and a bracket end no word, so that a space beside one is no ester's and no salt's)
describe("spaces that do not belong", () => {
  all([
    ["1,2 -dichlorobenzene", "Clc1ccccc1Cl"],
    ["1 ,2-dichlorobenzene", "Clc1ccccc1Cl"],
    ["N, N-dimethylaniline", "CN(C)c1ccccc1"],
    ["4- chlorophenol", "Oc1ccc(Cl)cc1"],
    ["4 - chlorophenol", "Oc1ccc(Cl)cc1"],
    ["methyl 2- chlorobenzoate", "COC(=O)c1ccccc1Cl"],
    ["2-[ (4-chlorophenyl)methyl ]pyridine", "Clc1ccc(cc1)Cc1ccccn1"],
    ["(S)- 1-(2-chlorophenyl)ethanol", "C[C@H](O)c1ccccc1Cl"],
    ["(S) - 1-phenylethanol", "C[C@H](O)c1ccccc1"],
  ]);
  it.each(["toluene - 2-propanol", "pyridine - methanol"])("%s is two compounds", (name) => expect(read(name)[0]).toMatch(/^Not read|no part of a name/));
  // (what a space says stays: the ester and the salt, and not the acid's own group)
  all([
    ["ethyl acetate", "CCOC(C)=O"],
    ["methyl 2-methylbenzoate", "COC(=O)c1ccccc1C"],
  ]);
});

describe("Greek letters as places", () => {
  all([
    ["alpha-naphthol", "Oc1cccc2ccccc12"],
    ["beta-naphthyl butyrate", "CCCC(=O)Oc1ccc2ccccc2c1"],
    ["\u03b2-naphthylamine", "Nc1ccc2ccccc2c1"],
    ["beta-naphthoic acid", "OC(=O)c1ccc2ccccc2c1"],
    ["beta-methylnaphthalene", "Cc1ccc2ccccc2c1"],
    ["alpha,beta-dichloropropane", "CC(Cl)CCl"],
    ["alpha-dodecene", "C=CCCCCCCCCCC"],
    ["beta-chloroethyl acetate", "CC(=O)OCCCl"],
    ["1-(beta-hydroxyethyl)-2-methyl-5-nitroimidazole", "OCCn1c(C)ncc1[N+](=O)[O-]"],
    ["alpha-bromotoluene", "BrCc1ccccc1"],
    ["3-chloro-alpha,alpha,alpha-trifluorotoluene", "FC(F)(F)c1cccc(Cl)c1"],
    // (as L-lactic acid and L-alanine: P-103.1.3.1)
    ["L-alpha-hydroxybutanoic acid", "CC[C@H](O)C(=O)O"],
    ["L-alpha-aminobutyric acid", "CC[C@H](N)C(=O)O"],
    ["D-2-hydroxybutanoic acid", "CC[C@@H](O)C(=O)O"],
  ]);
  it("does not say where a naphthol's oxygen is when the name does not", () => expect(read("naphthol")[0]).toMatch(/no part of a name/));
});

// P-65.6.2.1: the metal's charge or its oxidation number, which for an ion of one atom is the same
describe("metals with their charge", () => {
  all([
    ["thallium(1+) acetate", "[Tl+].CC(=O)[O-]"],
    ["thallium(I) acetate", "[Tl+].CC(=O)[O-]"],
    ["copper(I) chloride", "[Cu+].[Cl-]"],
    ["iron(3+) chloride", "[Fe+3].[Cl-].[Cl-].[Cl-]"],
    ["copper (II) sulfate", "[Cu+2].[O-]S(=O)(=O)[O-]"],
    ["sodium(1+) acetate", "[Na+].CC(=O)[O-]"],
    ["mercury(2+) acetate", "[Hg+2].CC(=O)[O-].CC(=O)[O-]"],
    ["chromium(III) sulfate", "[Cr+3].[Cr+3].[O-]S(=O)(=O)[O-].[O-]S(=O)(=O)[O-].[O-]S(=O)(=O)[O-]"],
  ]);
  // (an oxidation number alone says no charge; an ion alone, "iron(3+)", and mercury(II) chloride, whose chlorine is bonded, are read by ./simple)
  it.each(["copper(II)", "iron(5+) chloride"])("%s is not read", (name) => expect(read(name)[0]).toMatch(/reads by itself, but not with what stands beside it/));
});
