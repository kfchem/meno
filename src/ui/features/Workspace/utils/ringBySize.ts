/**
 * A ring drawn by its size, typed as a number in Quick Add's field
 * (docs/EDITOR-2D.md, *A ring by its size*): a ring of carbons fused on a
 * bond, or joined to an atom by a bond of its own - a regular polygon,
 * every side a bond long - or on its own where nothing is aimed at, laid
 * out as Clean-up lays that ring out alone (utils/quickAddSmiles
 * `layRing`). The number typed is read, named and offered as the
 * dictionary's molecules are (chem/resolve `ringReading`); it is no
 * template, nor a key.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { bondLengthFrom } from "./magnified";
import { ringGraph, roomOutsideRings } from "./ringsByHand";
import { canTakeBond, valenceOrder, type Radical } from "../../../../lib/chem/perception/hydrogens";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { readAs } from "../chem/drawing";
import * as ownMath from "../../../../lib/ownMath";

type Pt = { x: number; y: number };
type Drawing = {
  atoms: readonly { id: number; x: number; y: number; magnified?: number; el?: string; abbrev?: unknown; charge?: number; radical?: Radical }[];
  bonds: readonly { id: number; a: number; b: number; order?: number; dative?: boolean; coordination?: boolean; hydrogen?: boolean; quadruple?: boolean }[];
};

/** How far a regular ring of `n`, its sides `side` long, has its corners from its middle. */
export function ringRadius(n: number, side: number): number {
  return side / (2 * ownMath.sin(Math.PI / n));
}

/**
 * A regular ring of `n`, its middle at `at`, its sides `side` long: its corners in order round it, the first straight up.
 * A ring a number draws on its own is laid out from it as Clean-up lays it out (utils/quickAddSmiles `layRing`).
 */
export function ringAtPoint(n: number, at: Pt, side: number = NOMINAL_BOND_LENGTH): Pt[] {
  const r = ringRadius(n, side);
  return Array.from({ length: n }, (_, i) => {
    const t = Math.PI / 2 - (i * 2 * Math.PI) / n;
    return { x: at.x + r * ownMath.cos(t), y: at.y + r * ownMath.sin(t) };
  });
}

/** An end of a bond a ring adds: an atom drawn already, by its id, or one of the ring's new atoms, by its place among them. */
export type RingEnd = { id: number } | { new: number };

/** What a ring adds to the drawing it is joined to: its new atoms, where each goes; and its new bonds. */
export type RingJoined = {
  atoms: Pt[];
  bonds: { a: RingEnd; b: RingEnd }[];
};

/**
 * Why a ring or a group is not joined to `drawing` as `made` would join it, or null where it may be: an atom
 * drawn already that a new bond of it goes to has no room for it - a carbon of four bonds, an O of two: an
 * element whose usual valence its bonds fill, with no H left for each new bond to take the place of
 * (lib/chem/perception/hydrogens `canTakeBond`), or a label that is no element's symbol (an
 * abbreviation, an R) with a bond already. An element whose bonds are not counted so - a metal - takes
 * any. Said in the field, as a SMILES it cannot read is.
 */
export function joinRefused(drawing: Drawing, made: RingJoined): string | null {
  const added = new Map<number, number>();
  for (const b of made.bonds) for (const end of [b.a, b.b]) if ("id" in end) added.set(end.id, (added.get(end.id) ?? 0) + 1);
  for (const [id, more] of added) {
    const x = drawing.atoms.find((a) => a.id === id);
    if (!x?.el) continue;
    // (the atom as a reader of elements takes it: a group held under an element's symbol - a typed Pr, propyl - is that group)
    const atom = x as { el: string; abbrev?: unknown };
    const mine = drawing.bonds.filter((b) => b.a === id || b.b === id);
    if (!isElementSymbol(readAs(atom))) {
      if (mine.length) return `${x.el} has no room for another bond`;
      continue;
    }
    const sum = mine.reduce((t, b) => t + valenceOrder({ order: b.order ?? 1, dative: b.dative, coordination: b.coordination, hydrogen: b.hydrogen, quadruple: b.quadruple }, x.el), 0);
    // (each new bond but the last taken as had: the last must still find room)
    if (!canTakeBond(readAs(atom), sum + more - 1, x.charge ?? 0, x.radical)) return `${x.el} has no room for another bond`;
  }
  return null;
}

/** How near a drawn atom a corner of the ring, or an atom of a group, lies on that atom, in bond lengths: as near as a bond led to an atom closes on it. */
const SAME_ATOM = 0.3;

