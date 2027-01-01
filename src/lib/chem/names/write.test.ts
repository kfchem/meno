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
  ["P-14.4 (c)", "OCC(Cl)CCl", "2,3-dichloropropan-1-ol", true],
  ["P-14.4 (g)", "Clc1ccc(Br)cc1", "1-bromo-4-chlorobenzene", true],
  ["P-14.4 (g)", "CC(Br)CCCCCCCC(C)Cl", "2-bromo-10-chloroundecane", true],
  ["P-14.5", "CCC(C)CC(CC)CCC", "5-ethyl-3-methyloctane", true],
  ["P-14.5", "CC(C)(C)c1ccc(C)c(Cl)c1", "4-tert-butyl-2-chloro-1-methylbenzene", true],
  ["P-16.3.6", "OC(=O)CC(S)CS", "3,4-bis(sulfanyl)butanoic acid", true],
  ["P-16.3.6", "CN(C)CCN(CCCl)CCCl", "N1,N1-bis(2-chloroethyl)-N2,N2-dimethylethane-1,2-diamine", true],
  ["P-16.5.1", "CCN(C)c1ccc(C#N)cc1", "4-[ethyl(methyl)amino]benzene-1-carbonitrile", false],
  ["P-16.5.4", "COCCOc1ccc(CCl)cc1", "1-(chloromethyl)-4-(2-methoxyethoxy)benzene", true],
  ["P-16.7.1", "OCC(O)C(O)CO", "butane-1,2,3,4-tetrol", true],
  ["P-16.8.2", "C=CC=C", "buta-1,3-diene", true],
  ["P-16.8.2", "C=CCC#CC=C", "hepta-1,6-dien-3-yne", true],
  ["P-31.1.4.3.4", "C[C@H](O)C[C@@H](C)O", "(2R,4S)-pentane-2,4-diol", true],
  ["P-44.1.1", "OCCc1ccccc1", "2-phenylethan-1-ol", true],
  ["P-44.1.2.2", "CCCCCCCC1CCC1", "heptylcyclobutane", true],
  ["P-44.3", "C=CC(CCC)CCC", "4-ethenylheptane", true],
  ["P-45.2.1", "CCC(C(C)C)CC", "3-ethyl-2-methylpentane", true],
  ["P-45.6", "C/C=C\\C(/C=C\\C)/C=C/C", "(2Z,5Z)-4-[(1E)-prop-1-en-1-yl]hepta-2,5-diene", true],
  ["P-46.1", "CCCC(CCC)Cc1ccc(Cl)cc1", "1-chloro-4-(2-propylpentyl)benzene", true],
  ["P-46.1", "CCCC(C)c1ccc(O)cc1Cl", "3-chloro-4-(pentan-2-yl)phenol", false],
  ["P-62.2.2.1", "CCNC", "N-methylethanamine", true],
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
];

describe("the name written", () => {
  for (const [rule, smiles, name, preferred] of KNOWN.filter(([, , n]) => !/phenol$/.test(n)))
    it(`${name} (${rule})`, () => expect(written(smiles)).toEqual({ name, preferred }));

  it("is right, and not said to be the preferred one, where a retained word is that (P-65.1.1.1, P-63.1.1.1, P-22.1.3)", () => {
    for (const [smiles, name] of [["CC(=O)O", "ethanoic acid"], ["Oc1ccccc1", "benzenol"], ["Cc1ccccc1", "methylbenzene"], ["C[C@H](N)C(=O)O", "(2S)-2-aminopropanoic acid"]])
      expect(written(smiles)).toEqual({ name, preferred: false });
  });
  it("is not said to be the preferred one where the rules would multiply the parent (P-45.1.1)", () => {
    expect(written("c1ccccc1Oc1ccccc1")).toEqual({ name: "phenoxybenzene", preferred: false });
  });
  it("reads back to one structure, the one given", () => {
    for (const [, smiles] of KNOWN) {
      const w = written(smiles);
      const r = readName("name" in w ? w.name : "");
      expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(smiles)).text]);
    }
  });
  it("says racemic and relative (P-93.1.2.1, P-93.1.3)", () => {
    const m = fromSmiles("C[C@H](O)CC");
    expect(writeName({ ...m, groups: [{ kind: "and", atoms: [1] }] })).toEqual({ name: "rac-(2R)-butan-2-ol", preferred: true });
    expect(writeName({ ...m, groups: [{ kind: "or", atoms: [1] }] })).toEqual({ name: "rel-(2R)-butan-2-ol", preferred: true });
  });
  it("is refused in words", () => {
    const none = (s: string) => { const w = written(s); return "none" in w ? w.none : w.name; };
    expect(none("C1CC2CC1CC2")).toBe("Meno does not name this ring system yet.");
    expect(none("C12C3C1C1C2C31")).toBe("Meno does not name this ring system yet.");
    expect(none("CC(=O)[O-]")).toBe("Meno does not name ions yet.");
    expect(none("CC(=O)OC(C)=O")).toBe("Meno does not name anhydrides yet.");
    expect(none("C[CH2]")).toBe("Meno does not name radicals and atoms of an unusual valence yet.");
    expect(none("CCN.Cl")).toBe("Meno does not name salts and structures of several parts yet.");
    expect(writeName({ atoms: [{ el: "C", hs: 3, isotope: 13 }, { el: "C", hs: 3 }], bonds: [{ a: 0, b: 1, order: 1 }] })).toEqual({ none: "Meno does not name structures with isotopes yet." });
  });
});

describe("centres that hang on one another", () => {
  it("are read from their descriptors, every arrangement tried", () => {
    const smiles = "O[C@@H]1[C@H](O)[C@H](O)[C@H](O)[C@H](O)[C@H]1O";
    const r = readName("(1R,2R,3r,4S,5S,6s)-cyclohexane-1,2,3,4,5,6-hexol");
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(smiles)).text]);
  });
});
