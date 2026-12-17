/**
 * Room made within 150 degrees for a ring atom's one group out (docs/LAYOUT-2D.md, *Not opened past 150 degrees*, *An OH out of
 * room*). A ring atom with two ring bonds and one bond out has its bond out on the outward bisector of its ring bonds (IUPAC 2008
 * GR-4.2.1, GR-4.2.2), and no step after it is placed opens it past 150 degrees - but where a group beside it fills every place
 * within, it is left out of 150, its three bonds to one side or two nearly straight on: the last step (`straightened`) sets a bend
 * right only where that brings nothing into the way. Here the group in the way is moved instead: the ring atom's group is set within
 * 150 again, and the groups that then crowd it are turned about the atoms they hang from and drawn a little longer, where the
 * drawing is less bent for it and has no more faults.
 */
import { sideAtoms, stretchSide, turnSide, type Grown } from "./assemble";
import { angleOf, dist, rad, sub, wrap } from "./geometry";
import * as ownMath from "../ownMath";
import type { Flaws } from "./engine";
import { hydrogenWritten } from "./metrics";
import { hydrogenSpot, segmentMeetsBox } from "./names";
import type { Molecule } from "./perceive";

/** How far apart two bonds of a ring atom with one group out may stand, in degrees: within that, its group has room. */
export const WITHIN = 150;

/** The steps a group is set or turned by, in degrees. */
const STEP = 10;

/** How near the ring atom's group, at a place within, an atom may come before its group counts as in the way, in bond lengths. */
const IN_THE_WAY = 1.5;

/** How many of the groups in the way are moved together: the nearest two - the one in the way and the one it is moved toward. */
const MOST_GROUPS = 2;

/** The least angle a turned group may leave at the chain atom it hangs from, in degrees: an sp3 or a trigonal atom's own (GR-4.1.2). */
const AT_ROOT = 120;

/** How much longer the bond to a group in the way, off a chain atom, is tried, in bond lengths: no more than a bond is drawn longer to clear a label. */
const LONGER = [0, 0.2, 0.4];

/**
 * How much longer the bond into that chain atom is tried, where it hangs from a ring system, in bond lengths, its direction kept: as
 * untangling draws a bond longer at a time.
 */
const ROOT_LONGER = [0, 0.3];

/** How near two atoms may come in a way before it is not measured, in bond lengths: an atom on an atom; two labels crowding. */
const ON_ATOM = 0.5;
const LABELS_CROWD = 0.8;

/** Half an H's letter, beside its label's symbol where the drawing writes it, in bond lengths: its whole letter, as the measure reckons it. */
const H_LETTER = 0.35;

/** How many of the ways, the least crowded first, are measured roughly (`Flaws.rough`); and how many of those, the least bent first, in full. */
const ROUGH = 36;
const MEASURED = 12;

/** The directions of atom `a`'s bonds to `nb`, in radians. */
const waysAt = (pos: Grown, a: number, nb: readonly number[]) => nb.map((b) => angleOf(sub(pos.get(b)!, pos.get(a)!)));

/** The widest gap between two of the directions next to each other round their atom, in radians. */
function widestGap(ways: readonly number[]): number {
  const s = ways.map((w) => wrap(w)).sort((p, q) => p - q);
  return Math.max(...s.map((w, k) => (k + 1 < s.length ? s[k + 1] : s[0] + 2 * Math.PI) - w));
}

/** The least angle between `w` and any of `others`, in radians. */
const leastFrom = (w: number, others: readonly number[]) => Math.min(...others.map((o) => Math.abs(wrap(w - o))));

/**
 * The directions within `WITHIN` for the bond out of a ring atom whose ring bonds run `p` and `q`: on the outward bisector of the
 * larger angle between them, and every `STEP` off it either way as far as no two of its bonds stand more than `WITHIN` apart - the
 * last such place too. None where the ring bonds stand too far apart for any.
 */
export function placesWithin(p: number, q: number): number[] {
  const bisector = angleOf({ x: -(ownMath.cos(p) + ownMath.cos(q)), y: -(ownMath.sin(p) + ownMath.sin(q)) });
  // (off the bisector by t, the bond out stands 180 - between / 2 + t from the farther ring bond)
  const between = Math.abs(wrap(p - q));
  const most = rad(WITHIN) - (Math.PI - between / 2);
  if (most < -1e-9) return [];
  const out = [bisector];
  for (let k = 1; rad(k * STEP) < most - 1e-9; k++) out.push(bisector + rad(k * STEP), bisector - rad(k * STEP));
  if (most > 1e-9) out.push(bisector + most, bisector - most);
  return out;
}

