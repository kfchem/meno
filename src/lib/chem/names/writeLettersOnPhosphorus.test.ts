/** The letter of phosphorus with a doubly bound O or S in a written name (P-93.2.3, P-93.2.4): that O or S counts as singly bound, so an O with a group on it is before it. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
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
