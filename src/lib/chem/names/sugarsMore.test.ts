import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;

/** What a name without a ring is read as first. Worked by hand from the Fischer projection. */
const RING_FIRST: [string, string][] = [
  ["D-glucose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-galactose", "O1C(O)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["D-ribose", "O1C(O)[C@H](O)[C@H](O)[C@H](O)C1"],
  ["D-fructose", "O1C(CO)(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["D-erythrose", "O1C(O)[C@H](O)[C@H](O)C1"],
  ["D-ribulose", "O1C(CO)(O)[C@H](O)[C@H](O)C1"],
  ["L-rhamnose", "O1C(O)[C@H](O)[C@H](O)[C@@H](O)[C@@H]1C"],
  ["2-deoxy-D-ribose", "O1C(O)C[C@H](O)[C@H](O)C1"],
  ["D-glycero-D-gluco-heptose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1[C@H](O)CO"],
];

describe("a sugar whose name says no ring", () => {
  it.each(RING_FIRST)("%s is a ring first", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it("has the chain last, which is what aldehydo- is the name of", () => {
    expect(every("D-glucose")).toEqual([every("D-glucopyranose")[0], every("D-glucofuranose")[0], every("aldehydo-D-glucose")[0]]);
    expect(every("D-erythrose")).toEqual([every("D-erythrofuranose")[0], every("aldehydo-D-erythrose")[0]]);
  });
});

/** What is read first where the name says D and L, and where it says neither. */
const AS_TYPED: [string, string][] = [
  ["D-glucosamine", "O1C(O)[C@H](N)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-galactosamine", "O1C(O)[C@H](N)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["D-mannosamine", "O1C(O)[C@@H](N)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-glucosamine hydrochloride", "O1C(O)[C@H](N)[C@@H](O)[C@H](O)[C@H]1CO.Cl"],
  ["glucosamine hydrochloride", "O1C(O)[C@H](N)[C@@H](O)[C@H](O)[C@H]1CO.Cl"],
  ["N-benzoyl-D-glucosamine", "O1C(O)[C@H](NC(=O)C2=CC=CC=C2)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["N-acetylglucosamine", "O1C(O)[C@H](NC(C)=O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["glucose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["fructose", "O1C(CO)(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["ribose", "O1C(O)[C@H](O)[C@H](O)[C@H](O)C1"],
  ["2-deoxyribose", "O1C(O)C[C@H](O)[C@H](O)C1"],
  ["arabinose", "O1C(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["fucose", "O1C(O)[C@@H](O)[C@H](O)[C@H](O)[C@@H]1C"],
  ["isopropyl 1-thio-beta-D-galactopyranoside", "O1[C@@H](SC(C)C)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["isopropyl beta-D-1-thiogalactopyranoside", "O1[C@@H](SC(C)C)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["isopropyl beta-D-thiogalactopyranoside", "O1[C@@H](SC(C)C)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["octyl beta-D-glucoside", "O1[C@@H](OCCCCCCCC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["octyl b-D-glucopyranoside", "O1[C@@H](OCCCCCCCC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["methyl a-D-mannopyranoside", "O1[C@H](OC)[C@@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["beta-D-2-deoxyribofuranose", "O1[C@@H](O)C[C@H](O)[C@H]1CO"],
];

describe("sugars as they are typed", () => {
  it.each(AS_TYPED)("%s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it("gives both hands where the name says none, D first", () => {
    expect(every("glucose")).toEqual([...every("D-glucose"), ...every("L-glucose")]);
    expect(every("N-acetylglucosamine")).toEqual([...every("N-acetyl-D-glucosamine"), ...every("N-acetyl-L-glucosamine")]);
  });
  it("gives the L compound first of the two that are met as L", () => {
    for (const [without, l, d] of [
      ["fucose", "L-fucose", "D-fucose"],
      ["rhamnose", "L-rhamnose", "D-rhamnose"],
      ["alpha-rhamnopyranose", "alpha-L-rhamnopyranose", "alpha-D-rhamnopyranose"],
      ["methyl alpha-fucopyranoside", "methyl alpha-L-fucopyranoside", "methyl alpha-D-fucopyranoside"],
      ["methyl rhamnoside", "methyl L-rhamnoside", "methyl D-rhamnoside"],
      ["phenyl beta-rhamnopyranoside", "phenyl beta-L-rhamnopyranoside", "phenyl beta-D-rhamnopyranoside"],
    ])
      expect(every(without), without).toEqual([...every(l), ...every(d)]);
    expect(every("rhamnose")[0]).toBe(known("O1C(O)[C@H](O)[C@H](O)[C@@H](O)[C@@H]1C"));
    expect(every("quinovose")).toEqual([...every("D-quinovose"), ...every("L-quinovose")]);
  });
  it("gives both rings of a glycoside that says none", () => {
    expect(every("octyl beta-D-glucoside")).toEqual([every("octyl beta-D-glucopyranoside")[0], every("octyl beta-D-glucofuranoside")[0]]);
  });
});

/** Alditols and the acids of sugars. */
const ENDS: [string, string][] = [
  ["D-mannitol", "OC[C@@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-glucitol", "OC[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["sorbitol", "OC[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["L-gulitol", "OC[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["xylitol", "OC[C@H](O)[C@@H](O)[C@H](O)CO"],
  ["galactitol", "OC[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["meso-erythritol", "OC[C@H](O)[C@H](O)CO"],
  ["ribitol", "OC[C@H](O)[C@H](O)[C@H](O)CO"],
  ["D-arabinitol", "OC[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-lyxitol", "OC[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["L-fucitol", "OC[C@@H](O)[C@H](O)[C@H](O)[C@@H](O)C"],
  ["2-amino-2-deoxy-D-glucitol", "OC[C@H](N)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-gluconic acid", "OC(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["D-galactonic acid", "OC(=O)[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)CO"],
  ["D-gluconate", "[O-]C(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["sodium D-gluconate", "[Na+].[O-]C(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["calcium D-gluconate", "[Ca+2].[O-]C(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO.[O-]C(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["propan-2-yl D-gluconate", "CC(C)OC(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["methyl 3-deoxy-D-threo-pentonate", "COC(=O)[C@@H](O)C[C@H](O)CO"],
  ["D-glucono-1,5-lactone", "O1C(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-glucono-1,4-lactone", "O1C(=O)[C@H](O)[C@@H](O)[C@H]1[C@H](O)CO"],
  ["D-ribono-1,4-lactone", "O1C(=O)[C@H](O)[C@H](O)[C@H]1CO"],
  ["D-glucuronic acid", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)O"],
  ["alpha-D-glucopyranuronic acid", "O1[C@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)O"],
  ["methyl D-glucopyranuronate", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)OC"],
  ["phenyl beta-D-glucopyranosiduronic acid", "O1[C@@H](OC2=CC=CC=C2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)O"],
  ["4-nitrophenyl beta-D-glucuronide", "O1[C@@H](OC2=CC=C([N+](=O)[O-])C=C2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)O"],
  ["ethyl (methyl beta-D-glucopyranosid)uronate", "O1[C@@H](OC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)OCC"],
  ["sodium beta-D-glucopyranuronate", "O1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1C(=O)[O-].[Na+]"],
  ["D-glucaric acid", "OC(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)C(=O)O"],
  ["L-altraric acid", "OC(=O)[C@H](O)[C@@H](O)[C@@H](O)[C@@H](O)C(=O)O"],
  ["galactaric acid", "OC(=O)[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)C(=O)O"],
  ["dimethyl D-glucarate", "COC(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)C(=O)OC"],
  ["L-threaric acid", "OC(=O)[C@H](O)[C@@H](O)C(=O)O"],
  ["3-deoxy-alpha-D-manno-oct-2-ulopyranosonic acid", "O1[C@](C(=O)O)(O)C[C@@H](O)[C@@H](O)[C@H]1[C@H](O)CO"],
];
/** Names that the rules give beside one another, or systematic names with R and S. */
const SAME: [string, string][] = [
  ["D-glucono-1,4-lactone", "(3R,4R,5R)-5-[(1R)-1,2-dihydroxyethyl]-3,4-dihydroxyoxolan-2-one"],
  ["D-glucono-1,5-lactone", "(3R,4S,5S,6R)-3,4,5-trihydroxy-6-(hydroxymethyl)oxan-2-one"],
  ["3-deoxy-alpha-D-manno-oct-2-ulopyranosonic acid", "(2R,4R,5R,6R)-6-[(1R)-1,2-dihydroxyethyl]-2,4,5-trihydroxyoxane-2-carboxylic acid"],
  ["ethyl (methyl alpha-D-arabino-hex-2-ulopyranosid)onate", "ethyl (2R,3S,4R,5R)-3,4,5-trihydroxy-2-methoxyoxane-2-carboxylate"],
  ["L-threaric acid", "(2R,3R)-2,3-dihydroxybutanedioic acid"],
  ["D-threaric acid", "(2S,3S)-2,3-dihydroxybutanedioic acid"],
  ["erythraric acid", "(2R,3S)-2,3-dihydroxybutanedioic acid"],
  ["1-deoxy-D-galactitol", "L-fucitol"],
  ["1-deoxy-L-mannitol", "L-rhamnitol"],
  ["meso-galactaric acid", "galactaric acid"],
  ["D-sorbitol", "sorbitol"],
];

describe("alditols and the acids of sugars", () => {
  it.each(ENDS)("%s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it.each(SAME)("%s is %s", (name, other) => expect(every(name)).toEqual(every(other)));
  it("gives one structure where D and L are one, and both hands where they are not", () => {
    expect(["xylitol", "ribitol", "galactitol", "erythritol", "mannitol", "sodium gluconate"].map((n) => every(n).length)).toEqual([1, 1, 1, 1, 2, 2]);
  });
  it.each(["meso-mannitol", "D-fructitol", "D-glucopyranitol", "D-glucono-1,6-thiolactone", "methyl D-glucarate", "aldehydo-D-glucitol", "pentaerythritol acid"])("%s is not read", (name) => expect("stopped" in readName(name)).toBe(true));
  it("leaves to the other readers a word that only ends like a sugar's acid", () => {
    for (const name of ["arachidonic acid", "methyl nothing-alpha-D-glucopyranoside"]) expect(every(name)).not.toEqual([]);
  });
  it("leaves pentaerythritol what it was", () => expect(every("pentaerythritol")).toEqual([known("OCC(CO)(CO)CO")]));
});

/** Water less, and a double bond. */
const LESS: [string, string][] = [
  ["1,5-anhydro-D-galactitol", "O1C[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["3,6-anhydro-2,4,5-tri-O-methyl-D-glucose", "O=C[C@H](OC)[C@@H]1[C@H](OC)[C@H](OC)CO1"],
  ["1,6-anhydro-beta-D-glucopyranose", "O1[C@@H]2[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO2"],
  ["D-glucal", "O1C=C[C@@H](O)[C@H](O)[C@H]1CO"],
  ["1,5-anhydro-2-deoxy-D-arabino-hex-1-enitol", "O1C=C[C@@H](O)[C@H](O)[C@H]1CO"],
  ["3,4,6-tri-O-acetyl-D-glucal", "O1C=C[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["D-galactal", "O1C=C[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["L-ascorbic acid", "O=C1C(O)=C(O)[C@H](O1)[C@@H](O)CO"],
];
const SAME_LESS: [string, string][] = [
  ["1,5-anhydro-D-galactitol", "(2R,3R,4R,5S)-2-(hydroxymethyl)oxane-3,4,5-triol"],
  ["3,6-anhydro-2,4,5-tri-O-methyl-D-glucose", "(2R)-2-[(2S,3R,4R)-3,4-dimethoxyoxolan-2-yl]-2-methoxyacetaldehyde"],
  ["D-xylal", "1,5-anhydro-2-deoxy-D-threo-pent-1-enitol"],
  ["ascorbic acid", "L-ascorbic acid"],
];

describe("anhydro sugars and glycals", () => {
  it.each(LESS)("%s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it.each(SAME_LESS)("%s is %s", (name, other) => expect(every(name)).toEqual(every(other)));
  it.each(["1,5-anhydro-D-glucopyranose", "2-O-acetyl-D-glucal", "1,7-anhydro-D-glucitol", "1,5-dianhydro-D-glucitol"])("%s is not read", (name) => expect("stopped" in readName(name)).toBe(true));
});

/** A sugar's group in another compound's name, and rows with branches. */
const JOINED: [string, string][] = [
  ["4-(beta-D-glucopyranosyloxy)benzoic acid", "O1[C@@H](OC2=CC=C(C(=O)O)C=C2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["2-(hydroxymethyl)phenyl beta-D-glucopyranoside", "O1[C@@H](OC2=C(CO)C=CC=C2)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["(beta-D-glucopyranosyloxy)acetic acid", "O1[C@@H](OCC(=O)O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["2,3,4,6-tetra-O-acetyl-alpha-D-glucopyranosyl trichloroacetimidate", "O1[C@H](OC(=N)C(Cl)(Cl)Cl)[C@H](OC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1COC(C)=O"],
  ["alpha-D-glucopyranosyl-(1->4)-alpha-D-glucopyranosyl-(1->4)-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O[C@@H]2[C@H](O)[C@@H](O)[C@H](O[C@@H]3[C@H](O)[C@@H](O)[C@H](O)[C@@H](CO)O3)[C@@H](CO)O2)[C@H]1CO"],
  ["alpha-D-glucopyranosyl-(1->4)-[alpha-D-glucopyranosyl-(1->6)]-D-glucopyranose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O[C@@H]2[C@H](O)[C@@H](O)[C@H](O)[C@@H](CO)O2)[C@H]1CO[C@@H]3[C@H](O)[C@@H](O)[C@H](O)[C@@H](CO)O3"],
];

describe("sugars joined to others", () => {
  it.each(JOINED)("%s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it.each([
    ["2-[(beta-D-glucopyranosyl)oxy]benzaldehyde", "2-formylphenyl beta-D-glucopyranoside"],
    ["(2S)-2-(beta-D-glucopyranosyloxy)propanoic acid", "(1S)-1-carboxyethyl beta-D-glucopyranoside"],
    ["4-beta-D-glucopyranosyloxybenzoic acid", "4-(beta-D-glucopyranosyloxy)benzoic acid"],
  ])("%s is %s", (name, other) => expect(every(name)).toEqual(every(other)));
});
