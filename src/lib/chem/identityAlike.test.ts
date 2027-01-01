// Structures with many alike groups: one identity, worked out in full, however their atoms are numbered (docs/WORKFLOWS-FOUNDATION.md,
// *Identity*), and the steps the search takes for them, counted.
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../layout/testdata/fromSmiles";
import { shuffled } from "../layout/testdata/shuffled";
import type { LayoutInput } from "../layout/perceive";
import { identity } from "./identity";
import { canonicalSearched } from "./perception/symmetry";
import { CAGES_IN_A_ROW } from "./testdata/likeArms";

const peptide = (n: number, sides: readonly string[]) => Array.from({ length: n }, (_, i) => `N[C@@H](${sides[i % sides.length]})C(=O)`).join("") + "O";
const MIXED = ["C(C)C", "CC(C)C", "C", "CO", "Cc1ccccc1"];
/** A cuneane with a group on each carbon: its eight carbons are alike by all their neighbours say, and are of three kinds. */
const cuneane = (r: string) => `C12(${r})C3(${r})C1(${r})C4(${r})C2(${r})C5(${r})C3(${r})C45${r}`;
const PPH3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";
const PTBU3 = "P(C(C)(C)C)(C(C)(C)C)C(C)(C)C";

/** Karstedt's catalyst, Pt2(dvtms)3: a divinyltetramethyldisiloxane by both its vinyls on each platinum, a third by one on each; each vinyl carbon by a line. */
function karstedt(): LayoutInput {
  const atoms: { el: string; hs: number }[] = [{ el: "Pt", hs: 0 }, { el: "Pt", hs: 0 }];
  const bonds: { a: number; b: number; order: number }[] = [];
  const add = (el: string, hs: number, to?: number, order = 1) => {
    atoms.push({ el, hs });
    if (to != null) bonds.push({ a: to, b: atoms.length - 1, order });
    return atoms.length - 1;
  };
  for (const metals of [[0, 0], [1, 1], [0, 1]]) {
    const o = add("O", 0);
    for (const metal of metals) {
      const si = add("Si", 0, o);
      add("C", 3, si);
      add("C", 3, si);
      const ch = add("C", 1, si);
      const ch2 = add("C", 2, ch, 2);
      bonds.push({ a: metal, b: ch, order: 1 }, { a: metal, b: ch2, order: 1 });
    }
  }
  return { atoms, bonds };
}

const MANY: readonly (readonly [name: string, input: LayoutInput, numberings: number])[] = [
  ["ten valines", fromSmiles(peptide(10, ["C(C)C"])), 24],
  ["thirty valines", fromSmiles(peptide(30, ["C(C)C"])), 24],
  ["a peptide of forty residues", fromSmiles(peptide(40, MIXED)), 24],
  ["Pd(PtBu3)2", fromSmiles(`${PTBU3}[Pd]${PTBU3}`.replace("P(C(C)(C)C)(C(C)(C)C)C(C)(C)C[Pd]", "CC(C)(C)P(C(C)(C)C)(C(C)(C)C)[Pd]")), 24],
  ["Pd(PPh3)4", fromSmiles(`[Pd](${PPH3})(${PPH3})(${PPH3})${PPH3}`), 24],
  ["1,2-bis[chlorobis(trimethylphosphine)platinio]ethane", fromSmiles("Cl[Pt](P(C)(C)C)(P(C)(C)C)CC[Pt](Cl)(P(C)(C)C)P(C)(C)C"), 24],
  ["Karstedt's catalyst", karstedt(), 24],
  ["tetra-tert-butylmethane", fromSmiles("CC(C)(C)C(C(C)(C)C)(C(C)(C)C)C(C)(C)C"), 24],
  ["hexakis(trimethylsilyl)benzene", fromSmiles(`C[Si](C)(C)c1${"c([Si](C)(C)C)".repeat(4)}c1[Si](C)(C)C`), 24],
  ["octa-tert-butylcuneane", fromSmiles(cuneane("C(C)(C)C")), 24],
  ["octaneopentylcuneane", fromSmiles(cuneane("CC(C)(C)C")), 24],
  ["octakis(trimethylsilylethynyl)cuneane", fromSmiles(cuneane("C#C[Si](C)(C)C")), 24],
  ["octakis(tri-tert-butylsilyl)cuneane", fromSmiles(cuneane("[Si](C(C)(C)C)(C(C)(C)C)C(C)(C)C")), 5],
];

describe("a structure with many alike groups", () => {
  it.each(MANY)("%s has one identity, worked out in full, however it is numbered", { timeout: 60_000 }, (_name, input, numberings) => {
    const found = Array.from({ length: numberings }, (_, k) => identity(k ? shuffled(input, k * 7919) : input));
    expect(found.filter((f) => !f.complete)).toEqual([]);
    expect(new Set(found.map((f) => f.text)).size).toBe(1);
  });

  it("takes under half the steps the search has, the worst cage of 112 atoms too", { timeout: 60_000 }, () => {
    for (const [name, input] of MANY) {
      const n = input.atoms.length;
      const { steps, complete } = canonicalSearched({ ...input, alikeByFirst: true });
      expect([name, complete, steps < (200 + 20 * n + n * n) / 2]).toEqual([name, true, true]);
    }
  });

  it("has, where even so its search is cut, a text that is the same however it is numbered, and is no other's", { timeout: 60_000 }, () => {
    const cage = fromSmiles(CAGES_IN_A_ROW);
    const found = [cage, ...[7919, 104729].map((seed) => shuffled(cage, seed))].map(identity);
    expect(found.map((f) => f.complete)).toEqual([false, false, false]);
    expect(new Set(found.map((f) => f.cut)).size).toBe(1);
    expect(found[0].cut).toMatch(/^cut:/);
    // (one metal another; one a cation)
    const other = (a: object) => identity({ ...cage, atoms: cage.atoms.map((x, i) => (i === cage.atoms.findIndex((p) => p.el === "U") ? { ...x, ...a } : x)) });
    expect(new Set([found[0], other({ el: "W" }), other({ charge: 1, hs: 1 })].map((f) => f.cut ?? f.text)).size).toBe(3);
    // (a search that runs its course says none)
    expect(identity(fromSmiles("CCO"))).toEqual({ text: identity(fromSmiles("CCO")).text, complete: true });
  });

  it("is searched for the layout the same way, to the same text and the same steps: those identity has beyond the layout's are for the worst cages", () => {
    const pd = MANY.find(([name]) => name === "Pd(PtBu3)2")![1];
    const [layout, identity] = [canonicalSearched(pd), canonicalSearched({ ...pd, alikeByFirst: true })];
    expect([layout.complete, layout.text, layout.steps]).toEqual([true, identity.text, identity.steps]);
    // (its methyls are put in order without a step: the two phosphines, their tert-butyls)
    expect(layout.steps).toBeLessThan(20);
    // (a chain of six such cages: 3,276 steps, past the 1,280 of the layout, within identity's 4,196)
    const six = fromSmiles("[U]6789%10%11%12(C12C36C47C38C29C5%10C4%11C51%12)".repeat(6));
    expect([canonicalSearched(six).complete, canonicalSearched({ ...six, alikeByFirst: true }).complete]).toEqual([false, true]);
  });
});
