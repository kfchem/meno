/**
 * Molecules made up for the tests of one compound's atoms listed in several
 * orders: each built from ideal lengths and angles, so that which atom is
 * which is known by construction.
 */
import type { Molecule, ParsedAtom, ParsedBond } from "./molecule";

type V = [number, number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const RAD = Math.PI / 180;

/** An atom placed from those before it: its element; the atom it is bonded to and the bond's order; an atom that one is bonded to, and the angle; a third, and the torsion. */
export type Line = [el: string, to?: number, order?: number, angleTo?: number, angle?: number, torsionTo?: number, torsion?: number];

/** The molecule `lines` build, every bond 1.4 (1.0 to a hydrogen), and `more` bonds that close rings. */
export function built(lines: readonly Line[], more: readonly ParsedBond[] = []): Molecule {
  const at: V[] = [];
  const bonds: ParsedBond[] = [];
  lines.forEach(([el, to, order = 1, angleTo, angle = 109.5, torsionTo, torsion = 0], i) => {
    const r = el === "H" ? 1.0 : 1.4;
    if (to == null) return void at.push([0, 0, 0]);
    bonds.push({ a1: to, a2: i, order });
    if (angleTo == null) return void at.push([r, 0, 0]);
    const axis = unit(add(at[to], at[angleTo], -1));
    const plane: V = torsionTo == null ? [0, 0, 1] : unit(cross(add(at[angleTo], at[torsionTo], -1), axis));
    const side = cross(plane, axis);
    const [c, s] = [Math.cos(angle * RAD), Math.sin(angle * RAD)];
    const out = add(add([0, 0, 0], axis, -r * c), add(add([0, 0, 0], side, r * s * Math.cos(torsion * RAD)), plane, r * s * Math.sin(torsion * RAD)));
    at.push(add(at[to], out));
  });
  return { atoms: lines.map(([el], i) => atom(el, at[i])), bonds: [...bonds, ...more] };
}

const atom = (el: string, [x, y, z]: V): ParsedAtom => ({ el, x, y, z });

/** `m` with its atoms listed in `order`: `order[i]` the atom of `m` that is listed `i`-th. */
export function listed(m: Molecule, order: readonly number[]): Molecule {
  const now = new Map(order.map((a, i) => [a, i]));
  return { atoms: order.map((a) => ({ ...m.atoms[a] })), bonds: m.bonds.map((b) => ({ ...b, a1: now.get(b.a1)!, a2: now.get(b.a2)! })).reverse() };
}

/** An order of `n` atoms, another for each `seed`, the same each time. */
export function shuffled(n: number, seed: number): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  let s = seed * 7919 + 17;
  for (let i = n - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) % 2147483648;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 3-Chloro-1,1,1,3-tetrafluoropropane, one hand: C1 (F, Cl, H), C2 (two H's), C3 (three F's) - its chain turned by `chain` and its CF3 by `end`. */
export const chiral = (chain: number, end: number): Molecule =>
  built([
    ["C"],
    ["C", 0],
    ["C", 1, 1, 0, 111],
    ["F", 0, 1, 1, 109.5, 2, chain],
    ["Cl", 0, 1, 1, 109.5, 2, chain + 120],
    ["H", 0, 1, 1, 109.5, 2, chain + 240],
    ["H", 1, 1, 2, 109.5, 0, 120],
    ["H", 1, 1, 2, 109.5, 0, 240],
    ["F", 2, 1, 1, 109.5, 0, end],
    ["F", 2, 1, 1, 109.5, 0, end + 120],
    ["F", 2, 1, 1, 109.5, 0, end + 240],
  ]);

/** meso-2,3-Dichlorobutane, C2 of one hand and C3 of the other: its middle bond turned by `middle`, its methyls by `ends`. */
export const meso = (middle: number, ends: number): Molecule =>
  built([
    ["C"],
    ["C", 0],
    ["C", 1, 1, 0, 111],
    ["C", 2, 1, 1, 111, 0, middle],
    ["Cl", 1, 1, 2, 109.5, 0, 120],
    ["H", 1, 1, 2, 109.5, 0, 240],
    ["Cl", 2, 1, 1, 109.5, 3, 240],
    ["H", 2, 1, 1, 109.5, 3, 120],
    ["H", 0, 1, 1, 109.5, 2, ends],
    ["H", 0, 1, 1, 109.5, 2, ends + 120],
    ["H", 0, 1, 1, 109.5, 2, ends + 240],
    ["H", 3, 1, 2, 109.5, 1, ends],
    ["H", 3, 1, 2, 109.5, 1, ends + 120],
    ["H", 3, 1, 2, 109.5, 1, ends + 240],
  ]);

/**
 * Fluorocyclohexane in one chair or, `flipped`, the other: carbons 0 to 5
 * round the ring, then each carbon's substituent on the ring's upper face
 * (6 to 11, the fluorine on carbon 0's) and on its lower (12 to 17). The
 * ring flipped, every substituent keeps its face.
 */
export function ringFlipped(flipped: boolean): Molecule {
  const ring = (i: number): V => [1.45 * Math.cos(60 * i * RAD), 1.45 * Math.sin(60 * i * RAD), (i % 2 === 0) !== flipped ? 0.25 : -0.25];
  const on = (i: number, upper: boolean): V => {
    const c = ring(i);
    const axial = c[2] > 0 === upper;
    const out: V = axial ? [0, 0, upper ? 1 : -1] : [0.94 * Math.cos(60 * i * RAD), 0.94 * Math.sin(60 * i * RAD), upper ? 0.33 : -0.33];
    return add(c, out, 1.1);
  };
  const six = [0, 1, 2, 3, 4, 5];
  return {
    atoms: [...six.map((i) => atom("C", ring(i))), ...six.map((i) => atom(i ? "H" : "F", on(i, true))), ...six.map((i) => atom("H", on(i, false)))],
    bonds: [...six.map((i) => ({ a1: i, a2: (i + 1) % 6, order: 1 })), ...six.map((i) => ({ a1: i, a2: i + 6, order: 1 })), ...six.map((i) => ({ a1: i, a2: i + 12, order: 1 }))],
  };
}

/** Fluorobenzene, flat, its double bonds from carbon 0 on, or (`other`) in its other Kekule structure. */
export function fluorobenzene(other: boolean): Molecule {
  const six = [0, 1, 2, 3, 4, 5];
  const ray = (i: number, r: number): V => [r * Math.cos(60 * i * RAD), r * Math.sin(60 * i * RAD), 0];
  return {
    atoms: [...six.map((i) => atom("C", ray(i, 1.4))), ...six.map((i) => atom(i ? "H" : "F", ray(i, 2.45)))],
    bonds: [...six.map((i) => ({ a1: i, a2: (i + 1) % 6, order: (i % 2 === 0) !== other ? 2 : 1 })), ...six.map((i) => ({ a1: i, a2: i + 6, order: 1 }))],
  };
}
