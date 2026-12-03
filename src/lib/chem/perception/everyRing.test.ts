import { describe, expect, it, vi } from "vitest";
import benchmark from "../../../../scripts/layout/molecules.json";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { shuffled } from "../../layout/testdata/shuffled";
import { factsOf } from "./facts";
import { ringsAlike } from "./rings";

// Every ring of a ring system (`Facts.everyRing`), in the molecule's own order and in thirty others: known answers counted on the structure.
// A smallest set of a ring system has bonds - atoms + 1 rings; rings of one size that are sums of each other are all rings to a chemist, and
// which of them a smallest set holds goes by the order of the atoms - every ring does not.

vi.mock("./rings", async (actual) => {
  const rings = await actual<typeof import("./rings")>();
  return { ...rings, ringsAlike: vi.fn(rings.ringsAlike) };
});

const smilesOf = (name: string) => (benchmark.molecules as { name: string; smiles: string }[]).find((m) => m.name === name)!.smiles;

/** Each order's rings of the largest ring system - every ring, and the smallest set's - as sets of the atoms of the SMILES's own order. */
function everyRingInEveryOrder(smiles: string) {
  const g = fromSmiles(smiles);
  // (each atom marked with its place in the SMILES, to name it whatever order it is listed in)
  const marked = { ...g, atoms: g.atoms.map((a, i) => ({ ...a, place: i })) };
  const orders = [marked, ...Array.from({ length: 30 }, (_, k) => shuffled(marked, (k + 1) * 7919))];
  return orders.map((h) => {
    const place = (i: number) => (h.atoms[i] as unknown as { place: number }).place;
    const f = factsOf(h);
    const largest = f.ringSystems.reduce((best, s, i) => (s.atoms.length > f.ringSystems[best].atoms.length ? i : best), 0);
    const asSet = (r: readonly number[]) => r.map(place).sort((p, q) => p - q).join(",");
    return {
      every: f.everyRing(largest).map(asSet).sort(),
      smallest: f.ringSystems[largest].rings.map((i) => asSet(f.rings[i])).sort(),
      kept: f.everyRing(largest) === f.everyRing(largest),
    };
  });
}

describe("every ring of a ring system, whatever the order of its atoms", () => {
  it.each([
    // (name, every ring of its largest ring system, its SMILES)
    ["tetrodotoxin", 5, "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O"],
    ["adamantane", 4, smilesOf("Adamantane")],
    ["cubane", 6, smilesOf("Cubane")],
    ["quinuclidine", 3, "C1CN2CCC1CC2"],
    ["bicyclo[2.2.2]octane", 3, "C1CC2CCC1CC2"],
    // (norbornane's six-ring and naphthalene's ten-ring are sums of its smaller rings: no rings of their own)
    ["norbornane", 2, smilesOf("Norbornane")],
    ["naphthalene", 2, smilesOf("Naphthalene")],
  ] as const)("%s: the same %i rings in its own order and in thirty others, every ring of its smallest set among them", (_name, count, smiles) => {
    const all = everyRingInEveryOrder(smiles);
    for (const o of all) {
      expect(o.every).toEqual(all[0].every);
      expect(o.every).toHaveLength(count);
      for (const r of o.smallest) expect(o.every).toContain(r);
      // (worked out once and kept)
      expect(o.kept).toBe(true);
    }
  });

  it("gives no rings for a ring system that is not there", () => {
    expect(factsOf(fromSmiles("CCO")).everyRing(0)).toEqual([]);
  });

  it("is not worked out with the other facts: a thirty-membered ring's facts walk no cycles until every ring is asked for", () => {
    const walk = vi.mocked(ringsAlike);
    walk.mockClear();
    const f = factsOf(fromSmiles(`C1${"C".repeat(28)}C1`));
    expect([f.rings.length, f.ringSystems.length, f.sizeAt(0), f.fusedSets.length]).toEqual([1, 1, 30, 1]);
    expect(walk).not.toHaveBeenCalled();
    expect(f.everyRing(0)).toHaveLength(1);
    expect(walk).toHaveBeenCalledTimes(1);
    f.everyRing(0);
    expect(walk).toHaveBeenCalledTimes(1);
  });
});
