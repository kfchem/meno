import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const key = (smiles: string, groups?: IdentityInput["groups"]) => identity({ ...(smilesInput(smiles) as IdentityInput), ...(groups ? { groups } : {}) }).text;
const readings = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) throw new Error(`${name}: ${r.stopped.said}`);
  return r.readings;
};

/** Rule, name, and the structures it is the name of: made by the rule, the SMILES worked out by hand. */
const KNOWN: [string, string, ...string[]][] = [
  ["P-21.2.1", "octane", "CCCCCCCC"],
  ["P-14.2.1.2", "docosane", "C".repeat(22)],
  ["P-14.2.1.2", "henicosane", "C".repeat(21)],
  ["P-14.2.1.2", "pentatriacontane", "C".repeat(35)],
  ["P-14.2.1.2", "undecahectane", "C".repeat(111)],
  ["P-22.1.1", "cyclooctane", "C1CCCCCCC1"],
  ["P-31.1.1.1", "hex-2-ene", "CC=CCCC"],
  ["P-31.1.1.2", "hexa-1,4-diene", "C=CCC=CC"],
  ["P-31.1.2.2.1", "hex-1-en-4-yne", "C=CCC#CC"],
  ["P-31.1.3.1", "3-chlorocyclohexene", "ClC1C=CCCC1"],
  ["P-14.3.1", "cyclohex-1(6)-ene", "C1=CCCCC1"],
  ["P-33.2.1", "heptan-3-ol", "CCC(O)CCCC"],
  ["P-33.2.1", "pentane-2,4-dione", "CC(=O)CC(=O)C"],
  ["P-33.2.1", "pentanenitrile", "CCCCC#N"],
  ["P-33.2.1", "pentanedial", "O=CCCCC=O"],
  ["P-33.2.1", "cyclopentane-1,3-dicarboxamide", "NC(=O)C1CCC(C1)C(N)=O"],
  ["P-33.2.1", "cyclobutanecarbonitrile", "N#CC1CCC1"],
  ["P-33.2.1", "cyclopentanecarbaldehyde", "O=CC1CCCC1"],
  ["P-33.2.1", "pentane-2-thiol", "CC(S)CCC"],
  ["P-33.2.1", "butan-2-imine", "CC(=N)CC"],
  ["P-65.1.2.2", "pentane-1,3,5-tricarboxylic acid", "OC(=O)CCC(C(=O)O)CCC(=O)O"],
  ["P-16.7.1", "hex-4-en-2-yn-1-ol", "OCC#CC=CC"],
  ["P-29.3.2.2", "4-(pentan-3-yl)octane", "CCCC(C(CC)CC)CCCC"],
  ["P-29.2", "propylidenecyclopentane", "CCC=C1CCCC1"],
  ["P-16.3.5", "1,4-bis(2-chloroethyl)benzene", "ClCCc1ccc(CCCl)cc1"],
  ["P-16.5.1.1", "1-[(3-bromopropyl)sulfanyl]butane", "BrCCCSCCCC"],
  ["P-63.2.2.2", "1-(2-chloroethoxy)butane", "ClCCOCCCC"],
  ["P-63.2.2.1.1", "(pentyloxy)cyclohexane", "CCCCCOC1CCCCC1"],
  ["P-61.5.1", "1-nitropentane", "CCCCC[N+](=O)[O-]"],
  ["P-62.2.1.2", "N-ethyl-N-methylpentan-2-amine", "CCCC(C)N(C)CC"],
  ["P-62.2.1.2", "ethyl(propyl)amine", "CCNCCC"],
  ["P-62.2.4.1.2", "N1-methylpentane-1,4-diamine", "CNCCCC(C)N"],
  ["P-62.2.4.1.2", "N4-methylpentane-1,4-diamine", "NCCCC(C)NC"],
  ["P-65.6.3.2.1", "pentyl 3-oxohexanoate", "CCCC(=O)CC(=O)OCCCCC"],
  ["P-65.6.3.2.1", "2-chloroethyl butanoate", "CCCC(=O)OCCCl"],
  ["P-65.6.3.3.2.1", "dimethyl hexanedioate", "COC(=O)CCCCC(=O)OC"],
  ["P-65.6.3.3.2.1", "1-ethyl 5-methyl 2-chloropentanedioate", "CCOC(=O)C(Cl)CCC(=O)OC"],
  ["P-65.6.3.3.2.1", "1,1-diethyl 4-methyl butane-1,1,4-tricarboxylate", "CCOC(=O)C(C(=O)OCC)CCCC(=O)OC"],
  // a place left out: where there is one, or all are alike, one structure; else each
  ["P-14.3.4.4", "octafluoropropane", "FC(F)(F)C(F)(F)C(F)(F)F"],
  ["P-14.3.4.6", "bromobenzene", "Brc1ccccc1"],
  ["P-14.3.4.2", "cyclopentanol", "OC1CCCC1"],
  ["P-14.3.4.2", "3-chlorocyclopentanol", "OC1CCC(Cl)C1"],
  ["P-14.3.4", "pentanol", "OCCCCC", "CC(O)CCC", "CCC(O)CC"],
  ["P-14.3.4", "dibromobenzene", "Brc1ccccc1Br", "Brc1cccc(Br)c1", "Brc1ccc(Br)cc1"],
  ["P-14.3.4", "ethyl methyl 2-chloropentanedioate", "CCOC(=O)C(Cl)CCC(=O)OC", "COC(=O)C(Cl)CCC(=O)OCC"],
  ["P-44.3", "methylpropane", "CC(C)C"],
  ["P-64.1.1", "pentanone", "CC(=O)CCC", "CCC(=O)CC"],
  ["P-16.5.1.1", "3-bromopropylbenzene", "BrCCCc1ccccc1", "Brc1ccccc1CCC", "Brc1cccc(CCC)c1", "Brc1ccc(CCC)cc1"],
  // older forms with one reading
  ["P-14.3.2", "2-hexanol", "CC(O)CCCC"],
  ["P-14.3.2", "4-methyl-3-penten-2-one", "CC(=O)C=C(C)C"],
  ["P-14.3.2", "1,4-pentadiene", "C=CCC=C"],
  ["P-29.6.3", "isobutyl pentanoate", "CCCCC(=O)OCC(C)C"],
  // any shape of bracket, any dash, letters as an input method types them
  ["P-16.5", "1-{(2-bromoethyl)oxy}pentane", "BrCCOCCCCC"],
  ["P-16.2.4", "pentan\u20102\u2013ol", "CC(O)CCC"],
  ["P-16.2.4", "\uff12\uff0dhexanol", "CC(O)CCCC"],
  // configuration
  ["P-91.2.1.1", "(2S)-2-bromobutane", "CC[C@H](C)Br"],
  ["P-91.2.1.1", "(R)-pentan-2-ol", "CCC[C@@H](C)O"],
  ["P-93.5", "(2R,3R)-3-chlorobutan-2-ol", "C[C@@H](O)[C@@H](C)Cl"],
  ["P-91.2.1.1", "(2E,4Z)-hexa-2,4-diene", "C/C=C/C=C\\C"],
  ["P-91.2.1.1", "1-[(2R)-butan-2-yl]-4-chlorobenzene", "CC[C@@H](C)c1ccc(Cl)cc1"],
  ["P-91.2.1.2.1", "trans-hex-3-ene", "CC/C=C/CC"],
  ["P-91.2.1.2.1", "cis-cyclohexane-1,4-diol", "O[C@H]1CC[C@@H](O)CC1"],
  ["P-91.2.1.2.1", "cis-1,2-dimethylcyclopentane", "C[C@H]1CCC[C@H]1C"],
];

