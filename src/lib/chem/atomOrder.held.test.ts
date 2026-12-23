/**
 * What a match of a molecule's equal atoms holds to (./atomOrder, *Standing
 * alike*), each by a sum of its own, not the module's: another conformer,
 * its atoms listed in another order, comes back with each group on the side
 * of its double bond it was on, each pyramid the hand it had, and what is
 * across a centre across it.
 */
import { describe, expect, it } from "vitest";
import { orderedAs, type Placed } from "./atomOrder";
import { built, listed, shuffled } from "./atomOrder.fixtures";
import { round, standing, turned } from "./geometries.fixtures";
import type { Molecule } from "./molecule";

type V = number[];
const at = (m: Placed, i: number): V => [m.atoms[i].x, m.atoms[i].y, m.atoms[i].z];
const less = (a: V, b: V) => a.map((v, i) => v - b[i]);
const over = (a: V, b: V) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const own = (n: number) => Array.from({ length: n }, (_, i) => i);
const nextTo = (m: Placed, i: number, but = -1) => m.bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])).filter((x) => x !== but);

/** Of each double bond of `m`, `o`'s atoms in `order` in place of its: which of the groups on its two ends are on one side of it. */
const sidesIn = (m: Molecule, o: Placed, order: readonly number[]) =>
  m.bonds.flatMap(({ a1, a2, order: bond }) => {
    if (bond !== 2) return [];
    const axis = less(at(o, order[a2]), at(o, order[a1]));
    return nextTo(m, a1, a2).flatMap((x) => nextTo(m, a2, a1).map((y) => dot(over(axis, less(at(o, order[x]), at(o, order[a1]))), over(axis, less(at(o, order[y]), at(o, order[a2])))) > 0));
  });

describe("the sides of double bonds, in another conformer listed in another order", () => {
  it.each([
    ["1-octene", "C=CCCCCCC"],
    ["2-octene", "CC=CCCCCC"],
    ["2-methyl-2-heptene", "CC(C)=CCCCC"],
    ["6-methyl-5-hepten-1-ol", "CC(C)=CCCCCO"],
    ["geraniol or nerol", "CC(C)=CCCC(C)=CCO"],
    ["2,6-dimethyl-1,6-heptadiene", "C=C(C)CCCC(=C)C"],
    ["1,1-difluoro-1-pentene, a chlorine at its end", "FC(F)=CCCCCl"],
    ["2-butanone oxime", "CC(=NO)CC"],
    ["3-ethyl-1,5-hexadiene", "C=CC(CC)CC=C"],
    ["triallylamine", "C=CCN(CC=C)CC=C"],
    ["diallyl ether", "C=CCOCC=C"],
    ["2,3-dimethyl-2-butene", "CC(C)=C(C)C"],
    ["divinyl sulfide", "C=CSC=C"],
    ["methylenecyclohexane", "C=C1CCCCC1"],
    ["3-hexene", "CCC=CCC"],
    ["isoprene", "C=CC(C)=C"],
  ])("%s: each group on the side it was on, of both arrangements, thirty conformers", (_, smiles) => {
    // (which side is which is the seed's)
    const three = [1, 2, 3].map((seed) => standing(smiles, seed));
    for (let seed = 1; seed <= 30; seed++) {
      const m = three[seed % 3];
      const n = m.atoms.length;
      const order = shuffled(n, seed);
      const other = listed(turned(m, seed), order);
      const found = orderedAs(m)(other);
      if ("why" in found) throw new Error(found.why);
      expect(sidesIn(m, other, found.order)).toEqual(sidesIn(m, m, own(n)));
      expect(sidesIn(m, m, own(n)).length).toBeGreaterThan(0);
    }
  });
});

/** Whether another geometry, its atoms listed in any of six orders, is matched with `first` each atom on itself (`itself`), or refused; "neither", where it is not one or the other in all. */
function matched(first: Molecule, other: Molecule): "itself" | "refused" | "neither" {
  const n = first.atoms.length;
  const all = [1, 2, 3, 4, 5, 6].map((seed) => {
    const order = shuffled(n, seed);
    const found = orderedAs(first)(listed(other, order));
    return "why" in found ? "refused" : found.order.every((j, i) => order[j] === i) ? "itself" : "neither";
  });
  return all.every((a) => a === all[0]) ? all[0] : "neither";
}

