import { describe, expect, it } from "vitest";
import { wholeMatch, type MatchGraph, type MatchHold } from "./wholeMatch";

const graph = (kinds: string, bonds: [number, number][]): MatchGraph => ({ kinds: [...kinds], bonds: bonds.map(([a1, a2]) => ({ a1, a2 })) });
const ring = (n: number, from = 0): [number, number][] => Array.from({ length: n }, (_, k) => [from + k, from + ((k + 1) % n)]);

/** `g` with its atoms and its bonds in another order: `to[i]` where atom i went. The order is made from `seed`, the same each time. */
function shuffled(g: MatchGraph, seed: number): { graph: MatchGraph; to: number[] } {
  let s = seed;
  const next = (n: number) => (s = (s * 48271) % 2147483647) % n;
  const mixed = <T,>(xs: readonly T[]) => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = next(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  const order = mixed(g.kinds.map((_, i) => i));
  const to: number[] = [];
  order.forEach((i, k) => (to[i] = k));
  return { graph: { kinds: order.map((i) => g.kinds[i]), bonds: mixed(g.bonds.map((b) => ({ a1: to[b.a2], a2: to[b.a1] }))) }, to };
}

/** Every bond of `a` on the bond of `b` its atoms are laid on, no atom twice, each on its kind. */
function expectWhole(a: MatchGraph, b: MatchGraph, m: { atoms: number[]; bonds: number[] } | null): void {
  expect(m).not.toBeNull();
  expect(new Set(m!.atoms).size).toBe(a.kinds.length);
  a.kinds.forEach((k, i) => expect(b.kinds[m!.atoms[i]]).toBe(k));
  a.bonds.forEach((x, k) => {
    const y = b.bonds[m!.bonds[k]];
    expect([y.a1, y.a2].sort((p, q) => p - q)).toEqual([m!.atoms[x.a1], m!.atoms[x.a2]].sort((p, q) => p - q));
  });
}

/** The least cost there is, every way tried, each hold not kept a thousand: for the small graphs these tests check the search by. */
function leastOf(a: MatchGraph, b: MatchGraph, atoms: (i: number, k: number) => number, bonds: (i: number, k: number) => number, holds: readonly MatchHold[] = []): number | null {
  const n = a.kinds.length;
  const at = new Map(b.bonds.flatMap((x, k) => [[`${x.a1},${x.a2}`, k], [`${x.a2},${x.a1}`, k]] as [string, number][]));
  let best: number | null = null;
  const on: number[] = [];
  const go = (i: number, cost: number) => {
    if (i === n) {
      const all = cost + 1000 * holds.filter((h) => !h.holds(on)).length;
      best = best == null ? all : Math.min(best, all);
      return;
    }
    for (let t = 0; t < n; t++) {
      if (on.includes(t) || a.kinds[i] !== b.kinds[t]) continue;
      let c = cost + atoms(i, t);
      let fits = true;
      a.bonds.forEach((x, k) => {
        if (Math.max(x.a1, x.a2) !== i) return;
        const y = at.get(`${x.a1 === i ? t : on[x.a1]},${x.a2 === i ? t : on[x.a2]}`);
        if (y == null) fits = false;
        else c += bonds(k, y);
      });
      if (!fits) continue;
      on.push(t);
      go(i + 1, c);
      on.pop();
    }
  };
  if (a.bonds.length === b.bonds.length) go(0, 0);
  return best;
}

describe("one structure laid on the whole of another", () => {
  it("each atom on one of its kind, each bond on a bond, however the two are ordered", () => {
    // (a fused pair of rings with a tail; a cube; two rings of five and one of six apart)
    const shapes = [
      graph("CCCCCCCCNO", [...ring(6), [5, 6], [6, 7], [7, 8], [8, 4], [0, 9]]),
      graph("CCCCCCCC", [...ring(4), ...ring(4, 4), [0, 4], [1, 5], [2, 6], [3, 7]]),
      graph("CCCCCCCCCCCCCCCC", [...ring(5), ...ring(5, 5), ...ring(6, 10)]),
    ];
    for (const g of shapes)
      for (let seed = 1; seed < 20; seed++) {
        const other = shuffled(g, seed).graph;
        expectWhole(g, other, wholeMatch(g, other).match);
      }
  });

  it("none, where one has an atom, a bond or a ring that the other has not", () => {
    expect(wholeMatch(graph("CCO", [[0, 1], [1, 2]]), graph("CCO", [[0, 2], [1, 2]])).match).toBeNull();
    expect(wholeMatch(graph("CCO", [[0, 1], [1, 2]]), graph("CCN", [[0, 1], [1, 2]])).match).toBeNull();
    expect(wholeMatch(graph("CC", [[0, 1]]), graph("CCC", [[0, 1], [1, 2]])).match).toBeNull();
    // (a ring of six and two of three: every atom has the same neighbours, as far as that is followed)
    expect(wholeMatch(graph("CCCCCC", ring(6)), graph("CCCCCC", [...ring(3), ...ring(3, 3)]))).toEqual({ match: null, finished: true });
  });

  it("nothing on nothing", () => {
    expect(wholeMatch(graph("", []), graph("", [])).match).toEqual({ atoms: [], bonds: [] });
  });

  it("of all the ways, the one of least cost: as trying every one finds it", () => {
    const shapes = [
      graph("CCCCCC", ring(6)),
      graph("CCCCCCC", [[0, 1], [0, 2], [0, 3], [3, 4], [4, 5], [4, 6]]),
      graph("CCCCCCC", [...ring(3), ...ring(3, 3), [2, 6], [5, 6]]),
      graph("COOCOO", [[0, 1], [0, 2], [3, 4], [3, 5]]),
      graph("CCCCC", [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [3, 4]]),
    ];
    for (const g of shapes)
      for (let seed = 1; seed < 15; seed++) {
        const { graph: other } = shuffled(g, seed);
        // (costs with no pattern to them, whole numbers: sums are exact)
        const atoms = (i: number, k: number) => (i * 7 + k * 13 + seed * i * k) % 11;
        const bonds = (i: number, k: number) => (i * 5 + k * 3 + seed * (i + 1) * (k + 2)) % 9;
        const { match, finished } = wholeMatch(g, other, { atoms, bonds });
        expect(finished).toBe(true);
        expectWhole(g, other, match);
        const cost = match!.atoms.reduce((sum, k, i) => sum + atoms(i, k), 0) + match!.bonds.reduce((sum, k, i) => sum + bonds(i, k), 0);
        expect(cost).toBe(leastOf(g, other, atoms, bonds));
      }
  });

  it("of all the ways, one that keeps the most of what is asked of several atoms together, and of those the one of least cost", () => {
    // (a centre with four branches, two and two alike; a chain alike from both ends; two rings on one bond; a cube; two chains apart)
    const shapes: [MatchGraph, number[][]][] = [
      [graph("CCOCOCCCC", [[0, 1], [1, 2], [0, 3], [3, 4], [0, 5], [5, 6], [0, 7], [7, 8]]), [[0], [1], [5]]],
      [graph("COCOCOCO", [[0, 1], [0, 2], [2, 3], [2, 4], [4, 5], [4, 6], [6, 7]]), [[2], [4], [0, 2]]],
      [graph("CCCCCCCC", [...ring(4), ...ring(4, 4), [0, 4]]), [[0], [0, 4], [1, 2]]],
      [graph("CCCCCCCC", [...ring(4), ...ring(4, 4), [0, 4], [1, 5], [2, 6], [3, 7]]), [[0], [6]]],
      [graph("CCOCCCOC", [[0, 1], [1, 2], [1, 3], [4, 5], [5, 6], [5, 7]]), [[1], [5], [1, 3]]],
    ];
    let lost = 0;
    for (const [g, runs] of shapes)
      for (let seed = 1; seed < 40; seed++) {
        const { graph: other } = shuffled(g, seed);
        const bonded = (i: number) => g.bonds.flatMap((x) => (x.a1 === i ? [x.a2] : x.a2 === i ? [x.a1] : []));
        // (asked of the run and all round its ends, with no pattern to it: kept by some ways, by others not)
        const holds = runs.map((run, k): MatchHold => {
          const of = [...run, ...bonded(run[0]), ...bonded(run[run.length - 1])];
          return { run, holds: (on) => of.reduce((sum, i, j) => sum + on[i] * (2 * j + seed + k) + (on[i] < on[of[0]] ? j : 0), 0) % 3 !== 0 };
        });
        const atoms = (i: number, k: number) => (i * 7 + k * 13 + seed * i * k) % 11;
        const bonds = (i: number, k: number) => (i * 5 + k * 3 + seed * (i + 1) * (k + 2)) % 9;
        const { match, finished } = wholeMatch(g, other, { atoms, bonds }, holds);
        expect(finished).toBe(true);
        expectWhole(g, other, match);
        const unkept = holds.filter((h) => !h.holds(match!.atoms)).length;
        const cost = match!.atoms.reduce((sum, k, i) => sum + atoms(i, k), 0) + match!.bonds.reduce((sum, k, i) => sum + bonds(i, k), 0);
        expect(1000 * unkept + cost).toBe(leastOf(g, other, atoms, bonds, holds));
        lost += unkept;
      }
    // (and not every one could be kept)
    expect(lost).toBeGreaterThan(0);
  });

  it("many alike and apart: each on one that keeps what is asked of it, where there is one", () => {
    const g = graph("CO".repeat(70), Array.from({ length: 70 }, (_, k): [number, number] => [2 * k, 2 * k + 1]));
    // (each asked to lie on one of the other half: the first free one never is)
    const holds = Array.from({ length: 70 }, (_, k): MatchHold => ({ run: [2 * k], holds: (on) => (on[2 * k] / 2 + k) % 2 === 1 }));
    const { match } = wholeMatch(g, g, {}, holds);
    expectWhole(g, g, match);
    expect(holds.filter((h) => !h.holds(match!.atoms))).toEqual([]);
  });

  it("many alike at once - twenty branches of three, forty rings - without trying the ways one by one", () => {
    // (a chain of twenty, each with a branch of its own three alike: 6 to the 20th ways)
    const kinds: string[] = [];
    const bonds: [number, number][] = [];
    for (let k = 0; k < 20; k++) {
      const at = kinds.length;
      kinds.push("C", "C", "C", "C", "C");
      if (k) bonds.push([at - 5, at]);
      bonds.push([at, at + 1], [at + 1, at + 2], [at + 1, at + 3], [at + 1, at + 4]);
    }
    const branched = graph(kinds.join(""), bonds);
    const rings = graph("C".repeat(240), Array.from({ length: 40 }, (_, k) => ring(6, 6 * k)).flat());
    for (const g of [branched, rings]) {
      const other = shuffled(g, 5).graph;
      let asked = 0;
      const { match, finished } = wholeMatch(g, other, { bonds: () => (asked++, 0) });
      expect(finished).toBe(true);
      expectWhole(g, other, match);
      expect(asked).toBeLessThan(100_000);
    }
  });

  it("stops at as many tries as it is given, and says so", () => {
    const g = graph("C".repeat(60), Array.from({ length: 10 }, (_, k) => ring(6, 6 * k)).flat());
    expect(wholeMatch(g, shuffled(g, 3).graph, {}, [], 50).finished).toBe(false);
  });
});