/** Whether one of `points` lies on an atom of `atoms` (`SAME_ATOM`), bonds `side` long: drawn there, it would read as joined to it. */
export function onAnAtom(atoms: readonly Pt[], points: readonly Pt[], side: number): boolean {
  return points.some((p) => atoms.some((a) => ownMath.hypot(a.x - p.x, a.y - p.y) <= SAME_ATOM * side));
}

/** The atoms of the structure atom `id` is in: all that its bonds lead to, however far along (a metal's bond to a ring's middle too: it names one of the ring's atoms). */
function structureOf(drawing: Drawing, id: number): Set<number> {
  const next = new Map<number, number[]>();
  for (const b of drawing.bonds)
    for (const [from, to] of [[b.a, b.b], [b.b, b.a]]) (next.get(from) ?? next.set(from, []).get(from)!).push(to);
  const got = new Set([id]);
  for (const a of got) for (const b of next.get(a) ?? []) got.add(b);
  return got;
}

/**
 * A ring whose corners are `corners`, in order round it, fused on the bond
 * drawn between its first two (`first`, `second`): any other corner that
 * comes within `SAME_ATOM` of a drawn atom is that atom; the rest are new
 * carbons. A bond drawn already is not drawn again. (`ringOnBond` gives it no
 * side where an atom of another structure is one of them.)
 */
function closedOn(drawing: Drawing, corners: readonly Pt[], first: number, second: number, side: number): RingJoined {
  const atoms: Pt[] = [];
  const ends = corners.map((p, k): RingEnd => {
    if (k < 2) return { id: k ? second : first };
    let near: { id: number; d: number } | null = null;
    for (const a of drawing.atoms) {
      const d = ownMath.hypot(a.x - p.x, a.y - p.y);
      if (d <= SAME_ATOM * side && (!near || d < near.d)) near = { id: a.id, d };
    }
    return near ? { id: near.id } : { new: atoms.push(p) - 1 };
  });
  const drawn = (a: RingEnd, b: RingEnd) => "id" in a && "id" in b && drawing.bonds.some((x) => (x.a === a.id && x.b === b.id) || (x.a === b.id && x.b === a.id));
  return { atoms, bonds: ends.map((a, k) => ({ a, b: ends[(k + 1) % ends.length] })).filter(({ a, b }) => !drawn(a, b)) };
}

/**
 * How much room a ring with these corners (and middle) has: how near it
 * comes to anything drawn, but the atoms it is joined at (`own`) - the
 * least distance from a corner or its middle to a drawn atom.
 */
function roomOf(drawing: Drawing, corners: readonly Pt[], middle: Pt, own: ReadonlySet<number>): number {
  let least = Infinity;
  for (const a of drawing.atoms) {
    if (own.has(a.id)) continue;
    for (const p of [...corners, middle]) least = Math.min(least, ownMath.hypot(a.x - p.x, a.y - p.y));
  }
  return least;
}

/**
 * How much the bonds at a bond's ends crowd one side of it (`normal`, that
 * side's): the sum, over every other bond out of either end, of how far it
 * leans that way (its unit vector along `normal`, where positive).
 */
function crowding(drawing: Drawing, ends: readonly { id: number; x: number; y: number }[], normal: Pt): number {
  const at = new Map(drawing.atoms.map((a) => [a.id, a]));
  const ids = new Set(ends.map((e) => e.id));
  let sum = 0;
  for (const e of ends)
    for (const b of drawing.bonds) {
      const other = b.a === e.id ? b.b : b.b === e.id ? b.a : null;
      const w = other != null && !ids.has(other) ? at.get(other) : undefined;
      if (!w) continue;
      const d = ownMath.hypot(w.x - e.x, w.y - e.y);
      if (d > 1e-9) sum += Math.max(0, ((w.x - e.x) * normal.x + (w.y - e.y) * normal.y) / d);
    }
  return sum;
}

/** How little two sides' crowding (`crowding`, in unit vectors' lengths) or room (in bond lengths) may differ by and still be taken as alike. */
const ALIKE = 0.1;

