import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { aromaticForm } from "./aromatic";
import { canonicalSearched, canonicalText, symmetryClasses } from "./symmetry";
import { measured } from "../../../testing/timeouts";

/** A made-up peptide of `n` alike residues, each centre given: valines, each one's two methyls alike. */
const chain = (n: number) => `${"N[C@@H](C(C)C)C(=O)".repeat(n)}O`;

describe("the canonical search of a long chain", () => {
  it("asks at each step only what the step changed, not every ring still alike", () => {
    // (its steps go with its atoms - 200 and 20 for each - in both, more rings of two sides alike than it has steps for: what a step asks is the same
    //  in a chain twice as long)
    const step = [12, 24, 48].map((n) => {
      const input = aromaticForm(smilesInput(`${"N[C@@H](Cc1ccccc1)C(=O)".repeat(n)}O`));
      return canonicalSearched(input).asked / (200 + 20 * input.atoms.length);
    });
    // (two: the other pair of the one ring a step has parted; every ring still alike asked again, some 25)
    for (const asked of step) expect(asked).toBeLessThan(3);
  }, measured(2_850));

  it("writes and ranks what it did: alike whichever atom comes first, each hand its own", () => {
    const one = smilesInput(chain(4));
    const back = smilesInput("OC(=O)[C@H](C(C)C)NC(=O)[C@H](C(C)C)NC(=O)[C@H](C(C)C)NC(=O)[C@H](C(C)C)N");
    const other = smilesInput(chain(4).replace("[C@@H]", "[C@H]"));
    expect(canonicalText(back)).toBe(canonicalText(one));
    expect(canonicalText(other)).not.toBe(canonicalText(one));
    // (each of its 29 atoms alone, but each residue's two methyls)
    expect(new Set(symmetryClasses(one)).size).toBe(one.atoms.length - 4);
  });

  it("finds a ring's own symmetries, given a configuration or not", () => {
    // (cubane's 48; all-cis cyclohexanehexol's by its generators; two molecules alike exchanged)
    for (const [smiles, orbits] of [
      ["C12C3C4C1C5C2C3C45", 1],
      ["O[C@H]1[C@@H](O)[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O", null],
      ["C[C@H](O)F.C[C@H](O)F", 4],
      ["C[C@H](O)F.C[C@@H](O)F", 8],
    ] as const) {
      const g = smilesInput(smiles);
      const { automorphisms, complete } = canonicalSearched(g);
      const root = g.atoms.map((_, i) => i);
      const find = (a: number): number => (root[a] === a ? a : find(root[a]));
      for (const m of automorphisms) m.forEach((b, a) => (root[find(a)] = find(b)));
      expect(complete).toBe(true);
      // (each symmetry found is one: every bond kept)
      const bonded = new Set(g.bonds.flatMap((b) => [`${b.a},${b.b},${b.order}`, `${b.b},${b.a},${b.order}`]));
      for (const m of automorphisms) for (const b of g.bonds) expect(bonded.has(`${m[b.a]},${m[b.b]},${b.order}`)).toBe(true);
      if (orbits != null) expect(new Set(root.map((_, a) => find(a))).size).toBe(orbits);
    }
  });
});
