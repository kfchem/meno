// The atoms of one drawing matched to those of another of the same structure (./keptMatched).
import { describe, expect, it } from "vitest";
import type { Bond, Model } from "../store/types";
import { keptIdentity } from "./complexesKept";
import { matchesOf, type Matched } from "./keptMatched";

/** A drawing of `atoms`, each its element and place, by ids from `first` on; `bonds` by the atoms' places in the list, wedged up or down from the first. */
const drawn = (atoms: [string, number, number][], bonds: [number, number, ("up" | "down" | 2)?][], first = 1): Model => ({
  atoms: atoms.map(([el, x, y], i) => ({ id: first + i, x: x * 1.8, y: y * 1.8, r: 0.9, el })),
  bonds: bonds.map(([a, b, look], k): Bond => ({ id: 500 + k, a: first + a, b: first + b, order: look === 2 ? 2 : 1, stereo: look === "up" || look === "down" ? look : "none", ...(look === "up" || look === "down" ? { narrow: first + a } : {}) })),
});
const ways = (m: Model, n: Model): Matched[] => [...matchesOf(m, n)];

describe("two drawings of one structure, atom for atom", () => {
  it("what lies as the other lies is each atom itself, however alike another is: PMe3", () => {
    const m = drawn([["P", 0, 0], ["C", 1, 0], ["C", -0.5, 0.87], ["C", -0.5, -0.87]], [[0, 1], [0, 2], [0, 3]]);
    const n: Model = { atoms: [3, 1, 0, 2].map((i) => ({ ...m.atoms[i], id: 40 + i, x: m.atoms[i].x + 30, y: m.atoms[i].y - 7 })), bonds: m.bonds.map((b) => ({ ...b, a: b.a + 39, b: b.b + 39 })) };
    expect([...ways(m, n)[0]].sort((p, q) => p[0] - q[0])).toEqual([[1, 40], [2, 41], [3, 42], [4, 43]]);
  });

  it("a structure of other atoms, or of the same joined otherwise, is matched to none", () => {
    const propane = drawn([["C", 0, 0], ["C", 1, 0], ["C", 2, 0], ["O", 3, 0]], [[0, 1], [1, 2], [2, 3]]);
    expect(ways(propane, drawn([["C", 0, 0], ["C", 1, 0], ["C", 2, 0], ["N", 3, 0]], [[0, 1], [1, 2], [2, 3]]))).toEqual([]);
    expect(ways(propane, drawn([["C", 0, 0], ["C", 1, 0], ["C", 2, 0], ["O", 1, 1]], [[0, 1], [1, 2], [1, 3]]))).toEqual([]);
    expect(ways(propane, drawn([["C", 0, 0], ["C", 1, 0], ["O", 2, 0]], [[0, 1], [1, 2]]))).toEqual([]);
  });

  it("one of the ways has every configuration its own: a chain with a centre of each hand at its ends", () => {
    // (two centres alike but for their hand, a chain between them: as the two lie, each would be taken for the other)
    const two = drawn(
      [["C", 0, 0], ["C", 3, 0], ["C", 1, 0.5], ["C", 2, 0.5], ["F", 0, -1], ["Cl", -1, 0.5], ["F", 3, -1], ["Cl", 4, 0.5]],
      [[0, 2], [2, 3], [3, 1], [0, 4, "up"], [0, 5], [1, 6, "up"], [1, 7]],
    );
    const turned = drawn(
      [["C", 0, 0], ["C", 3, 0], ["C", 1, 0.5], ["C", 2, 0.5], ["F", 0, -1], ["Cl", -1, 0.5], ["F", 3, -1], ["Cl", 4, 0.5]],
      [[0, 2], [2, 3], [3, 1], [0, 4, "down"], [0, 5], [1, 6, "down"], [1, 7]],
      101,
    );
    // (a compound with a centre of each hand is its own mirror image: one compound, its two centres each the other's)
    expect(keptIdentity(two)).toBe(keptIdentity(turned));
    const said = ways(two, turned);
    expect(said.map((to) => [to.get(1), to.get(2)])).toEqual([[101, 102], [102, 101]]);
  });
});
