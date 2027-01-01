import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const same = (rows: [string, string][]) => {
  for (const [name, smiles] of rows) expect(first(name), name).toBe(identity(smilesInput(smiles)).text);
};

describe("names whose end was not known", () => {
  it("joins like parents about a carbon or nitrogen with groups on it (P-15.3.1.2.1.2)", () =>
    same([
      ["(1-hydroxyethylidene)bisphosphonic acid", "CC(O)(P(=O)(O)O)P(=O)(O)O"],
      ["4,4'-(phenylmethylidene)dianiline", "Nc1ccc(cc1)C(c1ccccc1)c1ccc(N)cc1"],
      ["4,4'-(1-methylethylidene)bisphenol", "CC(C)(c1ccc(O)cc1)c1ccc(O)cc1"],
      ["2,2'-(ethylimino)diethanol", "CCN(CCO)CCO"],
      ["2,2'-[(carboxymethyl)imino]diacetic acid", "OC(=O)CN(CC(=O)O)CC(=O)O"],
    ]));
  it("reads an oxide after the name of an ion", () =>
    same([
      ["pyridin-3-aminium 1-oxide", "[O-][n+]1cccc([NH3+])c1"],
      ["4-hydroxy-N,N,N-trimethyl-3,5-dioxa-4-phosphaheptan-1-aminium 4-oxide", "CCOP(=O)(O)OCC[N+](C)(C)C"],
    ]));
  it("reads hydroxy and oxido on phosphorus between two oxygens as the phosphoric diester, and not elsewhere", () => {
    same([["4-hydroxy-4-oxido-3,5-dioxa-4\u03bb5-phosphaheptane", "CCOP(=O)(O)OCC"]]);
    expect(first("4-hydroxy-4-oxido-3-oxa-4\u03bb5-phosphaheptane")).toMatch(/also has hydrogen/);
  });
  it("puts fluorine for every hydrogen on carbon but an aldehyde's", () => {
    same([
      ["perfluorobutanoic acid", "OC(=O)C(F)(F)C(F)(F)C(F)(F)F"],
      ["perfluoropropanal", "O=CC(F)(F)C(F)(F)F"],
      ["ethyl perfluoropropanoate", "CCOC(=O)C(F)(F)C(F)(F)F"],
      ["perfluorobenzene", "Fc1c(F)c(F)c(F)c(F)c1F"],
    ]);
    expect(readName("perfluorohexyloctane")).toHaveProperty("stopped");
    // (what stands before the word keeps its hydrogens)
    same([
      ["2,2-bis(4-hydroxyphenyl)perfluoropropane", "Oc1ccc(cc1)C(c1ccc(O)cc1)(C(F)(F)F)C(F)(F)F"],
      ["N-ethylperfluorobutane-1-sulfonamide", "CCNS(=O)(=O)C(F)(F)C(F)(F)C(F)(F)C(F)(F)F"],
      ["perfluoro-2-methylpropane", "FC(C(F)(F)F)(C(F)(F)F)C(F)(F)F"],
    ]);
  });
  it("reads the amide of beta-alanine, N being the amide's (P-66.1.1.3.1.1)", () => {
    same([
      ["N-ethyl-beta-alaninamide", "NCCC(=O)NCC"],
      ["N(3)-acetyl-beta-alaninamide", "CC(=O)NCCC(N)=O"],
    ]);
    // (an acyl group is on the nitrogen that has none first, as on glycinamide)
    same([["N-acetyl-beta-alaninamide", "CC(=O)NCCC(N)=O"]]);
  });
  it("reads acylcholines, a hand before carnitine, spelled ring places and the sulfur's place in thiourea", () => {
    same([
      ["butanoylcholine", "CCCC(=O)OCC[N+](C)(C)C"],
      ["acetylthiocholine", "CC(=O)SCC[N+](C)(C)C"],
      ["O-acetyl-(R)-carnitine", "CC(=O)O[C@H](CC([O-])=O)C[N+](C)(C)C"],
      ["ortho-cresol", "Cc1ccccc1O"],
      ["1,3-diethyl-2-thiourea", "CCNC(=S)NCC"],
    ]);
    expect(readName("succinylcholine")).toHaveProperty("stopped");
  });
});
