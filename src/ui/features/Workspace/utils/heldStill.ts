/**
 * How a molecule in 3D is carried over a change of its atoms or bonds, so that what stays of it holds still (docs/LOOK.md, *Motion*).
 *
 * A molecule is drawn, and turned, about the middle of its atoms: one atom more or fewer moves that middle, and every place told about it.
 * The document holds the atoms where they are seen (./molecule3d `heldAs`); the page draws them on their way from what was drawn last. So
 * what was drawn - each atom's place about the middle, and the middle's own on the page - is told anew about the new middle, by the one
 * vector it moved by, and nothing that stays moves by a pixel. An atom that has come grows out of the one it hangs on, one that is gone
 * shrinks back into it, drawn after the molecule's own atoms till then; a bond that has come or gone thickens or thins; and the sticks of a
 * bond of another order part or close.
 *
 * Pure: over molecules and numbers. components/Molecule3DView draws by it, utils/superposedGlide holds several as one body by it.
 */
import * as THREE from "three";
import { DURATION, EASE, EASE_LEAVE, eased } from "../../../theme/motion";
import type { Molecule3D } from "../store/types";
import { drawnLines, linesBetween, linesOf, type BondLine, type Solid } from "./molecule3d";

type Atoms = Molecule3D["atoms"];
type Bonds = Molecule3D["bonds"];

/**
 * Which atom of `was` each atom of `now` is; -1, none: it has come. Told by the atom itself, which an edit keeps as it leaves it alone, then
 * by where it is, then, where there are as many as there were, by its number - one the edit moved. Null where fewer than half of the smaller
 * molecule's atoms are the same: another molecule, not this one changed.
 */
export function atomsFrom(was: Atoms, now: Atoms): Int32Array | null {
  const from = new Int32Array(now.length).fill(-1);
  const taken = new Uint8Array(was.length);
  const take = (i: number, k: number | undefined) => {
    if (k === undefined || taken[k]) return false;
    from[i] = k;
    taken[k] = 1;
    return true;
  };
  const own = new Map(was.map((a, k) => [a, k]));
  const left: number[] = [];
  now.forEach((a, i) => take(i, own.get(a)) || left.push(i));
  let same = now.length - left.length;
  if (left.length) {
    const placeOf = (a: Atoms[number]) => `${a.x} ${a.y} ${a.z}`;
    const there = new Map<string, number[]>();
    was.forEach((a, k) => {
      if (taken[k]) return;
      const at = placeOf(a);
      const these = there.get(at);
      if (these) these.push(k);
      else there.set(at, [k]);
    });
    for (const i of left) if (take(i, there.get(placeOf(now[i]))?.shift())) same++;
    if (was.length === now.length) for (const i of left) if (from[i] < 0 && take(i, i)) same++;
  }
  return 2 * same < Math.min(was.length, now.length) || !same ? null : from;
}

/** A molecule's atoms and bonds as they are drawn over a change: its own, in their order, then those on their way out. */
export type Parts = {
  atoms: Atoms;
  bonds: Bonds;
  /** How many of them are the molecule's own: any after are going. */
  own: { atoms: number; bonds: number };
  /** Which of those drawn before each is; -1, it has come. Null, drawn as new: nothing was drawn, or another molecule was. */
  from: { atoms: Int32Array; bonds: Int32Array } | null;
  /** A number of its own for each atom, kept as long as it is drawn, whatever its index becomes. */
  ids: number[];
  /** The atom each that comes or goes hangs on, of those that stay - the nearest along the bonds; -1, none, or two as near: it comes and goes where it is. */
  into: Int32Array;
  /** The bonds of another number of sticks than was drawn, by index, and the order each was drawn as: drawn with the more of the two till it has gone over. */
  orders: ReadonlyMap<number, number>;
};

let ids = 0;

/** The parts of a molecule drawn as it is: nothing before it, or nothing of it kept. */
const asItIs = (m: Pick<Molecule3D, "atoms" | "bonds">): Parts => ({
  atoms: m.atoms,
  bonds: m.bonds,
  own: { atoms: m.atoms.length, bonds: m.bonds.length },
  from: null,
  ids: m.atoms.map(() => ++ids),
  into: new Int32Array(m.atoms.length).fill(-1),
  orders: new Map(),
});

