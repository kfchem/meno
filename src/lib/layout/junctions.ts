/**
 * Ring junctions eased: an atom where three ring bonds meet, drawn with two of
 * them more than 150 degrees apart, drawn in - with the bare ring atoms next to
 * it - by the least move that brings every pair of its bonds to 150 or less.
 *
 * Where a large ring or a bridge runs through an atom that small rings hold
 * (vinblastine's nine-membered ring through its piperidine), the small rings are
 * laid regular and the large ring or the bridge takes the strain (IUPAC 2008,
 * GR-3.3.4); what can be left at the atom where they meet is a T - two
 * of its bonds nearly in line, the third between them - which reads as one bond
 * running on and a branch, not as three rings meeting. This step opens it,
 * locally, after the system is placed: the junction atom moves toward the
 * neighbour across its widest gap until its bonds stand as a Y, and the bare
 * ring atoms beside it (two bonds each, single, nothing hanging from them) move
 * with it as they must. The move is the least that does it, and is made only
 * where it keeps the junction's bonds between 0.8 and 1.3 of a bond and every
 * other bond moved there or no further out than it was; puts no two atoms
 * nearer than 0.75 of a bond and crosses no bond (none more than before); bends
 * no bare atom sharper than a right angle; keeps each angle of a small ring
 * within 10 degrees of regular where it was drawn so, and no further off where
 * it was not (a bridge drawn inside its ring); and opens no other atom past
 * 150 degrees, or past what it was. Where no such move exists the atom is left as it is
 * (strychnine's N, whose Y would shorten its bond to its CH to about 0.6).
 *
 * Only in a system with a ring of nine or more, or two rings bridged across
 * each other, and none of its large rings drawn by its class (a macrolide, a
 * cyclic peptide, a crown: their outlines are their own), nor drawn as one
 * ring with a bridge across its inside (`drawnAcross`). Not eased: an atom
 * of a three-membered ring (a regular triangle fused on a regular ring gives
 * the sum of their angles, by construction), and a bridgehead of two
 * six-membered rings sharing two bonds (two hexagons fused so: 120 and 60).
 */

import type { Molecule, RingSystem } from "./perceive";
import { orderOf } from "./perceive";
import { byStructure } from "./ranks";
import { ringClass } from "./ringClasses";
import { bridgedRings, drawnAcross } from "./ringSystem";
import { cross, dist, segmentsCross, sub, type Point } from "./geometry";

/** The widest two bonds of a junction may be drawn apart, in radians: 150 degrees. */
const WIDEST = (150 * Math.PI) / 180;
/** A junction's bonds, as a fraction of a bond: from this ... */
const SHORTEST = 0.8;
/** ... to this. */
const LONGEST = 1.3;
/** Two atoms not bonded, no nearer than this (a fraction of a bond). */
const NEAREST = 0.75;
/** A bare ring atom next to a moved one, bent no sharper than this (or than it was). */
const SHARPEST = Math.PI / 2;
/** How far a small ring's angles may be moved off regular: 10 degrees. */
const TEN = (10 * Math.PI) / 180;
/** How far a junction is pushed in, to start the search from (a fraction of a bond). */
const PUSH = 0.3;
/** How far along a path of bare atoms from the junction the move reaches. */
const REACH = 2;
/** The eight ways one atom is tried moved, each step. */
const WAYS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2],
  [-Math.SQRT1_2, -Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2],
  [-Math.SQRT1_2, Math.SQRT1_2],
] as const;

/** The directions from `a` to each of `around` in `pos`, each in [0, 2pi), sorted. */
function directions(pos: ReadonlyMap<number, Point>, a: number, around: readonly number[]): number[] {
  const at = pos.get(a)!;
  return around
    .map((b) => {
      const p = pos.get(b)!;
      const t = Math.atan2(p.y - at.y, p.x - at.x);
      return t < 0 ? t + 2 * Math.PI : t;
    })
    .sort((p, q) => p - q);
}

/** The widest gap between an atom's bonds, going round (`directions`). */
function widestGap(t: readonly number[]): number {
  return Math.max(...t.map((v, k) => (k + 1 < t.length ? t[k + 1] - v : t[0] + 2 * Math.PI - v)));
}