/**
 * Whether ring atom `a`, its ring bonds to `ring` and its bond out to `o`, is drawn opened: two of its bonds more than `WITHIN`
 * apart next to each other round it, or all three to one side.
 */
export function openedAt(pos: Grown, a: number, ring: readonly number[], o: number): boolean {
  return widestGap(waysAt(pos, a, [...ring, o])) > rad(WITHIN) + 1e-6;
}

/**
 * A group that may be moved out of the way: the atoms on one side of a single bond on no ring (`side`, its first atom `side[0]`),
 * hung from `root`, the smaller side of that bond. Where `root` is a chain atom hung by one bond from a ring system's atom `from`,
 * and the root with the group may be drawn longer along that bond (`stretchable`): `from`.
 */
export type Group = { side: number[]; root: number; from: number | null };

/**
 * Of the groups a piece may turn (`movable`), the smallest that holds atom `v` and none of `apart` - hung by a single bond on no
 * ring, the smaller side of it. None for an atom of a ring system, nor one only a larger part of the piece holds.
 */
export function groupOf(
  mol: Molecule,
  piece: readonly number[],
  v: number,
  apart: ReadonlySet<number>,
  movable: (side: readonly number[]) => boolean,
  stretchable: (side: readonly number[]) => boolean,
): Group | null {
  let best: { side: number[]; root: number } | null = null;
  // (walking in from v, each bond on the way off the ring systems, v's own first)
  const seen = new Set([v]);
  const queue = [v];
  for (let h = 0; h < queue.length; h++) {
    const g = queue[h];
    for (const r of mol.neighbours[g]) {
      if (seen.has(r) || mol.el[r] === "H") continue;
      seen.add(r);
      const key = g < r ? `${g},${r}` : `${r},${g}`;
      const bond = mol.bondIndex.get(key);
      if (bond == null || mol.ringBonds.has(key) || mol.bonds[bond].order !== 1) continue;
      const side = sideAtoms(mol, r, g);
      if (!side.includes(v) || side.some((s) => apart.has(s)) || 2 * side.length >= piece.length || !movable(side)) continue;
      if (!best || side.length < best.side.length) best = { side, root: r };
      queue.push(r);
    }
  }
  if (!best) return null;
  // (its root a chain atom hung by one single bond from a ring system: that bond may be drawn longer, the root and the group along)
  const { side: found, root: r } = best;
  const into = mol.neighbours[r].filter((b) => mol.el[b] !== "H" && b !== found[0]);
  if (mol.ringsOf[r].length || into.length !== 1 || mol.systemOf[into[0]] < 0) return { side: found, root: r, from: null };
  const s = into[0];
  const key = s < r ? `${s},${r}` : `${r},${s}`;
  const bond = mol.bondIndex.get(key);
  const carried = sideAtoms(mol, s, r);
  const ok = bond != null && mol.bonds[bond].order === 1 && !carried.some((c) => apart.has(c)) && 2 * carried.length < piece.length && stretchable(carried);
  return { side: found, root: r, from: ok ? s : null };
}

/**
 * The directions tried of group `g`'s first bond about its root, in radians: where its root is a ring atom with one group out
 * (`outs`), the places within `WITHIN` of its ring bonds (`placesWithin`); else every `STEP` round, keeping each angle its first bond
 * makes at the root with the root's other bonds to heavy atoms no less than `AT_ROOT`, or than now where it is less. Its direction
 * now first.
 */
function turnsOf(mol: Molecule, pos: Grown, g: Group, outs: ReadonlyMap<number, { ring: number[]; o: number }>): number[] {
  const [first, root] = [g.side[0], g.root];
  const now = angleOf(sub(pos.get(first)!, pos.get(root)!));
  const own = outs.get(root);
  if (own && own.o === first) {
    const [p, q] = waysAt(pos, root, own.ring);
    return [now, ...placesWithin(p, q)];
  }
  const others = waysAt(
    pos,
    root,
    mol.neighbours[root].filter((b) => b !== first && mol.el[b] !== "H" && pos.has(b)),
  );
  if (!others.length) return [now];
  const least = Math.min(rad(AT_ROOT), leastFrom(now, others)) - 1e-6;
  const out = [now];
  for (let k = 1; k < 360 / STEP; k++) {
    const w = now + rad(k * STEP);
    if (leastFrom(w, others) >= least) out.push(w);
  }
  return out;
}

