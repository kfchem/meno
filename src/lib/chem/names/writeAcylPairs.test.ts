import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

const identity = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

/** Anhydrides, peroxyanhydrides and the halides of two acyl groups: each name worked out by the rule at its left. */
const WRITTEN: [rule: string, smiles: string, name: string][] = [
  ["P-65.7.1", "CC(=O)OC(C)=O", "acetic anhydride"],
  ["P-65.7.1", "FC(F)(F)C(=O)OC(=O)C(F)(F)F", "trifluoroacetic anhydride"],
  ["P-65.7.1", "O=C(OC(=O)c1ccccc1)c1ccccc1", "benzoic anhydride"],
  ["P-65.7.1", "CC(C)C(=O)OC(=O)C(C)C", "2-methylpropanoic anhydride"],
  ["P-65.7.1", "O=C(OC(=O)C1CCCC1)C1CCCC1", "cyclopentanecarboxylic anhydride"],
  ["P-65.7.1", "CC[C@H](C)C(=O)OC(=O)[C@@H](C)CC", "(2S)-2-methylbutanoic anhydride"],
  ["P-65.7.2", "CC(=O)OC(=O)c1ccccc1", "acetic benzoic anhydride"],
  ["P-65.7.2", "CCCC(=O)OC(=O)C(Cl)Cl", "butanoic dichloroacetic anhydride"],
  ["P-65.7.2", "CC(=O)OC=O", "acetic formic anhydride"],
  // (before an ester and a ketone: P-41)
  ["P-41", "COC(=O)CCC(=O)OC(C)=O", "acetic 4-methoxy-4-oxobutanoic anhydride"],
  ["P-65.7.1", "CS(=O)(=O)OS(C)(=O)=O", "methanesulfonic anhydride"],
  ["P-65.7.1", "FC(F)(F)S(=O)(=O)OS(=O)(=O)C(F)(F)F", "trifluoromethanesulfonic anhydride"],
  ["P-65.7.2", "CCC(=O)OS(C)(=O)=O", "methanesulfonic propanoic anhydride"],
  ["P-65.7.4", "O=C(OOC(=O)c1ccccc1)c1ccccc1", "benzoic peroxyanhydride"],
  ["P-65.7.4", "CCC(=O)OOC(=O)CC", "propanoic peroxyanhydride"],
  ["P-65.7.4", "CC(=O)OOC(=O)CCC", "acetic butanoic peroxyanhydride"],
  ["P-65.5.1", "ClC(=O)C(Cl)=O", "oxalyl dichloride"],
  ["P-65.5.1", "ClC(=O)CCC(Cl)=O", "butanedioyl dichloride"],
  ["P-65.5.1", "BrC(=O)CCCC(Br)=O", "pentanedioyl dibromide"],
  ["P-65.5.1", "ClC(=O)c1ccc(cc1)C(Cl)=O", "benzene-1,4-dicarbonyl dichloride"],
  ["P-65.5.1", "ClS(=O)(=O)CCCS(Cl)(=O)=O", "propane-1,3-disulfonyl dichloride"],
];

describe("names of anhydrides and of halides of two acyl groups", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred: true });
    expect(identity(name)).toHaveLength(1);
  });

  it.each([
    ["P-65.5.1", "succinyl dichloride", "butanedioyl dichloride"],
    ["P-65.5.1", "phthaloyl dichloride", "benzene-1,2-dicarbonyl dichloride"],
    ["P-65.5.1", "isophthaloyl dichloride", "benzene-1,3-dicarbonyl dichloride"],
    ["P-65.5.1", "terephthaloyl dichloride", "benzene-1,4-dicarbonyl dichloride"],
    ["P-65.5.1", "ethanedioyl dichloride", "oxalyl dichloride"],
    ["P-65.7.4", "dibenzoyl peroxide", "benzoic peroxyanhydride"],
  ])("%s: %s is read as %s", (_, name, same) => {
    expect(identity(name)).toHaveLength(1);
    expect(identity(name)).toEqual(identity(same));
  });

  // (an acid is senior to an anhydride and to a halide, an anhydride and an ester to a halide: P-41. Two anhydrides are P-65.7.6)
  it.each(["CC(=O)OC(=O)CCC(=O)O", "ClC(=O)CC(C(=O)OC)CC(Cl)=O", "ClC(=O)CC(C(=O)O)CC(Cl)=O"])("%s has no name of this kind", (smiles) => {
    const got = writeName(smilesInput(smiles));
    expect("name" in got ? got.name : "").not.toMatch(/anhydride$|dichloride$/);
  });

  // (the centre is R in the acid, where the ester's CO is before the acid's, and S in the anhydride: P-92.1.4)
  it("says no name where the acid's letter is another one than the compound's", () => {
    expect(writeName(smilesInput("C[C@H](C(=O)OC)C(=O)OC(C)=O"))).toHaveProperty("none");
  });
});

/** Dianhydrides of a chain of three acids (P-65.7.6.1), from the end that is first by the alphabet. */
describe("dianhydrides of chains", () => {
  it.each([
    ["CC(=O)OC(=O)CCCC(=O)OC(C)=O", "diacetic pentanedioic dianhydride", true],
    ["CCCC(=O)OS(=O)(=O)CCS(=O)(=O)OC(C)=O", "acetic ethane-1,2-disulfonic butanoic dianhydride", true],
    ["CC(=O)OC(=O)CC(=O)OC(=O)c1ccccc1", "acetic propanedioic benzoic dianhydride", true],
    ["O=C(OC(=O)CC(=O)OC(=O)c1ccccc1)c1ccccc1", "dibenzoic propanedioic dianhydride", true],
    ["FCC(=O)OC(=O)CCC(=O)OC(=O)CF", "bis(fluoroacetic) butanedioic dianhydride", false],
    ["CCC[C@H](C)C(=O)OC(=O)CC(=O)OC(=O)[C@@H](C)CCC", "bis[(2S)-2-methylpentanoic] propanedioic dianhydride", false],
  ] as const)("%s is %s", (smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name, preferred });
  });
  it("reads both compounds where the middle acid's groups are not alike, and writes neither", () => {
    const read = readName("acetic ethylbutanedioic propanoic dianhydride");
    expect("readings" in read && read.readings.length).toBe(2);
    expect(writeName(smilesInput("CCC(=O)OC(=O)CC(CC)C(=O)OC(C)=O"))).not.toHaveProperty("name");
  });
  it("gives no such name beside a free acid, for a longer chain or for a middle acid of one group", () => {
    for (const smiles of ["CC(=O)OC(=O)CC(CC(=O)OC(C)=O)C(=O)O", "CC(=O)OC(=O)CCC(=O)OC(=O)CCC(=O)OC(C)=O", "OP(=O)(O)CC(=O)OC(=O)CC(=O)OC(=O)CP(=O)(O)O"]) expect(writeName(smilesInput(smiles))).not.toHaveProperty("name");
    for (const name of ["diacetic butanoic dianhydride", "acetic butanedioic dianhydride"]) expect("readings" in readName(name), name).toBe(false);
  });
});
