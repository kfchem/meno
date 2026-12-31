/** Energies whose lowest places are known without a table: atoms that draw each other by the Lennard-Jones law, and springs. */
import type { Energy } from "./lbfgs";

/** E = 4 (r^-12 - r^-6) over every pair: the depth 1, the best distance 2^(1/6). */
export const lennardJones: Energy = (x, g) => {
  g.fill(0);
  let sum = 0;
  for (let i = 0; i < x.length; i += 3) {
    for (let j = 0; j < i; j += 3) {
      const [dx, dy, dz] = [x[i] - x[j], x[i + 1] - x[j + 1], x[i + 2] - x[j + 2]];
      const near = 1 / (dx * dx + dy * dy + dz * dz);
      const six = near * near * near;
      sum += 4 * six * (six - 1);
      const f = -24 * six * (2 * six - 1) * near;
      for (const [k, d] of [dx, dy, dz].entries()) {
        g[i + k] += f * d;
        g[j + k] -= f * d;
      }
    }
  }
  return sum;
};

export type Spring = readonly [a: number, b: number, length: number, k: number];
/** E = k (r - length)^2 / 2 over the springs. */
export const springs = (all: readonly Spring[]): Energy => (x, g) => {
  g.fill(0);
  let sum = 0;
  for (const [a, b, length, k] of all) {
    const d = [0, 1, 2].map((c) => x[3 * a + c] - x[3 * b + c]);
    const r = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    sum += (k * (r - length) * (r - length)) / 2;
    d.forEach((v, c) => {
      g[3 * a + c] += (k * (r - length) * v) / r;
      g[3 * b + c] -= (k * (r - length) * v) / r;
    });
  }
  return sum;
};

/** The distance between two atoms at `x`. */
export const apart = (x: ArrayLike<number>, a: number, b: number): number => Math.sqrt([0, 1, 2].reduce((s, c) => s + (x[3 * a + c] - x[3 * b + c]) * (x[3 * a + c] - x[3 * b + c]), 0));

/** Numbers from 0 to 1 that are the same every time (the least standard generator, Park and Miller 1988). */
export function numbers(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** The largest difference between `energy`'s gradient at `x` and the one its values show, by central differences. */
export function gradientOff(energy: Energy, x: Float64Array, step = 1e-5): number {
  const [g, none] = [new Float64Array(x.length), new Float64Array(x.length)];
  energy(x, g);
  let most = 0;
  for (let i = 0; i < x.length; i++) {
    const at = (by: number) => energy(x.map((v, k) => (k === i ? v + by : v)), none);
    most = Math.max(most, Math.abs((at(step) - at(-step)) / (2 * step) - g[i]));
  }
  return most;
}
