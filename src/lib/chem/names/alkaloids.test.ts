/** Alkaloids read by their own names: each the same compound as a structure written by hand, or as its systematic name. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

const read = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).join(" or "); };
const of = (smiles: string) => identity(smilesInput(smiles)).text;
const STRUCTURES: [string, string][] = [
  ["morphine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O"],
  ["codeine", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)OC)O[C@H]3[C@H](C=C4)O"],
  ["thebaine", "CN1CC[C@]23[C@@H]4C(=CC=C2[C@H]1CC5=C3C(=C(C=C5)OC)O4)OC"],
  ["heroin", "CC(=O)O[C@H]1C=C[C@H]2[C@H]3CC4=C5[C@]2([C@H]1OC5=C(C=C4)OC(=O)C)CCN3C"],
  ["oxycodone", "CN1CC[C@]23[C@@H]4C(=O)CC[C@]2([C@H]1CC5=C3C(=C(C=C5)OC)O4)O"],
  ["hydromorphone", "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3C(=O)CC4"],
  ["naloxone", "C=CCN1CC[C@]23[C@@H]4C(=O)CC[C@]2([C@H]1CC5=C3C(=C(C=C5)O)O4)O"],
  ["naltrexone", "C1CC1CN2CC[C@]34[C@@H]5C(=O)CC[C@]3([C@H]2CC6=C4C(=C(C=C6)O)O5)O"],
  ["quinine", "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O"],
  ["quinidine", "COC1=CC2=C(C=CN=C2C=C1)[C@@H]([C@H]3C[C@@H]4CCN3C[C@@H]4C=C)O"],
  ["cinchonidine", "C=C[C@H]1CN2CC[C@H]1C[C@H]2[C@@H](C3=CC=NC4=CC=CC=C34)O"],
  ["cinchonine", "C=C[C@H]1CN2CC[C@H]1C[C@@H]2[C@H](C3=CC=NC4=CC=CC=C34)O"],
  ["cocaine", "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC"],
  ["strychnine", "C1CN2CC3=CCO[C@H]4CC(=O)N5[C@H]6[C@H]4[C@H]3C[C@H]2[C@@]61C7=CC=CC=C75"],
  ["brucine", "COC1=C(C=C2C(=C1)[C@]34CCN5[C@H]3C[C@@H]6[C@@H]7[C@@H]4N2C(=O)C[C@@H]7OCC=C6C5)OC"],
  ["reserpine", "CO[C@H]1[C@@H](C[C@@H]2CN3CCC4=C([C@H]3C[C@@H]2[C@@H]1C(=O)OC)NC5=C4C=CC(=C5)OC)OC(=O)C6=CC(=C(C(=C6)OC)OC)OC"],
  ["yohimbine", "COC(=O)[C@H]1[C@H](CC[C@@H]2[C@@H]1C[C@H]3C4=C(CCN3C2)C5=CC=CC=C5N4)O"],
  ["lysergic acid", "CN1C[C@@H](C=C2[C@H]1CC3=CNC4=CC=CC2=C34)C(=O)O"],
  ["lysergic acid diethylamide", "CCN(CC)C(=O)[C@H]1CN([C@@H]2CC3=CNC4=CC=CC(=C34)C2=C1)C"],
  ["papaverine", "COC1=C(C=C(C=C1)CC2=NC=CC3=CC(=C(C=C32)OC)OC)OC"],
  ["colchicine", "CC(=O)N[C@H]1CCC2=CC(=C(C(=C2C3=CC=C(C(=O)C=C13)OC)OC)OC)OC"],
  ["camptothecin", "CC[C@@]1(C2=C(COC1=O)C(=O)N3CC4=CC5=CC=CC=C5N=C4C3=C2)O"],
  ["normorphine", "N1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O"],
  ["norcodeine", "N1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)OC)O[C@H]3[C@H](C=C4)O"],
  ["norcocaine", "N1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC"],
];
const SYSTEMATIC: [string, string][] = [
  ["tropine", "(1R,3r,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-ol"],
  ["hyoscyamine", "(1R,3r,5S)-8-methyl-8-azabicyclo[3.2.1]octan-3-yl (2S)-3-hydroxy-2-phenylpropanoate"],
  ["scopolamine", "(1R,2R,4S,5S,7s)-9-methyl-3-oxa-9-azatricyclo[3.3.1.0^2,4]nonan-7-yl (2S)-3-hydroxy-2-phenylpropanoate"],
];
describe("alkaloids by their own names", () => {
  it.each(STRUCTURES)("%s", (name, smiles) => expect(read(name)).toBe(of(smiles)));
  it.each(SYSTEMATIC)("%s, as its systematic name", (name, systematic) => { expect(read(name)).toBe(read(systematic)); expect(read(name)).toMatch(/^C\|/); });
  it("the methyl on nitrogen taken out is said in three ways", () => {
    for (const [lead, word] of [["17", "morphine"], ["17", "codeine"], ["8", "cocaine"]]) for (const w of [`N-nor${word}`, `${lead}-nor${word}`]) expect(read(w)).toBe(read(`nor${word}`));
    expect(read("8-normorphine")).not.toMatch(/^C\|/);
  });
  it("a salt", () => {
    expect(read("morphine hydrochloride")).toBe(of("CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O.Cl"));
    expect(read("berberine chloride")).toBe(of("COC1=C(OC)C2=C(C=C3C4=CC5=C(OCO5)C=C4CC[N+]3=C2)C=C1.[Cl-]"));
  });
  it.each(["galantamine", "lycorine", "physostigmine", "buprenorphine", "berberine"])("%s is no name Meno knows", (name) => expect(read(name)).toMatch(/is no part of a name/));
});

/** The figure of aconitane (P-101.2.7, Appendix 3) has nine centres. The ninth, 17, joins 7 and 11 and the nitrogen, and the other eight leave it one way to stand; 19 has two hydrogens. */
describe("the centre of aconitane that its rings fix", () => {
  const ACONITANE = "C1CC[C@@]2([C@H]3C[C@@H]4[C@@H]5[C@@H]6[C@H]([C@]13[C@@H]4NC2)C[C@@H](C6)CC5)C";
  it("is read where the name says it as it stands, with all nine", () => expect(read("(17R)-aconitane")).toBe(of(ACONITANE)));
  it("is never taken the other way: the name is refused, and no name is written", () => {
    expect(read("(17S)-aconitane")).toMatch(/^The configurations at 17 cannot all be as the name says them/);
    expect(writeName(smilesInput(ACONITANE.replace("[C@@H]4NC2", "[C@H]4NC2")))).toHaveProperty("none");
    expect(writeName(smilesInput(ACONITANE))).toHaveProperty("name", expect.stringMatching(/^\(1R,2R,3R,5R,8S,9R,10R,13R,17R\)-/));
  });
});
