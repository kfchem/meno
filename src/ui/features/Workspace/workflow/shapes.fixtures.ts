/**
 * Molecules put together by hand for the tests that ask how a conformer
 * lies on itself or on its mirror image: plain bond lengths and angles, no
 * program's geometry, so that what symmetry each has is known beforehand.
 */
import { setEntries, type SetEntry } from "./entries";

export type V = [number, number, number];
export type Mol = { atoms: { el: string; charge?: number }[]; bonds: { a1: number; a2: number; order: number }[] };
export type Shape = Mol & { xyz: V[] };

export const add = (a: V, b: V, k = 1): V => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V): V => {
  const d = Math.hypot(...a);
  return [a[0] / d, a[1] / d, a[2] / d];
};
export const rad = (deg: number) => (deg * Math.PI) / 180;

/** A molecule put together by hand, an atom at a time, from plain bond lengths, angles and torsions (degrees). */
export class Build {
  readonly atoms: { el: string; charge?: number }[] = [];
  readonly bonds: { a1: number; a2: number; order: number }[] = [];
  readonly xyz: V[] = [];
  at(el: string, p: V, on: number[] = [], order = 1): number {
    this.atoms.push({ el });
    this.xyz.push(p);
    for (const o of on) this.bonds.push({ a1: o, a2: this.atoms.length - 1, order });
    return this.atoms.length - 1;
  }
  /** An atom on `a`, at `angle` from `b`, turned `torsion` about a-b from `c`. */
  turned(el: string, a: number, b: number, c: number, torsion: number, long = 1.09, angle = 109.5, order = 1): number {
    const u = unit(add(this.xyz[a], this.xyz[b], -1));
    const n = unit(cross(add(this.xyz[b], this.xyz[c], -1), u));
    const m = cross(n, u);
    const [t, w] = [rad(180 - angle), rad(torsion)];
    const v = add(add([u[0] * Math.cos(t), u[1] * Math.cos(t), u[2] * Math.cos(t)], m, Math.sin(t) * Math.cos(w)), n, Math.sin(t) * Math.sin(w));
    return this.at(el, add(this.xyz[a], v, long), [a], order);
  }
  /** The two groups that fill a carbon of two bonds, the first over the plane of i, a and j, the second under it. */
  two(a: number, i: number, j: number, els: [string, string] = ["H", "H"], longs: [number, number] = [1.09, 1.09]): number[] {
    const [u, w] = [unit(add(this.xyz[i], this.xyz[a], -1)), unit(add(this.xyz[j], this.xyz[a], -1))];
    const out = unit([-u[0] - w[0], -u[1] - w[1], -u[2] - w[2]]);
    const n = unit(cross(u, w));
    return ([1, -1] as const).map((s, k) => this.at(els[k], add(this.xyz[a], add([out[0] * Math.cos(rad(54.75)), out[1] * Math.cos(rad(54.75)), out[2] * Math.cos(rad(54.75))], n, s * Math.sin(rad(54.75))), longs[k]), [a]));
  }
  methyl(a: number, b: number, c: number, from = 180): number[] {
    return [0, 120, 240].map((t) => this.turned("H", a, b, c, from + t));
  }
}
/** Two atoms bonded, and a third at 112 degrees on the second: a chain begun. */
export function chain(els: [string, string, string], longs = [1.53, 1.53]): Build {
  const b = new Build();
  b.at(els[0], [0, 0, 0]);
  b.at(els[1], [longs[0], 0, 0], [0]);
  b.at(els[2], [longs[0] - longs[1] * Math.cos(rad(112)), longs[1] * Math.sin(rad(112)), 0], [1]);
  return b;
}
/** Butane, its four carbons turned by `w`. */
export function butane(w: number): Shape {
  const b = chain(["C", "C", "C"]);
  b.turned("C", 2, 1, 0, w, 1.53, 112);
  b.two(1, 0, 2);
  b.two(2, 1, 3);
  b.methyl(0, 1, 2);
  b.methyl(3, 2, 1);
  return b;
}
/** Ethanol, H-O-C-C turned by `w`: C, C, O, then CH2's two H, the methyl's three, the OH's. */
export function ethanol(w: number): Shape {
  const b = chain(["C", "C", "O"], [1.53, 1.42]);
  b.two(1, 0, 2);
  b.methyl(0, 1, 2);
  b.turned("H", 2, 1, 0, w, 0.96, 108);
  return b;
}
/** 1,2-dichloroethane, its two chlorines turned by `w`. */
export function dichloroethane(w: number): Shape {
  const b = chain(["Cl", "C", "C"], [1.78, 1.53]);
  b.turned("Cl", 2, 1, 0, w, 1.78, 112);
  b.two(1, 0, 2);
  b.two(2, 1, 3);
  return b;
}
/** Propane-1,3-diol: O, C, C, C, O, turned about its two C-C bonds by `c` and `d`, its two OH by `a` and `e`. */
export function diol(a: number, c: number, d: number, e: number): Shape {
  const b = chain(["O", "C", "C"], [1.42, 1.53]);
  b.turned("C", 2, 1, 0, c, 1.53, 112);
  b.turned("O", 3, 2, 1, d, 1.42, 112);
  b.two(1, 0, 2);
  b.two(2, 1, 3);
  b.two(3, 2, 4);
  b.turned("H", 0, 1, 2, a, 0.96, 108);
  b.turned("H", 4, 3, 2, e, 0.96, 108);
  return b;
}
export const peroxide = (w: number): Shape => {
  const b = new Build();
  b.at("H", [-0.17, 0.95, 0]);
  b.at("O", [0, 0, 0], [0]);
  b.at("O", [1.47, 0, 0], [1]);
  b.turned("H", 2, 1, 0, w, 0.97, 100);
  return b;
};
/** A ring of six carbons, each so far over its mean plane; `on` puts a group other than H on a carbon, over the plane of its bonds or under it. */
export function ring(z: (k: number) => number, on: Record<number, [string, string]> = {}): Shape {
  const b = new Build();
  for (let k = 0; k < 6; k++) b.at("C", [1.45 * Math.cos(rad(60 * k)), 1.45 * Math.sin(rad(60 * k)), z(k)], k ? [k - 1] : []);
  b.bonds.push({ a1: 5, a2: 0, order: 1 });
  for (let k = 0; k < 6; k++) {
    const els = on[k] ?? ["H", "H"];
    const [over, under] = b.two(k, (k + 5) % 6, (k + 1) % 6, els, [els[0] === "C" ? 1.53 : 1.09, els[1] === "C" ? 1.53 : 1.09]);
    for (const m of [over, under]) if (b.atoms[m].el === "C") b.methyl(m, k, (k + 1) % 6, 60);
  }
  return b;
}
export const chairOver = (k: number) => (k % 2 ? -0.25 : 0.25);
/** The twist-boat's six heights: 0, +, -, 0, +, - (its phase 30 degrees from a boat's). */
export const twistOver = (k: number) => 0.43 * Math.cos(rad(30 + 120 * k));
/** Biphenyl, its two rings turned by `w` about the bond between them. */
export function biphenyl(w: number): Shape {
  const b = new Build();
  for (const [side, turn] of [[-1, 0], [1, w]] as const) {
    const first = b.atoms.length;
    const p = (r: number, k: number): V => {
      const [x, y] = [0.74 + 1.39 - r * Math.cos(rad(60 * k)), r * Math.sin(rad(60 * k))];
      return [side * x, y * Math.cos(rad(turn)), y * Math.sin(rad(turn))];
    };
    for (let k = 0; k < 6; k++) b.at("C", p(1.39, k), k ? [first + k - 1] : [], k % 2 ? 2 : 1);
    b.bonds.push({ a1: first + 5, a2: first, order: 1 });
    for (const r of b.bonds) if (r.a1 >= first && r.a2 >= first && Math.abs(r.a1 - r.a2) === 5) r.order = 1;
    for (let k = 1; k < 6; k++) b.at("H", p(2.48, k), [first + k]);
  }
  b.bonds.push({ a1: 0, a2: 11, order: 1 });
  return b;
}
/** A straight alkane turned about its inner bonds by `ws`: pentane of two, hexane of three. */
export function alkane(...ws: number[]): Shape {
  const b = chain(["C", "C", "C"]);
  ws.forEach((w, i) => b.turned("C", 2 + i, 1 + i, i, w, 1.53, 112));
  const n = 3 + ws.length;
  for (let i = 1; i < n - 1; i++) b.two(i, i - 1, i + 1);
  b.methyl(0, 1, 2);
  b.methyl(n - 1, n - 2, n - 3);
  return b;
}
/** The four corners of a tetrahedron, each one long. */
export const CORNERS: V[] = ([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as V[]).map(unit);
/** `els` on an atom, each at a corner of a tetrahedron, as long as it says: methane, chloroform. */
export function tetrahedral(centre: string, els: readonly [string, number][]): Shape {
  const b = new Build();
  b.at(centre, [0, 0, 0]);
  els.forEach(([el, long], k) => b.at(el, add([0, 0, 0], CORNERS[k], long), [0]));
  return b;
}
/** Neopentane, every methyl staggered. */
export function neopentane(): Shape {
  const b = new Build();
  b.at("C", [0, 0, 0]);
  const m = CORNERS.map((u) => b.at("C", add([0, 0, 0], u, 1.54), [0]));
  m.forEach((c, i) => b.methyl(c, 0, m[(i + 1) % 4]));
  return b;
}
/** Ethane, its one methyl turned by `w` against the other: staggered at 60. */
export function ethane(w: number): Shape {
  const b = new Build();
  b.at("C", [0, 0, 0]);
  b.at("C", [1.53, 0, 0], [0]);
  const [s, c] = [Math.sin(rad(109.5)), Math.cos(rad(109.5))];
  for (const [on, x, way, turn] of [[0, 0, 1, 0], [1, 1.53, -1, w]] as const)
    for (const t of [0, 120, 240]) b.at("H", [x + way * 1.09 * c, 1.09 * s * Math.cos(rad(t + turn)), 1.09 * s * Math.sin(rad(t + turn))], [on]);
  return b;
}
/** Atoms on one line, each bonded to the one before by the order given: HCl, CO2, ethyne. */
export function inLine(els: readonly string[], longs: readonly number[], orders: readonly number[]): Shape {
  const b = new Build();
  let x = 0;
  els.forEach((el, k) => b.at(el, [(x += k ? longs[k - 1] : 0), 0, 0], k ? [k - 1] : [], k ? orders[k - 1] : 1));
  return b;
}
/** An atom whose `n` hydrogens stand alike about one axis, each `over` degrees from it: water, ammonia. */
export function hydride(el: string, n: number, over: number, long: number): Shape {
  const b = new Build();
  b.at(el, [0, 0, 0]);
  for (let k = 0; k < n; k++) b.at("H", [long * Math.sin(rad(over)) * Math.cos(rad((360 / n) * k)), long * Math.sin(rad(over)) * Math.sin(rad((360 / n) * k)), long * Math.cos(rad(over))], [0]);
  return b;
}
/** Benzene, as one of its two Kekule structures. */
export function benzene(): Shape {
  const b = new Build();
  const p = (r: number, k: number): V => [r * Math.cos(rad(60 * k)), r * Math.sin(rad(60 * k)), 0];
  for (let k = 0; k < 6; k++) b.at("C", p(1.39, k), k ? [k - 1] : [], k % 2 ? 2 : 1);
  b.bonds.push({ a1: 5, a2: 0, order: 1 });
  for (let k = 0; k < 6; k++) b.at("H", p(2.48, k), [k]);
  return b;
}
/** Allene, its two CH2 across each other. */
export function allene(): Shape {
  const b = inLine(["C", "C", "C"], [1.31, 1.31], [2, 2]) as Build;
  for (const s of [1, -1]) b.at("H", [-0.55, 0.93 * s, 0], [0]);
  for (const s of [1, -1]) b.at("H", [3.17, 0, 0.93 * s], [2]);
  return b;
}
/** A phosphine of three flat rings, each turned about its P-C bond by its own of `ws`: alike turns are a propeller. */
export function phosphine(...ws: number[]): Shape {
  const b = new Build();
  b.at("P", [0, 0, 0]);
  ws.forEach((w, j) => {
    const out: V = [Math.sin(rad(68)) * Math.cos(rad(120 * j)), Math.sin(rad(68)) * Math.sin(rad(120 * j)), -Math.cos(rad(68))];
    const side: V = [-Math.sin(rad(120 * j)), Math.cos(rad(120 * j)), 0];
    const up = cross(out, side);
    const v = add([side[0] * Math.cos(rad(w)), side[1] * Math.cos(rad(w)), side[2] * Math.cos(rad(w))], up, Math.sin(rad(w)));
    const first = b.atoms.length;
    const p = (r: number, k: number) => add(add([0, 0, 0], out, 1.83 + 1.39 - r * Math.cos(rad(60 * k))), v, r * Math.sin(rad(60 * k)));
    for (let k = 0; k < 6; k++) b.at("C", p(1.39, k), k ? [first + k - 1] : [0], k % 2 ? 2 : 1);
    b.bonds.push({ a1: first + 5, a2: first, order: 1 });
    for (let k = 1; k < 6; k++) b.at("H", p(2.48, k), [first + k]);
  });
  return b;
}

/** Three on atom `on`, at 109.5 degrees from the bond that comes to it along `u`, the first turned by `w` about that bond from `e` (across `u`): where each is, and the way its bond goes. */
function three(b: Build, el: string, on: number, u: V, e: V, w: number, long: number): [number, V][] {
  const f = cross(u, e);
  return [0, 120, 240].map((t): [number, V] => {
    const way = unit(add(add([u[0] * Math.cos(rad(70.5)), u[1] * Math.cos(rad(70.5)), u[2] * Math.cos(rad(70.5))], e, Math.sin(rad(70.5)) * Math.cos(rad(t + w))), f, Math.sin(rad(70.5)) * Math.sin(rad(t + w))));
    return [b.at(el, add(b.xyz[on], way, long), [on]), way];
  });
}
/** The part of `p` across `u`, one long. */
export const acrossOf = (p: V, u: V): V => unit(add(p, u, -(p[0] * u[0] + p[1] * u[1] + p[2] * u[2])));
/** A tert-butyl on atom `on` along `u` - or a trimethylsilyl (`el` Si) - turned by `w` about its bond from `e`, its methyls staggered to that bond. */
export function bulky(b: Build, on: number, u: V, e: V, w: number, long = 1.54, el = "C"): void {
  const middle = b.at(el, add(b.xyz[on], u, long), [on]);
  for (const [m, way] of three(b, "C", middle, u, acrossOf(e, u), w, el === "Si" ? 1.87 : 1.54)) three(b, "H", m, way, acrossOf(u, way), 0, 1.09);
}
/** Tri-tert-butylphosphine, each group turned by its own of `ws` about its P-C bond: alike turns are a propeller. */
export function triButylPhosphine(...ws: number[]): Shape {
  const b = new Build();
  b.at("P", [0, 0, 0]);
  ws.forEach((w, j) => bulky(b, 0, [Math.sin(rad(68)) * Math.cos(rad(120 * j)), Math.sin(rad(68)) * Math.sin(rad(120 * j)), -Math.cos(rad(68))], [0, 0, 1], w, 1.9));
  return b;
}
/** Four trimethylsilyls on an atom, each turned by its own of `ws` about its bond from the way another goes: 60 is staggered. */
export function fourSilyls(centre: string, long: number, ...ws: number[]): Shape {
  const b = new Build();
  b.at(centre, [0, 0, 0]);
  CORNERS.forEach((u, j) => bulky(b, 0, u, CORNERS[(j + 1) % 4], ws[j], long, "Si"));
  return b;
}
/** A benzene ring with a tert-butyl on every carbon, each turned by its own of `ws` about its bond from the ring's upper side. */
export function hexaButylBenzene(...ws: number[]): Shape {
  const b = new Build();
  const at = (k: number): V => [Math.cos(rad(60 * k)), Math.sin(rad(60 * k)), 0];
  for (let k = 0; k < 6; k++) b.at("C", add([0, 0, 0], at(k), 1.42), k ? [k - 1] : [], k % 2 ? 2 : 1);
  b.bonds.push({ a1: 5, a2: 0, order: 1 });
  ws.forEach((w, k) => bulky(b, k, at(k), [0, 0, 1], w));
  return b;
}
/** `ligand`'s atoms, its first bonded to a metal: once for each of `places`, each laid there by its own. */
export function onMetal(metal: string, ligand: Shape, places: readonly ((p: V) => V)[]): Shape {
  const b = new Build();
  b.at(metal, [0, 0, 0]);
  for (const to of places) {
    const first = b.atoms.length;
    ligand.atoms.forEach((a, i) => b.at(a.el, to(ligand.xyz[i]), i ? [] : [0]));
    for (const o of ligand.bonds) b.bonds.push({ a1: first + o.a1, a2: first + o.a2, order: o.order });
  }
  return b;
}
/** Buckminsterfullerene, every bond as long as the others: those two six-rings share double. */
export function fullerene(): Shape {
  const g = (1 + Math.sqrt(5)) / 2;
  const b = new Build();
  const signs = [1, -1];
  for (const [x, y, z] of [[0, 1, 3 * g], [1, 2 + g, 2 * g], [g, 2, 2 * g + 1]])
    for (const sx of x ? signs : [1])
      for (const sy of signs)
        for (const sz of signs) for (const p of [[sx * x, sy * y, sz * z], [sy * y, sz * z, sx * x], [sz * z, sx * x, sy * y]]) b.at("C", p.map((v) => 0.72 * v) as V);
  const near = b.xyz.map((p, i) => b.xyz.flatMap((q, j) => (i !== j && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1.5 ? [j] : [])));
  // (a bond of a five-ring: from its two ends a step on, and a step on again, to one atom)
  const five = (i: number, j: number) => near[i].some((p) => p !== j && near[j].some((q) => q !== i && near[p].some((r) => r !== i && near[q].includes(r))));
  near.forEach((of, i) => of.forEach((j) => i < j && b.bonds.push({ a1: i, a2: j, order: five(i, j) ? 1 : 2 })));
  return b;
}
/** A chain of `n` leucine-like residues wound in a helix, once for each of `places`: a protein's size, no geometry a protein has. */
export function helices(n: number, places: readonly ((p: V) => V)[]): Shape {
  // (N, CA, C, O, CB, CG, CD1, CD2, and the hydrogens on N, CA, CB, CG and the two CD)
  const heavy: [string, V, number][] = [["N", [1.5, 0, 0], -1], ["C", [2.3, 1.2, 0.3], 0], ["C", [1.7, 2.3, 1.1], 1], ["O", [1.6, 2.4, 2.3], 2], ["C", [3.7, 1.0, 0.9], 1], ["C", [4.7, 2.1, 0.6], 4], ["C", [6.0, 1.7, 1.2], 5], ["C", [4.9, 2.5, -0.9], 5]];
  const hs: [V, number][] = [[[1.4, -0.7, 0.7], 0], [[2.4, 1.6, -0.7], 1], [[3.6, 0.9, 2.0], 4], [[4.1, 0.1, 0.5], 4], [[4.3, 3.0, 1.1], 5], [[6.4, 0.8, 0.7], 6], [[6.7, 2.5, 1.1], 6], [[5.9, 1.5, 2.3], 6], [[5.3, 1.7, -1.5], 7], [[5.6, 3.3, -1.0], 7], [[4.0, 2.8, -1.4], 7]];
  const b = new Build();
  for (const to of places) {
    let last = -1;
    for (let k = 0; k < n; k++) {
      const [c, s] = [Math.cos(rad(100 * k)), Math.sin(rad(100 * k))];
      const at = ([x, y, z]: V): V => to([c * x - s * y, s * x + c * y, z + 1.5 * k]);
      const first = b.atoms.length;
      for (const [el, p, on] of heavy) b.at(el, at(p), on < 0 ? (last < 0 ? [] : [last]) : [first + on], el === "O" ? 2 : 1);
      for (const [p, on] of hs) b.at("H", at(p), [first + on]);
      last = first + 2;
    }
  }
  return b;
}

/** Ferrocene - or 1,1'-dichloroferrocene - its one ring turned by `w` against the other. */
export function ferrocene(w: number, chloro = false): Shape {
  const b = new Build();
  b.at("Fe", [0, 0, 0]);
  for (const [z, turn] of [[1.65, 0], [-1.65, w]] as const) {
    const first = b.atoms.length;
    const p = (r: number, k: number): V => [r * Math.cos(rad(72 * k + turn)), r * Math.sin(rad(72 * k + turn)), z];
    for (let k = 0; k < 5; k++) b.at("C", p(1.21, k), k ? [0, first + k - 1] : [0]);
    b.bonds.push({ a1: first + 4, a2: first, order: 1 });
    for (let k = 0; k < 5; k++) b.at(chloro && !k ? "Cl" : "H", p(chloro && !k ? 2.94 : 2.29, k), [first + k]);
  }
  return b;
}

export const reflected = (s: Shape): Shape => ({ ...s, atoms: s.atoms, bonds: s.bonds, xyz: s.xyz.map(([x, y, z]): V => [-x, y, z]) });
/** `s` turned and moved: another copy of it, as a search puts it anywhere. */
export const elsewhere = (s: Shape): Shape => ({ ...s, atoms: s.atoms, bonds: s.bonds, xyz: s.xyz.map(([x, y, z]): V => [Math.cos(1) * x - Math.sin(1) * y + 2, Math.sin(1) * x + Math.cos(1) * y - 1, z + 0.5]) });

/** Conformers of one compound as a conformer set gives them, each known to be the stereoisomer `key` says. */
export function set(shapes: readonly Shape[], energies: readonly number[] = shapes.map(() => 0), key: (k: number) => string = () => "one"): SetEntry[] {
  const [first, ...rest] = shapes;
  const m = {
    id: 1,
    at: { x: 0, y: 0 },
    atoms: first.atoms.map((a, i) => ({ ...a, x: first.xyz[i][0], y: first.xyz[i][1], z: first.xyz[i][2] })),
    bonds: first.bonds,
    frames: rest.map((s) => s.xyz.flat()),
    energies: [...energies],
    conformerSet: true as const,
  };
  return setEntries([m], "conformers").map((e, k) => ({ ...e, stereo: { perceived: true as const, elements: [], key: key(k), by: { plugin: "p", version: "1" } } }));
}
