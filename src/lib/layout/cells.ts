/**
 * A drawing's atoms and bonds by the square cells of the page they lie in, so that what is near a place is found by looking there
 * and not at the whole drawing: a peptide's thirty residues are measured thousands of times while it is laid out, and nearly every
 * pair in it is far apart. What is found is what may be near, never less: each reader makes its own test of it, as it would of all.
 * In the order of the atoms (or bonds), least first, as a loop over all of them goes, so that sums and ties come out alike.
 */

/** What lies near a place: `found` holds the first `count` of what was found, until the next search. */
export type Cells = {
  found: Int32Array;
  /** The atoms within `across` of a place to either side and `up` of it above or below, and some further. How many. */
  atomsNear(px: number, py: number, across: number, up: number): number;
  /** The bonds whose box comes within `r` of a place, and some further. How many. */
  bondsNear(px: number, py: number, r: number): number;
};

/** How much further than asked a search looks, in bond lengths: far above what a last bit can put on the other side of a test. */
const SPARE = 1e-6;

/** The cells of a drawing at `x`, `y`, a bond `L` long; every search finds all where a place is not a number, or none is apart. */
export function cellsOf(x: readonly number[], y: readonly number[], edges: readonly (readonly [number, number])[], L: number): Cells {
  const n = x.length;
  const E = edges.length;
  const found = new Int32Array(Math.max(n, E));
  const all = (count: number) => {
    for (let i = 0; i < count; i++) found[i] = i;
    return count;
  };
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  let finite = n > 0 && L > 0 && L < Infinity;
  for (let a = 0; a < n; a++) {
    const [u, v] = [x[a], y[a]];
    if (!(Math.abs(u) < Infinity && Math.abs(v) < Infinity)) finite = false;
    if (u < x0) x0 = u;
    if (u > x1) x1 = u;
    if (v < y0) y0 = v;
    if (v > y1) y1 = v;
  }
  if (!finite) return { found, atomsNear: () => all(n), bondsNear: () => all(E) };
  // (a cell a bond wide, wider where the drawing would have far more cells than atoms)
  let cell = L;
  while (((x1 - x0) / cell + 1) * ((y1 - y0) / cell + 1) > 4 * n + 64) cell *= 1.5;
  const across = Math.floor((x1 - x0) / cell) + 1;
  const up = Math.floor((y1 - y0) / cell) + 1;
  const column = (u: number) => Math.max(0, Math.min(across - 1, Math.floor((u - x0) / cell)));
  const row = (v: number) => Math.max(0, Math.min(up - 1, Math.floor((v - y0) / cell)));
  // (each cell's atoms, a list through `after`)
  const first = new Int32Array(across * up).fill(-1);
  const after = new Int32Array(n);
  for (let a = n - 1; a >= 0; a--) {
    const c = row(y[a]) * across + column(x[a]);
    after[a] = first[c];
    first[c] = a;
  }
  const spare = SPARE * L;
  // (least first: few are found, nearly in order already)
  const inOrder = (count: number) => {
    for (let i = 1; i < count; i++) {
      const v = found[i];
      let j = i - 1;
      for (; j >= 0 && found[j] > v; j--) found[j + 1] = found[j];
      found[j + 1] = v;
    }
    return count;
  };
  const atomsNear = (px: number, py: number, wide: number, high: number) => {
    if (!(Math.abs(px) < Infinity && Math.abs(py) < Infinity)) return all(n);
    const [c0, c1, r0, r1] = [column(px - wide - spare), column(px + wide + spare), row(py - high - spare), row(py + high + spare)];
    let count = 0;
    for (let v = r0; v <= r1; v++) {
      for (let u = c0; u <= c1; u++) for (let a = first[v * across + u]; a >= 0; a = after[a]) found[count++] = a;
    }
    return inOrder(count);
  };
  // (each cell's bonds - a bond in every cell its box reaches - built the first time they are asked for)
  let firstBond: Int32Array | null = null;
  let afterBond: number[] = [];
  let bondAt: number[] = [];
  let seen: Int32Array | null = null;
  let search = 0;
  const bondsNear = (px: number, py: number, given: number) => {
    const r = given + spare;
    if (!(Math.abs(px) < Infinity && Math.abs(py) < Infinity)) return all(E);
    if (!firstBond || !seen) {
      firstBond = new Int32Array(across * up).fill(-1);
      seen = new Int32Array(E);
      [afterBond, bondAt] = [[], []];
      for (let e = 0; e < E; e++) {
        const [a, b] = edges[e];
        const [c0, c1] = [column(Math.min(x[a], x[b])), column(Math.max(x[a], x[b]))];
        const [r0, r1] = [row(Math.min(y[a], y[b])), row(Math.max(y[a], y[b]))];
        for (let v = r0; v <= r1; v++) {
          for (let u = c0; u <= c1; u++) {
            const c = v * across + u;
            afterBond.push(firstBond[c]);
            bondAt.push(e);
            firstBond[c] = bondAt.length - 1;
          }
        }
      }
    }
    search++;
    const [c0, c1, r0, r1] = [column(px - r), column(px + r), row(py - r), row(py + r)];
    let count = 0;
    for (let v = r0; v <= r1; v++) {
      for (let u = c0; u <= c1; u++) {
        for (let k = firstBond[v * across + u]; k >= 0; k = afterBond[k]) {
          const e = bondAt[k];
          if (seen[e] === search) continue;
          seen[e] = search;
          found[count++] = e;
        }
      }
    }
    return inOrder(count);
  };
  return { found, atomsNear, bondsNear };
}