/** The widest angle between two of an atom's bonds, the shorter way round (`directions`). */
function widestPair(t: readonly number[]): number {
  let w = 0;
  for (let i = 0; i < t.length; i++)
    for (let j = i + 1; j < t.length; j++) {
      const d = t[j] - t[i];
      w = Math.max(w, Math.min(d, 2 * Math.PI - d));
    }
  return w;
}

/** A regular polygon's angle, `n` sides. */
const regular = (n: number) => Math.PI - (2 * Math.PI) / n;

/** The atom's heavy neighbours. */
const heavyAround = (mol: Molecule, a: number) => mol.neighbours[a].filter((b) => mol.el[b] !== "H");

/** Whether every bond of the atom is single. */
const plain = (mol: Molecule, a: number) => mol.neighbours[a].every((b) => orderOf(mol, a, b) === 1);

/** Whether the atom is in a three-membered ring. */
const inThree = (mol: Molecule, a: number) => mol.ringsOf[a].some((r) => mol.rings[r].length === 3);

/** Whether `a` is an end of the two bonds two six-membered rings of the system share (two hexagons so fused: 120 and 60 there). */
function hexagonsBridgehead(mol: Molecule, sys: RingSystem, a: number): boolean {
  const six = sys.rings.map((r) => mol.rings[r]).filter((r) => r.length === 6 && r.includes(a));
  for (let i = 0; i < six.length; i++)
    for (let j = i + 1; j < six.length; j++) {
      const shared = six[i].filter((v) => six[j].includes(v));
      if (shared.length !== 3) continue;
      const k = six[i].indexOf(a);
      const n = six[i].length;
      if (!shared.includes(six[i][(k + 1) % n]) || !shared.includes(six[i][(k + n - 1) % n])) return true;
    }
  return false;
}

/**
 * Whether a system's junctions are this step's (the header): a ring of nine or more, or two bridged, none of nine or more drawn by
 * its class, and not a ring drawn with a bridge across its inside (`drawnAcross`: its angles and directions stay as laid).
 */
function ownsJunctions(mol: Molecule, sys: RingSystem): boolean {
  const rings = sys.rings.map((r) => mol.rings[r]);
  if (rings.some((r) => r.length >= 9 && ringClass(mol, r) !== "other") || drawnAcross(mol, sys)) return false;
  return rings.some((r) => r.length >= 9) || bridgedRings(rings);
}

/**
 * The junctions of a placed ring system opened too wide: atoms with three heavy
 * neighbours, each in the system by a ring bond, every bond single, two of the
 * three bonds drawn more than 150 degrees apart - not in a three-membered ring,
 * not a bridgehead of two hexagons fused on two bonds.
 */
function openJunctions(mol: Molecule, sys: RingSystem, pos: ReadonlyMap<number, Point>): number[] {
  const inSys = new Set(sys.atoms);
  return sys.atoms.filter((a) => {
    const around = heavyAround(mol, a);
    if (around.length !== 3 || !around.every((b) => inSys.has(b) && mol.ringBonds.has(a < b ? `${a},${b}` : `${b},${a}`))) return false;
    if (!plain(mol, a) || inThree(mol, a) || hexagonsBridgehead(mol, sys, a)) return false;
    return widestPair(directions(pos, a, around)) > WIDEST + 1e-9;
  });
}

/** A bare ring atom: two heavy neighbours, both in the system, single bonds, uncharged, not in a three-membered ring. */
function bare(mol: Molecule, inSys: ReadonlySet<number>, a: number): boolean {
  const around = heavyAround(mol, a);
  return around.length === 2 && around.every((b) => inSys.has(b)) && plain(mol, a) && !inThree(mol, a) && mol.charge[a] === 0;
}

/** The atoms moved to ease these junctions: the junctions, and the bare ring atoms on each path out of them, up to `REACH` of them. */
function movableFor(mol: Molecule, inSys: ReadonlySet<number>, junctions: readonly number[]): number[] {
  const out = new Set(junctions);
  for (const j of junctions)
    for (const first of heavyAround(mol, j)) {
      let [from, at] = [j, first];
      for (let k = 0; k < REACH && bare(mol, inSys, at) && !out.has(at); k++) {
        out.add(at);
        const next = heavyAround(mol, at).find((b) => b !== from)!;
        [from, at] = [at, next];
      }
    }
  return [...out];
}

