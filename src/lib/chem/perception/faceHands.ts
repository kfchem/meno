/**
 * Which face of a ring its metal is on (IUPAC, *Basic terminology of stereochemistry* (1996), *planar chirality*): a ring bound face-on
 * through all its atoms, with unlike groups on it, is another compound with its metal on the other face - (o-methylanisole)Cr(CO)3, a
 * ferrocene with two unlike groups on one ring.
 *
 * A drawing says it by the edge in front (docs/LAYOUT-2D.md, section 7, *Which face the metal is on*): the bonds of the ring drawn bold
 * and as wedges broad toward the reader, as Haworth drew rings, else the depth its atoms are kept with - and the metal above or below.
 * A ring drawn flat, with neither, says nothing, and nothing is made up for it. Pure.
 */
import { symmetryClasses } from "./symmetry";
import * as ownMath from "../../ownMath";
import type { ChemGraph } from "./graph";
import { faceOnSystems, type FaceOnAtom, type FaceOnBond } from "./faceOn";

/** One such ring, by its atoms in order round it: `sense` 1 where that order runs against the clock seen from `metal`, -1 where with it. */
export type FaceHand = { metal: number; ring: number[]; sense: 1 | -1 };

/** A bond as a ring in perspective may be drawn: bold, both its ends in front; a wedge, narrow at the end further off. */
export type EdgeDrawn = { a: number; b: number; display?: string; stereo?: string; narrow?: number };

/** The least of the way from a ring's middle to its metal that goes up or down the way the ring is seen, for the ring to be seen from one face: a third. */
const ACROSS = 1 / 3;
/** The least a ring's area is, of its reach squared, for its atoms to run one way round. */
const OPEN = 0.05;

type Seen = { x: number; y: number; z?: number | null };

/** `atoms` in order round the one ring they make by `next`, what each is bonded to; null where they make none, or more than one. */
export function roundRing(atoms: readonly number[], next: (a: number) => readonly number[]): number[] | null {
  const own = new Set(atoms);
  const beside = (a: number) => next(a).filter((b) => own.has(b));
  if (own.size < 4 || atoms.some((a) => beside(a).length !== 2)) return null;
  const ring = [atoms[0], beside(atoms[0])[0]];
  while (ring.length < own.size) {
    const [before, last] = ring.slice(-2);
    const on = beside(last).find((b) => b !== before)!;
    if (on === ring[0]) return null;
    ring.push(on);
  }
  return ring;
}

/** The rings of a structure bound to a metal face-on through all their atoms, each in order round, by the atoms' places in it. */
export function ringsFaceOn(atoms: readonly FaceOnAtom[], bonds: readonly FaceOnBond[]): { metal: number; ring: number[] }[] {
  const systems = faceOnSystems(atoms, bonds);
  if (!systems.length) return [];
  const next = new Map<number, number[]>();
  for (const b of bonds) if (!b.endpoints?.length) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) next.set(p, [...(next.get(p) ?? []), q]);
  return systems.flatMap(({ metal, atoms: own }) => {
    const ring = roundRing(own, (a) => next.get(a) ?? []);
    return ring ? [{ metal, ring }] : [];
  });
}

/** Those of `rings` whose groups make their two faces unlike, in `graph`: its stars each with the ring it stands for. */
export function ringsUnlike<R extends { ring: readonly number[] }>(graph: Pick<ChemGraph, "atoms" | "bonds">, rings: readonly R[]): R[] {
  if (!rings.length) return [];
  const like = likeRound(graph, rings.map((r) => r.ring));
  return rings.filter((r) => unlikeRound(r.ring.map((a) => like[a])));
}

/** Whether a ring, by what each of its atoms is like (`like`, in order round it), is another seen from its other face. */
export function unlikeRound(like: readonly number[]): boolean {
  const n = like.length;
  return !like.some((_, turn) => like.every((c, k) => c === like[(turn - k + 2 * n) % n]));
}

/**
 * What each atom of `graph` is like, for `unlikeRound`: the bonds of the rings bound face-on (`rings`) all alike and their atoms
 * uncharged - which of a ring's double bonds a drawing shows says nothing of it.
 */
