import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import * as say from "./refusals";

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
    ["(S,R)-3-chlorobutan-2-ol", "C[C@H](O)[C@@H](C)Cl"],
  ])("%s: in the order of the locants", (name, smiles) => {
    const places = { "(E,Z)": "(2E,4Z)", "(Z,E)": "(2Z,4E)", "trans,cis": "(2E,4Z)", "(S,R)": "(2S,3R)" }[name.slice(0, name.indexOf("-"))]!;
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

/** ... and of a racemate: the atoms that turn together. */
const racemate = (smiles: string, ...atoms: number[]) => identity({ ...(smilesInput(smiles) as unknown as IdentityInput), groups: [{ kind: "and", atoms }] }).text;
// (P-93.1.3: "rac" before the preferred name, RS and SR in general use)
describe("a racemate by its letters", () => {
  it.each([
    ["(2RS)-2-chlorobutane", "CC[C@@H](C)Cl", [2]],
    ["(2SR)-2-chlorobutane", "CC[C@@H](C)Cl", [2]],
    ["(2RS,3SR)-3-chlorobutan-2-ol", "C[C@@H](O)[C@H](C)Cl", [1, 3]],
    ["(2RS,3RS)-3-chlorobutan-2-ol", "C[C@@H](O)[C@@H](C)Cl", [1, 3]],
    // (the one centre has both hands, the other one)
    ["(2R,3RS)-3-chlorobutan-2-ol", "C[C@@H](O)[C@H](C)Cl", [3]],
  ])("%s: with the places", (name, smiles, atoms) => expect(read(name)).toBe(racemate(smiles, ...atoms)));
  it.each(["(RS)-", "(R,S)-", "(R/S)-", "(rs)-", "(r,s)-"])("%s before a compound with one centre", (letters) => {
    expect(read(`${letters}2-chlorobutane`)).toBe(racemate("CC[C@@H](C)Cl", 2));
    expect(read(`${letters}ethyl 2-chloropropanoate`)).toBe(racemate("CCOC(=O)[C@@H](C)Cl", 5));
  });
  it.each(["(R,S)-3-chlorobutan-2-ol", "(RS)-3-chlorobutan-2-ol", "(R/S)-3-chlorobutan-2-ol", "(R,S)-hexane-2,3,5-triol", "(RS)-butane-2,3-diol"])("%s is refused: a racemate, or a letter for each", (name) => expect(read(name)).toBe(say.racemicOrEach));
  it("letters in a row that can be no racemate's stay", () => {
    // (two alike centres, and three letters)
    expect(read("(R,S)-butane-2,3-diol")).toBe(of("C[C@@H](O)[C@H](C)O"));
    expect(read("(R,R,S)-hexane-2,3,5-triol")).toBe(read("(2R,3R,5S)-hexane-2,3,5-triol"));
  });
  it("says nothing of two pairs of brackets, or where there is no centre", () => {
    expect(read("(RS)-1-phenylethyl (RS)-2-chloropropanoate")).toBe(say.severalRacemic);
    expect(read("(RS)-butan-1-ol")).toBe(say.notACentre("RS", ""));
    // (one of the two, not known which, is no racemate)
    expect(readName("(R or S)-2-chlorobutane")).toHaveProperty("stopped");
  });
});
