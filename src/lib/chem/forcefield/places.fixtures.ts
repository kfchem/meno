/** For the tests of the force fields: molecules with places from lengths, angles and turns, or from a SMILES without any; and a small minimiser. */
import { smilesInput } from "../../layout/smilesInput";
import { hydrogenCounts } from "../perception/hydrogens";
import type { FieldMolecule, ForceField, Refused } from "./field";

const DEGREES = Math.PI / 180;

/** The structure a SMILES gives, its hydrogens atoms after its own. */
export function moleculeOf(smiles: string): FieldMolecule {
  const { atoms, bonds } = smilesInput(smiles) as unknown as { atoms: { el: string; charge?: number; hs?: number }[]; bonds: { a: number; b: number; order: number }[] };
  const counted = hydrogenCounts(atoms, bonds);
  const hydrogens = atoms.flatMap((a, i) => Array.from({ length: a.hs ?? counted[i] }, () => i));
  return {
    atoms: [...atoms.map(({ el, charge }) => ({ el, ...(charge ? { charge } : {}) })), ...hydrogens.map(() => ({ el: "H" }))],
    bonds: [...bonds.map(({ a, b, order }) => ({ a, b, order })), ...hydrogens.map((i, k) => ({ a: i, b: atoms.length + k, order: 1 }))],
  };
}

/** An atom after those before it: its element, the one it is bonded to and how far (its order last, where not 1), the angle at it with a second, the turn with a third. */
export type Step = readonly [el: string, bonded?: number, length?: number, second?: number, angle?: number, third?: number, turn?: number, order?: number];

/** A molecule, and places, by its atoms' lengths, angles and turns. */
export function built(steps: readonly Step[]): { molecule: FieldMolecule; x: Float64Array } {
  const x = new Float64Array(3 * steps.length);
  const at = (i: number) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
  const less = (p: number[], q: number[]) => p.map((v, k) => v - q[k]);
  const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const unit = (p: number[]) => p.map((v) => v / Math.hypot(...p));
  steps.forEach(([, a, length = 0, b, angle = 0, c, turn = 0], i) => {
    if (a === undefined) return;
    const [t, u] = [angle * DEGREES, turn * DEGREES];
    if (b === undefined) return x.set([length, 0, 0], 3 * i);
    const along = unit(less(at(a), at(b)));
    const plane = c === undefined ? [0, 0, 1] : unit(cross(less(at(b), at(c)), along));
    const up = cross(plane, along);
    x.set(at(a).map((v, k) => v + length * (-Math.cos(t) * along[k] + Math.sin(t) * (Math.cos(u) * up[k] + Math.sin(u) * plane[k]))), 3 * i);
  });
  return {
    molecule: { atoms: steps.map(([el]) => ({ el })), bonds: steps.flatMap(([, a, , , , , , order = 1], b) => (a === undefined ? [] : [{ a, b, order }])) },
    x,
  };
}

/** Numbers from 0 to 1, the same for one seed (a linear congruence). */
export const stream = (seed: number) => () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

/** Places for `n` atoms, no two nearer than 1.1 A. */
export function scattered(n: number, seed: number): Float64Array {
  const next = stream(seed);
  const side = 2.2 * Math.cbrt(n) + 1;
  const x = new Float64Array(3 * n);
  for (let i = 0; i < n; i++)
    do for (let k = 0; k < 3; k++) x[3 * i + k] = side * next();
    while (Array.from({ length: i }, (_, j) => between(x, i, j)).some((d) => d < 1.1));
  return x;
}

export const made = (f: ForceField | Refused): ForceField => {
  if ("refused" in f) throw new Error(f.refused.join(" "));
  return f;
};

/** `x` brought to where the energy is lowest near it, by steps along the gradient turned by the last ones (limited-memory BFGS); the energy there. */
export function settled({ energy }: ForceField, x: Float64Array, steps = 2000): number {
  const dot = (a: Float64Array, b: Float64Array) => a.reduce((s, v, i) => s + v * b[i], 0);
  const g = new Float64Array(x.length);
  let e = energy(x, g);
  let kept: { s: Float64Array; y: Float64Array }[] = [];
  for (let step = 0; step < steps && Math.sqrt(dot(g, g)) > 1e-5; step++) {
    const d = g.map((v) => -v);
    const shares: number[] = [];
    for (const { s, y } of [...kept].reverse()) {
      const a = dot(s, d) / dot(s, y);
      shares.unshift(a);
      y.forEach((v, i) => (d[i] -= a * v));
    }
    const last = kept[kept.length - 1];
    const scale = last ? dot(last.s, last.y) / dot(last.y, last.y) : 0.05 / Math.sqrt(dot(g, g));
    d.forEach((v, i) => (d[i] = v * scale));
    kept.forEach(({ s, y }, k) => {
      const b = shares[k] - dot(y, d) / dot(s, y);
      s.forEach((v, i) => (d[i] += b * v));
    });
    const next = new Float64Array(x.length);
    const h = new Float64Array(x.length);
    let t = 1;
    let to = Infinity;
    for (; t > 1e-12; t /= 2) {
      x.forEach((v, i) => (next[i] = v + t * d[i]));
      to = energy(next, h);
      if (to <= e + 1e-4 * t * dot(g, d)) break;
    }
    if (!(to < e)) {
      if (!kept.length) break;
      kept = [];
      continue;
    }
    const pair = { s: next.map((v, i) => v - x[i]), y: h.map((v, i) => v - g[i]) };
    if (dot(pair.s, pair.y) > 1e-12) kept = [...kept, pair].slice(-8);
    x.set(next);
    g.set(h);
    e = to;
  }
  return e;
}

export const between = (x: Float64Array, i: number, j: number): number => Math.hypot(x[3 * i] - x[3 * j], x[3 * i + 1] - x[3 * j + 1], x[3 * i + 2] - x[3 * j + 2]);
/** The angle at `j`, in degrees. */
export function angleAt(x: Float64Array, i: number, j: number, k: number): number {
  const [p, q, r] = [between(x, i, j), between(x, j, k), between(x, i, k)];
  return Math.acos(Math.max(-1, Math.min(1, (p * p + q * q - r * r) / (2 * p * q)))) / DEGREES;
}
