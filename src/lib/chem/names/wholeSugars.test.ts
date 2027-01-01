/** Esters said after the word of a whole sugar or polyol, against structures written by hand and names made by the rule (P-102.5.6.1.1). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const first = (name: string) => all(name)[0];
const by = (smiles: string) => identity(smilesInput(smiles)).text;
const A = "OC(C)=O", N = "O[N+](=O)[O-]";

describe("a number that is all the OH groups", () => {
  it.each([
    ["sucrose octaacetate", `CC(=O)OC[C@H]1O[C@H](O[C@]2(C${A})O[C@H](C${A})[C@@H](${A})[C@@H]2${A})[C@H](${A})[C@@H](${A})[C@@H]1${A}`],
    ["trehalose octaacetate", `CC(=O)OC[C@H]1O[C@H](O[C@H]2O[C@H](C${A})[C@@H](${A})[C@H](${A})[C@H]2${A})[C@H](${A})[C@@H](${A})[C@@H]1${A}`],
    ["sorbitol hexaacetate", `CC(=O)OC[C@H](${A})[C@@H](${A})[C@H](${A})[C@H](${A})C${A}`],
    ["D-mannitol hexanitrate", `[O-][N+](=O)OC[C@@H](${N})[C@@H](${N})[C@H](${N})[C@H](${N})C${N}`],
    ["pentaerythritol tetranitrate", `C(C${N})(C${N})(C${N})C${N}`],
    ["erythritol tetranitrate", `[O-][N+](=O)OC[C@@H](${N})[C@@H](${N})C${N}`],
    ["isosorbide dinitrate", `[O-][N+](=O)O[C@@H]1CO[C@H]2[C@@H]1OC[C@@H]2${N}`],
    ["xylitol pentaacetate", `CC(=O)OC[C@H](${A})[C@@H](${A})[C@H](${A})C${A}`],
  ])("%s", (name, smiles) => expect(first(name)).toBe(by(smiles)));
  it("is the same as 'per', and is by the rule's own name", () => {
    expect(first("sucrose peracetate")).toBe(first("sucrose octaacetate"));
    expect(first("sucrose octaacetate")).toBe(first("1,3,4,6-tetra-O-acetyl-beta-D-fructofuranosyl 2,3,4,6-tetra-O-acetyl-alpha-D-glucopyranoside"));
    for (const [word, two] of [["lactose", "galactopyranosyl"], ["cellobiose", "glucopyranosyl"]])
      expect(all(`${word} octaacetate`)).toContain(first(`2,3,4,6-tetra-O-acetyl-beta-D-${two}-(1->4)-1,2,3,6-tetra-O-acetyl-D-glucopyranose`));
    expect(all("maltose octaacetate")).toContain(first("2,3,4,6-tetra-O-acetyl-alpha-D-glucopyranosyl-(1->4)-1,2,3,6-tetra-O-acetyl-D-glucopyranose"));
  });
});
describe("any other number", () => {
  it.each([["sucrose diacetate", "8 OH groups"], ["mannitol monoacetate", "6 OH groups"], ["sorbitan trioleate", "4 OH groups"]])("%s is refused in words", (name, said) => {
    expect(all(name)).toHaveLength(1);
    expect(first(name)).toContain(said);
  });
  it("is read on pentaerythritol, whose OH groups are all alike", () => expect(first("pentaerythritol trinitrate")).toBe(by(`OCC(C${N})(C${N})C${N}`)));
  it("one on sorbitan is on its CH2OH, as the word is used", () =>
    expect(first("sorbitan monooleate")).toBe(by("CCCCCCCC/C=C\\CCCCCCCC(=O)OC[C@@H](O)[C@H]1OC[C@H](O)[C@H]1O")));
});
describe("places", () => {
  it.each([
    ["sucrose 6-acetate", "beta-D-fructofuranosyl 6-O-acetyl-alpha-D-glucopyranoside"],
    ["sucrose 6'-acetate", "6-O-acetyl-beta-D-fructofuranosyl alpha-D-glucopyranoside"],
    ["trehalose 6-phosphate", "alpha-D-glucopyranosyl 6-O-phosphono-alpha-D-glucopyranoside"],
    ["trehalose 6,6'-dibenzoate", "6-O-benzoyl-alpha-D-glucopyranosyl 6-O-benzoyl-alpha-D-glucopyranoside"],
    ["sucrose 2,3-diacetate", "beta-D-fructofuranosyl 2,3-di-O-acetyl-alpha-D-glucopyranoside"],
    ["maltose 1-phosphate", "alpha-D-glucopyranosyl-(1->4)-1-O-phosphono-D-glucopyranose"],
    ["lactose 3'-sulfate", "3-O-sulfo-beta-D-galactopyranosyl-(1->4)-D-glucopyranose"],
  ])("%s is %s", (name, rule) => {
    expect(all(rule)[0]).not.toMatch(/Not read|no part|is a name/);
    expect(all(name)).toEqual(all(rule));
  });
  it("a place in use for either ring is refused", () => expect(first("sucrose 6-phosphate")).toContain("two compounds"));
  it("as many places as groups", () => expect(first("sucrose 2,3-acetate")).toContain("2 places"));
});
describe("a sugar on the side chain of an amino acid", () => {
  const glc = (on: string) => by(`OC[C@H]1O[C@@H](${on})[C@H](O)[C@@H](O)[C@@H]1O`);
  it.each([
    ["3-O-(beta-D-glucopyranosyl)-L-serine", "OC[C@H](N)C(=O)O"],
    ["3-O-(beta-D-glucopyranosyl)-L-threonine", "O[C@H](C)[C@H](N)C(=O)O"],
    ["N-(beta-D-glucopyranosyl)-L-asparagine", "NC(=O)C[C@H](N)C(=O)O"],
  ])("%s", (name, on) => expect(first(name)).toBe(glc(on)));
  it("is not taken from a peptide whose first residue has it", () => expect(first("N-(beta-D-glucopyranosyl)-L-alanyl-L-asparagine")).not.toBe(first("N4-(beta-D-glucopyranosyl)-L-asparagine")));
});
