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
