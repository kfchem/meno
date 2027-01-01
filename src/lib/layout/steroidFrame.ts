/**
 * A steroid laid as the steroid rules orient it (3S-1.4; docs/LAYOUT-2D.md, *Reading order*): rings A and B a level row, B to the right of
 * A; C above and to the right of B; D to the right of C - so C-3 lies at the far lower left and C-17 at the upper right, whatever hangs
 * from it. The skeleton and its numbering are the core's (`Molecule.steroids`); here only where its rings lie.
 *
 * Of the ways a piece is grown and set right, only those that lay each of its steroids so go on - or all, where none does. The frame
 * is chosen by the skeleton before anything that hangs from it is weighed: a sugar on its O at C-3, a side chain on C-17, a group that
 * crowds another is set right within it, never by turning the skeleton round. And C-18 and C-19, the angular carbons, stand straight up
 * from C-13 and C-10 as the skeleton sets them: what crowds one of them is moved, never the methyl (`angularCarbons`).
 */
import { sideAtoms, stretchSide, turnSide, type Grown } from "./assemble";
import { dist } from "./geometry";
import * as ownMath from "../ownMath";
import type { Molecule } from "./perceive";
import type { Flaws } from "./engine";
import { STEROID_RINGS, type Steroid } from "../chem/perception/steroids";

/** How far a ring's step to the next may be from the rule's, in degrees, and the steroid still lie so: under half of the lattice's turn of 30. */
export const STEROID_WITHIN = 12;

/** The direction from one point to another, in degrees anticlockwise from the right, the page's y up. */
const towards = (p: { x: number; y: number }, q: { x: number; y: number }) => (ownMath.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;

/** How far apart two directions are, in degrees. */
const apart = (u: number, v: number) => Math.abs(((u - v + 540) % 360) - 180);

/**
 * Whether a steroid lies as the rules orient it: from A's middle to B's level, from B's to C's 60 degrees up. Ring D, fused to C at C-13
 * and C-14, then lies to the right of C, as the skeleton's bonds put it.
 */
export function liesAsSteroid(s: Steroid, pos: Grown): boolean {
  const [a, b, c] = STEROID_RINGS.slice(0, 3).map((ring) => {
    const at = ring.map((k) => pos.get(s.at[k - 1])!);
    return { x: at.reduce((t, p) => t + p.x, 0) / at.length, y: at.reduce((t, p) => t + p.y, 0) / at.length };
  });
  return apart(towards(a, b), 0) < STEROID_WITHIN && apart(towards(b, c), 60) < STEROID_WITHIN;
}

/** The steroids of a piece. */
export function steroidsIn(mol: Molecule, piece: readonly number[]): Steroid[] {
  const here = new Set(piece);
  return mol.steroids.filter((s) => here.has(s.at[0]));
}

/** Of drawings of a piece, those that lay each of its steroids as the rules orient it - all of them, where none does, or it has none. */
export function steroidsLaid<T extends { pos: Grown }>(steroids: readonly Steroid[], drawings: T[]): T[] {
  if (!steroids.length) return drawings;
  const laid = drawings.filter((c) => steroids.every((s) => liesAsSteroid(s, c.pos)));
  return laid.length ? laid : drawings;
}

/** The angular carbons of a piece's steroids, C-18 and C-19, where it has them: held where the skeleton sets them. */
export function angularCarbons(steroids: readonly Steroid[]): number[] {
  return steroids.flatMap((s) => [s.c18, s.c19].filter((a) => a >= 0));
}

/**
 * The turns tried of a group that crowds C-18 or C-19, about the skeleton's atom it hangs from, in degrees either way: at most 30, as
 * far as a six-membered ring's atom with one group out may be turned off its bisector and not be opened past 150 degrees (GR-4.2.1;
 * docs/LAYOUT-2D.md, *Not opened past 150 degrees*).
 */
const TURNS = [0, 10, -10, 20, -20, 30, -30];

/** How much longer the bond to C-18 or C-19 is tried, in bond lengths: as untangling draws a bond longer at a time, the carbon still upright. */
const ANGULAR_LONGER = [0, 0.3];

/** The directions tried of the group C-18 or C-19 carries, off straight on from the skeleton's bond to it, in degrees either way. */
const OWN_DIRECTIONS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75];