/**
 * A regular ring of `n` fused on bond `bondId`: the bond kept, as it is, as
 * one of its sides, every side as long as it, on the side of it with more
 * room - the side the other bonds at its ends crowd less (`crowding`): on a
 * ring's bond, outside the ring, and in a bay, on round the rings there.
 * Where they crowd both sides alike (a bond of a zigzag chain, a bond alone,
 * the middle bond of a bay), the side outside the ring the bond is in, unless
 * there is clearly more room inside it (a macrocycle); else the side whose
 * corners and middle come least near what is drawn (`roomOf`);
 * where that is alike too, the side the pointer is on (`pointer`), else the
 * upper one.
 *
 * It is joined to that bond's own structure alone. Where atoms of it stand
 * where the ring's corners would (`SAME_ATOM`), the ring goes to the bond's
 * other side if that one is free; where neither is - a bay, the last ring of
 * a sheet of them - it closes on those atoms (`closedOn`: pyrene's skeleton
 * from phenanthrene's). A side inside a ring the bond is in is never the
 * other side gone to. Where an atom of another structure stands there, that
 * side is not taken at all: closed on it, the two would be one compound, and
 * beside it the ring would read so. So what a ring makes of a structure is
 * the same whatever stands beside it. Null where no side is left, and where
 * there is no such bond.
 */
export function ringOnBond(drawing: Drawing, bondId: number, n: number, pointer?: Pt | null): RingJoined | null {
  const bond = drawing.bonds.find((b) => b.id === bondId);
  const a = bond && drawing.atoms.find((x) => x.id === bond.a);
  const b = bond && drawing.atoms.find((x) => x.id === bond.b);
  if (!bond || !a || !b) return null;
  const side = ownMath.hypot(b.x - a.x, b.y - a.y);
  if (!(side > 1e-9)) return null;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const normal = { x: -(b.y - a.y) / side, y: (b.x - a.x) / side };
  const apothem = side / (2 * ownMath.tan(Math.PI / n));
  const r = ringRadius(n, side);
  const own = new Set([a.id, b.id]);
  const each = [1, -1].map((s) => {
    const c = { x: mid.x + s * apothem * normal.x, y: mid.y + s * apothem * normal.y };
    const ta = ownMath.atan2(a.y - c.y, a.x - c.x);
    const tb = ownMath.atan2(b.y - c.y, b.x - c.x);
    // (on round from b, away from a: a full step each, the way from a to b)
    let step = tb - ta;
    step = ownMath.atan2(ownMath.sin(step), ownMath.cos(step));
    const corners: Pt[] = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
    for (let k = 1; k <= n - 2; k++) corners.push({ x: c.x + r * ownMath.cos(tb + k * step), y: c.y + r * ownMath.sin(tb + k * step) });
    return { s, c, corners, crowded: crowding(drawing, [a, b], { x: s * normal.x, y: s * normal.y }), room: roomOf(drawing, corners, c, own) };
  });
  const [up, down] = each;
  const inRing = ringSides(drawing, a, b, normal);
  /** The side it goes on, atoms standing at its corners or not. */
  const sideFor = () => {
    if (Math.abs(up.crowded - down.crowded) > ALIKE) return up.crowded < down.crowded ? up : down;
    // (one side inside a ring the bond is in, the other not: outside, unless inside is clearly roomier - a corner on an atom counted as no room)
    if (inRing.has(1) !== inRing.has(-1)) {
      const [outside, inside] = inRing.has(1) ? [down, up] : [up, down];
      const room = (e: typeof up) => Math.max(e.room, SAME_ATOM * side);
      if (room(outside) >= room(inside) - ALIKE * side) return outside;
    }
    if (Math.abs(up.room - down.room) > 1e-6 * side) return up.room > down.room ? up : down;
    const pointed = pointer ? (pointer.x - mid.x) * normal.x + (pointer.y - mid.y) * normal.y : 0;
    if (Math.abs(pointed) > 1e-9) return pointed > 0 ? up : down;
    return normal.y > 1e-9 || (Math.abs(normal.y) <= 1e-9 && normal.x > 0) ? up : down;
  };
  const chosen = sideFor();
  const other = chosen === up ? down : up;
  const mine = structureOf(drawing, a.id);
  const [ours, others] = [drawing.atoms.filter((x) => mine.has(x.id)), drawing.atoms.filter((x) => !mine.has(x.id))];
  // (the bond's own two ends stand at the first two corners)
  const onOurs = (e: (typeof each)[number]) => onAnAtom(ours, e.corners.slice(2), side);
  const sides = inRing.has(other.s) ? [chosen] : [chosen, other];
  const free = sides.filter((e) => !onOurs(e));
  const taken = (free.length ? free : sides).find((e) => !onAnAtom(others, e.corners.slice(2), side));
  return taken ? closedOn(drawing, taken.corners, a.id, b.id, side) : null;
}

