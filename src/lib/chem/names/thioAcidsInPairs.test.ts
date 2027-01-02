import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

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

const WRITTEN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-65.1.5.1", "SC(=S)CCCC(=S)S", "pentanebis(dithioic acid)", true],
  ["P-65.1.5.1", "SC(=O)CCCC(=O)S", "pentanebis(thioic S-acid)", false],
  ["P-65.1.5.1", "OC(=S)CC(O)=S", "propanebis(thioic O-acid)", false],
  ["P-65.1.5.2", "SC(=S)C1CCC(C1)C(=S)S", "cyclopentane-1,3-dicarbodithioic acid", true],
  ["P-65.1.5.2", "SC(=O)C1CCC(C1)C(=O)S", "cyclopentane-1,3-dicarbothioic S,S-acid", false],
  ["P-65.6.3.3.7.1", "CCSC(=O)CCCC(=O)SCC", "S,S-diethyl pentanebis(thioate)", true],
  ["P-65.6.3.3.7.1", "CCOC(=S)CCCC(=S)OCC", "O,O-diethyl pentanebis(thioate)", true],
  ["P-65.6.3.3.7.1", "CC(C)SC(=O)CC(=O)SC(C)C", "S,S-di(propan-2-yl) propanebis(thioate)", true],
  ["P-65.6.3.3.7.1", "CCSC(=S)CCCC(=S)SCC", "diethyl pentanebis(dithioate)", true],
  ["P-65.6.3.3.7.1", "CSC(=O)c1cccc(c1)C(=O)SC", "S,S-dimethyl benzene-1,3-dicarbothioate", true],
  ["P-65.6.3.3.7.1", "CSC(=O)CCCC(=O)SCC", "S-ethyl S-methyl pentanebis(thioate)", false],
  ["P-65.6.3.3.7.1", "CCSC(=O)c1ccc(cc1F)C(=O)SC", "S1-ethyl S4-methyl 2-fluorobenzene-1,4-dicarbothioate", false],
  ["P-65.6.3.3.7.1", "CCSC(=S)c1ccc(cc1F)C(=S)SC", "1-ethyl 4-methyl 2-fluorobenzene-1,4-dicarbodithioate", true],
];

describe("two acid groups with sulfur on one parent", () => {
  it.each(READ)("%s: reads %s", (_rule, name, ...smiles) => {
    const ids = read(name);
    expect([...ids].sort()).toEqual(smiles.map(is).sort());
  });

  // (dithio esters have no letter, and the number alone says the place)
  it("reads a number alone where both atoms are sulfur", () => {
    expect(read("1-ethyl 4-methyl 2-fluorobenzene-1,4-dicarbodithioate")).toEqual([is("CCSC(=S)c1ccc(cc1F)C(=S)SC")]);
    expect(typeof read("1-ethyl 4-methyl 2-fluorobenzene-1,4-dicarbothioate")).toBe("string");
  });

  it.each(WRITTEN)("%s: %s is %s", (_rule, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toEqual({ name, preferred });
  });

  // (an acid with its H on O is before one with it on S, and that before one with two S, P-43, table 4.3: not written)
  it.each(["COC(=S)CCC(=O)SC", "SC(=O)CCCC(=S)S", "OC(=S)CCCC(=O)S"])("%s has two kinds of acid, and no name yet", (smiles) => {
    expect(writeName(smilesInput(smiles))).toHaveProperty("none");
  });

  it("asks for the letters, and for as many as there are", () => {
    expect(typeof read("diethyl pentanebis(thioate)")).toBe("string");
    expect(typeof read("cyclopentanecarbothioic S,S-acid")).toBe("string");
    expect(typeof read("S,O-diethyl pentanebis(thioate)")).toBe("string");
  });
});