export function likeRound(graph: Pick<ChemGraph, "atoms" | "bonds">, rings: readonly (readonly number[])[]): number[] {
  const of = new Map<number, Set<number>>();
  rings.forEach((ring) => {
    const own = new Set(ring);
    for (const a of ring) of.set(a, own);
  });
  return symmetryClasses({
    atoms: graph.atoms.map((a, i) => (of.has(i) ? { ...a, charge: 0 } : a)),
    bonds: graph.bonds.map((b) => {
      if (!of.get(b.a)?.has(b.b)) return b;
      const { stereo: _stereo, ...rest } = b as typeof b & { stereo?: unknown };
      return { ...rest, order: 1 };
    }),
  } as Parameters<typeof symmetryClasses>[0]);
}

/** The atoms of `ring` in front by its edges as they are drawn: a bold bond's two, a wedge's at its broad end. Null where none is, or all are. */
export function frontDrawn(ring: readonly number[], edges: readonly EdgeDrawn[]): Set<number> | null {
  const own = new Set(ring);
  const front = new Set<number>();
  for (const b of edges) {
    if (!own.has(b.a) || !own.has(b.b)) continue;
    if (b.display === "bold") [b.a, b.b].forEach((a) => front.add(a));
    else if (b.display === "wedge" || (!b.display && b.stereo === "up")) front.add((b.narrow ?? b.a) === b.a ? b.b : b.a);
  }
  return front.size && front.size < ring.length ? front : null;
}

/** The atoms of `ring` behind by its edges as they are drawn: a hashed wedge's at its broad end, where nothing is drawn in front. Null where none is, or all are. */
export function backDrawn(ring: readonly number[], edges: readonly EdgeDrawn[]): Set<number> | null {
  if (frontDrawn(ring, edges)) return null;
  const own = new Set(ring);
  const back = new Set(edges.flatMap((b) => (own.has(b.a) && own.has(b.b) && !b.display && b.stereo === "down" ? [(b.narrow ?? b.a) === b.a ? b.b : b.a] : [])));
  return back.size && back.size < ring.length ? back : null;
}

/** How far each atom of `ring` is kept nearer the reader than their middle; 0 for each where no depth is kept. */
export function overMiddle(ring: readonly number[], at: (a: number) => { z?: number | null }): number[] {
  const depths = ring.map((a) => at(a).z ?? 0);
  const mean = depths.reduce((s, z) => s + z, 0) / ring.length;
  return depths.map((z) => (Math.abs(z - mean) < 1e-6 ? 0 : z - mean));
}

/**
 * Which way `ring`'s order runs seen from its metal, as a drawing shows it: `at`, each atom's place (y up the page) and depth; `edges`, the
 * bonds as they are drawn. Null where the drawing does not say.
 */
export function senseDrawn(ring: readonly number[], metal: number, at: (a: number) => Seen, edges: readonly EdgeDrawn[]): 1 | -1 | null {
  const c = middle(ring, at);
  // (the way the ring comes toward the reader: to the atoms in front, away from those behind, else along the depths its atoms are kept with)
  const front = frontDrawn(ring, edges);
  const back = backDrawn(ring, edges);
  const near = front ? ring.map((a) => (front.has(a) ? 1 : 0)) : back ? ring.map((a) => (back.has(a) ? -1 : 0)) : overMiddle(ring, at);
  let [gx, gy] = [0, 0];
  ring.forEach((a, k) => {
    gx += near[k] * (at(a).x - c.x);
    gy += near[k] * (at(a).y - c.y);
  });
  return senseSeen(ring, metal, at, { x: gx, y: gy });
}

/**
 * Whether the depth `ring`'s atoms are kept with shows its metal on the other face than its edge in front, as it is drawn, does. The edge is
 * what the page shows, and holds: a page of an earlier version that turned a ring over kept its edge where it was and turned its depth, and
 * an edge put on a ring's other side by hand leaves the depth as it was.
 */
export function depthAgainstEdge(ring: readonly number[], metal: number, at: (a: number) => Seen, edges: readonly EdgeDrawn[]): boolean {
  const [drawn, kept] = [senseDrawn(ring, metal, at, edges), senseDrawn(ring, metal, at, [])];
  return drawn != null && kept != null && drawn !== kept;
}