/** How much longer its bond to that group is tried, in bond lengths: no more than the most a bond is drawn longer to clear a label. */
const OWN_LONGER = [0, 0.2, 0.4];

/** How near an atom may come to C-18, C-19 or what hangs from them, in bond lengths, before it crowds them: what is looked into. */
const CROWDING = 1.5;

/** How many of the groups that crowd one are turned together: the nearest. */
const MOST_GROUPS = 2;

/** How far round C-18 or C-19 the atoms are that a way is first judged by (`crowdingNear`), in bond lengths. */
const NEAR = 3;

/** How many of the ways that crowd least near it are measured roughly; and how many of those that measure best, as the page draws them. */
const ROUGH = 36;
const MEASURED = 12;

/**
 * How crowded the atoms round C-18 or C-19 are in a way of drawing them: over each pair of them neither bonded nor bonded to one atom,
 * the square of how much nearer they are than they want to be - a bond length, less for two bare carbons (0.8), more for two labels
 * (1.2), whose H's need the room. Quick to read, and read first, of every way, so that only the least crowded are measured.
 */
function crowdingNear(mol: Molecule, atoms: readonly number[]): (pos: Grown) => number {
  const labelled = (v: number) => mol.el[v] !== "C";
  const pairs: [number, number, number][] = [];
  for (const [i, u] of atoms.entries()) {
    for (const v of atoms.slice(i + 1)) {
      if (mol.neighbours[u].includes(v) || mol.neighbours[u].some((w) => mol.neighbours[v].includes(w))) continue;
      pairs.push([u, v, labelled(u) && labelled(v) ? 1.2 : labelled(u) || labelled(v) ? 1 : 0.8]);
    }
  }
  return (pos) => {
    let sum = 0;
    for (const [u, v, want] of pairs) {
      const d = dist(pos.get(u)!, pos.get(v)!);
      if (d < want) sum += ownMath.sq(want - d);
    }
    return sum;
  };
}

/**
 * Room made at a steroid's C-18 and C-19, where the piece has a fault as the page will draw it (`finished`, its first: an atom on an
 * atom or a bond, a crossing, a label's H in the way - the H's drawn on centres counted): the angular carbon stays straight up where
 * the skeleton sets it, its bond as it is or a little longer; the group it carries, if one (a 19-CH2OH's O, an 18-CHO's), is tried in
 * each direction off straight on, up to 75 degrees either way, its bond as it is or a little longer; and the two groups off the
 * skeleton that come nearest - a 1-OH, an 11-OH, a ring spiro at C-17 - are each turned whole about the skeleton's atom they hang
 * from, up to 30 degrees either way, no ring atom opened past 150 degrees by it (`opens`). Each way is judged first by how crowded it
 * leaves the atoms round the angular carbon (`crowdingNear`); the least crowded are measured roughly (`Flaws.rough`: no H's on
 * centres), the best few of those, in that order then by the measure (`score`), as the page will draw them - none where even the
 * best has as many faults as the drawing as it stands, before its H's are drawn. Of those, the first with no fault that states every
 * centre stated now; else the one with the fewest faults, then the fewest centres not stated, then the fewest labels crowded, then
 * the best measure - kept only where it has fewer faults than the drawing as it stands and states no fewer centres. Nothing that
 * holds is moved (`holds`: a peptide's chain, a group drawn by a ring's forms).
 */
