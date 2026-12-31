// An axis is said changed only where there can be one: neither end of its bond with two groups alike. A wedge beside a phenyl states none.
import { describe, expect, it } from "vitest";
import type { Bond, Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { configurationChanges } from "./changes";
import { readingOf } from "./readings";

const bondOf = (m: Model, p: number, q: number) => m.bonds.find((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p))!;
const having = (m: Model, bond: Bond, more: Partial<Bond>): Model => ({ ...m, bonds: m.bonds.map((b) => (b.id === bond.id ? { ...b, ...more } : b)) });
/** `m` with a wedge, or hashes, narrow at its atom `from` (by place in the SMILES), to its atom `to`. */
const wedged = (m: Model, from: number, to: number, stereo: "up" | "down" = "up"): Model => having(m, bondOf(m, m.atoms[from].id, m.atoms[to].id), { stereo, narrow: m.atoms[from].id });
const axis = (m: Model, p: number, q: number) => {
  const [a, b] = [m.atoms[p].id, m.atoms[q].id];
  return { kind: "axis" as const, at: a < b ? [a, b] : [b, a] };
};
const stated = (m: Model) => readingOf(m).said.axes.size;

describe("an acyl benzene wedged at its C=O's carbon, its C=O then made single", () => {
  // CC(=O)Ar: the methyl 0, the C=O's carbon 1, its O 2, the ring's first carbon 3
  const single = (m: Model) => having(m, bondOf(m, m.atoms[1].id, m.atoms[2].id), { order: 1 });
  it.each([
    ["acetophenone", "CC(=O)c1ccccc1"],
    ["its 4-methyl", "CC(=O)c1ccc(C)cc1"],
    ["its 2,6-dimethyl", "CC(=O)c1c(C)cccc1C"],
  ])("says no axis lost where the ring's two sides are alike: %s", (_, smiles) => {
    for (const stereo of ["up", "down"] as const) {
      const was = wedged(drawnFromSmiles(smiles), 1, 0, stereo);
      // (the reader has read the wedge as an axis's: it is the notice that must know it for none)
      expect(stated(was)).toBe(1);
      expect(configurationChanges(was, single(was))).toEqual([]);
      expect(configurationChanges(was, wedged(was, 1, 0, stereo === "up" ? "down" : "up"))).toEqual([]);
    }
  });

  it.each([
    ["2-methylacetophenone", "CC(=O)c1ccccc1C"],
    ["2-methyl-6-nitroacetophenone", "CC(=O)c1c(C)cccc1[N+](=O)[O-]"],
  ])("says the axis lost where they are not: %s", (_, smiles) => {
    const was = wedged(drawnFromSmiles(smiles), 1, 0);
    expect(configurationChanges(was, single(was))).toEqual([{ unit: axis(was, 1, 3), how: "opened" }]);
  });
});

describe("an axis a drawing states between two unlike ends", () => {
  it.each([
    // (a biaryl with four unlike groups beside its bond, wedged from the axis's end to the C(CH3) beside it)
    ["a biaryl", "c1(c(C)cccc1O)-c1c(Cl)cccc1Br", 0, 1, 8],
    ["an anilide", "N(C(C)=O)(C)c1c(C)cccc1C(C)C", 5, 6, 0],
  ] as const)("is told turned and lost: %s", (_, smiles, end, to, other) => {
    const m = drawnFromSmiles(smiles);
    const was = wedged(m, end, to);
    expect(stated(was)).toBe(1);
    const unit = axis(was, end, other);
    expect(configurationChanges(was, wedged(m, end, to, "down"))).toEqual([{ unit, how: "inverted" }]);
    expect(configurationChanges(was, m)).toEqual([{ unit, how: "opened" }]);
  });

  it.each(["c1(c(C)cccc1O)-c1c(Cl)cccc1Cl", "c1(c(Cl)cccc1Cl)-c1c(C)cccc1O"])("is none where either end has two sides alike, whichever of the two is wedged: %s", (smiles) => {
    const m = drawnFromSmiles(smiles);
    for (const [end, to] of [[0, 1], [8, 9]]) {
      const was = wedged(m, end, to);
      expect(stated(was)).toBe(1);
      expect(configurationChanges(was, m)).toEqual([]);
      expect(configurationChanges(was, wedged(m, end, to, "down"))).toEqual([]);
    }
  });

  it("nor is one that is none counted among what a mirror image turns", () => {
    // (two centres and a phenyl ketone, its wedge beside the ring: every wedge the other way round)
    const m = drawnFromSmiles("CC(=O)c1ccc([C@H](F)[C@@H](C)Cl)cc1");
    const was = wedged(m, 1, 0);
    const other = { up: "down", down: "up" } as const;
    const now: Model = { ...was, bonds: was.bonds.map((b) => (b.stereo === "up" || b.stereo === "down" ? { ...b, stereo: other[b.stereo] } : b)) };
    expect(readingOf(was).said.centres.size).toBe(2);
    expect(configurationChanges(was, now).map((c) => c.how)).toEqual(["mirror"]);
  });
});
