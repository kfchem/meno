import { measured } from "../../../testing/timeouts";
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const written = (smiles: string) => writeName(fromSmiles(smiles));

/** Names worked out by hand: the rule, the structure, the name, and whether it is the preferred one. */
const KNOWN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-14.2.1.2", "CCCCCCCCCCCCCCCCCCCCCC", "docosane", true],
  ["P-14.2.1.2", "CCCCCCCCCCCCCCCCCCCCC", "henicosane", true],
  ["P-14.3.4.2", "CCO", "ethanol", true],
  ["P-14.3.4.2", "BrC1CCCC1", "bromocyclopentane", true],
  ["P-14.3.4.2", "C[C@H](O)CC", "(2S)-butan-2-ol", true],
  ["P-14.3.4.5", "FC(F)(F)C(F)(F)F", "hexafluoroethane", true],
  ["P-14.3.4.5", "Oc1c(O)c(O)c(O)c(O)c1O", "benzenehexol", true],
  ["P-14.3.4.6", "ClC(C(=O)O)C(=O)O", "chloropropanedioic acid", true],
  // (an N with hydrogen beside the one carbon: the place is given; an OH or SH takes none)
  ["P-14.3.4.3", "NCc1ccccc1", "1-phenylmethanamine", true],
  ["P-14.3.4.3", "N=Cc1ccccc1", "1-phenylmethanimine", true],
  ["P-14.3.4.3", "NS(=O)(=O)Cc1ccccc1", "1-phenylmethanesulfonamide", true],
  ["P-14.3.4.3", "O=S(=O)(Cc1ccccc1)Nc1ccc(C(=O)O)cc1", "4-(1-phenylmethanesulfonamido)benzoic acid", true],
  ["P-14.3.4.3", "OCc1ccccc1", "phenylmethanol", true],
  ["P-14.3.4.3", "SCc1ccccc1", "phenylmethanethiol", true],
  ["P-14.4 (c)", "OCC(Cl)CCl", "2,3-dichloropropan-1-ol", true],
  ["P-14.4 (g)", "Clc1ccc(Br)cc1", "1-bromo-4-chlorobenzene", true],
  ["P-14.4 (g)", "CC(Br)CCCCCCCC(C)Cl", "2-bromo-10-chloroundecane", true],
  ["P-14.5", "CCC(C)CC(CC)CCC", "5-ethyl-3-methyloctane", true],
  ["P-14.5", "CC(C)(C)c1ccc(C)c(Cl)c1", "4-tert-butyl-2-chloro-1-methylbenzene", true],
  ["P-16.3.6", "OC(=O)CC(S)CS", "3,4-bis(sulfanyl)butanoic acid", true],
  ["P-16.3.6", "CN(C)CCN(CCCl)CCCl", "N1,N1-bis(2-chloroethyl)-N2,N2-dimethylethane-1,2-diamine", true],
  ["P-16.5.1", "CCN(C)c1ccc(C#N)cc1", "4-[ethyl(methyl)amino]benzonitrile", true],
  ["P-16.5.4", "COCCOc1ccc(CCl)cc1", "1-(chloromethyl)-4-(2-methoxyethoxy)benzene", true],
  ["P-16.7.1", "OCC(O)C(O)CO", "butane-1,2,3,4-tetrol", false],
  ["P-16.8.2", "C=CC=C", "buta-1,3-diene", true],
  ["P-16.8.2", "C=CCC#CC=C", "hepta-1,6-dien-3-yne", true],
  ["P-14.4", "C[C@H](O)C[C@@H](C)O", "(2R,4S)-pentane-2,4-diol", true],
  ["P-44.1.1", "OCCc1ccccc1", "2-phenylethan-1-ol", true],
  ["P-44.1.2.2", "CCCCCCCC1CCC1", "heptylcyclobutane", true],
  ["P-44.3", "C=CC(CCC)CCC", "4-ethenylheptane", true],
  // (like centres before unlike, then R before S; not said where one of them is not stated, or there are more than two)
  ["P-44.4.1.12.2", "C([C@H](C)O)([C@H](C)O)[C@@H](C)O", "(2S,4S)-3-[(1R)-1-hydroxyethyl]pentane-2,4-diol", true],
  ["P-44.4.1.12.3", "Cl[C@H](C)/C(=C/C)[C@H](C)Cl", "(2E,4R)-4-chloro-3-[(1S)-1-chloroethyl]pent-2-ene", true],
  ["P-44.4.1.12", "CC[C@H](C)C([C@@H](C)CC)C(C)CC", "(3S)-4-[(2S)-butan-2-yl]-3,5-dimethylheptane", false],
  ["P-44.4.1.12", "CC[C@H](C)C(C(C)CC)C(C)CC", "4-[(2S)-butan-2-yl]-3,5-dimethylheptane", false],
  // (a pseudoasymmetric centre between two hands)
  ["P-92", "O[C@H]([C@H](C)Cl)[C@@H](C)Cl", "(2R,3r,4S)-2,4-dichloropentan-3-ol", true],
  // (the double bonds of a ring of ten are stated, and the name does not say them)
  ["P-93.5", "C1=C\\C=C/C=C\\C=C/C=C/1", "cyclodeca-1,3,5,7,9-pentaene", false],
  ["P-93.5", "C1=CC=CC=CC=CC=C1", "cyclodeca-1,3,5,7,9-pentaene", true],
  ["P-45.2.1", "CCC(C(C)C)CC", "3-ethyl-2-methylpentane", true],
  ["P-45.6", "C/C=C\\C(/C=C\\C)/C=C/C", "(2Z,5Z)-4-[(1E)-prop-1-en-1-yl]hepta-2,5-diene", true],
  ["P-46.1", "CCCC(CCC)Cc1ccc(Cl)cc1", "1-chloro-4-(2-propylpentyl)benzene", true],
  ["P-46.1", "CCCC(C)c1ccc(O)cc1Cl", "3-chloro-4-(pentan-2-yl)phenol", true],
  ["P-62.2.2.1", "CCNC", "N-methylethanamine", true],
  ["P-62.3.1.4", "CN=C=NC", "dimethylmethanediimine", true],
  ["P-62.3.1.4", "CC(C)N=C=NC(C)C", "di(propan-2-yl)methanediimine", true],
  ["P-62.3.1.4", "CCN=C=NC", "N-ethyl-N'-methylmethanediimine", true],
  ["P-62.3.1.4", "CN=C=N", "N-methylmethanediimine", false],
  ["P-65.2.1.4", "COC(=O)C#N", "methyl carbonocyanidate", true],
  ["P-65.2.1.4", "OC(=O)C#N", "carbonocyanidic acid", true],
  ["P-67.1.3.2", "CO[N+](=O)[O-]", "methyl nitrate", true],
  ["P-67.1.3.2", "CON=O", "methyl nitrite", true],
  ["P-67.1.3.2", "OCCO[N+](=O)[O-]", "2-hydroxyethyl nitrate", true],
  // (an acid is before the ester, and two such esters are not one)
  ["P-41", "OC(=O)CO[N+](=O)[O-]", "(nitrooxy)acetic acid", false],
  ["P-67.1.3.2", "O=[N+]([O-])OCCO[N+](=O)[O-]", "1,2-bis(nitrooxy)ethane", false],
  ["P-68.4.2", "CSOSC", "{[(methylsulfanyl)oxy]sulfanyl}methane", false],
  ["P-68.4.2", "SOCN", "1-(sulfanyloxy)methanamine", false],
  ["P-62.2.4.1.2", "CNCCN", "N1-methylethane-1,2-diamine", true],
  ["P-63.2.2.2", "CC(C)Oc1ccccc1Cl", "1-chloro-2-[(propan-2-yl)oxy]benzene", true],
  ["P-64.2.2.1", "CC(=O)CC(C)=O", "pentane-2,4-dione", true],
  ["P-65.1.2.2.1", "OC(=O)CC(O)(C(=O)O)CC(=O)O", "2-hydroxypropane-1,2,3-tricarboxylic acid", true],
  ["P-65.1.2.2.3", "OC(=O)C1CCCC1", "cyclopentanecarboxylic acid", true],
  ["P-65.6.3.3.2", "CCOC(=O)CCC(=O)OC", "ethyl methyl butanedioate", true],
  ["P-65.6.3.3.4", "COC(=O)CCC(=O)O", "4-methoxy-4-oxobutanoic acid", true],
  ["P-66.1.1.3", "CC(Cl)C(=O)NC(C)C", "2-chloro-N-(propan-2-yl)propanamide", true],
  ["P-66.5.1.1", "N#CCCCC#N", "pentanedinitrile", true],
  ["P-91.2.1.1", "C/C=C/[C@@H](C)Cl", "(2E,4R)-4-chloropent-2-ene", true],
  ["P-91.2.1.1", "CC[C@H](C)c1ccc(Br)cc1", "1-bromo-4-[(2S)-butan-2-yl]benzene", true],
  // Kept names, and what may be on them.
  ["P-65.1.1.1", "CC(=O)O", "acetic acid", true],
  ["P-65.1.1.1", "ClCC(=O)O", "chloroacetic acid", true],
  ["P-65.1.1.1", "OC(=O)c1ccccc1OC(C)=O", "2-(acetyloxy)benzoic acid", true],
  ["P-65.6.3.2.1", "CCOC(C)=O", "ethyl acetate", true],
  ["P-63.1.1.1", "Oc1ccccc1Br", "2-bromophenol", true],
  ["P-62.2.1.1.1", "CNc1ccccc1", "N-methylaniline", true],
  ["P-22.1.3", "Cc1ccccc1", "toluene", true],
  ["P-22.1.3", "Cc1ccccc1Cl", "1-chloro-2-methylbenzene", true],
  ["P-22.1.3", "Cc1cccc(C)c1", "1,3-xylene", true],
  ["P-63.2.4.1", "COc1ccccc1", "anisole", true],
  ["P-63.2.4.1", "COc1ccc(Cl)cc1", "1-chloro-4-methoxybenzene", true],
  ["P-31.1.2.1", "C#C", "acetylene", true],
  ["P-31.1.2.1", "FC#C", "fluoroethyne", true],
  ["P-29.6.1", "OC(=O)c1ccc(Cc2ccccc2)cc1", "4-benzylbenzoic acid", true],
  ["P-29.6.1", "OC(=O)c1ccc(Cc2ccc(Cl)cc2)cc1", "4-[(4-chlorophenyl)methyl]benzoic acid", true],
  // Single rings.
  ["P-22.2.1", "Cc1cccnc1", "3-methylpyridine", true],
  ["P-22.2.1", "C1COCCN1C", "4-methylmorpholine", true],
  ["P-22.2.2.1.1", "Cc1nccs1", "2-methyl-1,3-thiazole", true],
  ["P-22.2.2.1.4", "c1nnn[nH]1", "1H-tetrazole", true],
  ["P-22.2.2.1.5.1", "C1=CO1", "oxirene", true],
  ["P-22.2.2.1.5.2", "C1CCO1", "oxetane", true],
  ["P-22.2.2.1.6", "C1COCCO1", "1,4-dioxane", true],
  ["P-22.2.3", "C1CCCCCOCCNCC1", "1-oxa-4-azacyclododecane", true],
  ["P-22.2.3", "O=C1CCCCCCCCCCO1", "1-oxacyclododecan-2-one", true],
  ["P-14.7.1", "CN1C=CC=C1", "1-methyl-1H-pyrrole", true],
  ["P-14.4", "OC(=O)Cc1ccn[nH]1", "(1H-pyrazol-5-yl)acetic acid", true],
  ["P-14.4", "OC(=O)Cc1cnc[nH]1", "(1H-imidazol-5-yl)acetic acid", true],
  ["P-14.4", "O=C1C=COC=C1", "4H-pyran-4-one", true],
  ["P-14.4", "O=C1C=CC=CN1C", "1-methylpyridin-2(1H)-one", true],
  ["P-14.4", "O=c1cc[nH]c(=O)[nH]1", "pyrimidine-2,4(1H,3H)-dione", true],
  ["P-14.4", "O=C1NCC=C1", "1,5-dihydro-2H-pyrrol-2-one", true],
  ["P-31.2.2", "C1CCOC=C1", "3,4-dihydro-2H-pyran", true],
  ["P-31.2.2", "C1CSC(S)=N1", "4,5-dihydro-1,3-thiazole-2-thiol", true],
  ["P-29.2", "O=C(c1ccncc1)N1CCOCC1", "(morpholin-4-yl)(pyridin-4-yl)methanone", true],
  ["P-14.3.4.3", "OC(=O)c1cnccn1", "pyrazinecarboxylic acid", false],
  // Groups through sulfur, acyl groups, halides.
  ["P-63.2.5", "CCSC", "(methylsulfanyl)ethane", true],
  ["P-63.6", "CS(C)=O", "(methanesulfinyl)methane", true],
  ["P-65.3.2.2.2", "CS(=O)(=O)CCO", "2-(methanesulfonyl)ethan-1-ol", true],
  ["P-65.6.3.2.1", "COS(=O)(=O)c1ccc(CC)cc1", "methyl 4-ethylbenzene-1-sulfonate", true],
  ["P-65.1.7.4.1", "OC(=O)CCOC(=O)CC", "3-(propanoyloxy)propanoic acid", true],
  ["P-65.5", "CC(=O)Cl", "acetyl chloride", true],
  ["P-65.5", "CCC(=O)Cl", "propanoyl chloride", true],
  ["P-65.5", "CS(=O)(=O)Cl", "methanesulfonyl chloride", true],
  ["P-22.2.2.1.1", "CC1(C)OB(Cl)OC1(C)C", "2-chloro-4,4,5,5-tetramethyl-1,3,2-dioxaborolane", true],
  ["P-65.1.7.2", "NCC(=O)c1ccco1", "2-amino-1-(furan-2-yl)ethan-1-one", true],
  ["P-16.5.4", "O=C1C=CC=CN1CC(=O)O", "(2-oxopyridin-1(2H)-yl)acetic acid", false],
  ["P-14.3.4.5", "Fc1nc(F)c(F)c(F)c1F", "2,3,4,5,6-pentafluoropyridine", false],
  // Chapters not read: right, and not said to be preferred.
  ["P-62.2.1.3", "NN1CCCCC1", "piperidin-1-amine", true],
  ["P-66.6.1.3", "O=CCCC(=O)O", "4-oxobutanoic acid", true],
  ["P-66.1.1.1.1.2", "NC(=O)CC(C(N)=O)CC(N)=O", "propane-1,2,3-tricarboxamide", true],
  ["P-66.1.1.1.1.3", "NC(=O)N1CCCCC1", "piperidine-1-carboxamide", true],
  ["P-66.1.1.1.2.1", "CC(=O)Nc1ccc(O)cc1", "N-(4-hydroxyphenyl)acetamide", true],
  ["P-66.1.1.1.2.1", "CNC(=O)C(=O)N", "N1-methyloxamide", true],
  ["P-66.1.1.2", "CCCCNS(=O)(=O)c1ccccc1", "N-butylbenzenesulfonamide", true],
  ["P-66.1.1.3.1.1", "CN(C)C=O", "dimethylformamide", true],
  ["P-66.1.1.3.1.1", "CNC=O", "N-methylformamide", true],
  ["P-66.1.1.3.1.1", "CNC(=O)CCC(=O)N", "N1-methylbutanediamide", true],
  ["P-14.3.4.5", "NC(=O)C(F)(F)F", "2,2,2-trifluoroacetamide", true],
  ["P-66.1.1.4.1.1", "NC(=O)CCC(=O)O", "4-amino-4-oxobutanoic acid", true],
  ["P-66.1.1.4.2", "NS(=O)(=O)c1ccc(C(=O)O)cc1", "4-sulfamoylbenzoic acid", true],
  ["P-66.1.1.4.3", "CC(=O)Nc1ccc(C(=O)O)cc1", "4-acetamidobenzoic acid", true],
  ["P-66.1.1.4.3", "ClCC(=O)Nc1ccc(C(=O)O)cc1", "4-(2-chloroacetamido)benzoic acid", true],
  ["P-66.1.1.4.3", "CCC(=O)N(C)c1ccccc1S(=O)(=O)O", "2-(N-methylpropanamido)benzene-1-sulfonic acid", true],
  ["P-66.1.1.4.3", "CS(=O)(=O)NCCC(=O)O", "3-(methanesulfonamido)propanoic acid", true],
  ["P-66.1.3", "CC(=O)N1CCCCC1", "1-(piperidin-1-yl)ethan-1-one", true],
  ["P-66.1.6.1.1.2", "CNC(=O)NCC", "N-ethyl-N'-methylurea", true],
  ["P-66.1.6.1.1.2", "CC(C)=NC(=O)N", "N-(propan-2-ylidene)urea", false],
  ["P-66.1.6.1.1.5", "O=CNCCCNC(=O)N", "N-[3-(carbamoylamino)propyl]formamide", true],
  ["P-66.2.1", "CCC(=O)NC(=O)C", "N-acetylpropanamide", false],
  ["P-66.5.1.1.3", "N#CN1CCCCC1", "piperidine-1-carbonitrile", true],
  ["P-66.5.1.2.1", "N#CCc1ccccc1", "phenylacetonitrile", true],
  ["P-66.5.1.3.1", "CC(=O)C#N", "2-oxopropanenitrile", false],
  ["P-66.6.1.1.3", "O=CN1CCCCC1", "piperidine-1-carbaldehyde", true],
  ["P-66.6.1.2.1", "COc1cc(C=O)ccc1O", "4-hydroxy-3-methoxybenzaldehyde", true],
  ["P-66.6.1.3", "O=CC1CCC(C(=O)O)CC1", "4-formylcyclohexane-1-carboxylic acid", true],
];

