/**
 * How far places are from what is asked of them, as one number with its gradient: 0 where every distance is within its bounds, every
 * volume held within its own, and nothing is left in the fourth dimension (G. M. Crippen, T. F. Havel, Distance Geometry and Molecular Conformation,
 * Research Studies Press, 1988; T. F. Havel, I. D. Kuntz, G. M. Crippen, Bull. Math. Biol. 1983, 45, 665-720).
 *
 * **The terms, worked out here**, each near what is asked the square of a length in angstroms, so that they weigh alike:
 * - a distance d over its upper bound u: (d^2 - u^2)^2 / 4u^2, which is (d - u)^2 (1 + (d - u) / 2u)^2; its gradient at x_i is
 *   ((d^2 - u^2) / u^2) (x_i - x_j). Under its lower bound l: (l^2 - d^2)^2 / 4l^2, the gradient ((d^2 - l^2) / l^2) (x_i - x_j). No root is
 *   taken, and two atoms in one place are no exception.
 * - a volume v = a . (b x c), a, b, c the vectors from one atom to three others in the first three dimensions, outside [least, most]: ((v - bound) / per)^2, `per` the area that makes a length
 *   of it. dv/da = b x c, dv/db = c x a, dv/dc = a x b, and at the atom they are seen from minus their sum. A centre's configuration is a
 *   volume of one sign; a flat atom, and a flat bond's four, one of 0.
 * - the fourth coordinate w: `fourth` w^2.
 */
import type { Bounds } from "./smooth";
import type { Objective } from "./minimise";

/** The volume `three` span seen from `from`, held from `least` to `most`; `per`, the area (A^2) that turns what it is out by into a length. */
export type Volume = { from: number; three: readonly [number, number, number]; least: number; most: number; per: number };

/** What places are held to, laid out for the inner loops: made once for a structure, read by every try. */
export type Terms = { n: number; pairs: number; low2: Float64Array; high2: Float64Array; at: Int32Array; held: Float64Array };

export function termsOf({ n, lower, upper }: Bounds, volumes: readonly Volume[]): Terms {
  const pairs = (n * (n - 1)) / 2;
  const [low2, high2] = [new Float64Array(pairs), new Float64Array(pairs)];
  let k = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++, k++) {
      low2[k] = lower[i * n + j] * lower[i * n + j];
      high2[k] = upper[i * n + j] * upper[i * n + j];
    }
  const at = Int32Array.from(volumes.flatMap((v) => [v.from, ...v.three]));
  const held = Float64Array.from(volumes.flatMap((v) => [v.least, v.most, 1 / v.per]));
  return { n, pairs, low2, high2, at, held };
}

/** The error of places in `dimensions` (three, or four with the fourth weighed `fourth`), its gradient beside it. */
export function errorOf({ n, low2, high2, at, held }: Terms, dimensions: 3 | 4, fourth = 0): Objective {
  const D = dimensions;
  return (x, g) => {
    g.fill(0);
    let error = 0;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const I = D * i;
      const xi = x[I];
      const yi = x[I + 1];
      const zi = x[I + 2];
      const wi = D === 4 ? x[I + 3] : 0;
      let gx = 0;
      let gy = 0;
      let gz = 0;
      let gw = 0;
      for (let j = i + 1; j < n; j++, k++) {
        const J = D * j;
        const dx = xi - x[J];
        const dy = yi - x[J + 1];
        const dz = zi - x[J + 2];
        const dw = D === 4 ? wi - x[J + 3] : 0;
        const d2 = dx * dx + dy * dy + dz * dz + dw * dw;
        const bound = d2 > high2[k] ? high2[k] : d2 < low2[k] ? low2[k] : 0;
        if (bound === 0) continue;
        const f = (d2 - bound) / bound;
        error += 0.25 * f * (d2 - bound);
        gx += f * dx;
        gy += f * dy;
        gz += f * dz;
        g[J] -= f * dx;
        g[J + 1] -= f * dy;
        g[J + 2] -= f * dz;
        if (D === 4) {
          gw += f * dw;
          g[J + 3] -= f * dw;
        }
      }
      g[I] += gx;
      g[I + 1] += gy;
      g[I + 2] += gz;
      if (D === 4) {
        g[I + 3] += gw + 2 * fourth * wi;
        error += fourth * wi * wi;
      }
    }
    for (let t = 0, h = 0; t < at.length; t += 4, h += 3) {
      const [O, A, B, C] = [D * at[t], D * at[t + 1], D * at[t + 2], D * at[t + 3]];
      const [a0, a1, a2] = [x[A] - x[O], x[A + 1] - x[O + 1], x[A + 2] - x[O + 2]];
      const [b0, b1, b2] = [x[B] - x[O], x[B + 1] - x[O + 1], x[B + 2] - x[O + 2]];
      const [c0, c1, c2] = [x[C] - x[O], x[C + 1] - x[O + 1], x[C + 2] - x[O + 2]];
      const [p0, p1, p2] = [b1 * c2 - b2 * c1, b2 * c0 - b0 * c2, b0 * c1 - b1 * c0];
      const v = a0 * p0 + a1 * p1 + a2 * p2;
      const out = (v < held[h] ? v - held[h] : v > held[h + 1] ? v - held[h + 1] : 0) * held[h + 2];
      if (out === 0) continue;
      error += out * out;
      const f = 2 * out * held[h + 2];
      const [q0, q1, q2] = [c1 * a2 - c2 * a1, c2 * a0 - c0 * a2, c0 * a1 - c1 * a0];
      const [r0, r1, r2] = [a1 * b2 - a2 * b1, a2 * b0 - a0 * b2, a0 * b1 - a1 * b0];
      g[A] += f * p0;
      g[A + 1] += f * p1;
      g[A + 2] += f * p2;
      g[B] += f * q0;
      g[B + 1] += f * q1;
      g[B + 2] += f * q2;
      g[C] += f * r0;
      g[C + 1] += f * r1;
      g[C + 2] += f * r2;
      g[O] -= f * (p0 + q0 + r0);
      g[O + 1] -= f * (p1 + q1 + r1);
      g[O + 2] -= f * (p2 + q2 + r2);
    }
    return error;
  };
}

/** How far the distance the most out of its bounds is out of them, in angstroms, of places in three dimensions. */
export function farthestOut({ n, low2, high2 }: Terms, x: Float64Array): number {
  let most = 0;
  let k = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++, k++) {
      const [dx, dy, dz] = [x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > high2[k]) most = Math.max(most, Math.sqrt(d2) - Math.sqrt(high2[k]));
      else if (d2 < low2[k]) most = Math.max(most, Math.sqrt(low2[k]) - Math.sqrt(d2));
    }
  return most;
}
