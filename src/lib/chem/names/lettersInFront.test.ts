import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;

// (P-91.2.1.1 has each letter with its place; the names in general use leave the places out where every one of them has its letter)
describe("letters in front of a name without their places", () => {
  it.each([
    ["(E,E)-2,4-heptadienal", "CC/C=C/C=C/C=O"],
    ["(Z,Z)-hepta-2,5-dienoic acid", "C/C=C\\C/C=C\\C(=O)O"],
    ["(R,R)-hexane-2,5-diol", "C[C@@H](O)CC[C@@H](C)O"],
    ["cis,cis-2,5-heptadienoic acid", "C/C=C\\C/C=C\\C(=O)O"],
    ["(e)-3-heptene", "CC/C=C/CCC"],
    ["Z-3-heptene", "CC/C=C\\CCC"],
    ["(E)-ethyl 3-chloroacrylate", "CCOC(=O)/C=C/Cl"],
  ])("%s: all alike, as many as there are places", (name, smiles) => expect(read(name)).toBe(of(smiles)));
  it.each([
    ["(E,Z)-2,4-heptadienal", "CC/C=C\\C=C\\C=O"],
    ["(Z,E)-2,4-heptadienal", "CC/C=C/C=C\\C=O"],
    ["trans,cis-2,4-heptadienal", "CC/C=C\\C=C\\C=O"],
    ["(R,S)-3-chlorobutan-2-ol", "C[C@@H](O)[C@H](C)Cl"],
  ])("%s: in the order of the locants", (name, smiles) => {
    const places = { "(E,Z)": "(2E,4Z)", "(Z,E)": "(2Z,4E)", "trans,cis": "(2E,4Z)", "(R,S)": "(2R,3S)" }[name.slice(0, name.indexOf("-"))]!;
    expect(read(name)).toBe(read(places + name.slice(name.indexOf("-"))));
    expect(read(name)).toBe(of(smiles));
  });
  it.each([
    // (fewer letters than places, and more)
    "(E)-2,4-heptadienal",
    "(E,E,E)-2,4-heptadienal",
    "(R)-hexane-2,5-diol",
    "cis,cis-3-heptene",
    // (one of the places is a group's, which has no number of the parent)
    "(E,Z)-4-(prop-1-en-1-yl)hept-3-enoic acid",
    // (S without its brackets is the sulfur)
    "S-2-chlorobutane",
  ])("%s is not read: which is meant is not said", (name) => expect(readName(name)).toHaveProperty("stopped"));
});
