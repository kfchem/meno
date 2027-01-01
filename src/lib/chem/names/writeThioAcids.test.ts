import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

/** An acid with sulfur for one of its oxygens or both, and its esters: a letter says on which element the hydrogen or the group is (P-65.1.5.1, P-65.6.3.3.7.1). */
const WRITTEN: [rule: string, smiles: string, name: string][] = [
  ["P-65.1.5.1", "CCCC(=O)S", "butanethioic S-acid"],
  ["P-65.1.5.1", "CCCC(O)=S", "butanethioic O-acid"],
  ["P-65.1.5.1", "CCCCC(=S)S", "pentane(dithioic acid)"],
  ["P-65.1.5.1", "SC(=O)C1CCCC1", "cyclopentanecarbothioic S-acid"],
  ["P-65.1.5.1", "SC(=S)N1CCCCC1", "piperidine-1-carbodithioic acid"],
  ["P-13.2.2.2", "ClC=CC(=S)S", "3-chloroprop-2-ene(dithioic acid)"],
  ["P-65.6.2.1", "[Na+].CCCC(=S)[S-]", "sodium butane(dithioate)"],
  ["P-65.6.3.3.7.1", "CCCC(=O)SC", "S-methyl butanethioate"],
  ["P-65.6.3.3.7.1", "CCCC(=S)OC", "O-methyl butanethioate"],
  ["P-65.6.3.3.7.1", "CCCC(=S)SCCC", "propyl butane(dithioate)"],
  ["P-65.6.3.3.7.1", "CC(C)SC(=O)C1CCCC1", "S-(propan-2-yl) cyclopentanecarbothioate"],
  ["P-65.6.3.3.7.1", "ClCCC(=O)SCCN", "S-(2-aminoethyl) 3-chloropropanethioate"],
  ["P-65.6.3.3.7.1", "CCSC(=O)N1CCCCC1", "S-ethyl piperidine-1-carbothioate"],
  // (beside an acid with its oxygens both are groups: P-65.1.5.1, P-65.6.3.3.7.1)
  ["P-65.6.3.3.7.1", "CC(=O)SCCC(=O)O", "3-(acetylsulfanyl)propanoic acid"],
  ["P-65.6.3.3.7.1", "SC(=O)CCC(=O)SC", "4-(methylsulfanyl)-4-oxobutanethioic S-acid"],
];

describe("acids with sulfur for oxygen, and their esters", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name });
  });

  // (two such groups need "bis(thioate)")
  it.each(["CSC(=O)CCC(=O)SC", "SC(=O)CCCC(=O)S"])("%s has no name yet", (smiles) => {
    expect(writeName(smilesInput(smiles))).toHaveProperty("none");
  });
});
