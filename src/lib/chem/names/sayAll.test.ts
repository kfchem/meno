/** Nothing that a name says is dropped, and two things said that cannot both be are refused: each with the place named. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const said = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).join(" or ");
};
const is = (smiles: string) => identity(smilesInput(smiles)).text;

describe("a place of a sugar that is taken already", () => {
  // (the glycoside, the halide, the ring, the bridge or the first group has the oxygen)
  it.each([
    ["methyl \u03b2-D-glucopyranosyl-(1\u21921)-\u03b2-D-glucopyranoside", "1"],
    ["methyl 1-O-acetyl-\u03b2-D-glucopyranoside", "1"],
    ["1-O-benzyl-\u03b2-D-glucopyranosyl bromide", "1"],
    ["1-thio-\u03b2-D-glucopyranosyl bromide", "1"],
    ["1-O-acetyl-\u03b2-D-glucopyranosylamine", "1"],
    ["methyl 1,6-anhydro-\u03b2-D-glucopyranoside", "1"],
    ["methyl 1,2-O-isopropylidene-\u03b1-D-glucopyranoside", "1"],
    ["methyl 2-O-acetyl-\u03b1-D-fructofuranoside", "2"],
    ["methyl 5-O-acetyl-\u03b2-D-glucopyranoside", "5"],
    ["1,6-anhydro-6-O-methyl-\u03b2-D-glucopyranose", "6"],
    ["methyl 2-O-acetyl-2-O-benzyl-\u03b2-D-glucopyranoside", "2"],
    ["methyl 2-thio-2-seleno-\u03b2-D-glucopyranoside", "2"],
    ["1'-O-acetyluridine", "1'"],
    ["5'-O-acetyl-5'-O-benzoyluridine", "5'"],
  ])("%s", (name, place) => expect(said(name).startsWith(`At ${place} of "`)).toBe(true));
  it("says it in the words typed", () => expect(said("6'-O-acetyluridine")).toBe("Locant O6' is not on \"6'-O-acetyluridine\"."));
  it("counts the places without the one of the glycoside", () => {
    expect(said("methyl tetra-O-acetyl-\u03b2-D-glucopyranoside")).toBe(is("CO[C@@H]1O[C@H](COC(C)=O)[C@@H](OC(C)=O)[C@H](OC(C)=O)[C@H]1OC(C)=O"));
    expect(said("methyl penta-O-acetyl-\u03b2-D-glucopyranoside")).toMatch(/another number of places/);
  });
  it("leaves the sulfur of a glycoside", () => expect(said("methyl 1-thio-\u03b2-D-glucopyranoside")).toBe(is("CS[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O")));
});

describe("two hands for one place", () => {
  // (testosterone is 17S and 3beta-hydroxy-5alpha-androstan-17-one 3S; 5alpha is 5R where nothing stands on ring A: C6 goes before C4
  //  by C8 beside C7, which an oxygen at 3 turns round)
  it.each([
    ["(17R)-17\u03b2-hydroxyandrost-4-en-3-one", "R and \u03b2 at 17 "],
    ["(3R)-3\u03b2-hydroxy-5\u03b1-androstan-17-one", "R and \u03b2 at 3 "],
    ["(5S)-5\u03b1-androstan-17-one", "S and \u03b1 at 5 "],
    ["(17R)-17\u03be-hydroxyandrost-4-en-3-one", "R and \u03be at 17 "],
    ["(3R,3S)-3-methylhexane", "R and S at 3 "],
  ])("%s", (name, begins) => expect(said(name).startsWith(begins)).toBe(true));
  it.each([
    ["(17S)-17\u03b2-hydroxyandrost-4-en-3-one", "17\u03b2-hydroxyandrost-4-en-3-one"],
    ["(3S)-3\u03b2-hydroxy-5\u03b1-androstan-17-one", "3\u03b2-hydroxy-5\u03b1-androstan-17-one"],
    ["(5R)-5\u03b1-androstan-17-one", "5\u03b1-androstan-17-one"],
  ])("%s, which agree", (name, plain) => { expect(said(plain)).toMatch(/\|/); expect(said(name)).toBe(said(plain)); });
});

describe("the ends of a bridge", () => {
  it("turns all three places of morphinan that are named (P-101.2.6.1.1)", () => {
    expect(said("3-methoxy-17-methyl-9\u03b1,13\u03b1,14\u03b1-morphinan")).toBe(said("(9S,13S,14S)-3-methoxy-17-methylmorphinan"));
    expect(said("9\u03b2,13\u03b2,14\u03b2-morphinan")).toBe(said("morphinan"));
    expect(said("morphinan")).toMatch(/\|/);
  });
  it.each([["9\u03b1-morphinan", "9 and 13"], ["13\u03b1-morphinan", "9 and 13"], ["5\u03b2-tropan-3\u03b1-ol", "1 and 5"], ["(1R,5S)-pin-2-ene", "1 and 5"], ["(1R,4S)-bornan-2-one", "1 and 4"]])("%s cannot be built", (name, places) =>
    expect(said(name)).toBe(`The configurations at ${places} cannot all be as the name says them: no ring system can be built so, or they hang on a place the name leaves open.`));
  it.each(["(1R,5R)-pin-2-ene", "(1R,4R)-bornan-2-one"])("%s can", (name) => expect(said(name)).toMatch(/\|/));
});

describe("why a name is not read", () => {
  it.each(["2\u03b1-bornan-2-ol", "3\u03b2-pinan-3-ol", "3\u03b2-hydroxybornan-2-one"])("%s: no plane for the side", (name) => expect(said(name)).toMatch(/no plane of the rings/));
  it("says of a word it reads that it is what stands beside it", () => expect(said("uridine 5'-(methyl hydrogen sulfate)")).toMatch(/^"uridine" is a name that Meno reads by itself/));
});
