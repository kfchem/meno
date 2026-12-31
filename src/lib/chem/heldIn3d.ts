/**
 * What a molecule in 3D holds as it stands besides its centres and double bonds, read from where its atoms are: the rings and chains bound to
 * a metal through all their atoms (`boundThrough`) and the face of them it is on (`facesOf`), which of a metal's donors stand across from each
 * other (`metalsIn`), and the bonds between two rings that their neighbours hold turned (`heldAxes`). One reading, for the CIP's labels
 * (./cip/in3d) and for a drawing of the molecule (./drawingFrom3d), so that the two never differ. Pure.
 */
import { etaBondedAtomByAtom, type LayoutInput } from "../layout/perceive";
import { arrangementOpen, identity, type IdentityInput } from "./identity";
import { metal } from "./perception/elements";
import { valencesAt } from "./perception/hydrogens";
import { clearTurnAt, type Place } from "./perception/stereo/from3d";
import type { Axial } from "./perception/stereo/types";

/** Each atom's neighbours. */
export type Around = readonly (readonly number[])[];

/** Two donors across from each other: their angle at the metal at least this, in degrees (180 across, 90 beside; 109.5 at a tetrahedron's corner). */
export const ACROSS = 150;

/** The angle at `o` between two places, in degrees. */
export function degreesAt(o: Place, p: Place, q: Place): number {
  const [u, v] = [p, q].map((x) => x.map((c, k) => c - o[k]));
  return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v))))) * 180) / Math.PI;
}

/** A ring or chain bound to a metal through all its atoms: those, the bonds to them by index, and the one of an odd number of them that no double bond of theirs reaches. */
export type Bound = { metal: number; atoms: number[]; bonds: number[]; lone?: number };

type Joined = { a1: number; a2: number; order: number };
/** A metal's bond to the middle of a ring, a chain or a double bond, by its atoms. */
export type Middle = { metal: number; atoms: readonly number[] };
/** Those of `centres` that `bonds` do not hold already, by a bond to each atom. */
export const boundAtMiddle = (bonds: readonly Joined[], centres: readonly Middle[] = []): Middle[] =>
  centres.filter(({ metal: at, atoms }) => !bonds.some((b) => (b.a1 === at && atoms.includes(b.a2)) || (b.a2 === at && atoms.includes(b.a1))));
/** `bonds`, and each of a metal's to a middle (`centres`) as one to each of its atoms, as a file of coordinates has them, and as `boundThrough` reads them. */
export const boundToEach = <B extends Joined>(bonds: readonly B[], centres?: readonly Middle[]): (B | Joined)[] =>
  [...bonds, ...boundAtMiddle(bonds, centres).flatMap(({ metal: at, atoms }) => atoms.map((a) => ({ a1: at, a2: a, order: 1 })))];

/**
 * The rings and chains of three atoms or more each bonded to one metal - ferrocene's rings, an allyl - every atom of them with a bond to spare
 * for another beside it, the hydrogens counted on it (`hs`) taken off: bound as one, at their middle, as the page draws them (chem/eta). No bond of any one atom's, then: a five-ring's
 * odd carbon has three bonds, and no charge is given for it.
 */
export function boundThrough(all: readonly { el: string; charge?: number; hs?: number }[], kept: readonly { a1: number; a2: number }[]): Bound[] {
  if (!all.some((a) => metal.has(a.el))) return [];
  // (each atom's neighbours but the metals, and how many its counted hydrogens make them)
  const near: number[][] = all.map(() => []);
  for (const b of kept) for (const [p, q] of [[b.a1, b.a2], [b.a2, b.a1]]) if (metal.has(all[p].el) || !metal.has(all[q].el)) near[p].push(q);
  const about = (i: number) => near[i].length + (all[i].hs ?? 0);
  const spare = (i: number) => (valencesAt(all[i].el, all[i].charge ?? 0)[0] ?? 0) - about(i);
  const found = etaBondedAtomByAtom({ atoms: all.map((a) => ({ el: a.el })), bonds: kept.map((b) => ({ a: b.a1, b: b.a2, order: 1 })) } as LayoutInput);
  return found.filter((r) => r.ring.every((i) => about(i) <= 3 && !metal.has(all[i].el))).map(({ metal: m, ring, bonds }) => {
    const open = ring.filter((i) => spare(i) > 0);
    if (open.length % 2 === 0) return { metal: m, atoms: ring, bonds };
    // (a chain's odd one at an end or every other from it; an N before a carbon, and one with the fewest others on it)
    const round = near[ring[0]].includes(ring[ring.length - 1]);
    const heavy = (i: number) => near[i].filter((j) => all[j].el !== "H").length;
    const rank = (i: number) => (all[i].el === "C" ? 10 : 0) + heavy(i);
    return { metal: m, atoms: ring, bonds, lone: open.filter((_, k) => round || k % 2 === 0).sort((p, q) => rank(p) - rank(q))[0] };
  });
}

