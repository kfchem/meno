/** Allyls on a metal drawn by hand, for the tests of their ends (allylEnds.test.ts). */
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Atom, Bond, Model } from "../store/types";

/** A group: which of the three carbons it is on, its side, and what it is - an element, or Ph, Et. */
export type Group = readonly [0 | 1 | 2, "syn" | "anti" | "line", string];
export type Drawn = {
  metal?: string;
  groups?: readonly Group[];
  /** On one star; by three lines; by a line and a bond to the middle of the double bond; on no metal. */
  form?: "star" | "lines" | "half" | "none";
  orders?: readonly [number, number];
  bend?: number;
  /** The ends joined by a ring of so many atoms. */
  ring?: number;
  /** A second allyl on a second metal, two chlorines between them. */
  dimer?: readonly Group[];
  ligand?: "cyclopentadienyl" | "benzene" | "butadiene";
};

/** The groups' bonds are numbered from 500, in order (a dimer's second allyl's from 600). */
export function allyl(o: Drawn = {}): Model {
  const atoms: Atom[] = [];
  const bonds: Bond[] = [];
  const add = (el: string, x: number, y: number): number => atoms.push({ id: atoms.length + 1, el, x: x * L, y: -y * L } as Atom);
  const bind = (a: number, b: number, order = 1, more: Partial<Bond> = {}) => void bonds.push({ id: 100 + bonds.length, a, b, order, stereo: "none", ...more } as Bond);
  const metal = o.metal ?? "Pd";
  if (o.ligand) {
    const n = { cyclopentadienyl: 5, benzene: 6, butadiene: 4 }[o.ligand];
    const r = 0.5 / Math.sin(Math.PI / (n === 4 ? 6 : n));
    const at = Array.from({ length: n }, (_, k) => add("C", r * Math.cos((2 * Math.PI * k) / (n === 4 ? 6 : n)), r * Math.sin((2 * Math.PI * k) / (n === 4 ? 6 : n))));
    at.slice(0, n === 4 ? 3 : n).forEach((a, k) => bind(a, at[(k + 1) % n], k % 2 || (n === 5 && k === 4) ? 1 : 2));
    const m = add(metal, 0, -3);
    bind(m, add("Cl", 0, -4));
    bind(m, add("*", 0, 0), 1, { endpoints: at });
    return { atoms, bonds };
  }
  const put = (groups: readonly Group[], flip: 1 | -1, first: number): number => {
    const half = (((o.bend ?? 120) / 2) * Math.PI) / 180;
    // (the middle carbon furthest from the metal, which is at 2.4 below it; `flip` -1: the whole upside down, 5 below)
    const xy = (x: number, y: number) => (flip === 1 ? ([x, y] as const) : ([x, -6.2 - y] as const));
    const place = [[-Math.sin(half), -Math.cos(half)], [0, 0], [Math.sin(half), -Math.cos(half)]] as const;
    const c = place.map(([x, y]) => add("C", ...xy(x, y)));
    const [p, q] = o.orders ?? [2, 1];
    bind(c[0], c[1], p);
    bind(c[1], c[2], q);
    groups.forEach(([at, side, el], n) => {
      const s = at === 0 ? -1 : 1;
      const out = at === 1 ? [0, 1] : [s * Math.sin(half), -Math.cos(half)];
      const turn = at === 1 || side === "line" ? 0 : ((side === "syn" ? 60 : -60) * s * Math.PI) / 180;
      const way = [out[0] * Math.cos(turn) - out[1] * Math.sin(turn), out[0] * Math.sin(turn) + out[1] * Math.cos(turn)];
      const go = (d: number) => xy(place[at][0] + way[0] * d, place[at][1] + way[1] * d);
      const g = add(el === "Ph" || el === "Et" ? "C" : el, ...go(1));
      bind(c[at], g, 1, { id: first + n });
      if (el === "Et") bind(g, add("C", ...go(2)));
      if (el === "Ph") {
        const across = [-way[1], way[0]];
        const spot = (d: number, w: number) => xy(place[at][0] + way[0] * d + across[0] * w, place[at][1] + way[1] * d + across[1] * w);
        const ring = [g, add("C", ...spot(1.5, 0.87)), add("C", ...spot(2.5, 0.87)), add("C", ...go(3)), add("C", ...spot(2.5, -0.87)), add("C", ...spot(1.5, -0.87))];
        ring.forEach((a, k) => bind(a, ring[(k + 1) % 6], k % 2 ? 1 : 2));
      }
    });
    if (o.ring) {
      // (the rest of the ring below the chain: from one end to the other, each atom on the other end's side)
      const rest = o.ring - 3;
      const wide = Math.sin(half);
      const ids = Array.from({ length: rest }, (_, k) => {
        const t = rest === 1 ? 0 : (2 * k) / (rest - 1) - 1;
        return add("C", wide * t * 0.9, -Math.cos(half) - 0.5 - Math.sqrt(1 - t * t) * 0.8);
      });
      [c[0], ...ids, c[2]].forEach((a, k, all) => k && bind(all[k - 1], a));
    }
    if (o.form === "none") return add(metal, ...xy(0, -9));
    const m = add(metal, ...xy(0, -2.2));
    const form = o.form ?? "star";
    if (form === "lines") for (const a of c) bind(m, a);
    else if (form === "star") bind(m, add("*", ...xy(0, -0.3)), 1, { endpoints: c });
    else {
      const doubled = p === 2 || q !== 2 ? 0 : 1;
      bind(m, c[doubled === 0 ? 2 : 0]);
      const two = [c[doubled], c[doubled + 1]];
      bind(m, add("*", ...xy((place[doubled][0] + place[doubled + 1][0]) / 2, -Math.cos(half) / 2)), 1, { endpoints: two });
    }
    return m;
  };
  const m = put(o.groups ?? [], 1, 500);
  if (o.dimer) {
    const n = put(o.dimer, -1, 600);
    for (const x of [-0.7, 0.7]) {
      const cl = add("Cl", x, -3.1);
      bind(m, cl);
      bind(n, cl);
    }
  } else bind(m, add("Cl", 0, o.form === "none" ? -10 : -3.2));
  return { atoms, bonds };
}

