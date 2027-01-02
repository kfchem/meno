/** Racemates of names that are one hand's by themselves, or by their sign: both hands together (P-93.1.3), in one group however many centres there are. */
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import * as say from "./refusals";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const racemate = (smiles: string, ...atoms: number[]) => identity({ ...(smilesInput(smiles) as unknown as IdentityInput), groups: [{ kind: "and", atoms }] }).text;

describe("a racemate of a name with a hand of its own", () => {
  it.each(["(+/-)-", "(\u00b1)-", "rac-", "DL-", "dl-"])("%s before hormones and bases", (word) => {
    expect(read(`${word}epinephrine`)).toBe(racemate("CNC[C@H](O)c1ccc(O)c(O)c1", 3));
    expect(read(`${word}norepinephrine`)).toBe(racemate("NC[C@H](O)c1ccc(O)c(O)c1", 2));
    expect(read(`${word}phenylephrine`)).toBe(racemate("CNC[C@H](O)c1cccc(O)c1", 3));
    expect(read(`${word}nicotine`)).toBe(racemate("CN1CCC[C@H]1c1cccnc1", 5));
  });
  it("turns all centres of a compound together", () => {
    expect(read("(+/-)-morphine")).toBe(racemate("CN1CC[C@]23c4c5ccc(O)c4O[C@H]2[C@@H](O)C=C[C@H]3[C@H]1C5", 4, 13, 14, 18, 19));
    expect(read("(+/-)-camphor")).toBe(racemate("CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2", 3, 6));
  });
  it("is said of the base of a salt", () => {
    expect(read("(+/-)-epinephrine hydrochloride")).toBe(racemate("CNC[C@H](O)c1ccc(O)c(O)c1.Cl", 3));
  });
  it("says nothing certain in a peptide, where it may be of one residue alone", () => {
    expect(read("DL-alanylleucine")).toBe(say.racemicResidue);
  });
  it("holds the one centre of a name after rac- as both hands, and of two says nothing (P-93.1.3)", () => {
    expect(read("rac-2-bromobutane")).toBe(read("rac-(2S)-2-bromobutane"));
    expect(read("rac-1-phenylethan-1-amine")).toBe(read("rac-(1R)-1-phenylethan-1-amine"));
    expect(read("rac-2,3-dibromobutane")).toBe(read("2,3-dibromobutane"));
  });
  it("is said of the whole whose first word has brackets of its own", () => {
    expect(read("rel-[(1R,2R)-2-methylcyclohexyl] acetate")).toBe(read("rel-(1R,2R)-2-methylcyclohexyl acetate"));
    expect(read("rac-[(1R,2R)-2-methylcyclohexyl] acetate")).toBe(read("rac-(1R,2R)-2-methylcyclohexyl acetate"));
  });
  it.each(["(+/-)-", "(\u00b1)-", "dl-", "DL-", "D,L-", "rac-"])("%s before a name with one open centre is both its hands, and of two says nothing (P-93.1.3)", (word) => {
    expect(read(`${word}2-bromobutane`)).toBe(racemate("C[C@H](Br)CC", 1));
    expect(read(`${word}hexan-2-ol`)).toBe(racemate("C[C@H](O)CCCC", 1));
    expect(read(`${word}(3E)-pent-3-en-2-ol`)).toBe(racemate("C[C@H](O)/C=C/C", 1));
    expect(read(`${word}sec-butylamine hydrochloride`)).toBe(racemate("C[C@H](N)CC.Cl", 1));
    // (the capitals are refused there, as before)
    if (/^D/.test(word)) return;
    expect(read(`${word}2-bromopropane`)).toBe(read("2-bromopropane"));
    expect(read(`${word}hexane-2,4-diol`)).toBe(read("hexane-2,4-diol"));
  });
  it.each(["(+/-)-", "rac-"])("%s counts the sulfur of a sulfoxide among the open centres (P-93.2.4)", (word) => {
    expect(read(`${word}2-(methylsulfinyl)butane`)).toBe(read("2-(methylsulfinyl)butane"));
    expect(read(`${word}(methylsulfinyl)benzene`)).toBe(read("rac-(R)-(methylsulfinyl)benzene"));
  });
  it("leaves the hand where no such word stands", () => {
    expect(read("epinephrine")).toBe(identity(smilesInput("CNC[C@H](O)c1ccc(O)c(O)c1") as unknown as IdentityInput).text);
  });
});
