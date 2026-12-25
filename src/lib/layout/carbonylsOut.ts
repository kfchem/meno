/**
 * The C=O of a large ring that is not a cyclic peptide's point out of it, where they mostly point in. A molecule is laid out as ever
 * first; then, for each such ring of it (engine.ts `carbonylsLaidOut`), in this order:
 * 1. Is it asked for? Only where more than half of the ring's own C=O lie in it as drawn, or a double bond given cis or trans is
 *    drawn turned (`carbonylsAsked`). One stray C=O is not worth another outline of a ring the eye knows.
 * 2. Which outlines are there? Those found with as few C=O pointing in as the ring leaves (ringClasses.ts `carbonylsOutOutlines`).
 * 3. Which of them can come to anything? Told by the outline alone, before anything is laid out on it (`mayBeBetter`).
 * 4. The molecule is laid out again in those left (`askedWay`), the best first, and the first whose finished drawing is better
 *    (`betterForCarbonyls`) is taken. None: the drawing stays as it was, to the coordinate.
 *
 * What a group costs pointing in, and so the ring's shape, goes by the ring and by the first atom of what stands on it, never by how
 * long a side chain is: tacrolimus and ascomycin, an allyl for an ethyl, are drawn alike.
 */
import type { Point } from "./geometry";
import { isName } from "./names";
import { isMetal, orderOf, type Molecule } from "./perceive";
import * as ownMath from "../ownMath";

/** What a group of more than one atom costs pointing into a large ring, a lone atom - a methyl, an OH - costing one. */
const LONGER = 3;

/** How much more uneven than before a drawing's bonds may be for a ring laid out again, in bonds. */
const MORE_UNEVEN = 0.05;

/**
 * How much of its room a ring keeps at least with its C=O turned out: it is not drawn narrower for them. It rests on one compound:
 * meridamycin's 27-membered ring, whose outlines with one C=O fewer in have 84 to 93 % of the room it is drawn with. In the rings
 * that do take a new outline the room is the same or more (100 to 114 %).
 */
const ROOM_KEPT = 0.95;

/** How much deeper than before a ring may be dented for a C=O out, in bonds. */
const DEEPER = 0.1;

/** What a group with a label further out than an OMe's lies in a ring for: an OAc, a CH2CHO - written out or as a name, alike. */
const LONG_INSIDE = 2;

/** How near an O pointing into a large ring may lie to a ring atom, in bonds. */
export const O_TO_RING = 0.95;

/** How many outlines a ring is laid out again in at most. */
export const WAYS_TRIED = 6;

/** What stands on ring atom `a`, off the ring: each group's first atom, no H and no metal. */
const groupsOn = (mol: Molecule, ring: readonly number[], a: number) => mol.neighbours[a].filter((b) => !ring.includes(b) && mol.el[b] !== "H" && !isMetal(mol.el[b]));

/** What the groups on a ring's atom cost pointing into it: each one, or `LONGER` where more hangs from its first atom - a name written on one atom, an OAc, but a Me, stands for more. */
export function groupsCost(mol: Molecule, ring: readonly number[], a: number): number {
  const lone = (b: number) => (isName(mol.el[b]) ? mol.el[b] === "Me" : mol.neighbours[b].every((c) => c === a || mol.el[c] === "H"));
  return groupsOn(mol, ring, a).reduce((s, b) => s + (lone(b) ? 1 : LONGER), 0);
}

/** How deep the deepest dent of a closed line of points is: how far inside its convex hull a point of it lies. */
export function deepestDent(pts: readonly Point[]): number {
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const sorted = [...pts].sort((p, q) => p.x - q.x || p.y - q.y);
  const half = (of: readonly Point[]) => {
    const h: Point[] = [];
    for (const p of of) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], p) <= 1e-9) h.pop();
      h.push(p);
    }
    return h.slice(0, -1);
  };
  const hull = [...half(sorted), ...half([...sorted].reverse())];
  const from = (p: Point) => Math.min(...hull.map((u, i) => ((v) => Math.abs(cross(u, v, p)) / (ownMath.hypot(v.x - u.x, v.y - u.y) || 1))(hull[(i + 1) % hull.length])));
  return Math.max(...pts.map(from));
}