describe("a pyramid of three", () => {
  /** Three unlike atoms round `centre`, each `up` above the plane it lies in, or below. */
  const pyramid = (centre: string, up: number) => round(centre, [0, 120, 240].map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), up] as const), [["F"], ["Cl"], ["Br"]]);

  it.each(["P", "As", "Sb", "S", "Se", "Te"])("round %s keeps its hand: turned over it is another structure", (centre) => {
    expect(matched(pyramid(centre, 0.5), pyramid(centre, 0.4))).toBe("itself");
    expect(matched(pyramid(centre, 0.5), pyramid(centre, -0.5))).toBe("refused");
  });

  it.each(["N", "Bi", "Fe"])("round %s, which turns over or is a metal's: a conformer either way", (centre) => {
    expect(matched(pyramid(centre, 0.5), pyramid(centre, 0.5))).toBe("itself");
    expect(matched(pyramid(centre, 0.5), pyramid(centre, -0.5))).toBe("itself");
  });

  it("round a metal keeps the hand it stands in, and says so where the other lies nearer", () => {
    /** Two like ligands of two atoms and a bromine, a metal `up` above them, or below; the ligands' far atoms above. */
    const complex = (up: number): Molecule => ({
      atoms: ([["Fe", 0, 0, up], ["Br", 0, 2.3, 0], ["O", 1.6, -0.9, 0], ["O", -1.6, -0.9, 0], ["F", 2.3, -1.3, 1.2], ["F", -2.3, -1.3, 1.2]] as const).map(([el, x, y, z]) => ({ el, x, y, z })),
      bonds: [[0, 1], [0, 2], [0, 3], [2, 4], [3, 5]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
    });
    const like = orderedAs(complex(0.6));
    for (let seed = 1; seed <= 6; seed++) {
      const order = shuffled(6, seed);
      const taken = (up: number) => {
        const found = like(listed(complex(up), order));
        return "why" in found ? found : { ...found, order: found.order.map((j) => order[j]) };
      };
      expect(taken(0.6)).toEqual({ order: own(6) });
      // (the metal on the other side: each ligand the other, that the three are one way round)
      expect(taken(-0.6)).toEqual({ order: [0, 1, 3, 2, 5, 4], kept: true });
    }
    // (listed as the first, it is left as it is)
    expect(like(complex(-0.6))).toEqual({ order: own(6) });
  });

  it("flattened to half the height a regular one has it still has a hand; all but flat it has none", () => {
    expect(matched(pyramid("P", 0.5), pyramid("P", -0.22))).toBe("refused");
    expect(matched(pyramid("P", 0.5), pyramid("P", -0.06))).toBe("itself");
  });
});

it("a double bond twisted by up to 60 degrees has two sides still; one near a right angle has none", () => {
  /** 1,2-Dichloro-1,2-difluoroethene, its two fluorines `apart` degrees from each other about the double bond. */
  const ethene = (apart: number) => built([["C"], ["C", 0, 2], ["F", 0, 1, 1, 120], ["Cl", 0, 1, 1, 120, 2, 180], ["F", 1, 1, 0, 120, 2, apart], ["Cl", 1, 1, 0, 120, 2, apart + 180]]);
  // (either end can be the other: where its sides are told, both ways are right)
  const like = orderedAs(ethene(0));
  for (let seed = 1; seed <= 6; seed++) {
    const taken = (apart: number) => "order" in like(listed(ethene(apart), shuffled(6, seed)));
    expect([0, 60, 80, 100, 120, 180].map(taken)).toEqual([true, true, true, true, false, false]);
  }
});

it("two ligands are across a metal from 150 degrees up, and not across to 135; between, neither is said", () => {
  /** Two fluorines across a metal, and two chlorines `angle` degrees from each other in the plane between. */
  const bent = (angle: number) => {
    const half = (angle * Math.PI) / 360;
    return round("Pd", [[0, 1, 0], [0, -1, 0], [Math.sin(half), 0, Math.cos(half)], [-Math.sin(half), 0, Math.cos(half)]], [["F"], ["F"], ["Cl"], ["Cl"]]);
  };
  const angles = [100, 130, 142, 155, 180];
  const taken = (first: number) => angles.map((angle) => [1, 2, 3].every((seed) => "order" in orderedAs(bent(first))(listed(bent(angle), shuffled(5, seed)))));
  // (flat, trans; and bent, as a seesaw is)
  expect(taken(180)).toEqual([false, false, true, true, true]);
  expect(taken(100)).toEqual([true, true, true, false, false]);
});
