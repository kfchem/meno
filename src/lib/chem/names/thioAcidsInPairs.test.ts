import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const is = (smiles: string) => identity(smilesInput(smiles)).text;
const read = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };

/** Two acid groups with sulfur on one parent: "bis(...)" on a chain and "di" on a ring (P-16.3.5 (b), P-65.1.5.1, P-65.1.5.2), and an ester's letters on both (P-65.6.3.3.7.1). */
const READ: [rule: string, name: string, ...smiles: string[]][] = [
  ["P-65.1.5.1", "pentanebis(dithioic acid)", "SC(=S)CCCC(=S)S"],
  ["P-65.1.5.1", "pentanebis(thioic S-acid)", "SC(=O)CCCC(=O)S"],
  ["P-65.1.5.2", "cyclobutane-1,2-dicarbodithioic acid", "SC(=S)C1CCC1C(=S)S"],
  // (a letter for each hydrogen, as of the acids of carbon itself, P-65.2.1.2)
  ["P-65.1.5.2", "cyclopentane-1,3-dicarbothioic S,S-acid", "SC(=O)C1CCC(C1)C(=O)S"],
  ["P-65.1.5.2", "cyclopentane-1,3-dicarbothioic O,O-acid", "OC(=S)C1CCC(C1)C(O)=S"],
  ["P-65.6.3.3.7.1", "dipropyl pentanebis(dithioate)", "CCCSC(=S)CCCC(=S)SCCC"],
  ["P-65.6.3.3.7.1", "S,S-diethyl pentanebis(thioate)", "CCSC(=O)CCCC(=O)SCC"],
  ["P-65.6.3.3.7.1", "O,O-diethyl pentanebis(thioate)", "CCOC(=S)CCCC(=S)OCC"],
  ["P-65.6.3.3.7.1", "S-ethyl S-methyl pentanebis(thioate)", "CCSC(=O)CCCC(=O)SC"],
  ["P-65.6.3.3.7.1", "S,S-dimethyl cyclopentane-1,3-dicarbothioate", "CSC(=O)C1CCC(C1)C(=O)SC"],
  ["P-65.6.3.3.7.1", "S1-ethyl S4-methyl 2-fluorobenzene-1,4-dicarbothioate", "CCSC(=O)c1ccc(cc1F)C(=O)SC"],
  // (where the two places differ the letter alone does not say which)
  ["P-65.6.3.3.7.1", "S-ethyl S-methyl 2-fluorobenzene-1,4-dicarbothioate", "CCSC(=O)c1ccc(cc1F)C(=O)SC", "CSC(=O)c1ccc(cc1F)C(=O)SCC"],
];

describe("two acid groups with sulfur on one parent", () => {
  it.each(READ)("%s: reads %s", (_rule, name, ...smiles) => {
    const ids = read(name);
    expect([...ids].sort()).toEqual(smiles.map(is).sort());
  });

  it("asks for the letters, and for as many as there are", () => {
    expect(typeof read("diethyl pentanebis(thioate)")).toBe("string");
    expect(typeof read("cyclopentanecarbothioic S,S-acid")).toBe("string");
    expect(typeof read("S,O-diethyl pentanebis(thioate)")).toBe("string");
  });
});