describe("the name written", () => {
  for (const [rule, smiles, name, preferred] of KNOWN)
    it(`${name} (${rule})`, () => expect(written(smiles)).toEqual({ name, preferred }));

  it("is right, and not said to be the preferred one, where a word that no row has is that (P-103.1.1.1)", () => {
    expect(written("C[C@H](N)C(=O)O")).toEqual({ name: "(2S)-2-aminopropanoic acid", preferred: false });
  });
  it("is not said to be the preferred one where the rules would multiply the parent (P-45.1.1)", () => {
    expect(written("c1ccccc1Oc1ccccc1")).toEqual({ name: "phenoxybenzene", preferred: false });
  });
  it("has an isocyanate, its kin and nitroso as prefixes, and a ketene as a ketone (P-61.8, P-61.5.1, P-64.2.2.4)", () => {
    const names = { "O=C=Nc1ccccc1": "isocyanatobenzene", "O=C=NC1CCCCC1": "isocyanatocyclohexane", "S=C=Nc1ccccc1": "isothiocyanatobenzene", "CN=C=O": "isocyanatomethane", "O=Nc1ccccc1": "nitrosobenzene", "O=C=C(CCCC)CCCC": "2-butylhex-1-en-1-one", "O=C=C1CCCCC1": "cyclohexylidenemethanone" };
    for (const [smiles, name] of Object.entries(names)) expect(written(smiles)).toEqual({ name, preferred: true });
    expect(written("CC(=O)N=C=O")).toHaveProperty("none");
  });
  it("has hydrazinyl for NH-NH2 as a prefix, and hydroxylamines and oximes on the amine or imine (P-68.3.1)", () => {
    const names = { "NNc1ccc(cc1)C(=O)O": "4-hydrazinylbenzoic acid", CNO: "N-hydroxymethanamine", "CC(C)=NO": "N-hydroxypropan-2-imine" };
    for (const [smiles, name] of Object.entries(names)) expect(written(smiles)).toMatchObject({ name });
  });
  it("is not said to be the preferred one where the rule is not built or not settled", () => {
    const doubtful = {
      "O=C=O": "P-65.2.1",
      "CCOCl": "P-67.1.3",
      "O=C1NN=CN1": "P-58.2",
      "O=CC(O)C=O": "P-14.3.4.6",
      "OC(=O)[C@@H]1CCCN1": "P-103.1.1.1",
      "C[C@H](N)C(N)=O": "P-103.2",
      "C[C@H](N)C=O": "P-103.2",
      "NCC(=O)N(C)CC(O)CO": "P-103.2.7",
      "CC(N)C(=O)NC(C)C(=O)O": "P-103.3",
      "C[C@H](N)C(=O)N[C@@H](C)C(N)=O": "P-103.3",
      "O=CC(O)C(O)CO": "P-102.1.2",
      "OCC1OC(O)C(O)C(O)C1O": "P-102.1.2",
      "CC1=CN(C(=O)NC1=O)C2CC(O)C(CO)O2": "P-102.1.2",
    };
    for (const [smiles, rule] of Object.entries(doubtful)) expect([rule, written(smiles)]).toEqual([rule, { name: expect.any(String), preferred: false }]);
    // (near them, and settled)
    for (const smiles of ["O=C1NNC=N1", "O=CC(O)CO", "NCCCC(=O)N(C)CC(O)CO", "COC1CCCC(OC)O1", "c1ccc(cc1)c1ccccn1", "CC(O)C=O"]) expect([smiles, written(smiles)]).toEqual([smiles, { name: expect.any(String), preferred: true }]);
  });
  it("reads back to one structure, the one given", () => {
    for (const [, smiles] of KNOWN) {
      const w = written(smiles);
      const r = readName("name" in w ? w.name : "");
      expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(smiles)).text]);
    }
  }, measured(2200));
  it("says racemic and relative (P-93.1.2.1, P-93.1.3)", () => {
    const m = fromSmiles("C[C@H](O)CC");
    expect(writeName({ ...m, groups: [{ kind: "and", atoms: [1] }] })).toEqual({ name: "rac-(2R)-butan-2-ol", preferred: true });
    expect(writeName({ ...m, groups: [{ kind: "or", atoms: [1] }] })).toEqual({ name: "rel-(2R)-butan-2-ol", preferred: true });
  });
  it("is refused in words", () => {
    const none = (s: string) => { const w = written(s); return "none" in w ? w.none : w.name; };
    expect(none("C1CC2C(C1)C3CCC2C3")).toBe("octahydro-1H-4,7-methanoindene");
    expect(none("C1COC2(O1)c1ccccc1C1(OCCO1)c1ccccc12")).toBe("Meno does not name this ring system yet.");
    expect(none("C[Se+](C)C")).toBe("Meno does not name ions yet.");
    expect(none("CC(=O)OC(C)=O")).toBe("Meno does not name anhydrides yet.");
    expect(none("C[CH2]")).toBe("Meno does not name radicals and atoms of an unusual valence yet.");
    expect(none("C[S@](=O)CC")).toBe("The configuration is one that Meno cannot say in a name yet.");
    expect(none("Cl[Pt]1(Cl)NCCN1")).toMatch(/^Meno does not name /);
    expect(none("NS(=O)(=O)N1CCCC1")).toBe("Meno does not name acids of sulfur and their kin yet.");
    expect(none("CC(=O)[O-].[Ca+2]")).toBe("Meno does not name salts and structures of several parts yet.");
    expect(writeName({ atoms: [{ el: "C", hs: 3, isotope: 13 }, { el: "C", hs: 3 }], bonds: [{ a: 0, b: 1, order: 1 }] })).toEqual({ name: "(1-13C)ethane", preferred: false });
  });
});