/** For each atom that is not among those that `stay`, the nearest that does, along `bonds`; -1, none, or several as near. */
function hungOn(n: number, bonds: Bonds, stay: (i: number) => boolean): Int32Array {
  const into = new Int32Array(n).fill(-1);
  let any = false;
  for (let i = 0; i < n && !any; i++) any = !stay(i);
  if (!any) return into;
  const near: number[][] = Array.from({ length: n }, () => []);
  for (const { a1, a2 } of bonds) {
    if (!stay(a1)) near[a1].push(a2);
    if (!stay(a2)) near[a2].push(a1);
  }
  // (from those that stay outwards, a bond at a time: an atom reached from two of them at once hangs on neither)
  const found = new Map<number, number>();
  let more = true;
  while (more) {
    const next = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      if (stay(i) || found.has(i)) continue;
      const on = new Set(near[i].flatMap((k) => (stay(k) ? [k] : (found.get(k) ?? []))));
      if (on.size) next.set(i, on.size === 1 ? [...on][0] : -1);
    }
    more = next.size > 0;
    for (const [i, on] of next) found.set(i, on);
  }
  for (const [i, on] of found) into[i] = on;
  return into;
}

/**
 * What is drawn of `m` after `was` was: its own atoms and bonds, and those `was` had and it has not, on their way out - none of those where
 * `keep` is false: they have gone, or are not to be seen going.
 */
export function partsOver(was: Parts | null, m: Pick<Molecule3D, "atoms" | "bonds">, keep: boolean): Parts {
  const kept = was && atomsFrom(was.atoms, m.atoms);
  if (!was || !kept) return asItIs(m);
  const n = m.atoms.length;
  const here = new Set(kept);
  const gone = keep ? was.atoms.flatMap((_, k) => (here.has(k) ? [] : [k])) : [];
  const from = Int32Array.from([...kept, ...gone]);
  const to = new Int32Array(was.atoms.length).fill(-1);
  from.forEach((k, i) => k >= 0 && (to[k] = i));
  const pair = (a: number, b: number) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  const before = new Map(was.bonds.map((b, k) => [pair(to[b.a1], to[b.a2]), k]));
  const orders = new Map<number, number>();
  const bondFrom = m.bonds.map((b, k) => {
    const old = before.get(pair(b.a1, b.a2)) ?? -1;
    if (old < 0) return old;
    before.delete(pair(b.a1, b.a2));
    // (one going over already goes on from there)
    if (keep && (was.orders.has(old) || linesOf(was.bonds[old].order) !== linesOf(b.order))) orders.set(k, was.bonds[old].order);
    return old;
  });
  const cut = keep ? [...before.values()].filter((k) => to[was.bonds[k].a1] >= 0 && to[was.bonds[k].a2] >= 0) : [];
  const drawn = orders.size ? m.bonds.map((b, k) => (linesOf(orders.get(k) ?? b.order) > linesOf(b.order) ? { ...b, order: orders.get(k)! } : b)) : m.bonds;
  const atoms = gone.length ? [...m.atoms, ...gone.map((k) => was.atoms[k])] : m.atoms;
  const bonds = cut.length ? [...drawn, ...cut.map((k) => ({ ...was.bonds[k], a1: to[was.bonds[k].a1], a2: to[was.bonds[k].a2] }))] : drawn;
  return {
    atoms,
    bonds,
    own: { atoms: n, bonds: m.bonds.length },
    from: { atoms: from, bonds: Int32Array.from([...bondFrom, ...cut]) },
    ids: Array.from(from, (k) => (k < 0 ? ++ids : was.ids[k])),
    into: hungOn(atoms.length, bonds, (i) => i < n && kept[i] >= 0),
    orders,
  };
}

/** Whether anything is drawn besides the molecule as it is: an atom or a bond going, or a bond with more sticks than it has. */
export const besides = (p: Parts): boolean => p.atoms.length > p.own.atoms || p.bonds.length > p.own.bonds || p.orders.size > 0;

/**
 * How far the places told about a molecule's middle move as its atoms change from `was` to `now`, in a frame of each (`Solid.frames`): the
 * middle's own move, the other way. By an atom the change left where it is; none left so, not at all.
 */
export function middleMoved(was: { atoms: Atoms; places: ArrayLike<number> }, now: { atoms: Atoms; places: ArrayLike<number> }, from: Int32Array): THREE.Vector3 {
  const by = new THREE.Vector3();
  const i = now.atoms.findIndex((a, k) => {
    const b = from[k] >= 0 ? was.atoms[from[k]] : undefined;
    return !!b && b.x === a.x && b.y === a.y && b.z === a.z;
  });
  if (i < 0) return by;
  const k = from[i];
  return by.set(now.places[3 * i] - was.places[3 * k], now.places[3 * i + 1] - was.places[3 * k + 1], now.places[3 * i + 2] - was.places[3 * k + 2]);
}