/** A metal bound to a ring or chain whose other face would make another molecule: its element, and it and the ring's atoms by their places in the drawing. */
export type FaceApart = { el: string; metal: number; atoms: number[] };

/** Of each metal bound to a ring or chain through all its atoms (`bound`), on one face of it: it and those atoms, where the other face would be another molecule (`identity`, its double bonds left out: they may stand either way round) - a ferrocene of two unlike groups side by side. */
export function facesOf(input: IdentityInput, bound: readonly Pick<Bound, "metal" | "atoms">[], places: readonly Place[]): FaceApart[] {
  if (!bound.length) return [];
  const around: number[][] = input.atoms.map(() => []);
  for (const b of input.bonds) { around[b.a].push(b.b); around[b.b].push(b.a); }
  const metals = new Set(bound.map((r) => r.metal));
  const seen = ({ metal: m, atoms }: Pick<Bound, "metal" | "atoms">, way: 1 | -1) => atoms.flatMap((c) => {
    const others = around[c].filter((x) => !metals.has(x));
    const [p, q] = others;
    if (q == null || others.length > 3) return [];
    const [u, v, w] = [p, q, m].map((x) => places[x].map((e, d) => e - places[c][d]));
    const volume = u[0] * (v[1] * w[2] - v[2] * w[1]) + u[1] * (v[2] * w[0] - v[0] * w[2]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
    return [[c, { neighbours: [p, q, others[2] ?? -1, m], volume: (volume > 0 ? way : -way) as 1 | -1 }] as const];
  });
  const text = (turned: number) => {
    const faces = new Map(bound.flatMap((r, k) => seen(r, k === turned ? -1 : 1)));
    return identity({ atoms: input.atoms.map((a, i) => (faces.has(i) ? { ...a, tetra: faces.get(i)! } : a)), bonds: input.bonds.map((b) => ({ a: b.a, b: b.b, order: 1 as const })) }).text;
  };
  const as = text(-1);
  return bound.flatMap((r, k) => (text(k) === as ? [] : [{ el: input.atoms[r.metal].el, metal: r.metal, atoms: [...r.atoms] }]));
}

/**
 * Of each metal with four donors or six or more, none of them bonded to another: which stand across from each other, where they show it - a
 * flat square's two pairs, an octahedron's three - and it could be otherwise (`arrangementOpen`); else, not all its donors alike, its
 * element, for the drawing does not say how they stand. An octahedron two or more chelates turn round has a hand, which a drawing does not say.
 */
export function metalsIn(input: IdentityInput, near: Around, toMetal: Around, place: (i: number) => Place) {
  const donors: number[][] = near.map(() => []);
  toMetal.forEach((ms, i) => ms.forEach((m) => donors[m].push(i)));
  const out = { pairs: [] as { metal: number; pairs: [number, number][] }[], unsaid: [] as string[], hands: [] as string[] };
  donors.forEach((ds, m) => {
    if (ds.length < 4 || ds.some((d) => near[d].some((x) => ds.includes(x)))) return;
    const [o, way] = [place(m), ds.map(place)];
    const pairs: [number, number][] = [];
    ds.forEach((d, i) => ds.forEach((e, j) => { if (j > i && degreesAt(o, way[i], way[j]) >= ACROSS) pairs.push([d, e]); }));
    const paired = (ds.length === 4 || ds.length === 6) && pairs.length === ds.length / 2 && new Set(pairs.flat()).size === ds.length;
    const el = input.atoms[m].el;
    if (!paired) {
      if (new Set(ds.map((d) => `${input.atoms[d].el} ${near[d].length}`)).size > 1) out.unsaid.push(el);
      return;
    }
    if (arrangementOpen(input, m)) out.pairs.push({ metal: m, pairs });
    if (ds.length === 6) {
      const joined = chelates(ds, near);
      const beside = joined.filter((g) => g.length > 1 && !pairs.some((p) => g.includes(p[0]) && g.includes(p[1])));
      // (two chelates in one plane, the two donors left across from each other: no hand)
      const left = ds.filter((d) => !beside.some((g) => g.includes(d)));
      const flat = beside.length === 2 && left.length === 2 && pairs.some((p) => p.every((x) => left.includes(x)));
      if (beside.length >= 2 && !flat) out.hands.push(el);
    }
  });
  return out;
}

/** The donors grouped by the ligand each is of: those joined by bonds that do not go through a metal. */
function chelates(ds: readonly number[], near: Around): number[][] {
  const seen = new Map<number, number>();
  return ds.flatMap((d) => {
    if (seen.has(d)) return [];
    const [walk, group] = [[d], [] as number[]];
    seen.set(d, d);
    for (const x of walk) {
      if (ds.includes(x)) group.push(x);
      for (const y of near[x]) if (!seen.has(y)) { seen.set(y, d); walk.push(y); }
    }
    return [group];
  });
}

/**
 * The single bonds joining two rings that their neighbours hold turned, each as an axis with the sense its places show: each end a flat ring atom - one of a double bond, or an N of three
 * bonds beside one, methaqualone's - three or more of the four places beside the bond bearing more than a hydrogen or a fluorine, which is
 * hardly larger and holds none, and the molecule with one turn another than with the other (`identity`).
 */
export function heldAxes(input: IdentityInput, places: readonly Place[]): Axial[] {
  const around: { to: number; order: number }[][] = input.atoms.map(() => []);
  for (const b of input.bonds) {
    around[b.a].push({ to: b.b, order: b.order });
    around[b.b].push({ to: b.a, order: b.order });
  }
  const bonded = (i: number) => around[i].some((n) => n.order === 2);
  const flat = (i: number, other: number) => around[i].length === 3 && (bonded(i) || (input.atoms[i].el === "N" && around[i].some((n) => n.to !== other && bonded(n.to))));
  const bears = (x: number) => around[x].length > 2 && !around[x].some((n) => input.atoms[n.to].el === "F");
  const joined = (p: number, q: number) => {
    const seen = new Set([p]);
    const walk = around[p].filter((n) => n.to !== q).map((n) => n.to);
    for (const x of walk) {
      if (x === q) return true;
      if (!seen.has(x)) { seen.add(x); walk.push(...around[x].map((n) => n.to)); }
    }
    return false;
  };
  const text = (x: Axial) => identity({ ...input, axes: [...(input.axes ?? []), x] }).text;
  return input.bonds.flatMap(({ a, b, order }): Axial[] => {
    if (order !== 1 || !flat(a, b) || !flat(b, a)) return [];
    const [p, q] = [a, b].map((e) => around[e].map((n) => n.to).filter((x) => x !== a && x !== b));
    if ([...p, ...q].filter(bears).length < 3 || joined(a, b)) return [];
    if (!ringOf(around, a, p[0], p[1]) || !ringOf(around, b, q[0], q[1])) return [];
    const { sense } = clearTurnAt(places[a], places[b], places[p[0]], places[q[0]]);
    if (!sense) return [];
    const one = (way: 1 | -1): Axial => ({ atoms: [a, b], refs: [p[0], q[0]], sense: way });
    return text(one(1)) !== text(one(-1)) ? [one(sense)] : [];
  });
}

/** Whether `x` and `y`, both on `e`, are joined by a way of their own: `e` in a ring with them. */
function ringOf(around: readonly (readonly { to: number }[])[], e: number, x: number, y: number): boolean {
  const seen = new Set([e, x]);
  const walk = [x];
  for (const i of walk) {
    if (i === y) return true;
    for (const n of around[i]) if (!seen.has(n.to)) { seen.add(n.to); walk.push(n.to); }
  }
  return false;
}
