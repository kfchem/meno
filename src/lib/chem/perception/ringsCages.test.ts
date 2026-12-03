import { describe, expect, it } from "vitest";
import benchmark from "../../../../scripts/layout/molecules.json";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { shuffled } from "../../layout/testdata/shuffled";
import { KIN } from "../../layout/testdata/kin";
import { ringsAlike } from "../../layout/rings";
import { ringSystemsOf, smallestRings } from "./rings";

// The rings of bridged systems and cages, in the molecule's own order and in thirty others: known answers counted on the structure. A
// smallest set of a ring system has bonds - atoms + 1 rings; where rings of one size are sums of each other, any of them may be in it, so
// which it holds goes by the order the atoms come in - but to a chemist every one of them is a ring of the system (`ringsAlike`).

const smilesOf = (name: string) => [...(benchmark.molecules as { name: string; smiles: string }[]), ...KIN].find((m) => m.name === name)!.smiles;

/** The largest ring system of a SMILES read in its own order and in thirty others: its size, and each order's smallest set and rings alike, as sets of the atoms of the SMILES's own order. */
function ringsInEveryOrder(smiles: string) {
  const g = fromSmiles(smiles);
  // (each atom marked with its place in the SMILES, to name it whatever order it is listed in)
  const marked = { ...g, atoms: g.atoms.map((a, i) => ({ ...a, place: i })) };
  const orders = [marked, ...Array.from({ length: 30 }, (_, k) => shuffled(marked, (k + 1) * 7919))];
  return orders.map((h) => {
    const place = (i: number) => (h.atoms[i] as unknown as { place: number }).place;
    const rings = smallestRings(
      h.atoms.length,
      h.bonds.map((b) => [b.a, b.b] as const),
    );
    const system = ringSystemsOf(h.atoms.length, rings).sort((p, q) => q.atoms.length - p.atoms.length)[0];
    const neighbours: number[][] = h.atoms.map(() => []);
    for (const b of h.bonds) {
      neighbours[b.a].push(b.b);
      neighbours[b.b].push(b.a);
    }
    const ofSystem = system.rings.map((r) => rings[r]);
    const asSet = (r: readonly number[]) => r.map(place).sort((p, q) => p - q).join(",");
    return {
      atoms: system.atoms.length,
      bonds: h.bonds.filter((b) => system.atoms.includes(b.a) && system.atoms.includes(b.b)).length,
      smallest: ofSystem.map(asSet).sort(),
      alike: ringsAlike(ofSystem, neighbours).map(asSet).sort(),
    };
  });
}

describe("the rings of a bridged system or a cage, in any order its atoms are listed in", () => {
  it.each([
    // (name, atoms of its ring system, rings alike, rings of a smallest set, whether the smallest set changes with the order)
    ["Tetrodotoxin", 14, 5, 4, true],
    ["Adamantane", 10, 4, 3, true],
    ["Cubane", 8, 6, 5, true],
    ["quinuclidine", 8, 3, 2, true],
    ["bicyclo[2.2.2]octane", 8, 3, 2, true],
    // (norbornane's six-ring is the sum of its two five-rings: not one of its rings to the smallest set, nor alike)
    ["Norbornane", 7, 2, 2, false],
  ] as const)("%s: a system of %i atoms, %i rings alike, a smallest set of %i", (name, atoms, alike, smallest, varies) => {
    const all = ringsInEveryOrder(smilesOf(name));
    for (const o of all) {
      expect(o.atoms).toBe(atoms);
      // (a smallest set has bonds - atoms + 1 rings)
      expect(o.smallest).toHaveLength(o.bonds - o.atoms + 1);
      expect(o.smallest).toHaveLength(smallest);
      // (the rings alike: the same rings, as sets of atoms, whatever the order - every ring of the smallest set among them)
      expect(o.alike).toEqual(all[0].alike);
      expect(o.alike).toHaveLength(alike);
      for (const r of o.smallest) expect(o.alike).toContain(r);
    }
    expect(new Set(all.map((o) => o.smallest.join(" | "))).size > 1).toBe(varies);
  });
});
