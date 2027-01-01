import { describe, expect, it } from "vitest";
import { apart, carried, fitted } from "./rigidFit";
import { fittedWithin } from "./stillPart";
import { numbers, turn, walk, type V } from "./superpose.fixtures";

const points = (vs: readonly V[]) => vs.map(([x, y, z]) => ({ x, y, z }));
/** A chain with every place a little off, and parts of it - each where it begins and how many - turned about their middles and set 6 to 20 A aside. */
const bent = (chain: readonly V[], parts: readonly [number, number][], next: () => number): V[] => {
  const out = chain.map((p) => p.map((v) => v + 0.25 * (next() - 0.5)) as V);
  for (const [at, long] of parts) {
    const part = out.slice(at, at + long);
    const middle = [0, 1, 2].map((i) => part.reduce((s, p) => s + p[i], 0) / long);
    const way = [next() - 0.5, next() - 0.5, next() - 0.5];
    const by = (6 + 14 * next()) / Math.hypot(...way);
    const round = turn(40 + 115 * next(), [next() - 0.5, next() - 0.5, next() - 0.5]);
    part.forEach((p, k) => (out[at + k] = round(p.map((v, i) => v - middle[i]) as V).map((v, i) => v + middle[i] + by * way[i]) as V));
  }
  return out;
};

describe("the part that stands still where another has moved", () => {
  it("is as large as any that a fit begun from a run of pairs, of any length, ends with: a chain out of shape all along", () => {
    for (const seed of [2, 6, 7]) {
      const next = numbers(seed);
      const chain = walk(120, next);
      let off = [0, 0, 0];
      const other = chain.map((p) => {
        off = off.map((v) => 0.95 * v + 1.6 * (next() - 0.5));
        return p.map((v, i) => v + off[i]) as V;
      });
      const [from, to] = [points(chain), points(other)];
      let most = 0;
      for (const length of [4, 8, 14, 20, 40, 80, 120])
        for (let at = 0; at + length <= 120; at += 2) {
          let kept = from.map((_, k) => k).slice(at, at + length);
          for (let round = 0; round < 40 && kept.length > 3; round++) {
            const by = fitted(kept.map((k) => from[k]), kept.map((k) => to[k]));
            const near = from.flatMap((p, k) => (apart(carried(by, p), to[k]) <= 2 ? [k] : []));
            if (near.join() === kept.join()) {
              most = Math.max(most, kept.length);
              break;
            }
            kept = near;
          }
        }
      expect(most).toBeLessThan(115);
      expect(fittedWithin(from, to, 2)!.kept.length, `${seed}`).toBeGreaterThanOrEqual(most);
    }
  }, 30_000);

  // (each the largest part there can be but for a pair or two of what has moved that come near by chance; a search begun from runs of twenty finds one in two of the shortest)
  it.each([
    ["a quarter in the middle of 16", 16, [[6, 4]]],
    ["a quarter in the middle of 24", 24, [[9, 6]]],
    ["a quarter in the middle of 34", 34, [[12, 9]]],
    ["a third at the end of 24", 24, [[16, 8]]],
    ["three loops of eight in 50", 50, [[10, 8], [25, 8], [37, 8]]],
    ["a loop of six in every twenty of 150", 150, Array.from({ length: 7 }, (_, k) => [20 * k + 8, 6])],
  ] as [string, number, [number, number][]][])("is found, every pair of it: %s", (_, n, parts) => {
    for (let seed = 1; seed <= (n > 100 ? 8 : 20); seed++) {
      const next = numbers(seed);
      const chain = walk(n, next);
      const [from, to] = [points(chain), points(bent(chain, parts, next))];
      const { fit, kept } = fittedWithin(from, to, 2)!;
      const still = chain.flatMap((_, k) => (parts.some(([at, long]) => k >= at && k < at + long) ? [] : [k]));
      expect(still.filter((k) => !kept.includes(k)), `seed ${seed}`).toEqual([]);
      // (and those kept are the ones that are near under the fit of them, no other)
      expect(from.flatMap((p, k) => (apart(carried(fit, p), to[k]) <= 2 ? [k] : []))).toEqual(kept);
    }
  }, 30_000);

  it("asked for many times over, to choose among, it still finds a large one", () => {
    const next = numbers(5);
    const chain = walk(120, next);
    const [from, to] = [points(chain), points(bent(chain, [[50, 25]], next))];
    expect(fittedWithin(from, to, 2, 60)!.kept.length).toBeGreaterThanOrEqual(95);
  });

  it("three pairs are found wherever in the chain they are, and none are where no three come near", () => {
    // (places that have nothing to do with each other but for the first, the fourth and the last)
    const from = points([[0, 0, 0], [10, 0, 0], [0, 30, 0], [0, 9, 0], [50, 0, 9], [0, 0, 70], [9, 9, 0]]);
    const to = points([[0, 0, 0], [0, 40, 0], [90, 0, 0], [0, 9, 0], [0, 0, 150], [0, 210, 0], [9, 9, 0]]);
    expect(fittedWithin(from, to, 0.5)!.kept).toEqual([0, 3, 6]);
    const line = [0, 10, 20, 30].map((x) => ({ x, y: x % 20, z: 0 }));
    expect(fittedWithin(line, line.map((p, k) => ({ x: p.x * 3, y: -p.y * 2, z: 9 * k })), 2)).toBeNull();
    expect(fittedWithin([], [], 2)).toBeNull();
    // (three in a line fix no turn)
    expect(fittedWithin(line.slice(0, 3).map((p) => ({ ...p, y: 0 })), line.slice(0, 3).map((p) => ({ ...p, y: 0 })), 2)).toBeNull();
  });
});
