/** Small made-up molecules and chains the superposition's tests are of: ideal shapes worked out here, no entry's coordinates. */
import type { Biopolymer, BioResidue } from "./biopolymer";
import type { Superposed } from "./superpose";

export type V = [number, number, number];
const rad = Math.PI / 180;

/** A molecule from its atoms - "C x y z" each - and its bonds - "a b order", counted from 0. */
export const molecule = (atoms: [string, V, number?][], bonds: [number, number, number][]): Superposed => ({
  atoms: atoms.map(([el, [x, y, z], charge]) => ({ el, x, y, z, ...(charge ? { charge } : {}) })),
  bonds: bonds.map(([a1, a2, order]) => ({ a1, a2, order })),
});

/** A turn by `deg` about an axis through the origin (Rodrigues). */
export const turn = (deg: number, axis: V) => ([x, y, z]: V): V => {
  const l = Math.hypot(...axis);
  const [u, v, w] = axis.map((a) => a / l);
  const [c, s] = [Math.cos(deg * rad), Math.sin(deg * rad)];
  const d = (u * x + v * y + w * z) * (1 - c);
  return [u * d + x * c + (v * z - w * y) * s, v * d + y * c + (w * x - u * z) * s, w * d + z * c + (u * y - v * x) * s];
};

/** A structure carried elsewhere: turned 73 degrees about a skew axis and shifted. */
export const moved = <S extends Superposed>(s: S, by: (p: V) => V = (p) => turn(73, [1, -2, 0.5])(p).map((v, i) => v + [5, -2, 7][i]) as V): S => ({
  ...s,
  atoms: s.atoms.map((a) => {
    const [x, y, z] = by([a.x, a.y, a.z]);
    return { ...a, x, y, z };
  }),
});

/** The same molecule with its atoms listed in another order: `order[k]`, the old number of the atom that comes k-th. */
export const renumbered = (s: Superposed, order: readonly number[]): Superposed => {
  const place = order.map(() => 0);
  order.forEach((old, k) => (place[old] = k));
  return { atoms: order.map((k) => s.atoms[k]), bonds: s.bonds.map((b) => ({ ...b, a1: place[b.a1], a2: place[b.a2] })) };
};

