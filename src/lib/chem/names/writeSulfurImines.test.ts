import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const same = (a: string, b: string) => identity(smilesInput(a)).text === identity(smilesInput(b)).text;

describe("sulfur with =N-", () => {
  it.each([
    // P-68.4.3.6: with =O the ending is a ketone's, and the N is in a group
    ["CS(C)(=O)=Nc1ccccc1", "dimethyl(phenylimino)-λ6-sulfanone", true],
    ["CS(=O)(=N)c1ccccc1", "imino(methyl)(phenyl)-λ6-sulfanone", false],
    ["CS(=O)(=N)CCO", "(2-hydroxyethyl)(imino)(methyl)-λ6-sulfanone", false],
    ["CS(=O)(=NC)c1ccc(N)cc1", "(4-aminophenyl)(methyl)(methylimino)-λ6-sulfanone", true],
    // P-68.4.3.4
    ["O=S=Nc1ccccc1", "(phenylimino)-λ4-sulfanone", true],
    ["CN=S(=O)=O", "(methylimino)-λ6-sulfanedione", true],
    // P-68.4.3.3, P-68.4.3.5: without =O an imine's
    ["CCS(CC)=Nc1ccccc1", "S,S-diethyl-N-phenyl-λ4-sulfanimine", true],
    ["CS(C)=N", "S,S-dimethyl-λ4-sulfanimine", false],
    ["CS(C)(=N)=N", "S,S-dimethyl-λ6-sulfanediimine", false],
    // the letter of sulfur in front: O before N before ethyl before methyl, and N before phenyl before methyl before the lone pair
    ["CC[S@](C)(=O)=N", "(S)-ethyl(imino)(methyl)-λ6-sulfanone", false],
    ["CC[S@@](C)(=O)=N", "(R)-ethyl(imino)(methyl)-λ6-sulfanone", false],
    ["C[S@](=N)c1ccccc1", "(S)-S-methyl-S-phenyl-λ4-sulfanimine", false],
    // P-65.3.2.2.2: beside a class that comes before a ketone it is a group
    ["CS(=O)(=N)c1ccc(C(=O)O)cc1", "4-(methanesulfonimidoyl)benzoic acid", false],
  ])("%s is %s", (smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred });
    const read = readName(name);
    expect("readings" in read && read.readings.length === 1 && same(read.readings[0].smiles, smiles)).toBe(true);
  });

  it.each([
    "CS(C)(=O)=NS(=O)(=O)c1ccccc1", // the amide is the parent (P-68.4.3.4)
    "CS(C)(=O)=NC(C)=O",
    "CS(C)=Nc1ccc(N)cc1", // the amine is
    "CS(=O)(=N)c1ccc(C(C)=O)cc1", // two ketones of different kinds
    "CS(=O)(=N)CCS(C)(=O)=N",
  ])("%s has no name yet", (smiles) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ none: expect.stringContaining("joined through sulfur") });
  });

  it.each([
    ["S,S-dimethyl-N-phenylsulfoximide", "CS(C)(=O)=Nc1ccccc1"],
    ["(S)-S-ethyl-S-methylsulfoximine", "CC[S@](C)(=O)=N"],
    ["S,S-diethyl-N-phenylsulfimide", "CCS(CC)=Nc1ccccc1"],
    ["S,S-diphenylsulfilimine", "N=S(c1ccccc1)c1ccccc1"],
  ])("%s is read", (name, smiles) => {
    const read = readName(name);
    expect("readings" in read && read.readings.length === 1 && same(read.readings[0].smiles, smiles)).toBe(true);
  });
});