/** Each way group `g` is moved in `trial`: its root drawn longer along its bond in, then the group turned about it and drawn longer - where they may be (`stretchable`). */
export function movesOf(
  mol: Molecule,
  trial: Grown,
  g: Group,
  outs: ReadonlyMap<number, { ring: number[]; o: number }>,
  stretchable: (side: readonly number[]) => boolean,
): Grown[] {
  const out: Grown[] = [];
  const onChain = !outs.has(g.root) && !mol.ringsOf[g.root].length;
  for (const up of g.from == null ? [0] : ROOT_LONGER) {
    const lifted = up ? new Map(trial) : trial;
    if (up) stretchSide(lifted, sideAtoms(mol, g.from!, g.root), lifted.get(g.from!)!, lifted.get(g.root)!, up);
    const now = angleOf(sub(lifted.get(g.side[0])!, lifted.get(g.root)!));
    for (const w of turnsOf(mol, lifted, g, outs)) {
      for (const by of onChain && stretchable(g.side) ? LONGER : [0]) {
        const turned = Math.abs(wrap(w - now)) > 1e-9;
        const next = turned || by ? new Map(lifted) : lifted;
        if (turned) turnSide(next, g.side, next.get(g.root)!, w - now);
        if (by) stretchSide(next, g.side, next.get(g.root)!, next.get(g.side[0])!, by);
        out.push(next);
      }
    }
  }
  return out;
}

/**
 * Room made within `WITHIN` for each ring atom of the piece with one group out (`outs`: its ring bonds' atoms and its bond out's)
 * drawn opened past it at `start` (`openedAt`). Its group, where it may move (`movable`, the smaller side of its bond out), is set at
 * each place within (`placesWithin`); the groups that come within `IN_THE_WAY` of it there - round each atom so near, the smallest
 * that may move (`groupOf`) - the nearest `MOST_GROUPS` of them, each turned about the atom it hangs from (`turnsOf`), drawn up to
 * 0.4 of a bond longer where that is a chain atom, and that chain atom drawn up to 0.3 longer along its bond in from a ring system,
 * its direction kept - each only where what is drawn longer may be (`stretchable`) - or each left. A way is not measured where a moved
 * atom comes on another or two labels crowd (`ON_ATOM`, `LABELS_CROWD`), where a label's H, its whole letter (`H_LETTER`), comes onto a
 * bond it was clear of, nor where it opens another ring atom with one group out (`opens`), nor where it is no less bent (`bend`); the least crowded - its moved atoms' nearness to others within `IN_THE_WAY` - are measured roughly (`Flaws.rough`:
 * no H's on centres), and of those no worse roughly, the least bent first, the first no worse in full than the drawing as it stands
 * in anything `flaws` counts (faults, labels crowded, reading order, centres stated) is taken. Where none is, the drawing is left as
 * it is.
 */
