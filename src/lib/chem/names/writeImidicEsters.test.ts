import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

/** Imidic acids, =NH for the =O of an acid, with O or S beside it, and their esters (P-65.1.3.1, P-65.6.3.3.7.1). What is on the N has the place N (P-65.1.3.3). */
const WRITTEN: [rule: string, smiles: string, name: string][] = [
  ["P-65.1.3.1", "CCCCC(=N)O", "pentanimidic acid"],
  ["P-65.1.3.1", "OC(=N)C1CCCC1", "cyclopentanecarboximidic acid"],
  ["P-65.1.3.3", "CCCCC(=NO)O", "N-hydroxypentanimidic acid"],
  ["P-65.1.5.1", "CCCCC(=N)S", "pentanimidothioic acid"],
  ["P-65.6.3.3.7.1", "CCCCC(=N)OCC", "ethyl pentanimidate"],
  ["P-65.6.3.3.7.1", "CCOC(=N)C1CCCC1", "ethyl cyclopentanecarboximidate"],
  ["P-65.6.3.3.7.1", "CCCCC(=N)SCC", "ethyl pentanimidothioate"],
  ["P-65.6.3.3.7.1", "CCSC(=N)C1CCCC1", "ethyl cyclopentanecarboximidothioate"],
  ["P-65.6.3.3.7.1", "CCCCOC=NC", "butyl N-methylmethanimidate"],
  ["P-65.6.3.3.7.1", "CCOC(=N)CCCC(=N)OCC", "diethyl pentanediimidate"],
  ["P-65.6.3.3.7.1", "CCOC(=N)N1CCCCC1", "ethyl piperidine-1-carboximidate"],
  // (the double bond to N has a side as an oxime's has: P-31.1.4.3.4, P-93.4.2)
  ["P-93.4.2", "CCO/C(CC)=N/OC", "ethyl (1E)-N-methoxypropanimidate"],
  ["P-93.4.2", "CCO/C(CC)=N\\OC", "ethyl (1Z)-N-methoxypropanimidate"],
  ["P-93.4.2", "CCS/C(CC)=N\\OC(=O)NC", "ethyl (1Z)-N-[(methylcarbamoyl)oxy]propanimidothioate"],
  // (senior to an amide and a ketone, junior to an acid and an ester of one, where the chain's end has "imino": P-41, table 4.4, P-65.1.3.1.2)
  ["P-41", "CCOC(=N)CCC(=O)N", "ethyl 4-amino-4-oxobutanimidate"],
  ["P-41", "CCOC(=N)CCC(C)=O", "ethyl 4-oxopentanimidate"],
  ["P-65.1.3.1.2", "CCOC(=N)CCC(=O)O", "4-ethoxy-4-iminobutanoic acid"],
  ["P-65.1.3.1.2", "CCOC(=N)CCC(=O)OC", "methyl 4-ethoxy-4-iminobutanoate"],
  ["P-41", "CCOC(=N)CCC(=S)OC", "O-methyl 4-ethoxy-4-iminobutanethioate"],
];

describe("imidic acids and their esters", () => {
  it.each(WRITTEN)("%s: %s is %s, and is read back", (_, smiles, name) => {
    const written = writeName(smilesInput(smiles));
    expect("name" in written ? written.name : written.none).toBe(name);
    const read = readName(name);
    expect("readings" in read ? read.readings.map((r) => identity(smilesInput(r.smiles)).text) : read.stopped.said).toEqual([identity(smilesInput(smiles)).text]);
  });

  it("an imidic acid's anhydride and a hydrazonic acid are not taken for an ester", () => {
    for (const smiles of ["CCC(=N)OC(=O)CC", "CCOC(=NN)CC"]) expect(writeName(smilesInput(smiles))).toHaveProperty("none");
  });
});
