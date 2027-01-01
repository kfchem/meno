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
describe("a known name and the structure written by hand are one compound", () => {
  it.each(KNOWN_STRUCTURES)("%s", (name, smiles) => expect(read(name)).toBe(identity(smilesInput(smiles)).text));
  it("holds for every row, and each other name is its row's", () => {
    const shown = new Set(KNOWN_STRUCTURES.map(([name]) => name));
    expect(Object.keys(KNOWN_NAMES).filter((name) => !shown.has(name))).toEqual([]);
    for (const [word, as] of Object.entries(KNOWN_TOO)) expect(read(word)).toBe(read(as));
  });
  it("takes esters and salts", () => {
    expect(read("dexamethasone 21-acetate")).toBe(identity(smilesInput("C[C@@H]1C[C@H]2[C@@H]3CCC4=CC(=O)C=C[C@@]4([C@]3([C@H](C[C@@]2([C@]1(C(=O)COC(C)=O)O)C)O)F)C")).text);
    expect(read("prednisolone acetate")).toBe(read("prednisolone 21-acetate"));
    expect(read("6alpha-methylprednisolone")).toBe(read("methylprednisolone"));
    expect(read("hydrocodone hydrobromide")).toMatch(/Br/);
  });
});