/**
 * A placed ring system's places with its junctions opened too wide eased
 * (the header), where a move that does it exists; the same map where none is
 * open or none can be eased. All of them together where they can be - two
 * junctions a bare atom apart move it both ways - else each alone, in the
 * order of the structure.
 */
export function junctionsEased(mol: Molecule, sys: RingSystem, pos: Map<number, Point>): Map<number, Point> {
  if (!ownsJunctions(mol, sys)) return pos;
  const open = openJunctions(mol, sys, pos);
  if (!open.length) return pos;
  open.sort(byStructure(mol));
  const together = ease(mol, sys, pos, open);
  if (together) return together;
  let now = pos;
  for (const j of open) now = ease(mol, sys, now, [j]) ?? now;
  return now;
}

/**
 * The least move of the junctions' movable atoms that eases them (`junctionsEased`),
 * or null: a search from where they are, and from the junctions pushed in, each
 * step the move of one atom that does best, until no step of a few
 * thousandths of a bond does better.
 */
function ease(mol: Molecule, sys: RingSystem, pos: Map<number, Point>, junctions: readonly number[]): Map<number, Point> | null {
  const inSys = new Set(sys.atoms);
  const movable = movableFor(mol, inSys, junctions).sort(byStructure(mol));
  const moving = new Set(movable);
  const aroundOf = new Map(sys.atoms.map((a) => [a, heavyAround(mol, a).filter((b) => inSys.has(b))]));
  const at = (p: ReadonlyMap<number, Point>, a: number) => p.get(a)!;
  const angle = (p: ReadonlyMap<number, Point>, u: number, a: number, v: number) => {
    const [x, y] = [sub(at(p, u), at(p, a)), sub(at(p, v), at(p, a))];
    return Math.abs(Math.atan2(cross(x, y), x.x * y.x + x.y * y.y));
  };
  // the bonds touching a moved atom - each kept from 0.8 to 1.3 of a bond, a junction's brought there, the rest no further out than
  // they were - and every bond of the system, for crossings
  const bonds: [number, number][] = [];
  for (const a of sys.atoms) for (const b of aroundOf.get(a)!) if (a < b) bonds.push([a, b]);
  const touched = bonds.flatMap(([a, b], i) => (moving.has(a) || moving.has(b) ? [i] : []));
  const touches = new Set(touched);
  const lengthsAllowed = touched.map((i) => {
    const l = dist(at(pos, bonds[i][0]), at(pos, bonds[i][1]));
    return bonds[i].some((a) => junctions.includes(a)) ? [SHORTEST, LONGEST] : [Math.min(SHORTEST, l), Math.max(LONGEST, l)];
  });
  // the atoms whose angles a move changes: one with three bonds or more opened no wider than it was or 150 (an atom of a
  // three-membered ring too, whose widest pair is its two rings' angles added); a bare one bent no sharper than a right angle, or
  // than it was
  const near = [...new Set(movable.flatMap((a) => [a, ...aroundOf.get(a)!]))].filter((a) => !junctions.includes(a));
  const spread = near.filter((a) => aroundOf.get(a)!.length >= 3 && heavyAround(mol, a).length === aroundOf.get(a)!.length && plain(mol, a));
  const spreadAllowed = spread.map((a) => Math.max(WIDEST, widestPair(directions(pos, a, aroundOf.get(a)!))));
  const bends = near.filter((a) => aroundOf.get(a)!.length === 2);
  const bentAllowed = bends.map((a) => Math.min(SHARPEST, angle(pos, aroundOf.get(a)![0], a, aroundOf.get(a)![1])));
  // the small rings a move bends: each angle kept within 10 degrees of its regular angle where drawn so, else no further off it
  // than it was (a bridge drawn inside its ring, two hexagons so fused: their angles are their own)
  const sysRings = sys.rings.map((r) => mol.rings[r]);
  const anglesOf = (p: ReadonlyMap<number, Point>, r: readonly number[]) => r.map((a, k) => angle(p, r[(k + r.length - 1) % r.length], a, r[(k + 1) % r.length]));
  const small = sysRings.filter((r) => r.length <= 7 && r.some((a) => moving.has(a)));
  const offAllowed = small.map((r) => anglesOf(pos, r).map((t) => Math.max(TEN, Math.abs(t - regular(r.length)))));

  // the faults weighed, each as far past its bound as it is (0 within it)
  const faults = (p: ReadonlyMap<number, Point>) => {
    const f = { bounds: 0, near: 0, crossings: 0 };
    touched.forEach((i, k) => {
      const l = dist(at(p, bonds[i][0]), at(p, bonds[i][1]));
      f.bounds += Math.max(0, lengthsAllowed[k][0] - l) + Math.max(0, l - lengthsAllowed[k][1]);
    });
    spread.forEach((a, k) => (f.bounds += Math.max(0, widestPair(directions(p, a, aroundOf.get(a)!)) - spreadAllowed[k])));
    bends.forEach((a, k) => (f.bounds += Math.max(0, bentAllowed[k] - angle(p, aroundOf.get(a)![0], a, aroundOf.get(a)![1]))));
    small.forEach((r, k) => anglesOf(p, r).forEach((t, i) => (f.bounds += Math.max(0, Math.abs(t - regular(r.length)) - offAllowed[k][i]))));
    // (each pair once)
    for (const a of movable)
      for (const b of sys.atoms) {
        if (b === a || aroundOf.get(a)!.includes(b) || (moving.has(b) && b < a)) continue;
        f.near += Math.max(0, NEAREST - dist(at(p, a), at(p, b)));
      }
    for (const i of touched)
      for (let k = 0; k < bonds.length; k++) {
        const [[a, b], [c, d]] = [bonds[i], bonds[k]];
        if (a === c || a === d || b === c || b === d || (touches.has(k) && k < i)) continue;
        if (segmentsCross(at(p, a), at(p, b), at(p, c), at(p, d))) f.crossings++;
      }
    return f;
  };
  const before = faults(pos);
  // what a move leaves short of eased - a gap round a junction past 150 degrees - and adds to the faults the drawing had
  const short = (p: ReadonlyMap<number, Point>) => junctions.reduce((s, j) => s + Math.max(0, widestGap(directions(p, j, aroundOf.get(j)!)) - WIDEST), 0);
  const added = (p: ReadonlyMap<number, Point>) => {
    const f = faults(p);
    return f.bounds + Math.max(0, f.near - before.near) + Math.max(0, f.crossings - before.crossings);
  };
  const moved = (p: ReadonlyMap<number, Point>) => movable.reduce((s, a) => s + dist(at(p, a), at(pos, a)) ** 2, 0);
  const cost = (p: ReadonlyMap<number, Point>) => moved(p) + 100 * (short(p) + added(p));

  // (pushed in: toward the neighbour across its widest gap)
  const pushed = new Map(pos);
  for (const j of junctions) {
    const around = aroundOf.get(j)!;
    const t = directions(pos, j, around);
    const g = t.map((v, k) => (k + 1 < t.length ? t[k + 1] - v : t[0] + 2 * Math.PI - v));
    const towards = t[(g.indexOf(Math.max(...g)) + 2) % 3];
    const o = at(pos, j);
    pushed.set(j, { x: o.x + PUSH * Math.cos(towards), y: o.y + PUSH * Math.sin(towards) });
  }
  let best: Map<number, Point> | null = null;
  let least = Infinity;
  for (const start of [new Map(pos), pushed]) {
    let p = start;
    let c = cost(p);
    for (let step = 0.16; step > 0.004; ) {
      let found: Map<number, Point> | null = null;
      let fc = c;
      for (const a of movable)
        for (const [dx, dy] of WAYS) {
          const q = new Map(p);
          const o = at(p, a);
          q.set(a, { x: o.x + step * dx, y: o.y + step * dy });
          const qc = cost(q);
          if (qc < fc - 1e-12) [found, fc] = [q, qc];
        }
      if (found) [p, c] = [found, fc];
      else step /= 2;
    }
    if (short(p) > 1e-9 || added(p) > 1e-9) continue;
    const m = moved(p);
    if (m < least - 1e-12) [best, least] = [p, m];
  }
  return best;
}