describe("centres that hang on one another", () => {
  it("are read from their descriptors, every arrangement tried", () => {
    const smiles = "O[C@@H]1[C@H](O)[C@H](O)[C@H](O)[C@H](O)[C@H]1O";
    const r = readName("(1R,2R,3r,4S,5S,6s)-cyclohexane-1,2,3,4,5,6-hexol");
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(smiles)).text]);
  });
});

// (a ring of three with one kind of hydrogen has one place as a group too; of a larger one the text does not say, so its name is not said preferred)
it.each([
  ["C1OC1CO[Si](C)(C)C(C)(C)C", "tert-butyldi(methyl)(oxiranylmethoxy)silane", true],
  ["C1OC1CO", "oxiranylmethanol", true],
  ["C1NC1CCO", "2-(aziridin-2-yl)ethan-1-ol", true],
  ["CC1OC1CO", "(3-methyloxiran-2-yl)methanol", true],
  ["OCCc1cnccn1", "2-(pyrazin-2-yl)ethan-1-ol", false],
  ["OCCc1ccncn1", "2-(pyrimidin-4-yl)ethan-1-ol", true],
])("the one place of a ring as a group: %s", (s, name, preferred) => {
  expect(writeName(fromSmiles(s) as never)).toEqual({ name, preferred });
});