/** The area in a closed line of points. */
const areaOf = (pts: readonly Point[]) => Math.abs(pts.reduce((s, p, i) => ((q) => s + p.x * q.y - q.x * p.y)(pts[(i + 1) % pts.length]), 0)) / 2;

/** Whether a point lies inside a closed line of points. */
function insideOf(pts: readonly Point[], c: Point): boolean {
  let odd = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [p, q] = [pts[i], pts[j]];
    if (p.y > c.y !== q.y > c.y && c.x < ((q.x - p.x) * (c.y - p.y)) / (q.y - p.y) + p.x) odd = !odd;
  }
  return odd;
}

/** A group on a large ring: the ring atom it stands `on`, its atoms, what it `costs` lying in the ring, and whether a label of it stands further out than an OMe's (`long`). */
type Group = { on: number; atoms: number[]; costs: number; long: boolean };

/** The groups on a large ring, what is fused on it apart: a methyl or an ethyl costs nothing, the O of a C=O, OH or OMe one, a longer group with a label in it `LONG_INSIDE`. */
function hangingOn(mol: Molecule, ring: readonly number[]): Group[] {
  const seen = new Set(ring);
  const groups: Group[] = [];
  for (const on of ring) {
    for (const b of groupsOn(mol, ring, on)) {
      if (seen.has(b) || mol.systemOf[b] === mol.systemOf[on]) continue;
      const atoms = [b];
      seen.add(b);
      for (const c of atoms) {
        for (const d of mol.neighbours[c]) {
          if (mol.el[d] === "H" || seen.has(d)) continue;
          seen.add(d);
          atoms.push(d);
        }
      }
      const labelled = atoms.filter((c) => mol.el[c] !== "C");
      const short = isName(mol.el[b]) ? /^(O|S)?Me$/.test(mol.el[b]) : labelled.length === 1 && labelled[0] === b && atoms.length <= 2;
      const long = labelled.length > 0 && !short;
      groups.push({ on, atoms, costs: long ? LONG_INSIDE : labelled.length ? 1 : 0, long });
    }
  }
  return groups;
}

/** What groups cost lying in a ring, together. */
const together = (groups: readonly Group[]) => groups.reduce((s, g) => s + g.costs, 0);

/** The C=O on a large ring: the O of each, and the ring atom it stands `on`. */
const carbonylsOf = (mol: Molecule, ring: readonly number[]) =>
  ring.flatMap((on) => groupsOn(mol, ring, on).filter((o) => mol.el[o] === "O" && mol.neighbours[o].length === 1 && orderOf(mol, on, o) === 2).map((o) => ({ on, o })));

/**
 * How a large ring reads in a finished drawing: double bonds turned; C=O whose O lies in it on a ring atom; C=O in it; its deepest
 * dent; what lies in it (`hangingOn`, a group in where any of its atoms is, and each label of what is fused on the ring); the ring
 * atoms whose long group does; the room in it, its area; and how far the molecule's most uneven bond is from the length of one.
 */
export type RingRead = { turned: number; near: number; carbonyls: number; dent: number; inside: number; long: number[]; area: number; uneven: number };

/** A ring as drawn (`RingRead`), its atoms where `at` has them. */
export function ringRead(mol: Molecule, ring: readonly number[], at: (a: number) => Point, turned: number): RingRead {
  const pts = ring.map(at);
  const lies = (a: number) => mol.el[a] !== "H" && insideOf(pts, at(a));
  const carbonyls = carbonylsOf(mol, ring).filter(({ o }) => lies(o));
  const near = carbonyls.filter(({ on, o }) => ring.some((c, i) => c !== on && ownMath.hypot(pts[i].x - at(o).x, pts[i].y - at(o).y) < O_TO_RING - 1e-3));
  const groups = hangingOn(mol, ring);
  const within = groups.filter((g) => g.atoms.some(lies));
  const own = new Set([...ring, ...groups.flatMap((g) => g.atoms)]);
  const fused = mol.el.filter((el, a) => !own.has(a) && el !== "C" && lies(a));
  return {
    turned,
    near: near.length,
    carbonyls: carbonyls.length,
    dent: deepestDent(pts),
    inside: together(within) + fused.length,
    long: within.filter((g) => g.long).map((g) => g.on),
    area: areaOf(pts),
    uneven: Math.max(...mol.bonds.map(({ a, b }) => Math.abs(ownMath.hypot(at(a).x - at(b).x, at(a).y - at(b).y) - 1))),
  };
}