/** The sides of the bond between `a` and `b` (1, that of `normal`; -1, the other) that a ring it is in lies on, by that ring's middle. */
function ringSides(drawing: Drawing, a: { id: number } & Pt, b: { id: number }, normal: Pt): Set<number> {
  const graph = ringGraph(drawing.atoms, drawing.bonds);
  const rings = graph.ringsHolding(a.id).filter((round) => [1, round.length - 1].some((k) => round[(round.indexOf(a.id) + k) % round.length] === b.id));
  return new Set(rings.map((round) => (round.reduce((t, id) => t + (graph.at(id)!.x - a.x) * normal.x + (graph.at(id)!.y - a.y) * normal.y, 0) > 0 ? 1 : -1)));
}

/**
 * Where a new bond out of atom `atomId` goes, where there is room (`way`,
 * its angle), and how long it is (`side`, a bond as the atom's structure is
 * drawn): out of an atom of a ring, into the widest room its rings leave, on
 * its bisector, as Clean-up places a ring atom's group (./ringsByHand
 * `roomOutsideRings`); else along the middle of the widest room its bonds
 * leave round it - straight on from a lone bond; from an atom with none, up
 * and to the right at 30 degrees, as a bond from empty space is drawn. Where
 * two rooms are as wide, the one whose middle points higher. What a ring or a
 * group typed in Quick Add's field is joined to an atom by
 * (utils/quickAddSmiles). Null where there is no such atom.
 */
export function bondOutOf(drawing: Drawing, atomId: number): { way: number; side: number } | null {
  const x = drawing.atoms.find((a) => a.id === atomId);
  if (!x) return null;
  const at = new Map(drawing.atoms.map((a) => [a.id, a]));
  const around = drawing.bonds
    .flatMap((b) => (b.a === atomId ? [at.get(b.b)] : b.b === atomId ? [at.get(b.a)] : []))
    .filter((p): p is NonNullable<typeof p> => !!p && ownMath.hypot(p.x - x.x, p.y - x.y) > 1e-9)
    .map((p) => ownMath.atan2(p.y - x.y, p.x - x.x))
    .sort((p, q) => p - q);
  let way = Math.PI / 6;
  const outside = roomOutsideRings(ringGraph(drawing.atoms, drawing.bonds), atomId);
  if (outside != null) way = outside;
  else if (around.length) {
    let best = { gap: -1, mid: way };
    for (let i = 0; i < around.length; i++) {
      const t = around[i];
      const gap = i + 1 < around.length ? around[i + 1] - t : around[0] + 2 * Math.PI - t;
      const mid = t + gap / 2;
      if (gap > best.gap + 1e-9 || (Math.abs(gap - best.gap) <= 1e-9 && ownMath.sin(mid) > ownMath.sin(best.mid) + 1e-9)) best = { gap, mid };
    }
    way = best.mid;
  }
  return { way, side: bondLengthFrom(drawing.atoms, atomId) };
}

/** How far what is joined to an atom keeps from what is drawn, where there is room for it, in bond lengths: nearer crowds it (as utils/ringsByHand has it). */
const CLEAR = 0.5;

/** How a new bond out of an atom is turned out of the middle of its room where what it brings would crowd something there: by steps of this, in radians. */
const TURN = Math.PI / 36;

/** How near a bond of the atom's a new one is turned at the most, in radians. */
const BESIDE = Math.PI / 4;

/**
 * The ways a new bond out of atom `atomId` may go, the best first: where a bond out of it goes (`bondOutOf`); turned out of the middle
 * of that room, by steps of `TURN`, a step at a time to either side; then the atom's other rooms, the widest first, each so too. Null
 * where there is no such atom.
 */
export function waysOut(drawing: Drawing, atomId: number): { ways: number[]; side: number } | null {
  const x = drawing.atoms.find((a) => a.id === atomId);
  const out = bondOutOf(drawing, atomId);
  if (!x || !out) return null;
  const bonded = new Set(drawing.bonds.flatMap((b) => (b.a === atomId ? [b.b] : b.b === atomId ? [b.a] : [])));
  const drawn = drawing.atoms
    .filter((a) => bonded.has(a.id) && ownMath.hypot(a.x - x.x, a.y - x.y) > 1e-9)
    .map((a) => ownMath.atan2(a.y - x.y, a.x - x.x))
    .sort((p, q) => p - q);
  const rooms = drawn.map((t, i) => {
    const wide = (i + 1 < drawn.length ? drawn[i + 1] : drawn[0] + 2 * Math.PI) - t;
    return { mid: t + wide / 2, wide };
  });
  if (!rooms.length) rooms.push({ mid: out.way, wide: 2 * Math.PI });
  const off = (g: { mid: number }) => 1 - ownMath.cos(g.mid - out.way);
  rooms.sort((p, q) => Number(off(q) < 1e-9) - Number(off(p) < 1e-9) || q.wide - p.wide);
  const ways = [out.way];
  rooms.forEach((g, i) => {
    const slack = g.wide / 2 - BESIDE;
    if (i > 0 && slack >= 0) ways.push(g.mid);
    for (let k = 1; k * TURN <= slack; k++) ways.push(g.mid + k * TURN, g.mid - k * TURN);
  });
  return { ways, side: out.side };
}