/** `m` with the bonds `ids` wavy, from the allyl's end or from the group. */
export const waved = (m: Model, ids: readonly number[] = [500], from: "end" | "group" = "end"): Model => ({ ...m, bonds: m.bonds.map((b) => (ids.includes(b.id) ? { ...b, stereo: "wavy", narrow: from === "end" ? b.a : b.b } : b)) });
export const mirrored = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: -a.x })) });
export const turned = (m: Model, deg: number): Model => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
};
/** Its atoms and bonds in the other order, each atom another number. */
export const renumbered = (m: Model): Model => {
  const to = (id: number) => 400 - id;
  return { atoms: [...m.atoms].reverse().map((a) => ({ ...a, id: to(a.id) })), bonds: [...m.bonds].reverse().map((b) => ({ ...b, a: to(b.b), b: to(b.a), ...(b.endpoints ? { endpoints: b.endpoints.map(to) } : {}) })) };
};

/**
 * An eta-3 benzyl on palladium: its CH2 or CHR, the ring's first carbon and an ortho one on the metal. `side`: the methyl on the first (its
 * bond is numbered 500), none for a benzyl. `doubles`: which bonds of the ring are drawn double, 0 the one from its first carbon to the
 * ortho one on the metal, on round the ring.
 */
export function benzyl(side: "syn" | "anti" | "line" | null, doubles: readonly number[] = [0, 2, 4]): Model {
  const at = (deg: number, r = 1, from: readonly [number, number] = [0, 0]): [number, number] => [from[0] + r * Math.cos((deg * Math.PI) / 180), from[1] + r * Math.sin((deg * Math.PI) / 180)];
  // (the ring round the origin, its first carbon at its left, the ortho one on the metal below it; the CHR out to the left)
  const ring = [180, 240, 300, 0, 60, 120].map((deg) => at(deg));
  const end = at(180, 2);
  // (from the end, its bond to the ring points right: on along it is left, the ortho carbon's side is below)
  const places: [string, [number, number]][] = [["C", end], ...ring.map((p): [string, [number, number]] => ["C", p]), ["Pd", [-1.4, -2.2]], ["Cl", [-2.3, -2.9]], ["*", [-1.2, -0.4]]];
  if (side) places.push(["C", at(side === "line" ? 180 : side === "syn" ? 120 : 240, 1, end)]);
  const atoms = places.map(([el, [x, y]], i) => ({ id: i + 1, el, x: x * L, y: -y * L }) as Atom);
  const bond = (id: number, a: number, b: number, order = 1, more: Partial<Bond> = {}) => ({ id, a, b, order, stereo: "none", ...more }) as Bond;
  return {
    atoms,
    bonds: [
      bond(100, 1, 2),
      ...ring.map((_, k) => bond(101 + k, 2 + k, 2 + ((k + 1) % 6), doubles.includes(k) ? 2 : 1)),
      bond(110, 8, 9),
      bond(111, 8, 10, 1, { endpoints: [1, 2, 3] }),
      ...(side ? [bond(500, 1, 11)] : []),
    ],
  };
}