/** Whether a ring as drawn is asked for another outline: a double bond turned, or more than half of its own C=O in it. */
export const carbonylsAsked = (mol: Molecule, ring: readonly number[], drawn: RingRead) => drawn.turned > 0 || drawn.carbonyls * 2 > carbonylsOf(mol, ring).length;

/**
 * An outline a large ring may be laid out in, atom by atom, as it reads by itself: which of its corners point out, double bonds turned,
 * corners missed that a small ring on it is held by, C=O on a ring atom, C=O pointing in, its deepest dent; and whether an even ring
 * is opened off the lattice in it.
 */
export type Outlined = { shape: Point[]; convex: boolean[]; turned: number; missed: number; near: number; carbonyls: number; dent: number; opened: boolean };

/**
 * Whether a ring's drawing in an outline can be better than the one before it (`betterForCarbonyls`), told by the outline alone: the
 * ring is drawn as its outline is, and what stands on a corner pointing in lies in it. One that misses a corner held for a small ring
 * would not be drawn so at all; an even ring is opened off the lattice to set a double bond right alone, never for a C=O.
 */
export function mayBeBetter(mol: Molecule, ring: readonly number[], way: Outlined, before: RingRead): boolean {
  if (way.missed) return false;
  if (way.turned !== before.turned) return way.turned < before.turned;
  if (way.opened) return false;
  const within = hangingOn(mol, ring).filter((g) => !way.convex[ring.indexOf(g.on)]);
  return outBetter({ ...way, inside: together(within), long: within.filter((g) => g.long).map((g) => g.on), area: areaOf(way.shape) }, before);
}

/**
 * Whether a ring's finished drawing is taken for the one before it: its bonds as even, and fewer of its double bonds turned; or as
 * many, and its C=O out better (`outBetter`).
 */
export function betterForCarbonyls(now: RingRead, before: RingRead): boolean {
  if (now.uneven > before.uneven + MORE_UNEVEN) return false;
  return now.turned === before.turned ? outBetter(now, before) : now.turned < before.turned;
}

/**
 * Whether fewer of a ring's C=O are in, and at no cost: no more of them on a ring atom, as much room in the ring, no new dent, no more
 * lying in it, and no long group in it that was not (josamycin's CH2CHO).
 */
function outBetter(now: Omit<RingRead, "turned" | "uneven">, before: RingRead): boolean {
  return (
    now.carbonyls < before.carbonyls &&
    now.near <= before.near &&
    now.area >= before.area * ROOM_KEPT &&
    now.dent <= before.dent + DEEPER &&
    now.inside <= before.inside &&
    now.long.every((a) => before.long.includes(a))
  );
}

/** The one outline a large ring is laid out in while `run` runs, in place of its ways (ringSystem.ts `macrocycleWays`): `askedWay.of` a ring gives it. */
export function askedWay<T>(ring: readonly number[], shape: readonly Point[], run: () => T): T {
  const was = asked;
  asked = { ring: new Set(ring), at: new Map(ring.map((a, i) => [a, shape[i]])) };
  try {
    return run();
  } finally {
    asked = was;
  }
}
let asked: { ring: ReadonlySet<number>; at: ReadonlyMap<number, Point> } | null = null;
askedWay.of = (ring: readonly number[]): Point[] | null => (asked && asked.ring.size === ring.length && ring.every((a) => asked!.ring.has(a)) ? ring.map((a) => asked!.at.get(a)!) : null);