export function roomWithin(
  mol: Molecule,
  piece: readonly number[],
  start: Grown,
  outs: ReadonlyMap<number, { ring: number[]; o: number }>,
  flaws: Flaws,
  bend: (pos: Grown) => number,
  movable: (side: readonly number[]) => boolean,
  stretchable: (side: readonly number[]) => boolean,
  opens: (was: Grown, now: Grown) => readonly number[],
): Grown {
  let pos = start;
  const here = new Set(piece);
  const bonds = [...mol.bondIndex.keys()].map((k) => k.split(",").map(Number) as [number, number]).filter(([b, c]) => here.has(b) && here.has(c));
  const worse = (f: readonly number[], than: readonly number[]) => f.some((v, i) => v > than[i] + 1e-9);
  const labelled = (v: number) => (mol.el[v] !== "C" && mol.el[v] !== "*") || mol.charge[v] !== 0;
  for (const [a, { ring, o }] of [...outs].sort((p, q) => p[0] - q[0])) {
    if (!openedAt(pos, a, ring, o)) continue;
    const own = sideAtoms(mol, a, o);
    if (2 * own.length >= piece.length || !movable(own)) continue;
    const [p, q] = waysAt(pos, a, ring);
    const at = pos.get(a)!;
    const was = angleOf(sub(pos.get(o)!, at));
    const places = placesWithin(p, q).map((w) => {
      const trial = new Map(pos);
      turnSide(trial, own, at, w - was);
      return trial;
    });
    if (!places.length) continue;
    // (the groups in the way: round each atom that comes near the ring atom's group at a place within, the smallest that may move)
    const apart = new Set([a, ...own, ...ring]);
    const near = new Map<number, number>();
    for (const trial of places) {
      for (const v of piece) {
        if (apart.has(v) || mol.el[v] === "H") continue;
        const d = Math.min(...own.map((s) => dist(trial.get(s)!, trial.get(v)!)));
        if (d < IN_THE_WAY) near.set(v, Math.min(near.get(v) ?? Infinity, d));
      }
    }
    const groups: Group[] = [];
    for (const [v] of [...near].sort((x, y) => x[1] - y[1] || x[0] - y[0])) {
      if (groups.some((g) => g.side.includes(v))) continue;
      const g = groupOf(mol, piece, v, apart, movable, stretchable);
      if (!g || groups.some((h) => h.side.some((s) => g.side.includes(s) || s === g.root) || g.side.includes(h.root))) continue;
      groups.push(g);
      if (groups.length === MOST_GROUPS) break;
    }
    // (the atoms a way moves, and each of them against every other atom of the piece not bonded to it: on it, or two labels crowding;
    // and no label's H, its whole letter, brought onto a bond it was clear of - an H that a moved bond reaches, or one whose label
    // or a neighbour of it moved)
    const moved = [...new Set([...own, ...groups.flatMap((g) => [...g.side, ...(g.from == null ? [] : [g.root])])])];
    const movedSet = new Set(moved);
    const letters = piece.filter((v) => labelled(v) && mol.hs[v] > 0 && mol.neighbours[v].length);
    const turned = new Set(letters.filter((v) => movedSet.has(v) || mol.neighbours[v].some((b) => movedSet.has(b))));
    const met = (trial: Grown) => {
      const out = new Set<string>();
      for (const v of letters) {
        const at = trial.get(v)!;
        const off = hydrogenSpot(
          mol.neighbours[v].map((b) => {
            const u = sub(trial.get(b)!, at);
            const d = ownMath.hypot(u.x, u.y) || 1;
            return { x: u.x / d, y: u.y / d };
          }),
          mol.input.atoms[v]?.labelSide,
        );
        const w = hydrogenWritten(off, mol.hs[v]);
        const box = { x0: at.x + w.x - H_LETTER, x1: at.x + w.x + H_LETTER, y0: at.y + w.y - H_LETTER, y1: at.y + w.y + H_LETTER };
        for (const [b, c] of bonds) {
          if (b === v || c === v || (!turned.has(v) && !movedSet.has(b) && !movedSet.has(c))) continue;
          if (segmentMeetsBox(trial.get(b)!, trial.get(c)!, box)) out.add(`${v}:${b},${c}`);
        }
      }
      return out;
    };
    const metNow = met(pos);
    const clear = (trial: Grown) => {
      for (const u of moved) {
        for (const v of piece) {
          if (v === u || mol.el[v] === "H" || mol.neighbours[u].includes(v) || (moved.includes(v) && v < u)) continue;
          const d = dist(trial.get(u)!, trial.get(v)!);
          if (d < ON_ATOM || (d < LABELS_CROWD && labelled(u) && labelled(v))) return false;
        }
      }
      for (const k of met(trial)) if (!metNow.has(k)) return false;
      return true;
    };
    // (how crowded a way is: each moved atom against every other atom not bonded to it, within IN_THE_WAY, nearer counting more)
    const crowding = (trial: Grown) => {
      let c = 0;
      for (const u of moved) {
        for (const v of piece) {
          if (v === u || mol.el[v] === "H" || mol.neighbours[u].includes(v) || (moved.includes(v) && v < u)) continue;
          const d = dist(trial.get(u)!, trial.get(v)!);
          if (d < IN_THE_WAY) c += ownMath.sq(IN_THE_WAY - d);
        }
      }
      return c;
    };
    // (each place, with each group in the way moved or left)
    const total = bend(pos);
    const ways: { trial: Grown; k: number; bend: number; crowding: number }[] = [];
    const each = (i: number, trial: Grown) => {
      if (i < groups.length) {
        for (const next of movesOf(mol, trial, groups[i], outs, stretchable)) each(i + 1, next);
        return;
      }
      if (!clear(trial)) return;
      const b = bend(trial);
      if (b < total - 1e-6 && !opens(pos, trial).length) ways.push({ trial, k: ways.length, bend: b, crowding: crowding(trial) });
    };
    for (const trial of places) each(0, trial);
    if (!ways.length) continue;
    const roughNow = flaws.rough(pos);
    const measured = ways
      .sort((x, y) => x.crowding - y.crowding || x.k - y.k)
      .slice(0, ROUGH)
      .filter((w) => !worse(flaws.rough(w.trial), roughNow))
      .sort((x, y) => x.bend - y.bend || x.k - y.k)
      .slice(0, MEASURED);
    const now = flaws(pos);
    const best = measured.find((w) => !worse(flaws(w.trial), now));
    if (best) pos = best.trial;
  }
  return pos;
}
