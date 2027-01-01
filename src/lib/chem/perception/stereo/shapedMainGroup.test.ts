import { describe, expect, it } from "vitest";
import { identity, identityKey } from "../../identity";
import { AROMATIC } from "../aromatic";
import { mirrored, type Polyhedral } from "../polyhedral";
import type { SymmetryInput } from "../symmetry";

// A main-group atom of six bonds whose donors are given whole, in a ligand that leaves one way for them to stand across from each other:
// a phosphorus(V) porphyrin, the four N round P and two groups on it, one above the ring and one below.

/**
 * P in a porphyrin with a methyl on each of `methyls`, and `above` and `below` on it. Each pyrrole's atoms are N, then the four
 * carbons round it, then the CH (meso) that joins it to the next, 6 to a pyrrole: 2 is C2, 5 is C5, and 2, 8, 14 and 20 are
 * C2, C7, C12 and C17, one of each pyrrole.
 */
const porphyrin = (above: string, below: string, methyls: readonly number[]): SymmetryInput & { shaped: Polyhedral[] } => {
  const ring = Array.from({ length: 24 }, (_, i) => ({ el: i % 6 ? "C" : "N", hs: i % 6 === 2 || i % 6 === 3 || i % 6 === 5 ? 1 : 0 }));
  const atoms = [{ el: "P", charge: 1, hs: 0 }, { el: above, hs: above === "O" ? 1 : 0 }, { el: below, hs: below === "O" ? 1 : 0 }, ...ring];
  const bonds = [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }];
  for (let k = 0; k < 4; k++) {
    const at = (i: number) => 3 + ((6 * k + i) % 24);
    bonds.push({ a: 0, b: at(0), order: 1 });
    for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 5], [5, 7]]) bonds.push({ a: at(p), b: at(q), order: AROMATIC });
  }
  for (const c of methyls) {
    atoms[3 + c].hs = 0;
    bonds.push({ a: 3 + c, b: atoms.length, order: 1 });
    atoms.push({ el: "C", hs: 3 });
  }
  return { atoms, bonds, shaped: [{ metal: 0, shape: "OC-6", sites: [1, 2, 3, 9, 15, 21] }] };
};
/** The same with its ligands the other way round: its mirror image, if it has one. */
const turned = (g: SymmetryInput & { shaped: Polyhedral[] }) => ({ ...g, shaped: g.shaped.map(mirrored) });
/** The same, its atoms numbered another way. */
const renumbered = (g: SymmetryInput & { shaped: Polyhedral[] }, by: number) => {
  const n = g.atoms.length;
  const to = g.atoms.map((_, i) => (i * by + 5) % n);
  const atoms = [...g.atoms];
  g.atoms.forEach((a, i) => (atoms[to[i]] = a));
  return { atoms, bonds: g.bonds.map((b) => ({ a: to[b.b], b: to[b.a], order: b.order })).reverse(), shaped: g.shaped.map((x) => ({ ...x, metal: to[x.metal], sites: x.sites.map((d) => to[d]) })) };
};
const keys = (...all: SymmetryInput[]) => new Set(all.map((g) => identityKey(g))).size;

describe("a main-group atom of six bonds, its donors given whole", () => {
  it("F above and OH below a porphyrin of one methyl at C2: no mirror plane, two hands, each one however its atoms are numbered", () => {
    const one = porphyrin("F", "O", [2]);
    const other = turned(one);
    expect(identity(one).complete).toBe(true);
    expect(keys(one, other)).toBe(2);
    expect(keys(one, porphyrin("F", "O", [3]))).toBe(2);
    expect(keys(other, porphyrin("F", "O", [3]))).toBe(1);
    expect(keys(one, renumbered(one, 5), renumbered(one, 11))).toBe(1);
    expect(keys(other, renumbered(other, 5))).toBe(1);
    // (neither hand said: a third, that is neither)
    expect(keys(one, other, { ...one, shaped: undefined })).toBe(3);
  });

  it("F above and OH below one of a methyl on each pyrrole, all the same way round: its four N are alike, and it has two hands", () => {
    // (by hand: the ring alone has a fourfold axis and the plane it lies in, and no plane across it; F and OH take the plane it lies in away)
    const one = porphyrin("F", "O", [2, 8, 14, 20]);
    const other = porphyrin("F", "O", [3, 9, 15, 21]);
    expect([identity(one).complete, identity(other).complete]).toEqual([true, true]);
    expect(keys(one, other)).toBe(2);
    expect(keys(other, turned(one), renumbered(other, 5))).toBe(1);
    expect(keys(one, turned(other), renumbered(one, 5), renumbered(one, 11))).toBe(1);
    expect(keys(one, other, { ...one, shaped: undefined })).toBe(3);
    // (the methyls of each two pyrroles facing each other: planes across the ring, and one structure; F on both sides: the ring's own)
    for (const g of [porphyrin("F", "O", [2, 9, 14, 21]), porphyrin("F", "F", [2, 8, 14, 20])]) expect(keys(g, turned(g), renumbered(g, 5))).toBe(1);
  });

  it("F on both sides, or the methyl at C5 on the ring's own axis: a mirror plane, and one structure", () => {
    for (const g of [porphyrin("F", "F", [2]), porphyrin("F", "O", [5]), porphyrin("F", "O", [])]) {
      expect(identity(g).complete).toBe(true);
      expect(keys(g, turned(g), renumbered(g, 5))).toBe(1);
    }
  });
});
