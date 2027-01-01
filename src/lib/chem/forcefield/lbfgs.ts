/**
 * A minimiser for any energy that gives its gradient: the limited-memory BFGS method (J. Nocedal, Math. Comput. 1980, 35, 773-782;
 * D. C. Liu, J. Nocedal, Math. Program. 1989, 45, 503-528), its steps found by ./lineSearch. It knows of no atoms: numbers in, numbers out.
 * Its sums run in one order and only + - * / and the square root are used, so the same start gives the same end in every engine, as far as
 * the energy does. It goes downhill to where the gradient is as good as none. That such a place is a minimum and no saddle is not checked.
 */
import { lineSearch, type Point } from "./lineSearch";

/** An energy at `x`, its gradient written into `g`. A force field's `energy` is one as it is. */
export type Energy = (x: Float64Array, g: Float64Array) => number;

export type Limits = {
  /** It has arrived where no part of the gradient is larger than this (kcal/mol/A for a molecule). */
  gradient?: number;
  /** The most steps. */
  steps?: number;
  /** The farthest one step moves a coordinate, in the coordinates' own units. */
  farthest?: number;
  /** Asked between steps: true ends it there. */
  stop?: () => boolean;
};

/**
 * Why it ended: `arrived` at the gradient asked; out of `steps`; `stopped` when asked; `stuck`, no lower place found though the gradient is
 * larger than asked - as near as the energy's own rounding lets it, or an energy whose gradient is not its own; `no energy`, the start has
 * none: infinite or not a number.
 */
export type Why = "arrived" | "steps" | "stopped" | "stuck" | "no energy";

export type Lowest = {
  /** Where it ended: never of a higher energy than the start. */
  x: Float64Array;
  energy: number;
  /** The largest part of the gradient there. */
  gradient: number;
  why: Why;
  steps: number;
  /** How many times the energy was asked. */
  calls: number;
};

/** What is asked where nothing else is: docs/ARCHITECTURE.md says what the limit was found from. */
export const GRADIENT = 1e-4;
export const STEPS = 5000;
export const FARTHEST = 0.3;
/** How many of the last steps it goes by. */
const REMEMBERED = 10;
/** The farthest the first step moves a coordinate, before anything is known of how the energy curves. */
const FIRST = 0.02;

function dot(a: Float64Array, b: Float64Array, i = 0, j = 0, n = a.length): number {
  let sum = 0;
  for (let k = 0; k < n; k++) sum += a[i + k] * b[j + k];
  return sum;
}

/** The size of the largest part; not a number where one part is none. */
function largest(v: Float64Array): number {
  let most = 0;
  for (let i = 0; i < v.length; i++) {
    const size = Math.abs(v[i]);
    if (!(size <= most)) most = size;
    if (size !== size) return NaN;
  }
  return most;
}

/** The lowest place `energy` leads down to from `start`, which is left as it was. */
export function lowest(energy: Energy, start: Float64Array, { gradient = GRADIENT, steps = STEPS, farthest = FARTHEST, stop }: Limits = {}): Lowest {
  const n = start.length;
  const [x, g, next, h, d] = [start.slice(), new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  // (the last steps, their gradients' changes and one over the two's product, the oldest written over)
  const [moved, changed] = [new Float64Array(REMEMBERED * n), new Float64Array(REMEMBERED * n)];
  const [per, share] = [new Float64Array(REMEMBERED), new Float64Array(REMEMBERED)];
  let kept = 0;
  let newest = -1;
  let scale = 0;
  const first = energy(x, g);
  let value = first;
  let most = largest(g);
  let calls = 1;
  let step = 0;
  const ended = (why: Why): Lowest => {
    // (values alike but for rounding may have risen by it)
    if (!(value > first)) return { x, energy: value, gradient: most, why, steps: step, calls };
    x.set(start);
    energy(x, g);
    return { x, energy: first, gradient: largest(g), why, steps: step, calls: calls + 1 };
  };
  if (!Number.isFinite(value) || !Number.isFinite(most)) return { x, energy: value, gradient: most, why: "no energy", steps: 0, calls };

  const along = (t: number): Point => {
    for (let i = 0; i < n; i++) next[i] = x[i] + t * d[i];
    calls++;
    const at = energy(next, h);
    return { t, value: at, slope: dot(h, d) };
  };

  for (; ; step++) {
    if (most <= gradient) return ended("arrived");
    if (step >= steps) return ended("steps");
    if (stop?.()) return ended("stopped");
    // the way down: the gradient taken through the last steps and back (Nocedal's two loops)
    for (let i = 0; i < n; i++) d[i] = -g[i];
    for (let k = 0; k < kept; k++) {
      const at = (newest - k + REMEMBERED) % REMEMBERED;
      const a = (share[at] = per[at] * dot(moved, d, at * n, 0, n));
      for (let i = 0; i < n; i++) d[i] -= a * changed[at * n + i];
    }
    const by = kept ? scale : FIRST / most;
    for (let i = 0; i < n; i++) d[i] *= by;
    for (let k = kept - 1; k >= 0; k--) {
      const at = (newest - k + REMEMBERED) % REMEMBERED;
      const a = share[at] - per[at] * dot(changed, d, at * n, 0, n);
      for (let i = 0; i < n; i++) d[i] += a * moved[at * n + i];
    }
    const slope = dot(g, d);
    const found = slope < 0 && Number.isFinite(slope) ? lineSearch(along, { t: 0, value, slope }, 1, Math.max(1e-300, farthest / largest(d))) : null;
    if (!found) {
      // (what it remembers led nowhere: once more by the gradient alone, and if that leads nowhere either, no farther)
      if (!kept) return ended("stuck");
      kept = 0;
      continue;
    }
    const at = (newest + 1) % REMEMBERED;
    for (let i = 0; i < n; i++) {
      moved[at * n + i] = next[i] - x[i];
      changed[at * n + i] = h[i] - g[i];
    }
    const both = dot(moved, changed, at * n, at * n, n);
    const own = dot(changed, changed, at * n, at * n, n);
    // (only a step over which the slope rose says how the energy curves)
    if (both > 1e-16 * own && own > 0) {
      newest = at;
      kept = Math.min(REMEMBERED, kept + 1);
      per[at] = 1 / both;
      scale = both / own;
    }
    x.set(next);
    g.set(h);
    value = found.value;
    most = largest(g);
  }
}
