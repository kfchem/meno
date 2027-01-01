import { describe, expect, it } from "vitest";
import { everyLeast, leastLeft, mostPairs } from "./matching";

const ring = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ a: from + i, b: from + ((i + 1) % n) }));
const atoms = (n: number) => new Set(Array.from({ length: n }, (_, i) => i));

describe("atoms paired along their bonds", () => {
  it("pairs through odd rings: two five-membered rings joined by a bond have all ten atoms paired", () => {
    expect(mostPairs(atoms(10), [...ring(5), ...ring(5, 5), { a: 2, b: 8 }]).size).toBe(10);
    expect(mostPairs(atoms(5), ring(5)).size).toBe(4);
  });
  it("gives the set that trying every set gives, the smallest and of these the lowest", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    const all = (on: number[], bonds: { a: number; b: number }[]): boolean => !on.length || bonds.some(({ a, b }) => (a === on[0] && on.includes(b) ? all(on.filter((x) => x !== a && x !== b), bonds) : b === on[0] && on.includes(a) && all(on.filter((x) => x !== a && x !== b), bonds)));
    for (let round = 0; round < 300; round++) {
      const n = 4 + next(6);
      const bonds = Array.from({ length: n + next(4) }, () => ({ a: next(n), b: next(n) })).filter((b) => b.a !== b.b);
      const from = [...atoms(n)].filter(() => next(4) > 0);
      const sets = Array.from({ length: 1 << from.length }, (_, mask) => from.filter((_, k) => mask & (1 << k))).filter((s) => all([...atoms(n)].filter((x) => !s.includes(x)), bonds));
      const few = Math.min(...sets.map((s) => s.length));
      if (from.length === n) expect(everyLeast(atoms(n), bonds, 99)?.map((s) => s.join()).sort(), JSON.stringify({ n, bonds })).toEqual(sets.filter((s) => s.length === few).map((s) => s.join()).sort());
      const best = sets.sort((p, q) => p.length - q.length || p.reduce((d, x, i) => d || x - q[i], 0))[0] ?? null;
      expect(leastLeft(atoms(n), from, bonds), JSON.stringify({ n, bonds, from })).toEqual(best);
    }
  });
  it("counts the sets before they are too many: nine rings of five atoms have five to the ninth", () => {
    expect(everyLeast(atoms(45), Array.from({ length: 9 }, (_, k) => ring(5, 5 * k)).flat(), 256)).toBeNull();
    expect(everyLeast(atoms(15), Array.from({ length: 3 }, (_, k) => ring(5, 5 * k)).flat(), 256)).toHaveLength(125);
  });
});
