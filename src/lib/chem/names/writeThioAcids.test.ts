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
  // (on a ring, in the middle of a chain or on another atom the group has one word: P-65.2.1.5, P-65.2.1.6)
  ["P-65.2.1.6", "OC(=O)c1cccc(c1)C(=S)S", "3-(dithiocarboxy)benzoic acid"],
  ["P-65.2.1.6", "OC(=O)CC(CC(=O)O)C(=S)S", "3-(dithiocarboxy)pentanedioic acid"],
  ["P-65.2.1.6", "OC(=O)c1cc(C(=S)S)cc(C(=S)S)c1", "3,5-bis(dithiocarboxy)benzoic acid"],
  ["P-65.2.1.6", "OC(=O)c1ccc(cc1)NC(=S)S", "4-[(dithiocarboxy)amino]benzoic acid"],
  ["P-65.2.1.6", "OC(=O)c1cccc(c1)C(=S)O", "3-(hydroxycarbonothioyl)benzoic acid"],
  ["P-65.2.1.6", "OC(=O)c1ccc(cc1)C(=O)S", "4-(sulfanylcarbonyl)benzoic acid"],
  ["P-65.6.3.3.7.1", "OC(=O)c1cccc(c1)C(=S)SCC", "3-[(ethylsulfanyl)carbonothioyl]benzoic acid"],
  ["P-65.6.3.3.7.1", "OC(=O)CSC(=S)OCC", "[(ethoxycarbonothioyl)sulfanyl]acetic acid"],
  // (at the end of a chain it is said by its two atoms: P-65.1.5.1)
  ["P-65.1.5.1", "OC(=O)CCC(=S)O", "4-hydroxy-4-sulfanylidenebutanoic acid"],
];

describe("acids with sulfur for oxygen, and their esters", () => {
  it.each(WRITTEN)("%s: %s is %s", (_, smiles, name) => {
    expect(writeName(smilesInput(smiles))).toMatchObject({ name });
  });
});

describe("the acyl groups of acids with sulfur or selenium as prefixes (P-65.1.7.2, P-65.2.1.5)", () => {
  it.each([
    ["CCC(=S)c1ccc(cc1)C(=O)O", "4-(propanethioyl)benzoic acid"],
    ["S=Cc1cccc(c1)C(=O)O", "3-(methanethioyl)benzoic acid"],
    ["OC(=O)c1cccc(c1)C(=S)C1CCCC1", "3-(cyclopentanecarbothioyl)benzoic acid"],
    ["OC(=O)c1cccc(c1)C(=[Se])c1ccccc1", "3-(benzenecarboselenoyl)benzoic acid"],
    ["OC(=O)c1cccc(c1)C(=S)Br", "3-carbonobromidothioylbenzoic acid"],
    ["OC(=O)c1cccc(c1)C(=O)Cl", "3-carbonochloridoylbenzoic acid"],
    ["OC(=O)c1cccc(c1)C(=[Se])O", "3-(hydroxycarbonoselenoyl)benzoic acid"],
    ["OC(=O)c1cccc(c1)C(=[Se])N", "3-carbamoselenoylbenzoic acid"],
    // (in the chain of the parent =S is a group of its own)
    ["S=C(c1ccccc1)CC(=O)O", "3-phenyl-3-sulfanylidenepropanoic acid"],
  ])("%s", (smiles, name) => { const w = writeName(smilesInput(smiles) as never); expect("name" in w && w.name).toBe(name); });
});