it("a group of oxirane is read with its place and without", () => {
  const ids = ["oxiranylmethanol", "(oxiran-2-yl)methanol"].map((n) => { const r = readName(n); return "readings" in r ? r.readings.map((x) => x.identity) : []; });
  expect(ids[0]).toHaveLength(1);
  expect(ids[0]).toEqual(ids[1]);
});

describe("two like parents joined by a group (P-15.3, P-62.2.5)", () => {
  // (the preferred name has both, "4,4'-methylenedianiline", which is not written yet)
  it.each([
    ["Nc1ccc(Cc2ccc(N)cc2)cc1", "4-[(4-aminophenyl)methyl]aniline"],
    ["Nc1ccc(Oc2ccc(N)cc2)cc1", "4-(4-aminophenoxy)aniline"],
    ["NC1CCC(CC2CCC(N)CC2)CC1", "4-[(4-aminocyclohexyl)methyl]cyclohexan-1-amine"],
  ])("%s is %s, not said to be preferred", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: false }));

  it.each([
    ["CN(c1ccccc1)c1ccccc1", "N-methyl-N-phenylaniline"],
    ["Nc1ccc(cc1)-c1ccc(N)cc1", "[1,1'-biphenyl]-4,4'-diamine"],
    ["NCCNCCN", "N1-(2-aminoethyl)ethane-1,2-diamine"],
  ])("%s is %s: joined at the group itself, or one parent", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));
});

describe("esters of oxalic acid (P-65.1.1.1, P-65.6.3.2)", () => {
  it.each([
    ["CCOC(=O)C(=O)OCC", "diethyl oxalate"],
    ["COC(=O)C(=O)OCC", "ethyl methyl oxalate"],
    ["CCOC(=O)C(=O)O", "ethoxy(oxo)acetic acid"],
    ["CCOC(=O)c1ccccc1O", "ethyl 2-hydroxybenzoate"],
  ])("%s is %s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));
});
