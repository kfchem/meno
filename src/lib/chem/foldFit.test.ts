import { describe, expect, it } from "vitest";
import { alikeInFold, foldFit, stretches } from "./foldFit";
import { bundled, moved, molecule, numbers, onHelix, turn, walk, type V } from "./superpose.fixtures";

const points = (at: readonly V[]) => at.map(([x, y, z]) => ({ x, y, z }));
const every = (n: number) => Array.from({ length: n }, (_, k): [number, number] => [k, k]);
const elsewhere = (at: V[]) => moved(molecule(at.map((p) => ["C", p]), [])).atoms;

describe("whether two chains are alike in fold", () => {
  const fold = bundled(4, 18);

  it("a chain on its own copy, moved: 1; half of it: half, by the whole one's length", () => {
    const [p, q] = [points(fold), elsewhere(fold)];
    expect(foldFit(p, q, fold.length).fit).toBeCloseTo(1, 9);
    expect(foldFit(p.slice(0, 40), q.slice(0, 40), 80).fit).toBeCloseTo(0.5, 9);
    expect(foldFit(p, q, fold.length).together).toHaveLength(fold.length);
  });

  it("each pair by how far it is: all 1 A off by chance, at 81 residues, as the measure has it", () => {
    // (d0 of 81 residues: 1.24 x 66^(1/3) - 1.8 = 3.21; the fit takes a little of the distance away)
    const next = numbers(5);
    const off = fold.map((p) => turn(360 * next(), [next() - 0.5, next() - 0.5, next() - 0.5])([1, 0, 0]).map((v, i) => v + p[i]) as V);
    const { fit } = foldFit(points(fold), points(off), 81);
    expect(fit).toBeGreaterThan(1 / (1 + (1.05 / 3.21) ** 2));
    expect(fit).toBeLessThan(1 / (1 + (0.9 / 3.21) ** 2));
  });

  it("chains folded up each its own way: about 0.2, whatever their length", () => {
    const next = numbers(17);
    for (const n of [60, 200]) {
      const each = Array.from({ length: 4 }, () => foldFit(points(walk(n, next)), points(walk(n, next)), n).fit);
      expect(Math.max(...each), `${n}`).toBeLessThan(0.35);
    }
  }, 30_000);

  it("finds helices and strands, and which way each runs", () => {
    const at = stretches(points(fold));
    expect(at).toHaveLength(4);
    expect(at.map((s) => Math.round(s.way.z))).toEqual([1, -1, 1, -1]);
    // (a strand: 3.3 A for each residue, by turns 0.9 A to either side)
    const strand = stretches(points(Array.from({ length: 8 }, (_, k): V => [0.9 * (k % 2 ? 1 : -1), 0, 3.3 * k])));
    expect(strand).toMatchObject([{ from: 0, to: 8 }]);
    expect(strand[0].way.z).toBeCloseTo(1, 6);
  });

  it("one helix on another says nothing, however well it lies; two do, and the other way round do not", () => {
    const n = fold.length;
    expect(alikeInFold(points(fold), elsewhere(fold), every(n))).toBeCloseTo(1, 9);
    const long = Array.from({ length: n }, (_, k) => onHelix(k));
    expect(foldFit(points(long), elsewhere(long), n).fit).toBeCloseTo(1, 9);
    expect(alikeInFold(points(long), elsewhere(long), every(n))).toBeNull();
    expect(alikeInFold(points(fold), points(bundled(4, 18, -1)), every(n))).toBeNull();
    // (two helices one after the other along one line: as one)
    const line = [...long.slice(0, 20), ...[20, 21, 22, 23].map((k): V => [6 + (k % 2), 0, 1.5 * k]), ...long.slice(24, 44)];
    expect(stretches(points(line))).toHaveLength(2);
    expect(foldFit(points(line), elsewhere(line), 44).fit).toBeCloseTo(1, 9);
    expect(alikeInFold(points(line), elsewhere(line), every(44))).toBeNull();
    // (a residue without its alpha carbon is passed over)
    expect(alikeInFold(points(fold).map((p, k) => (k === 30 ? null : p)), elsewhere(fold), every(n))).toBeCloseTo((n - 1) / n, 9);
  });

  it("asks nothing of a chain too short to have a fold", () => {
    expect(foldFit(points(fold.slice(0, 20)), elsewhere(fold.slice(0, 20)), 20).fit).toBe(0);
  });
});