/** How near `p` comes to the line from `a` to `b`. */
function fromLine(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return ownMath.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Whether the lines a-b and c-d cross. */
function cross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const side = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;
}

/**
 * How much room a ring hung from the atom at `x` has, its corners `corners`, the first the one the new bond goes to, its middle
 * `middle`: how near it and that bond come to the atoms and the bonds drawn round them (`near`, the atom itself and its bonds left
 * out) - none where a bond drawn crosses them, or an atom drawn lies in the ring.
 */
function roomHung(near: { atoms: readonly Pt[]; bonds: readonly (readonly [Pt, Pt])[] }, x: Pt, corners: readonly Pt[], middle: Pt): number {
  const lines = [[x, corners[0]] as const, ...corners.map((p, k) => [p, corners[(k + 1) % corners.length]] as const)];
  const apothem = fromLine(middle, corners[0], corners[1]);
  let least = Infinity;
  for (const a of near.atoms) {
    if (ownMath.hypot(a.x - middle.x, a.y - middle.y) < apothem) return 0;
    for (const [p, q] of lines) least = Math.min(least, fromLine(a, p, q));
  }
  for (const [p, q] of near.bonds) {
    if (lines.some(([a, b]) => cross(p, q, a, b))) return 0;
    for (const c of corners) least = Math.min(least, fromLine(c, p, q));
  }
  return least;
}

/**
 * A regular ring of `n` joined to atom `atomId` by a new bond, a bond long,
 * where a bond out of the atom goes where there is room (`bondOutOf`). The
 * ring hangs from the new bond's end, its middle straight on along the bond.
 * Joined there and nowhere else: it closes on no atom drawn, of another
 * structure or of the same one bent round to it - that would be another
 * compound. Where it would come nearer than `CLEAR` to what is drawn, its
 * bond is turned, no further than clears it (`waysOut`); where nothing clears
 * it, it goes where it is freest. Null where it would lie on an atom drawn
 * whichever way it went, and where there is no such atom.
 */
export function ringOnAtom(drawing: Drawing, atomId: number, n: number): RingJoined | null {
  const x = drawing.atoms.find((a) => a.id === atomId);
  const out = waysOut(drawing, atomId);
  if (!x || !out) return null;
  const { ways, side } = out;
  const r = ringRadius(n, side);
  // (what lies within reach of it whichever way it goes)
  const reach = 2 * (side + r);
  const at = new Map(drawing.atoms.map((a) => [a.id, a]));
  const near = {
    atoms: drawing.atoms.filter((a) => a.id !== atomId && ownMath.hypot(a.x - x.x, a.y - x.y) <= reach),
    bonds: drawing.bonds.flatMap((b) => {
      const p = at.get(b.a);
      const q = at.get(b.b);
      return p && q && b.a !== atomId && b.b !== atomId && fromLine(x, p, q) <= reach ? [[p, q] as const] : [];
    }),
  };
  let best: { corners: Pt[]; room: number } | null = null;
  for (const way of ways) {
    const u = { x: ownMath.cos(way), y: ownMath.sin(way) };
    const first = { x: x.x + side * u.x, y: x.y + side * u.y };
    const c = { x: first.x + r * u.x, y: first.y + r * u.y };
    const corners = Array.from({ length: n }, (_, k) => {
      const t = way + Math.PI + (k * 2 * Math.PI) / n;
      return { x: c.x + r * ownMath.cos(t), y: c.y + r * ownMath.sin(t) };
    });
    corners[0] = first;
    if (onAnAtom(near.atoms, corners, side)) continue;
    const room = Math.min(roomHung(near, x, corners, c), CLEAR * side);
    if (!best || room > best.room + 1e-9 * side) best = { corners, room };
    if (best.room >= CLEAR * side) break;
  }
  if (!best) return null;
  return { atoms: best.corners, bonds: [{ a: { id: atomId }, b: { new: 0 } }, ...best.corners.map((_, k) => ({ a: { new: k }, b: { new: (k + 1) % n } }))] };
}
