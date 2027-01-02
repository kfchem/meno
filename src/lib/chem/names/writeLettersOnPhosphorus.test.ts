/** The letter of phosphorus with a doubly bound O or S in a written name (P-93.2.3, P-93.2.4): that O or S counts as singly bound, so an O with a group on it is before it. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const written = (smiles: string) => {
  const r = writeName(smilesInput(smiles));
  return "none" in r ? r.none : r.name;
};

describe("an oxide of phosphane: the letter before the name, without brackets (P-93.2.3)", () => {
  it.each([
    // (O, phenyl, propyl, methyl: seen from the methyl group, O to phenyl to propyl is clockwise, so from the other side it is not)
    ["CCC[P@](C)(=O)c1ccccc1", "(S)-methyl(phenyl)(propyl)-\u03bb5-phosphanone"],
    ["CCC[P@@](C)(=O)c1ccccc1", "(R)-methyl(phenyl)(propyl)-\u03bb5-phosphanone"],
    ["C[P@](=O)(CCO)c1ccccc1", "(S)-(2-hydroxyethyl)(methyl)(phenyl)-\u03bb5-phosphanone"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});

describe("an ester: the letter before the acid's own words, those in brackets (P-93.2.4)", () => {
  it.each([
    // (OCH3, =O, phenyl, methyl)
    ["CO[P@](C)(=O)c1ccccc1", "methyl (S)-[methyl(phenyl)phosphinate]"],
    // (OC6H5, OC2H5, =O, methyl)
    ["CCO[P@](=O)(C)Oc1ccccc1", "ethyl phenyl (R)-(methylphosphonate)"],
    // (S, OC6H5, OC2H5, OCH3)
    ["CCO[P@](=S)(OC)Oc1ccccc1", "O-ethyl O-methyl O-phenyl (R)-(phosphorothioate)"],
    // (S, OC6H5, OC2H5, =O)
    ["CCO[P@](=O)(SC)Oc1ccccc1", "O-ethyl S-methyl O-phenyl (S)-(phosphorothioate)"],
    // (OC6H5, OC2H5, =O, N)
    ["CCO[P@](=O)(Oc1ccccc1)NC", "ethyl phenyl (S)-(N-methylphosphoramidate)"],
    ["CCO[P@](C)(=O)N(C)C", "ethyl (S)-(N,N,P-trimethylphosphonamidate)"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});

describe("an amide and a chloride, whose letter stands in the same way", () => {
  it.each([
    // (O, N, phenyl, methyl)
    ["C[P@](=O)(N)c1ccccc1", "(R)-(P-methyl-P-phenylphosphinic amide)"],
    // (Cl, O, phenyl, methyl)
    ["C[P@](=O)(Cl)c1ccccc1", "(S)-[methyl(phenyl)phosphinic chloride]"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});

it("only the forms the rules show are said to be preferred", () => {
  const preferred = (smiles: string) => { const r = writeName(smilesInput(smiles)); return "none" in r ? null : r.preferred; };
  expect(["CO[P@](C)(=O)c1ccccc1", "CCC[P@](C)(=O)c1ccccc1", "CCO[P@](=S)(OC)Oc1ccccc1", "C[P@](=O)(N)c1ccccc1"].map(preferred)).toEqual([true, true, false, false]);
});

describe("a phosphoramidate's ester beside a carboxylic ester, which is the parent (P-41): the phosphorus is in the group on nitrogen", () => {
  it.each([
    ["CCOP(=O)(OCC)NCC(=O)OC", "methyl [(diethoxyphosphoryl)amino]acetate"],
    // (OC6H5, the other O with a group, =O, N)
    ["CCO[P@](=O)(Oc1ccccc1)N[C@@H](C)C(=O)OC", "methyl (2S)-2-{[(S)-ethoxy(phenoxy)phosphoryl]amino}propanoate"],
    ["CC(C)OC(=O)[C@H](C)N[P@](=O)(OC[C@H]1O[C@@H](n2ccc(=O)[nH]c2=O)[C@H](O)[C@@H]1O)Oc1ccccc1", "propan-2-yl (2S)-2-[((S)-{[(2R,3S,4R,5R)-5-(2,4-dioxo-3,4-dihydropyrimidin-1(2H)-yl)-3,4-dihydroxyoxolan-2-yl]methoxy}(phenoxy)phosphoryl)amino]propanoate"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
  it("and beside an alcohol it is the parent itself", () => expect(written("CCOP(=O)(OCC)NCCO")).toBe("diethyl N-(2-hydroxyethyl)phosphoramidate"));
});

describe("a letter before brackets round an ester's words is read as the phosphorus's (P-93.2.4)", () => {
  it.each([
    // (S, OC6H5, OCH3, O-)
    ["sodium (R)-(O-methyl O-phenyl phosphorothioate)", "[Na+].S=[P@](OC)(Oc1ccccc1)[O-]"],
    // (S, OC3H7, O-, CH3)
    ["sodium (R)-(O-propan-2-yl methylphosphonothioate)", "[Na+].S=[P@@](OC(C)C)([O-])C"],
  ])("%s", (name, smiles) => {
    const r = readName(name);
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(smilesInput(smiles)).text]);
  });
});

describe("a ring's sulfur with =O, whose letter has its number (P-93.2.1)", () => {
  it.each([
    // (S1: O, then C7a with three carbons, then C2 with one and two H, the lone pair last. As drawn, seen from O the lone pair, C7a and C2 run counterclockwise;
    // so seen from the lone pair O, C7a and C2 run clockwise, and from the side away from it counterclockwise: S. That =O counts as singly bound changes nothing, O is first)
    ["O=[S@]1CCc2ccccc12", "(1S)-2,3-dihydro-1H-1\u03bb4-benzothiophen-1-one"],
    // (S1: O, then C2 with S and two H, then C5 with one carbon and two H, the lone pair last; drawn as above, with C2 for C7a and C5 for C2: S)
    ["O=[S@]1CCSC1", "(1S)-1\u03bb4,3-dithiolan-1-one"],
  ])("%s", (smiles, name) => expect(written(smiles)).toBe(name));
});
