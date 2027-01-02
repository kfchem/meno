import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

const same = (name: string, smiles: string) => {
  const read = readName(name);
  expect("readings" in read ? read.readings.map((r) => identity(smilesInput(r.smiles)).text) : read.stopped.said).toEqual([identity(smilesInput(smiles)).text]);
};

/** Carbamic acid with =NH for its =O (isourea), with O or S beside it, and its esters: N has single bonds, N' the double one (P-66.1.6.1.2.1, P-66.1.6.1.3.2). */
const WRITTEN: [rule: string, smiles: string, name: string][] = [
  ["P-66.1.6.1.2.1", "OC(=N)N(C)C", "N,N-dimethylcarbamimidic acid"],
  ["P-66.1.6.1.3.2", "SC(=N)NCC", "N-ethylcarbamimidothioic acid"],
  ["P-66.1.6.1.2.1", "CCCOC(=N)N", "propyl carbamimidate"],
  ["P-66.1.6.1.2.1", "CCCOC(=NC)N(CC)CC", "propyl N,N-diethyl-N'-methylcarbamimidate"],
  ["P-66.1.6.1.2.1", "CCCOC(=N)NC1CCCC1", "propyl N-cyclopentylcarbamimidate"],
  ["P-66.1.6.1.3.2", "CCCSC(=N)N(CC)CC", "propyl N,N-diethylcarbamimidothioate"],
  ["P-66.1.6.1.3.2", "CCCSC(=NCC)N", "propyl N'-ethylcarbamimidothioate"],
  ["P-66.1.6.1.3.2", "CCCSC(=NC)NC", "propyl N,N'-dimethylcarbamimidothioate"],
  ["P-66.1.6.1.3.2", "CCCSC(NCC)=NC#N", "propyl N'-cyano-N-ethylcarbamimidothioate"],
  // (an ester's class is senior to an alcohol's and an amide's: P-41, table 4.4)
  ["P-41", "OCCCSC(=N)N", "3-hydroxypropyl carbamimidothioate"],
  ["P-41", "NC(=O)CCSC(=N)N", "3-amino-3-oxopropyl carbamimidothioate"],
  // (and is a group beside a carboxylic acid or its ester, held by S or by N: P-66.4.1.3.1, P-66.1.6.1.2.2)
  ["P-66.4.1.3.1", "CCOC(=O)CCCSC(=N)NC", "ethyl 4-[(N-methylcarbamimidoyl)sulfanyl]butanoate"],
  ["P-66.1.6.1.2.2", "CCOC(N)=NCCCC(=O)O", "4-{[amino(ethoxy)methylidene]amino}butanoic acid"],
];

/** Esters of carbonic acid with =NH for its =O (P-65.2.1.3): the letters of the elements its groups are on where it has both, as with its esters with S (P-65.6.3.3.7.2.1). */
const OF_CARBONIC: [rule: string, smiles: string, name: string][] = [
  ["P-65.2.1.3", "CCCOC(=N)OCCC", "dipropyl carbonimidate"],
  ["P-65.2.1.3", "CCCOC(=NC1CCCC1)OCC", "ethyl propyl N-cyclopentylcarbonimidate"],
  ["P-65.2.1.3", "CCCSC(=NC#N)SCCC", "dipropyl N-cyanocarbonimidodithioate"],
  ["P-65.6.3.3.7.2.1", "CCCSC(=NC)OCC", "O-ethyl S-propyl N-methylcarbonimidothioate"],
];

describe("carbamimidic acid and its esters", () => {
  it.each([...WRITTEN, ...OF_CARBONIC])("%s: %s is %s, and is read back", (_, smiles, name) => {
    const written = writeName(smilesInput(smiles));
    expect("name" in written ? written.name : written.none).toBe(name);
    same(name, smiles);
  });

  it.each([["S-ethylisothiourea", "CCSC(=N)N"], ["2-ethyl-1,1-dimethylisourea", "CCOC(=N)N(C)C"], ["S-ethyl-N,N'-diphenylisothiourea", "CCSC(Nc1ccccc1)=Nc1ccccc1"]])("the older name %s is read", (name, smiles) => same(name, smiles));
});
