/**
 * Places from distances (G. M. Crippen, T. F. Havel, Acta Crystallogr. Sect. A 1978, 34, 282-284; Distance Geometry and Molecular
 * Conformation, Research Studies Press, 1988): the metric matrix the distances give, its largest eigenvalues, and the places they
 * stand for - in four dimensions where asked, for a centre there can pass through itself to its other sense.
 *
 * **The metric matrix, worked out here.** With the middle of the points as the origin, sum(x_i) = 0, d_ij^2 = |x_i|^2 + |x_j|^2 - 2 x_i.x_j.
 * Its mean over j is |x_i|^2 + m, m the mean of all |x_j|^2; its mean over i and j is 2m. So |x_i|^2 = mean_j(d_ij^2) - half the mean of
 * all, and G_ij = x_i.x_j = (|x_i|^2 + |x_j|^2 - d_ij^2) / 2. G = X X^T has as many eigenvalues that are not 0 as the points have dimensions, and
 * the places are its eigenvectors, each times the root of its eigenvalue. Distances drawn at random fit no points: the largest
 * eigenvalues are then the places that come nearest G.
 */
import type { Bounds } from "./smooth";
import type { Random } from "./random";
import * as ownMath from "../../ownMath";

/** A distance for each pair, squared, drawn evenly between its bounds: row by row, each pair in both its places. */
export function drawDistances({ n, lower, upper }: Bounds, random: Random): Float64Array {
  const squared = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < i; j++) {
      const [l, u] = [lower[i * n + j], upper[i * n + j]];
      squared[i * n + j] = squared[j * n + i] = ownMath.sq(l + (u - l) * random());
    }
  return squared;
}

/** The metric matrix of `n` points from their squared distances, the points' middle the origin (see the header). */
export function metricMatrix(squared: Float64Array, n: number): Float64Array {
  const from = new Float64Array(n);
  let all = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) from[i] += squared[i * n + j] / n;
    all += from[i] / n;
  }
  const g = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g[i * n + j] = (from[i] + from[j] - all - squared[i * n + j]) / 2;
  return g;
}

/** How many steps of Lanczos's method `largest` takes at most: past it the largest eigenvalues of a metric matrix no longer move. */
const LANCZOS_MOST = 40;

/**
 * The `k` largest eigenvalues of the symmetric matrix `m` (`n` by `n`), falling, each with its eigenvector, one long: Lanczos's method
 * (C. Lanczos, J. Res. Natl. Bur. Stand. 1950, 45, 255-282), each new vector set square to all before it, and the small three-diagonal
 * matrix it leaves solved by `tridiagonal`. Where the vectors run out - a matrix of few eigenvalues, or of equal ones - it goes on from
 * a new one, so that equal eigenvalues are all found.
 */
export function largest(m: Float64Array, n: number, k: number, random: Random): { values: number[]; vectors: Float64Array[] } {
  const steps = Math.min(n, LANCZOS_MOST);
  const basis: Float64Array[] = [];
  const [diagonal, beside] = [new Float64Array(steps), new Float64Array(steps)];
  const size = Math.sqrt(m.reduce((s, x) => s + x * x, 0)) || 1;
  const squareToAll = (w: Float64Array) => {
    // (twice: once leaves what rounding left)
    for (let pass = 0; pass < 2; pass++)
      for (const b of basis) {
        let s = 0;
        for (let i = 0; i < n; i++) s += w[i] * b[i];
        for (let i = 0; i < n; i++) w[i] -= s * b[i];
      }
    return Math.sqrt(w.reduce((s, x) => s + x * x, 0));
  };
  let w = new Float64Array(n);
  let long = 0;
  for (let step = 0; step < steps; step++) {
    if (long <= 1e-10 * size) {
      if (step) beside[step - 1] = 0;
      do {
        w = w.map(() => random() - 0.5);
        long = squareToAll(w);
      } while (long < 1e-3);
    }
    const v = w.map((x) => x / long);
    basis.push(v);
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += m[i * n + j] * v[j];
      w[i] = s;
      diagonal[step] += s * v[i];
    }
    long = squareToAll(w);
    beside[step] = long;
  }
  const { values, vectors } = tridiagonal(diagonal, beside);
  const order = values.map((_, i) => i).sort((p, q) => values[q] - values[p]).slice(0, k);
  return {
    values: order.map((i) => values[i]),
    vectors: order.map((i) => {
      const x = new Float64Array(n);
      basis.forEach((b, s) => { for (let a = 0; a < n; a++) x[a] += vectors[s][i] * b[a]; });
      return x;
    }),
  };
}

/**
 * The eigenvalues of the symmetric matrix with `diagonal` on its diagonal and `beside` next to it, and its eigenvectors as the columns of
 * `vectors`: by Jacobi's turns (C. G. J. Jacobi, J. Reine Angew. Math. 1846, 30, 51-94) - each takes one element off the diagonal to 0 by
 * the turn whose tangent t solves t^2 + 2 t (a_qq - a_pp) / (2 a_pq) - 1 = 0, the smaller root; the sum of the squares off the diagonal
 * falls by 2 a_pq^2 each time, so they end.
 */
function tridiagonal(diagonal: Float64Array, beside: Float64Array): { values: number[]; vectors: Float64Array[] } {
  const n = diagonal.length;
  const a = Array.from({ length: n }, (_, i) => new Float64Array(n).map((_, j) => (i === j ? diagonal[i] : j === i + 1 ? beside[i] : i === j + 1 ? beside[j] : 0)));
  const vectors = Array.from({ length: n }, (_, i) => new Float64Array(n).map((_, j) => (i === j ? 1 : 0)));
  const least = 1e-12 * (a.reduce((s, row) => row.reduce((r, x) => Math.max(r, Math.abs(x)), s), 0) || 1);
  for (let sweep = 0; sweep < 30; sweep++) {
    let turned = false;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) <= least) continue;
        turned = true;
        const half = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = (half >= 0 ? 1 : -1) / (Math.abs(half) + Math.sqrt(half * half + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let r = 0; r < n; r++) {
          const [x, y] = [a[r][p], a[r][q]];
          a[r][p] = c * x - s * y;
          a[r][q] = s * x + c * y;
        }
        for (let r = 0; r < n; r++) {
          const [x, y, v, w] = [a[p][r], a[q][r], vectors[r][p], vectors[r][q]];
          a[p][r] = c * x - s * y;
          a[q][r] = s * x + c * y;
          vectors[r][p] = c * v - s * w;
          vectors[r][q] = s * v + c * w;
        }
      }
    if (!turned) break;
  }
  return { values: a.map((row, i) => row[i]), vectors };
}

/** How far from 0 a coordinate starts, at most, in a dimension the distances give nothing for, in angstroms: a centre held at 0 there could not leave it. */
const STRAY = 0.2;

/** Places in `dimensions` for the squared distances, one point after another: the nearest their metric matrix gives (see the header). */
export function placesFrom(squared: Float64Array, n: number, dimensions: number, random: Random): Float64Array {
  const { values, vectors } = largest(metricMatrix(squared, n), n, dimensions, random);
  const out = new Float64Array(n * dimensions);
  const none = 1e-9 * Math.max(values[0] ?? 0, 0);
  for (let d = 0; d < dimensions; d++) {
    const some = (values[d] ?? 0) > none;
    const root = some ? Math.sqrt(values[d]) : 0;
    for (let i = 0; i < n; i++) out[i * dimensions + d] = some ? vectors[d][i] * root : STRAY * (2 * random() - 1);
  }
  return out;
}
