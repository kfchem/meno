/**
 * The bounds on the distances of a set of points, and their smoothing by the triangle inequality (G. M. Crippen, T. F. Havel, Distance
 * Geometry and Molecular Conformation, Research Studies Press, 1988; as shortest paths: A. W. M. Dress, T. F. Havel, Discrete Appl.
 * Math. 1988, 19, 129-144).
 *
 * **What it finds, and why one pass is enough** (worked out here). Any three points keep d(i,j) <= d(i,k) + d(k,j), so an upper bound
 * u(i,j) can be no more than u(i,k) + u(k,j), and a lower one l(i,j) no less than l(i,k) - u(k,j). Take two copies of the points, L and R; an arc
 * i-j of length u(i,j) within each copy, and an arc from i of L to j of R of length -l(i,j). A path from i of L to j of R crosses once, and its length is
 * u + ... + u - l + u + ... + u: less than -l(i,j) where the triangles on the way ask a larger lower bound. So the least upper bounds are
 * the shortest paths within a copy, and the greatest lower bounds, with their sign turned, those across: one run of the shortest-path
 * scheme of Floyd (R. W. Floyd, Commun. ACM 1962, 5, 345) over k, each k standing for its two copies, settles both. No distances
 * fit the bounds where a lower one comes out over its upper (a loop of negative length).
 */

/** Bounds on every distance between `n` points: `lower` and `upper`, row by row, each pair held in both its places; an upper bound not known is Infinity. */
export type Bounds = { n: number; lower: Float64Array; upper: Float64Array };

/** Bounds that say nothing: 0 to Infinity between any two points. */
export function openBounds(n: number): Bounds {
  const upper = new Float64Array(n * n).fill(Infinity);
  for (let i = 0; i < n; i++) upper[i * n + i] = 0;
  return { n, lower: new Float64Array(n * n), upper };
}

/** Sets the bounds of the pair `i`, `j`, in both its places. */
export function setBounds(b: Bounds, i: number, j: number, lower: number, upper: number): void {
  b.lower[i * b.n + j] = b.lower[j * b.n + i] = lower;
  b.upper[i * b.n + j] = b.upper[j * b.n + i] = upper;
}

/** How far a lower bound may come out over its upper by rounding alone, in angstroms. */
const ROUNDING = 1e-9;

/** Smooths `b` in place (see the header); whether any distances fit it: false where a lower bound passes its upper. */
export function smooth({ n, lower, upper }: Bounds): boolean {
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      if (i === k) continue;
      const [uik, lik] = [upper[i * n + k], lower[i * n + k]];
      for (let j = 0; j < i; j++) {
        if (j === k) continue;
        const [ij, ukj, lkj] = [i * n + j, upper[k * n + j], lower[k * n + j]];
        const u = uik + ukj;
        if (u < upper[ij]) upper[ij] = upper[j * n + i] = u;
        const l = Math.max(lik - ukj, lkj - uik);
        if (l > lower[ij]) lower[ij] = lower[j * n + i] = l;
        if (lower[ij] > upper[ij] + ROUNDING) return false;
      }
    }
  }
  return true;
}