/** Where a molecule's middle is drawn (`at`, turned by `turn`, `k` times as large) once the places about it have moved by `by` (`middleMoved`): what stays of it where it was. By how much it went. */
export function middleGoes(at: THREE.Vector3, turn: THREE.Quaternion, k: number, by: THREE.Vector3): THREE.Vector3 {
  const went = by.clone().multiplyScalar(-k).applyQuaternion(turn);
  at.add(went);
  return went;
}

/** A list told by atoms (`each` numbers to one), told by them as they are now (`from`): of one that has come, `fresh`. */
export function carried(list: ArrayLike<number>, from: Int32Array, each: number, fresh: (k: number) => number): Float32Array {
  return Float32Array.from({ length: each * from.length }, (_, k) => {
    const old = from[Math.floor(k / each)];
    return old >= 0 && each * old < list.length ? list[each * old + (k % each)] : fresh(k);
  });
}

/** Each atom's number, or whether it has one, for the `n` atoms drawn: of those on their way out, what they had (`had`), or none. */
export function carriedNumbers<A extends Float32Array | Uint8Array>(own: A, had: ArrayLike<number> | null, n: number): A {
  if (own.length === n) return own;
  const out = new (own.constructor as new (n: number) => A)(n);
  out.set(own);
  if (had?.length === n) for (let i = own.length; i < n; i++) out[i] = had[i];
  return out;
}

/** What is kept by index, by the indices as they are now; one no longer drawn, let go of. */
export function reindexed<T>(map: Map<number, T>, from: Int32Array): void {
  const was = new Map(map);
  map.clear();
  from.forEach((k, i) => k >= 0 && was.has(k) && map.set(i, was.get(k)!));
}

/** Which line drawn before each line drawn now is, by their bonds (`lineBond`): one of a bond with fewer before, the last of those; -1, of a bond that has come. */
export function linesFrom(was: readonly number[], now: readonly number[], bondFrom: Int32Array): Int32Array {
  const first = new Map<number, { at: number; count: number }>();
  was.forEach((b, k) => {
    const of = first.get(b);
    if (of) of.count++;
    else first.set(b, { at: k, count: 1 });
  });
  let bond = -1;
  let nth = 0;
  return Int32Array.from(now, (b) => {
    nth = b === bond ? nth + 1 : 0;
    bond = b;
    const of = first.get(bondFrom[b] ?? -1);
    return of ? of.at + Math.min(nth, of.count - 1) : -1;
  });
}

/** A molecule as it is drawn (`Solid`), with what is on its way out after its own atoms: each where it was, taking no room and casting no shade. */
export function solidWith(now: Solid, was: Solid, parts: Parts, before: Atoms, atoms: Atoms): Solid {
  const own = parts.own.atoms;
  if (parts.atoms.length === own || !parts.from) return now;
  const gone = parts.from.atoms.slice(own);
  const both = <T>(of: (look: "primary" | "secondary") => T) => ({ primary: of("primary"), secondary: of("secondary") });
  const longer = <A extends Float32Array | Uint8Array>(a: A, tail: (k: number) => number): A => {
    const out = new (a.constructor as new (n: number) => A)(own + gone.length);
    out.set(a);
    gone.forEach((k, i) => (out[own + i] = tail(k)));
    return out;
  };
  const frames = now.frames.map((places, f) => {
    const old = was.frames[Math.min(f, was.frames.length - 1)];
    const by = middleMoved({ atoms: before, places: old }, { atoms, places }, parts.from!.atoms).toArray();
    const out = new Float32Array(3 * (own + gone.length));
    out.set(places);
    gone.forEach((k, i) => {
      for (let x = 0; x < 3; x++) out[3 * (own + i) + x] = old[3 * k + x] + by[x];
    });
    return out;
  });
  return {
    ...now,
    frames,
    radii: both((l) => longer(now.radii[l], () => 0)),
    extent: both((l) => longer(now.extent[l], () => 0)),
    sizes: both((l) => longer(now.sizes[l], (k) => was.sizes[l][k])),
    hidden: both((l) => longer(now.hidden[l], (k) => was.hidden[l][k])),
    unseen: both((l) => longer(now.unseen[l], (k) => was.unseen[l][k])),
    ends: both((l) => (now.ends[l] || was.ends[l] ? [...(now.ends[l] ?? Array.from({ length: own }, () => null)), ...Array.from(gone, (k) => was.ends[l]?.[k] ?? null)] : now.ends[l])),
  };
}

