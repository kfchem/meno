import { describe, expect, it } from "vitest";
import { cellsOf } from "./cells";

/** A fixed draw of numbers from 0 up to 1, the same on every run. */
function drawn(seed: number) {
  let z = seed;
  return () => (z = (z * 1103515245 + 12345) % 2147483648) / 2147483648;
}

/** A drawing of `n` atoms strewn over a page `wide` by `high`, each bonded to the one before it, a few to one far off. */
function strewn(n: number, wide: number, high: number, seed: number) {
  const next = drawn(seed);
  const x = Array.from({ length: n }, () => next() * wide - wide / 2);
  const y = Array.from({ length: n }, () => next() * high - high / 2);
  const edges = Array.from({ length: n - 1 }, (_, i) => [i, i % 7 === 3 ? Math.floor(next() * n) : i + 1] as [number, number]);
  return { x, y, edges, next };
}

const boxNear = (x: number[], y: number[], [a, b]: readonly [number, number], px: number, py: number, r: number) =>
  Math.min(x[a], x[b]) <= px + r && Math.max(x[a], x[b]) >= px - r && Math.min(y[a], y[b]) <= py + r && Math.max(y[a], y[b]) >= py - r;

describe("cellsOf", () => {
  it("finds every atom and bond a look at all of them finds, least first and once each", () => {
    for (const [n, wide, high, L] of [[1, 1, 1, 1], [40, 6, 6, 1], [300, 60, 8, 1], [120, 900, 900, 1], [90, 700, 60, 14.4], [60, 0, 9, 1]]) {
      const { x, y, edges, next } = strewn(n, wide, high, n);
      const cells = cellsOf(x, y, edges, L);
      for (let k = 0; k < 200; k++) {
        // (places on atoms, between them and well off the drawing, looked round by anything from nothing to three bonds)
        const at = Math.floor(next() * n);
        const [px, py] = k % 3 ? [(next() * 1.4 - 0.7) * wide, (next() * 1.4 - 0.7) * high] : [x[at], y[at]];
        const [across, up] = [next() * 3 * L, k % 5 ? next() * 3 * L : 0];
        const atoms = [...cells.found.slice(0, cells.atomsNear(px, py, across, up))];
        const wanted = x.flatMap((_, a) => (Math.abs(x[a] - px) <= across && Math.abs(y[a] - py) <= up ? [a] : []));
        expect(atoms).toEqual([...new Set(atoms)].sort((p, q) => p - q));
        expect(wanted.filter((a) => !atoms.includes(a))).toEqual([]);
        const bonds = [...cells.found.slice(0, cells.bondsNear(px, py, across))];
        expect(bonds).toEqual([...new Set(bonds)].sort((p, q) => p - q));
        expect(edges.flatMap((e, i) => (boxNear(x, y, e, px, py, across) && !bonds.includes(i) ? [i] : []))).toEqual([]);
      }
    }
  });

  it("finds an atom a last bit past the edge of what is asked, that lies within it by the reader's own test", () => {
    // (an atom on the edge between two cells, looked for from its left: `at - px <= r`, and `px + r` a last bit short of `at`)
    const [L, at] = [14.4, 14.4];
    const cells = cellsOf([0, at, 3 * at], [0, 0, 0], [[1, 2]], L);
    let edge = 0;
    for (let k = 1; k < 4000; k++) {
      const px = at - k * 0.0007 * L;
      const r = at - px;
      if (px + r >= at) continue;
      edge++;
      expect([...cells.found.slice(0, cells.atomsNear(px, 0, r, 0))]).toContain(1);
      expect(cells.bondsNear(px, 0, r)).toBe(1);
    }
    expect(edge).toBeGreaterThan(100);
  });

  it("looks at a few of a long drawing's atoms and bonds, not at all of them", () => {
    const n = 400;
    const x = Array.from({ length: n }, (_, i) => i * 0.866);
    const y = Array.from({ length: n }, (_, i) => (i % 2) / 2);
    const cells = cellsOf(x, y, x.slice(1).map((_, i) => [i, i + 1] as const), 1);
    for (let a = 0; a < n; a++) {
      expect(cells.atomsNear(x[a], y[a], 1.1, 0.68)).toBeLessThan(9);
      expect(cells.bondsNear(x[a], y[a], 0.35)).toBeLessThan(9);
    }
  });

  it("finds all of them where a place is not a number, or no length is given", () => {
    const [x, y] = [[0, 50, NaN], [0, 0, 0]];
    const edges = [[0, 1], [1, 2]] as const;
    expect(cellsOf(x, y, edges, 1).atomsNear(0, 0, 0.1, 0.1)).toBe(3);
    expect(cellsOf(x, y, edges, 1).bondsNear(90, 0, 0.1)).toBe(2);
    expect(cellsOf([0, 50, 99], y, edges, 0).atomsNear(0, 0, 0.1, 0.1)).toBe(3);
    const sound = cellsOf([0, 50, 99], y, edges, 1);
    expect(sound.atomsNear(NaN, 0, 0.1, 0.1)).toBe(3);
    expect(sound.bondsNear(0, Infinity, 0.1)).toBe(2);
    expect(sound.atomsNear(0, 0, 0.1, 0.1)).toBe(1);
  });
});
