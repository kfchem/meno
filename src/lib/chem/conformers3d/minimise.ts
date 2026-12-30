/**
 * A minimiser as small as an embedding needs: the limited-memory BFGS method (J. Nocedal, Math. Comput. 1980, 35, 773-782; D. C. Liu,
 * J. Nocedal, Math. Program. 1989, 45, 503-528), its step halved until the value falls enough (L. Armijo, Pacific J. Math. 1966, 16,
 * 1-3). It brings an embedding inside its bounds; it is not the one that settles a conformer to a minimum of a force field.
 */

/** A value at `x`, its gradient written into `g`. */
export type Objective = (x: Float64Array, g: Float64Array) => number;

/** When it stops: after so many steps; where the gradient's largest part, or the value itself, is under a bound. */
export type Limits = { steps: number; gradient: number; value: number };

/** How it ended: the value, the steps taken, and why - under a bound (`settled`), out of steps (`steps`), or no step brings the value down (`stuck`). */
export type Ended = { value: number; steps: number; why: "settled" | "steps" | "stuck" };

/** How many of the last steps it goes by. */
const REMEMBERED = 8;
/** The share of the fall the slope promises that a step must bring (Armijo's). */
const ENOUGH = 1e-4;
/** The farthest the first step moves a coordinate, in the coordinates' own units. */
const FIRST = 0.1;

const dot = (a: Float64Array, b: Float64Array): number => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

const largest = (v: Float64Array): number => {
  let most = 0;
  for (let i = 0; i < v.length; i++) most = Math.max(most, Math.abs(v[i]));
  return most;
};

/** Moves `x` to a lower value of `f`, in place. */
export function minimise(f: Objective, x: Float64Array, limits: Limits): Ended {
  const n = x.length;
  const [g, h, d, next] = [0, 1, 2, 3].map(() => new Float64Array(n));
  const kept: { s: Float64Array; y: Float64Array; rho: number }[] = [];
  let value = f(x, g);
  for (let step = 0; step < limits.steps; step++) {
    if (largest(g) <= limits.gradient || value <= limits.value) return { value, steps: step, why: "settled" };
    // (the direction: the gradient turned round through the last steps and back - the two loops)
    for (let i = 0; i < n; i++) d[i] = -g[i];
    const alphas: number[] = [];
    for (let k = kept.length - 1; k >= 0; k--) {
      const { s, y, rho } = kept[k];
      const a = (alphas[k] = rho * dot(s, d));
      for (let i = 0; i < n; i++) d[i] -= a * y[i];
    }
    const last = kept[kept.length - 1];
    const scale = last ? 1 / (last.rho * dot(last.y, last.y)) : Math.min(1, FIRST / largest(g));
    for (let i = 0; i < n; i++) d[i] *= scale;
    for (let k = 0; k < kept.length; k++) {
      const { s, y, rho } = kept[k];
      const b = alphas[k] - rho * dot(y, d);
      for (let i = 0; i < n; i++) d[i] += b * s[i];
    }
    const slope = dot(g, d);
    if (!(slope < 0)) {
      if (!kept.length) return { value, steps: step, why: "stuck" };
      kept.length = 0;
      continue;
    }
    let t = 1;
    let at = Infinity;
    for (; t > 1e-10; t /= 2) {
      for (let i = 0; i < n; i++) next[i] = x[i] + t * d[i];
      at = f(next, h);
      if (at <= value + ENOUGH * t * slope) break;
    }
    if (!(at <= value + ENOUGH * t * slope)) {
      if (!kept.length) return { value, steps: step, why: "stuck" };
      kept.length = 0;
      f(x, g);
      continue;
    }
    // (the oldest step's arrays are used again for this one)
    const { s, y } = kept.length === REMEMBERED ? kept.shift()! : { s: new Float64Array(n), y: new Float64Array(n) };
    for (let i = 0; i < n; i++) {
      s[i] = next[i] - x[i];
      y[i] = h[i] - g[i];
    }
    const sy = dot(s, y);
    // (only a step over which the slope rose says how the value curves)
    if (sy > 1e-12) kept.push({ s, y, rho: 1 / sy });
    x.set(next);
    g.set(h);
    value = at;
  }
  return { value, steps: limits.steps, why: "steps" };
}