/** How far something has come, 0 to 1, on its way in or out: from where it was drawn, `ms` into `DURATION.base`. */
export type Coming = { from: number; to: 0 | 1; ms: number };
/** The most of a frame counted, in seconds, as `frameClock` has it: a frame slow to come takes nothing further than one on time. */
const FRAME_MOST = 1 / 60;

export const comeTo = ({ from, to, ms }: Coming): number => from + (to - from) * eased(to ? EASE : EASE_LEAVE, ms / (DURATION.base * 1000));

/** What comes and goes of `list`, by index, once it is told anew (`from`, `own` of them its own), going on from what is drawn now. */
export function comings(was: ReadonlyMap<number, Coming>, from: Int32Array, own: number): Map<number, Coming> {
  const now = new Map<number, Coming>();
  from.forEach((k, i) => {
    const old = k < 0 ? undefined : was.get(k);
    const to = i < own ? 1 : 0;
    if (old?.to === to) now.set(i, old);
    else if (k < 0 || old || !to) now.set(i, { from: k < 0 ? 0 : old ? comeTo(old) : 1, to, ms: 0 });
  });
  return now;
}

/** A frame `dt` seconds long of what comes and goes: whether any is still on its way. What has come is let go of; what has gone stays at none. */
export function comingStep(list: Map<number, Coming>, dt: number): boolean {
  let going = false;
  for (const [i, c] of list) {
    c.ms += Math.min(Math.max(dt, 0), FRAME_MOST) * 1000;
    if (c.ms < DURATION.base * 1000) going = true;
    else if (c.to) list.delete(i);
  }
  return going;
}

/** How much a bond is drawn as each order's sticks, one, two and three: all of one at rest, between them on its way. */
export type Sticks = [number, number, number];

/** All of a bond drawn as `order` has its sticks. */
export const sticksOf = (order: number): Sticks => [1, 2, 3].map((k) => (linesOf(order) === k ? 1 : 0)) as Sticks;

/** A bond's sticks of `lines` as `count` of them: one, as that many on it; two as three, with none of any thickness between them. */
function spreadTo(lines: readonly BondLine[], count: number): readonly BondLine[] {
  if (lines.length === count) return lines;
  if (lines.length === 1) return Array.from({ length: count }, () => lines[0]);
  const [l, k] = lines;
  return [l, { ...linesBetween([l], [k], 0.5)[0], r: 0 }, k];
}

/**
 * A molecule's lines (`linesAt`, of its bonds) with those of bonds of another order on their way (`orders`, by index): each stick between
 * where the orders have it.
 */
export function linesParting(bonds: Bonds, orders: ReadonlyMap<number, Sticks>, linesAt: (bonds: Bonds) => BondLine[]): BondLine[] {
  const all = linesAt(bonds);
  if (!orders.size) return all;
  const startsOf = (list: Bonds) => {
    const starts = new Map<number, number>();
    drawnLines(list).forEach(({ bond }, k) => starts.has(bond) || starts.set(bond, k));
    return starts;
  };
  const starts = startsOf(bonds);
  const drawn = new Map<number, { lines: readonly BondLine[]; seen: number }>();
  for (const order of [1, 2, 3]) {
    if (![...orders.values()].some((s) => s[order - 1] > 0)) continue;
    const these = bonds.map((b, k) => (orders.has(k) ? { ...b, order } : b));
    const lines = linesAt(these);
    const at = startsOf(these);
    for (const [k, share] of orders) {
      const s = share[order - 1];
      if (!(s > 0)) continue;
      const mine = spreadTo(lines.slice(at.get(k)!, at.get(k)! + order), linesOf(bonds[k].order));
      const so = drawn.get(k);
      drawn.set(k, so ? { lines: linesBetween(so.lines, mine, s / (so.seen + s)), seen: so.seen + s } : { lines: mine, seen: s });
    }
  }
  const out = all.slice();
  for (const [k, { lines }] of drawn) lines.forEach((l, j) => (out[starts.get(k)! + j] = { ...l }));
  return out;
}
