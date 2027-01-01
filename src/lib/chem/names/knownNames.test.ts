/** Natural products and drugs by their known names, against structures written by hand before the names were read. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { KNOWN_STRUCTURES } from "./knownNames.fixtures";
import { readName } from "./read";
import { KNOWN_NAMES, KNOWN_TOO } from "./table/knownNames";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).join(" ");
};
/** Acids that are rows of the one table, so that their words stand in no other file. */
const ACIDS: [string, string][] = [
  ["malic acid", "OC(=O)CC(O)C(=O)O"],
  ["L-malic acid", "OC(=O)C[C@H](O)C(=O)O"],
  ["linoleic acid", "CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)O"],
  ["alpha-linolenic acid", "CC/C=C\\C/C=C\\C/C=C\\CCCCCCCC(=O)O"],
  ["gamma-linolenic acid", "CCCCC/C=C\\C/C=C\\C/C=C\\CCCCC(=O)O"],
  ["arachidonic acid", "CCCCC/C=C\\C/C=C\\C/C=C\\C/C=C\\CCCC(=O)O"],
  ["elaidic acid", "CCCCCCCC/C=C/CCCCCCCC(=O)O"],
  ["eicosapentaenoic acid", "CC/C=C\\C/C=C\\C/C=C\\C/C=C\\C/C=C\\CCCC(=O)O"],
  ["docosahexaenoic acid", "CC/C=C\\C/C=C\\C/C=C\\C/C=C\\C/C=C\\C/C=C\\CCC(=O)O"],
];
describe("a known name and the structure written by hand are one compound", () => {
  it.each([...KNOWN_STRUCTURES, ...ACIDS])("%s", (name, smiles) => expect(read(name)).toBe(identity(smilesInput(smiles)).text));
  it("holds for every row, and each other name is its row's", () => {
    const shown = new Set(KNOWN_STRUCTURES.map(([name]) => name));
    expect(Object.keys(KNOWN_NAMES).filter((name) => !shown.has(name))).toEqual(["pentazocine", "atropine"]);
    for (const [word, as] of Object.entries(KNOWN_TOO)) expect(read(word)).toBe(read(as));
  });
  it("takes esters and salts", () => {
    expect(read("dexamethasone 21-acetate")).toBe(identity(smilesInput("C[C@@H]1C[C@H]2[C@@H]3CCC4=CC(=O)C=C[C@@]4([C@]3([C@H](C[C@@]2([C@]1(C(=O)COC(C)=O)O)C)O)F)C")).text);
    expect(read("prednisolone acetate")).toBe(read("prednisolone 21-acetate"));
    expect(read("6alpha-methylprednisolone")).toBe(read("methylprednisolone"));
    expect(read("hydrocodone hydrobromide")).toMatch(/Br/);
  });
  it("atropine is both hands of hyoscyamine", () => {
    const hand = smilesInput("CN1[C@@H]2CC[C@H]1C[C@H](C2)OC(=O)[C@H](CO)C3=CC=CC=C3");
    expect(identity(hand).text).toBe(read("hyoscyamine"));
    expect(read("atropine")).toBe(identity({ ...hand, groups: [{ kind: "and", atoms: [2, 5, 7, 12] }] }).text);
  });
  it("pentazocine is both hands of the (2R,6R,11R) benzazocine, by the numbers of its drug name", () => {
    const r = readName("pentazocine");
    if ("stopped" in r) throw new Error(r.stopped.said);
    const [{ input }] = r.readings;
    const flat = { ...input, atoms: input.atoms.map(({ tetra: _, ...a }) => a), groups: undefined };
    expect(identity(flat).text).toBe(identity(smilesInput("CC(C)=CCN1CCC2(C)C(C)C1CC1=C2C=C(O)C=C1")).text);
    expect(input.groups).toHaveLength(1);
    expect(input.groups![0]).toMatchObject({ kind: "and" });
    expect(input.groups![0].atoms).toHaveLength(3);
  });
  it("the acids give their esters", () => {
    for (const [name, smiles] of [
      ["methyl linoleate", "CCCCC/C=C\\C/C=C\\CCCCCCCC(=O)OC"],
      ["diethyl malate", "CCOC(=O)CC(O)C(=O)OCC"],
    ]) expect(read(name)).toBe(identity(smilesInput(smiles)).text);
  });
});