/** Which way `ring`'s order runs seen from its metal, the ring nearer the reader toward `front` on the page; null where that shows no face. */
export function senseSeen(ring: readonly number[], metal: number, at: (a: number) => Seen, front: { x: number; y: number }): 1 | -1 | null {
  const c = middle(ring, at);
  const m = at(metal);
  const d = { x: m.x - c.x, y: m.y - c.y };
  let area = 0;
  let reach = 0;
  ring.forEach((a, k) => {
    const [p, q] = [at(a), at(ring[(k + 1) % ring.length])];
    area += ((p.x - c.x) * (q.y - c.y) - (q.x - c.x) * (p.y - c.y)) / 2;
    reach = Math.max(reach, (p.x - c.x) * (p.x - c.x) + (p.y - c.y) * (p.y - c.y));
  });
  const along = front.x * d.x + front.y * d.y;
  if (Math.abs(area) < OPEN * reach || !(Math.abs(along) > ACROSS * ownMath.hypot(front.x, front.y) * ownMath.hypot(d.x, d.y))) return null;
  // (the ring's plane rises toward the reader along `front`: its normal, by the order's right hand, against the way to the metal)
  return area > 0 === along > 0 ? -1 : 1;
}

function middle(ring: readonly number[], at: (a: number) => Seen): { x: number; y: number } {
  return { x: ring.reduce((s, a) => s + at(a).x, 0) / ring.length, y: ring.reduce((s, a) => s + at(a).y, 0) / ring.length };
}

/** The same ring's sense told in another order of its atoms: turned where that order runs the other way round. */
export function senseInOrder(face: FaceHand, ring: readonly number[]): 1 | -1 {
  const n = ring.length;
  const k = ring.indexOf(face.ring[0]);
  return ring[(k + 1) % n] === face.ring[1] ? face.sense : face.sense === 1 ? -1 : 1;
}

/**
 * Which way `ring`'s order runs seen from `metal` as the configuration of its atom `a` has it (`t`: its four neighbours, -1 its hydrogen,
 * and the volume they span, as lib/chem/smiles gives them): null where the metal and the two atoms beside it are not three of the four.
 */
export function senseMarked(ring: readonly number[], metal: number, a: number, t: { neighbours: readonly number[]; volume: 1 | -1 }): 1 | -1 | null {
  const k = ring.indexOf(a);
  const [before, after] = [ring[(k + ring.length - 1) % ring.length], ring[(k + 1) % ring.length]];
  if (k < 0 || t.neighbours.length !== 4 || ![metal, before, after].every((x) => t.neighbours.includes(x))) return null;
  // (the volume of the atom before, the one after and the metal, seen from the fourth: below nought where the ring runs against the clock
  //  from the metal)
  const rest = t.neighbours.find((x) => x !== metal && x !== before && x !== after)!;
  const order = [before, after, metal, rest].map((x) => t.neighbours.indexOf(x));
  let odd = false;
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (order[i] > order[j]) odd = !odd;
  return odd === t.volume > 0 ? 1 : -1;
}

/** Which way `ring`'s order runs seen from its metal, by its atoms' places in space; null where the metal lies in the ring's plane. */
export function senseInSpace(ring: readonly number[], metal: number, at: (a: number) => { x: number; y: number; z: number }): 1 | -1 | null {
  const ps = ring.map(at);
  const mid = { x: 0, y: 0, z: 0 };
  for (const p of ps) [mid.x, mid.y, mid.z] = [mid.x + p.x / ps.length, mid.y + p.y / ps.length, mid.z + p.z / ps.length];
  // (the ring's normal, by its order's right hand)
  let [nx, ny, nz] = [0, 0, 0];
  ps.forEach((p, k) => {
    const q = ps[(k + 1) % ps.length];
    const [a, b] = [{ x: p.x - mid.x, y: p.y - mid.y, z: p.z - mid.z }, { x: q.x - mid.x, y: q.y - mid.y, z: q.z - mid.z }];
    nx += a.y * b.z - a.z * b.y;
    ny += a.z * b.x - a.x * b.z;
    nz += a.x * b.y - a.y * b.x;
  });
  const m = at(metal);
  const d = { x: m.x - mid.x, y: m.y - mid.y, z: m.z - mid.z };
  const along = nx * d.x + ny * d.y + nz * d.z;
  const size = Math.sqrt(nx * nx + ny * ny + nz * nz) * Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
  return Math.abs(along) > ACROSS * size ? (along > 0 ? 1 : -1) : null;
}