describe("a name read by the rules", () => {
  it.each(KNOWN)("%s: %s", (_rule, name, ...smiles) => {
    expect(readings(name).map((r) => r.identity).sort()).toEqual(smiles.map((s) => key(s)).sort());
  });

  it("gives a SMILES that is the structure read", () => {
    for (const [, name] of KNOWN) for (const r of readings(name)) expect(key(r.smiles), name).toBe(r.identity);
  });

  it("holds a racemate and a relative configuration as what they are (P-93.1.3, P-93.1.2.1)", () => {
    const both = "CC[C@H](C)Br";
    const at = [2];
    expect(readings("rac-(2S)-2-bromobutane").map((r) => r.identity)).toEqual([key(both, [{ kind: "and", atoms: at }])]);
    expect(readings("rel-(2R)-2-bromobutane").map((r) => r.identity)).toEqual([key(both, [{ kind: "or", atoms: at }])]);
    // (trans: one hand or the other, not known which; cis is its own mirror image)
    expect(readings("trans-1,2-dimethylcyclopentane")[0].input.groups?.map((g) => g.kind)).toEqual(["or"]);
    expect(readings("cis-1,2-dimethylcyclopentane")[0].input.groups).toBeUndefined();
  });

  it.each([
    ["2-methylbutann", 'Not read after "2-methylbut": "ann" is no part of a name Meno knows.', 11, 14],
    ["8-chlorohexane", 'Locant 8 is not on "hexane".', 0, 8],
    // (place 1 of such a ring is its atom that is no carbon, P-22.2.2.1.1: the 3 is not the oxygen's)
    ["4-chloro-3-oxepane", 'Locant 3 is not on "3-oxepane".', 9, 18],
    ["2,2,2-trichlorobutane", "Carbon 2 would have too many bonds.", 0, 15],
    ["(2-chlorobutane", 'A bracket opened at "(2-chlorobut" is not closed.', 0, 1],
    ["2-chloro]butane", 'The bracket "]" closes nothing.', 8, 9],
    ["ethyl methyl propanoate", '2 groups are named for 1 place on "propanoate".', 0, 12],
    ["(2R)-propan-2-ol", "R is given at 2, where the structure has nothing it can say.", 0, 16],
    ["(R)-2,3-dichloropentane", "R is given without a place, and it could stand at several.", 0, 23],
    ["cis-hexa-2,4-diene", '"cis" does not say which two groups it is about here.', 0, 18],
    ["", "There is no name to read.", 0, 0],
  ])("says where it stopped: %s", (name, said, at, to) => {
    expect(readName(name)).toEqual({ stopped: { said, at, to } });
  });
});
