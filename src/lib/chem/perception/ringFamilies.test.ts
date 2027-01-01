/**
 * The families of rings against the rule written out: every relevant ring by itself (`ringsAlike`), the macrocycles then put together two by
 * two. And where the rings themselves are too many to write out, the answer worked out by hand.
 */
import { describe, expect, it } from "vitest";
import type { ChemGraph } from "./graph";
import { factsOf } from "./facts";
import { cycleSpace, MACROCYCLE, type CycleBasis } from "./rings";

const graph = (n: number, edges: readonly (readonly [number, number])[]): ChemGraph => ({
  atoms: Array.from({ length: n }, () => ({ el: "C" })),
  bonds: edges.map(([a, b]) => ({ a, b, order: 1 })),
});
const sorted = (families: readonly (readonly number[])[]): string[] => families.map((f) => [...f].sort((a, b) => a - b).join(",")).sort();
const familiesOf = (g: ChemGraph): string[] => sorted(factsOf(g).ringSystems.flatMap((_, s) => factsOf(g).ringFamilies(s)));

/** The rule, ring by ring. */
function writtenOut(g: ChemGraph): string[] {
  const facts = factsOf(g);
  return sorted(
    facts.ringSystems.flatMap((system, s) => {
      const every = facts.everyRing(s);
      const space = cycleSpace(new Set(system.atoms), facts.around);
      const groups: { rings: (readonly number[])[] }[] = [];
      const bonds = (r: readonly number[]) => r.map((a, i) => [a, r[(i + 1) % r.length]].sort((p, q) => p - q).join("-"));
      const alike = (r: readonly number[], t: readonly number[]): boolean => {
        if (r.length !== t.length || r.length < MACROCYCLE || !bonds(r).some((b) => bonds(t).includes(b))) return false;
        const basis: CycleBasis = [];
        for (const shorter of every.filter((e) => e.length < r.length)) {
          const v = space.vectorOf(shorter);
          const pivot = space.reduce(v, basis);
          if (pivot >= 0) basis.push({ pivot, v });
        }
        const other = space.vectorOf(t);
        return space.reduce(space.vectorOf(r).map((w, i) => w ^ other[i]), basis) < 0;
      };
      for (const ring of every) {
        const mine = groups.filter((o) => o.rings.some((r) => alike(r, ring)));
        groups.push({ rings: [ring, ...mine.flatMap((o) => o.rings)] });
        for (const o of mine) groups.splice(groups.indexOf(o), 1);
      }
      return groups.map((o) => [...new Set(o.rings.flat())]);
    }),
  );
}

/** `n` para rings in a macrocycle, `link` atoms between one and the next. */
function paras(n: number, link: number): ChemGraph {
  const edges: [number, number][] = [];
  const each = 6 + link;
  for (let k = 0; k < n; k++) {
    const o = k * each;
    for (let i = 0; i < 6; i++) edges.push([o + i, o + ((i + 1) % 6)]);
    let last = o + 3;
    for (let i = 0; i < link; i++) edges.push([last, (last = o + 6 + i)]);
    edges.push([last, ((k + 1) % n) * each]);
  }
  return graph(n * each, edges);
}

describe("the families of rings", () => {
  it("are those of the rule written out, in nets made at random, and the same whatever the order of the atoms", () => {
    let seed = 20270101;
    const next = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return (seed >>> 8) % n;
    };
    let joined = 0;
    for (let k = 0; k < 150; k++) {
      // (a ring of twelve to seventeen atoms, and up to four more bonds or bridges of one atom across it)
      const size = 12 + next(6);
      const edges: [number, number][] = Array.from({ length: size }, (_, i) => [i, (i + 1) % size]);
      const degree = new Array<number>(size).fill(2);
      let n = size;
      for (let more = 1 + next(4); more > 0; more--) {
        const a = next(size);
        const b = (a + 2 + next(5)) % size;
        if (degree[a] > 3 || degree[b] > 3 || edges.some(([p, q]) => (p === a && q === b) || (p === b && q === a))) continue;
        degree[a]++;
        degree[b]++;
        if (next(2)) edges.push([a, b]);
        else {
          edges.push([a, n], [n, b]);
          n++;
        }
      }
      const g = graph(n, edges);
      const families = familiesOf(g);
      expect(families).toEqual(writtenOut(g));
      if (families.length < factsOf(g).everyRing(0).length) joined++;
      const turned = Array.from({ length: n }, (_, i) => i);
      for (let i = n - 1; i > 0; i--) {
        const j = next(i + 1);
        [turned[i], turned[j]] = [turned[j], turned[i]];
      }
      const again = familiesOf(graph(n, edges.map(([a, b]) => [turned[a], turned[b]] as const)));
      const back = again.map((f) => f.split(",").map((a) => turned.indexOf(+a)));
      expect(sorted(back)).toEqual(families);
    }
    expect(joined).toBeGreaterThan(20);
  });
  it.each([2, 3, 4, 5, 6])("%i para rings in a macrocycle: as the rule written out", (n) => {
    for (const link of [0, 1, 2, 3]) if (n * (4 + link) >= MACROCYCLE) expect(familiesOf(paras(n, link))).toEqual(writtenOut(paras(n, link)));
  });
  it("a macrocycle through thirty para rings, 2^30 rings, is one family of all its atoms", () => {
    const g = paras(30, 1);
    const families = factsOf(g).ringFamilies(0);
    expect(families.map((f) => f.length).sort((a, b) => a - b)).toEqual([...new Array<number>(30).fill(6), 210]);
  });
  it("the two rims of a belt of twelve six-rings differ by those, share no bond, and are two", () => {
    const edges: [number, number][] = [];
    for (let i = 0; i < 24; i++) {
      edges.push([i, (i + 1) % 24], [24 + i, 24 + ((i + 1) % 24)]);
      if (i % 2 === 0) edges.push([i, 24 + i]);
    }
    const sizes = factsOf(graph(48, edges)).ringFamilies(0).map((f) => f.length);
    expect(sizes.sort((a, b) => a - b)).toEqual([...new Array<number>(12).fill(6), 24, 24]);
  });
});