/** An order of `n` atoms that is no simple one, the same each time. */
export const shuffled = (n: number): number[] => {
  const out = Array.from({ length: n }, (_, i) => i);
  let r = 12345;
  for (let i = n - 1; i > 0; i--) {
    r = (r * 1103515245 + 12345) % 2147483648;
    const j = r % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** A ring's six carbons, 1.397 A from its middle, in the plane z = 0, the first on x. */
export const ring = (r = 1.397): V[] => [0, 1, 2, 3, 4, 5].map((k) => [r * Math.cos(60 * k * rad), r * Math.sin(60 * k * rad), 0]);

/** The three other groups of a tetrahedral atom at `at` bonded along `back` (from it to what it is on), `length` away, the first turned by `phi` degrees about the bond. */
export const threeOn = (at: V, back: V, phi: number, length = 1.53): V[] => {
  const l = Math.hypot(...back);
  const u = back.map((v) => v / l) as V;
  // (a direction across the bond: z made square to it, or x where the bond is along z)
  const seed: V = Math.abs(u[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const d = seed[0] * u[0] + seed[1] * u[1] + seed[2] * u[2];
  const e = seed.map((v, i) => v - d * u[i]) as V;
  const el = Math.hypot(...e);
  const across = e.map((v) => v / el) as V;
  return [0, 120, 240].map((t) => {
    const w = turn(phi + t, u)(across);
    return at.map((v, i) => v + length * (-u[i] / 3 + (Math.sqrt(8) / 3) * -w[i])) as V;
  });
};

/** Benzene's ring with a carbon on each of `on`, and on that three carbons (a tert-butyl) turned by `phi` for it. */
export const butylated = (on: number[], phi: (k: number) => number): Superposed => {
  const atoms: [string, V][] = ring().map((p) => ["C", p]);
  const bonds: [number, number, number][] = [0, 1, 2, 3, 4, 5].map((k) => [k, (k + 1) % 6, k % 2 ? 1 : 2]);
  for (const k of on) {
    const [x, y] = ring()[k];
    const c: V = [(x * 2.927) / 1.397, (y * 2.927) / 1.397, 0];
    const at = atoms.push(["C", c]) - 1;
    bonds.push([k, at, 1]);
    for (const p of threeOn(c, [-x, -y, 0], phi(k))) bonds.push([at, atoms.push(["C", p]) - 1, 1]);
  }
  return molecule(atoms, bonds);
};

/** Hexakis(trimethylsilyl)disilane's heavy atoms, each silicon's three groups turned about the bond it hangs on: the two in the middle by the first two of `deg`, the six on them by the rest. */
export const crowded = (deg: readonly number[]): Superposed => {
  const atoms: [string, V][] = [["Si", [0, 0, 0]], ["Si", [0, 0, 2.35]]];
  const bonds: [number, number, number][] = [[0, 1, 1]];
  const on = (at: number, from: number, by: number, el: string, length: number) =>
    threeOn(atoms[at][1], atoms[from][1].map((v, i) => v - atoms[at][1][i]) as V, by, length).map((p) => {
      const k = atoms.push([el, p]) - 1;
      bonds.push([at, k, 1]);
      return k;
    });
  let turned = 2;
  for (const at of [0, 1]) for (const arm of on(at, 1 - at, deg[at], "Si", 2.35)) on(arm, at, deg[turned++], "C", 1.87);
  return molecule(atoms, bonds);
};

/** Numbers from 0 to 1 that follow from `seed`, no simple order in them. */
export const numbers = (seed: number) => {
  let r = seed * 7919 + 1;
  return () => (r = (r * 48271) % 2147483647) / 2147483647;
};

/** A compound of up to `most` atoms of C, N, O and F, single bonds alone, made as `next` says on the places of a diamond's lattice: every angle a tetrahedral one, a ring now and then, and either hand of every centre. */
export const onDiamond = (next: () => number, most: number): Superposed => {
  const out: V[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  const room: Record<string, number> = { C: 4, N: 2, O: 2, F: 1 };
  const atoms: { el: string; at: V; even: boolean }[] = [{ el: "C", at: [0, 0, 0], even: true }];
  const bonds: [number, number, number][] = [];
  const held = (k: number) => bonds.filter(([a, b]) => a === k || b === k).length;
  for (let tries = 0; tries < 4 * most && atoms.length < most; tries++) {
    const on = Math.floor(next() * atoms.length);
    const by = out[Math.floor(next() * 4)];
    const at = atoms[on].at.map((v, i) => v + (atoms[on].even ? by[i] : -by[i])) as V;
    if (held(on) >= room[atoms[on].el]) continue;
    const there = atoms.findIndex((a) => a.at.join() === at.join());
    if (there >= 0) {
      if (held(there) < room[atoms[there].el] && !bonds.some(([a, b]) => (a === on && b === there) || (a === there && b === on))) bonds.push([on, there, 1]);
      continue;
    }
    const pick = next();
    atoms.push({ el: pick < 0.7 ? "C" : pick < 0.8 ? "N" : pick < 0.9 ? "O" : "F", at, even: !atoms[on].even });
    bonds.push([on, atoms.length - 1, 1]);
  }
  return molecule(atoms.map((a) => [a.el, a.at.map((v) => (v * 1.53) / Math.sqrt(3)) as V]), bonds);
};

/** The place of an ideal helix's residue `k`: 1.5 A up and 100 degrees round for each, 2.3 A from its axis. */
export const onHelix = (k: number): V => [2.3 * Math.cos(100 * k * rad), 2.3 * Math.sin(100 * k * rad), 1.5 * k];

/** Alpha carbons of helices of `each` residues side by side, up and down by turns, 10 A apart on a square's corners - `round` 1, or -1 the other way round it -, a loop of three residues from each to the next. */
export const bundled = (helices: number, each: number, round: 1 | -1 = 1): V[] => {
  const corner: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const out: V[] = [];
  for (let h = 0; h < helices; h++) {
    const [x, y] = [corner[h % 4][0], round * (corner[h % 4][1] + 20 * Math.floor(h / 4))];
    const up = Array.from({ length: each }, (_, k): V => {
      const [u, v, w] = onHelix(k);
      return h % 2 ? [x + u, y - v, 1.5 * (each - 1) - w] : [x + u, y + v, w];
    });
    const last = out[out.length - 1];
    if (last) for (const t of [0.25, 0.5, 0.75]) out.push(last.map((c, i) => c + t * (up[0][i] - c) + (i === 2 ? (h % 2 ? 1 : -1) * 12 * t * (1 - t) : 0)) as V);
    out.push(...up);
  }
  return out;
};

/** A chain of `n` alpha carbons folded up on itself as `next` says: 3.8 A from one to the next, no three in a row nearer than 5 A from end to end, no two others nearer than 3.9, all within a ball as large as a protein of so many residues. */
export const walk = (n: number, next: () => number): V[] => {
  const most = 2.9 * n ** 0.38;
  for (;;) {
    const out: V[] = [[0, 0, 0]];
    for (let tries = 0; out.length < n && tries < 100 * n; tries++) {
      const way = [next() - 0.5, next() - 0.5, next() - 0.5];
      const l = Math.hypot(...way);
      const at = out[out.length - 1].map((v, i) => v + (3.8 * way[i]) / l) as V;
      const off = (k: number) => Math.hypot(...at.map((v, i) => v - out[k][i]));
      if (l > 0.5 || Math.hypot(at[0] - most * 0.9, at[1], at[2]) > most || out.some((_, k) => k < out.length - 1 && off(k) < (k === out.length - 2 ? 5 : 3.9))) continue;
      out.push(at);
    }
    if (out.length === n) return out;
  }
};

const THREE: Record<string, string> = {
  A: "ALA", R: "ARG", N: "ASN", D: "ASP", C: "CYS", Q: "GLN", E: "GLU", G: "GLY", H: "HIS", I: "ILE",
  L: "LEU", K: "LYS", M: "MET", F: "PHE", P: "PRO", S: "SER", T: "THR", W: "TRP", Y: "TYR", V: "VAL",
};

/** An entry of chains, each its id, its sequence by letters and its alpha carbons' places; and of small molecules, each by a name, its atoms and bonds. */
export const entry = (chains: [string, string, V[]][], ligands: [string, Superposed][] = []): Superposed => {
  const residues: BioResidue[] = [];
  const names: string[] = [];
  const residueOf: number[] = [];
  const atoms: Superposed["atoms"][number][] = [];
  const bonds: Superposed["bonds"][number][] = [];
  const add = (name: string, el: string, [x, y, z]: V) => {
    names.push(name);
    residueOf.push(residues.length - 1);
    return atoms.push({ el, x, y, z }) - 1;
  };
  for (const [chain, letters, places] of chains) {
    let last = -1;
    [...letters].forEach((l, k) => {
      residues.push({ name: THREE[l] ?? l, chain, seq: k + 1, iCode: "", standard: true });
      const at = add("CA", "C", places[k]);
      if (last >= 0 && Math.hypot(...places[k].map((v, i) => v - places[k - 1][i])) < 4.5) bonds.push({ a1: last, a2: at, order: 1 });
      last = at;
    });
  }
  ligands.forEach(([name, s], n) => {
    residues.push({ name, chain: "Z", seq: n + 1, iCode: "", standard: false });
    const at = s.atoms.map((a, k) => add(`${a.el}${k + 1}`, a.el, [a.x, a.y, a.z]));
    for (const b of s.bonds) bonds.push({ a1: at[b.a1], a2: at[b.a2], order: b.order });
  });
  return { atoms, bonds, biopolymer: { residues, names, residueOf, structure: residues.map(() => null) } satisfies Biopolymer };
};