export function roomAtAngular(
  mol: Molecule,
  steroids: readonly Steroid[],
  start: Grown,
  score: (pos: Grown) => number,
  finished: Flaws,
  holds: (atoms: readonly number[]) => boolean,
  opens: (was: Grown, now: Grown) => readonly number[],
): Grown {
  let pos = start;
  for (const s of steroids) {
    const skeleton = new Set(s.at);
    for (const [c, r] of [
      [s.c19, s.at[9]],
      [s.c18, s.at[12]],
    ]) {
      if (c < 0) continue;
      const now = finished(pos);
      if (!now[0]) return pos;
      // (what it carries: each group off it, apart from the skeleton)
      const own = mol.neighbours[c].filter((q) => q !== r).map((q) => sideAtoms(mol, c, q));
      if (own.some((side) => side.some((v) => skeleton.has(v)))) continue;
      const near = [c, ...own.flat()].map((v) => pos.get(v)!);
      const reach = (side: readonly number[]) => Math.min(...side.flatMap((v) => near.map((p) => dist(pos.get(v)!, p))));
      // (the groups off the skeleton that come near it, each by the skeleton's atom it hangs from: the nearest)
      const groups: { side: number[]; root: number; reach: number }[] = [];
      for (const k of s.at) {
        for (const q of mol.neighbours[k]) {
          if (skeleton.has(q) || q === c || groups.some((g) => g.side.includes(q))) continue;
          const side = sideAtoms(mol, k, q);
          if (side.some((v) => skeleton.has(v) || v === c) || holds(side)) continue;
          const d = reach(side);
          if (d < CROWDING) groups.push({ side, root: k, reach: d });
        }
      }
      groups.sort((p, q) => p.reach - q.reach);
      groups.splice(MOST_GROUPS);
      // (it, with what it carries, drawn longer; and its one group carried, if it may move, set off straight on and drawn longer)
      const carried = own.length === 1 && !holds(own[0]) ? own[0] : null;
      const placings: ((p: Grown) => void)[] = [];
      for (const up of ANGULAR_LONGER) {
        const lift = (p: Grown) => {
          if (up) stretchSide(p, [c, ...own.flat()], p.get(r)!, p.get(c)!, up);
        };
        if (!carried) {
          placings.push(lift);
          continue;
        }
        const root = carried[0];
        for (const turn of OWN_DIRECTIONS) {
          for (const by of OWN_LONGER) {
            placings.push((p) => {
              lift(p);
              const [at, from] = [p.get(c)!, p.get(r)!];
              const on = ownMath.atan2(at.y - from.y, at.x - from.x);
              const was = ownMath.atan2(p.get(root)!.y - at.y, p.get(root)!.x - at.x);
              turnSide(p, carried, at, on + (turn * Math.PI) / 180 - was);
              if (by) stretchSide(p, carried, at, p.get(root)!, by);
            });
          }
        }
      }
      const crowding = crowdingNear(
        mol,
        [...pos.keys()].filter((v) => near.some((p) => dist(pos.get(v)!, p) < NEAR)),
      );
      const ways: { pos: Grown; crowding: number }[] = [];
      const each = (i: number, trial: Grown) => {
        if (i < groups.length) {
          for (const t of TURNS) {
            const next = t ? new Map(trial) : trial;
            if (t) turnSide(next, groups[i].side, next.get(groups[i].root)!, (t * Math.PI) / 180);
            each(i + 1, next);
          }
          return;
        }
        if (!opens(pos, trial).length) ways.push({ pos: trial, crowding: crowding(trial) });
      };
      for (const place of placings) {
        const trial = new Map(pos);
        place(trial);
        each(0, trial);
      }
      const rough = ways
        .sort((p, q) => p.crowding - q.crowding)
        .slice(0, ROUGH)
        .map((w) => ({ pos: w.pos, rough: finished.rough(w.pos)[0], score: score(w.pos) }))
        .sort((p, q) => p.rough - q.rough || p.score - q.score);
      // (none measured where the best of them, its H's not yet drawn, has already as many faults as there are now: drawn, they add)
      if (!rough.length || rough[0].rough >= now[0]) continue;
      let best: { pos: Grown; flaws: readonly number[]; score: number } | null = null;
      // (fewest faults, then fewest centres not stated, then fewest labels crowded, then the best measure; the first in that order
      //  that leaves no fault and states every centre now stated is taken, none after it measured)
      const ahead = (f: readonly number[], g: readonly number[]) => f[0] - g[0] || (f[3] ?? 0) - (g[3] ?? 0) || f[1] - g[1];
      for (const w of rough.slice(0, MEASURED)) {
        const f = finished(w.pos);
        const by = best ? ahead(f, best.flaws) : -1;
        if (by < 0 || (by === 0 && w.score < best!.score - 1e-9)) best = { pos: w.pos, flaws: f, score: w.score };
        if (!f[0] && (f[3] ?? 0) <= (now[3] ?? 0)) break;
      }
      if (best && best.flaws[0] < now[0] && (best.flaws[3] ?? 0) <= (now[3] ?? 0)) pos = best.pos;
    }
  }
  return pos;
}
