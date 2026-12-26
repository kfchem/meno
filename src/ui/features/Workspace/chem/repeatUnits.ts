/**
 * A structure drawn with a repeat unit in brackets, as the compound it is:
 * the unit there as many times as its count says (docs/EDITOR-2D.md,
 * *Brackets round a repeat unit*). What works a composition out of a
 * drawing - formula, SMILES, 3D, what a plugin is given, identity - goes
 * through here, so that one unit drawn is never taken for all of them; the
 * drawing itself, and a file, keep the one unit and its brackets.
 *
 * Pure: no DOM, no store.
 */
import { isRepeated, REPEATS_WHY, tooManyRepeated, wholeCount, withoutUnits } from "../../../../lib/chem/repeatCount";
import * as ownMath from "../../../../lib/ownMath";
import { keptBondMoved, keptCentreMoved } from "../configuration/kept";
import type { Atom, Bond, Model } from "../store/types";

/** The most atoms drawn a structure may have once its units are written out: for its SMILES and its identity, and for a 3D structure. */
export const WRITTEN_MOST = 2000;
export const WRITTEN_MOST_3D = 200;

/** A group of repeat units in a drawing: its atoms by id, how many times they come, and its two bonds out - none where it is bonded to nothing. */
type Unit = { id: number; atoms: Set<number>; n: number; connect?: string; out: Bond[] };

type Units = { units: Unit[] } | { why: string };

const NONE: Units = { units: [] };

/** The repeat units of a drawing, the innermost first; or why it cannot be said what they come to. */
function unitsOf(part: Model): Units {
  const drawn = unitsDrawn(part);
  if (!drawn.length) return NONE;
  const units: Unit[] = [];
  for (const g of drawn) {
    const atoms = new Set(g.atoms);
    const n = g.type === "SRU" ? wholeCount(g.count) : null;
    if (n == null) return { why: REPEATS_WHY.count };
    if (n === 1) continue;
    const out = part.bonds.filter((b) => atoms.has(b.a) !== atoms.has(b.b));
    // (a bond to a whole ring, a lent pair or a hydrogen bond is no bond a chain runs on by)
    if (out.length && (out.length !== 2 || out.some((b) => b.order !== 1 || b.dative || b.coordination || b.hydrogen || b.query || b.endpoints?.length))) return { why: REPEATS_WHY.joined };
    units.push({ id: g.id, atoms, n, ...(g.connect ? { connect: g.connect } : {}), out });
  }
  units.sort((p, q) => p.atoms.size - q.atoms.size);
  // (one within another, or apart: two that share some of their atoms are neither)
  for (const [i, u] of units.entries())
    for (const v of units.slice(i + 1)) {
      const shared = [...u.atoms].filter((x) => v.atoms.has(x)).length;
      if (shared && shared !== u.atoms.size) return { why: REPEATS_WHY.joined };
    }
  return { units };
}

/** Each repeat unit a drawing's brackets stand round: its atoms by id, and its count as written - empty where there is none; how its ends are joined, where a file says. */
export function unitsDrawn(part: Pick<Model, "atoms">): { id: number; type: string; atoms: number[]; count: string; connect?: string }[] {
  const units = new Map<number, { id: number; type: string; atoms: number[]; count: string; connect?: string }>();
  for (const a of part.atoms)
    for (const g of a.sgroups ?? []) {
      if (!isRepeated(g)) continue;
      const had = units.get(g.id);
      if (had) had.atoms.push(a.id);
      else units.set(g.id, { id: g.id, type: g.type, atoms: [a.id], count: g.label ?? "", ...(g.connect ? { connect: g.connect } : {}) });
    }
  return [...units.values()];
}

/**
 * What a drawing's brackets say of its repeat units, as one text - each
 * unit's count, how its ends are joined, and how many atoms it holds, in no
 * order of theirs: for a key that is to change with them. Empty where it
 * has none. With `names`, each unit's atoms by id instead of how many.
 */
export function unitsSaid(part: Pick<Model, "atoms">, names = false): string {
  return unitsDrawn(part)
    .map((u) => `${u.type}:${u.count}:${u.connect ?? ""}:${names ? u.atoms.sort((p, q) => p - q).join(",") : u.atoms.length}`)
    .sort()
    .join(";");
}

/**
 * How many times each atom of a drawing comes, by id - those that come once
 * left out - or why it cannot be said: for a formula, which needs no unit
 * written out. (A unit's two bonds out are single, so that each of its
 * copies carries the hydrogens the one drawn does.)
 */
export function timesOf(part: Model): { times: ReadonlyMap<number, number> } | { why: string } {
  const found = unitsOf(part);
  if ("why" in found) return found;
  const times = new Map<number, number>();
  for (const u of found.units) for (const id of u.atoms) times.set(id, (times.get(id) ?? 1) * u.n);
  return { times };
}

/** Why a drawing has no composition, or none that can be written out within `most` atoms: null where it has. */
export function repeatsWhy(part: Model, most = Infinity): string | null {
  if (!part.atoms.some((a) => a.sgroups?.some(isRepeated))) return null;
  const written = unitsWritten(part, most);
  return "why" in written ? written.why : null;
}

/** A drawing with its repeat units written out: its own atoms first, as they were and in their order, then the copies'; and which atom and bond drawn each copied one is of, by id. */
export type Written = { model: Model; atomOf: ReadonlyMap<number, number>; bondOf: ReadonlyMap<number, number> };

/**
 * `part` with each repeat unit there as many times as its count says, or
 * why it cannot be. The copies follow one another head to tail (head to
 * head where the file says so), each set at the end of the one before, and
 * turned so that every atom's bonds go the ways they are drawn: what a
 * wedge says of a centre it says of the centre's copies. Its brackets are
 * gone from it. `part` itself where it has none.
 */
export function unitsWritten(part: Model, most = WRITTEN_MOST): Written | { why: string } {
  const found = unitsOf(part);
  if ("why" in found) return found;
  if (!found.units.length) return { model: part, atomOf: new Map(), bondOf: new Map() };
  const times = timesOf(part) as { times: ReadonlyMap<number, number> };
  const count = part.atoms.reduce((sum, a) => sum + (times.times.get(a.id) ?? 1), 0);
  if (count > most) return { why: tooManyRepeated(count, most) };
  let next = part.atoms.reduce((m, a) => Math.max(m, a.id, ...(a.sgroups ?? []).map((g) => g.id)), part.bonds.reduce((m, b) => Math.max(m, b.id), 0)) + 1;
  const atomOf = new Map<number, number>();
  const bondOf = new Map<number, number>();
  let model = part;
  for (const u of found.units) {
    // (its atoms as they are now: with the copies of a unit within it)
    const atoms = new Set(model.atoms.filter((a) => u.atoms.has(atomOf.get(a.id) ?? a.id)).map((a) => a.id));
    const out = model.bonds.filter((b) => atoms.has(b.a) !== atoms.has(b.b));
    const once = repeated(model, { ...u, atoms, out }, () => next++, atomOf, bondOf);
    if ("why" in once) return once;
    model = once;
  }
  // (written out, it has no brackets: a count left on it would be counted again)
  return { model: { ...model, atoms: model.atoms.map((a) => withoutUnits(a)) }, atomOf, bondOf };
}

/** `part` of `model` with the repeat units it holds whole, and no brackets round what is only a part of one: two carbons out of a unit there three times are not three of the two. */
export function withWholeUnits<T extends Pick<Model, "atoms">>(part: T, model: Pick<Model, "atoms">): T {
  const here = new Map(unitsDrawn(part).map((u) => [u.id, u.atoms.length]));
  if (!here.size) return part;
  const partly = new Set(unitsDrawn(model).flatMap((u) => (here.has(u.id) && here.get(u.id)! < u.atoms.length ? [u.id] : [])));
  return partly.size ? { ...part, atoms: part.atoms.map((a) => withoutUnits(a, partly)) } : part;
}

const turned = (p: { x: number; y: number }, t: number) => ({ x: p.x * ownMath.cos(t) - p.y * ownMath.sin(t), y: p.x * ownMath.sin(t) + p.y * ownMath.cos(t) });

/** An atom's own things that are of the one drawn alone, and no copy's: its number in a reaction, its place in a stack, what was unsure of it. */
function copied(a: Atom): Atom {
  const { map: _map, record: _record, stack: _stack, unsure: _unsure, seen: _seen, flatKept: _flat, ...rest } = a as Atom & { record?: unknown };
  return rest;
}

/** One unit's copies put in. */
function repeated(model: Model, u: Unit, id: () => number, atomOf: Map<number, number>, bondOf: Map<number, number>): Model | { why: string } {
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const unit = model.atoms.filter((a) => u.atoms.has(a.id));
  const within = model.bonds.filter((b) => u.atoms.has(b.a) && u.atoms.has(b.b));
  const source = (of: Map<number, number>, x: number) => of.get(x) ?? x;
  const maps: Map<number, number>[] = [new Map(unit.map((a) => [a.id, a.id]))];
  for (let k = 1; k < u.n; k++) {
    const m = new Map<number, number>();
    for (const a of unit) {
      const to = id();
      m.set(a.id, to);
      atomOf.set(to, source(atomOf, a.id));
    }
    maps.push(m);
  }
  const bondCopies = (m: Map<number, number>, near: Map<number, number>): Bond[] =>
    within.map((b) => {
      const to = id();
      bondOf.set(to, source(bondOf, b.id));
      return bondMoved({ ...b, id: to, a: m.get(b.a)!, b: m.get(b.b)!, ...(b.narrow != null ? { narrow: m.get(b.narrow) ?? b.narrow } : {}), ...(b.endpoints ? { endpoints: b.endpoints.map((e) => m.get(e) ?? e) } : {}) }, b, near);
    });
  // (bonded to nothing: so many of it, one beside another)
  if (!u.out.length) {
    const xs = unit.map((a) => a.x);
    const step = Math.max(...xs) - Math.min(...xs) + 4;
    const atoms = [...model.atoms];
    const bonds = [...model.bonds];
    for (let k = 1; k < u.n; k++) {
      for (const a of unit) atoms.push(atomMoved({ ...copied(a), id: maps[k].get(a.id)!, x: a.x + k * step }, a, maps[k]));
      bonds.push(...bondCopies(maps[k], maps[k]));
    }
    return { atoms, bonds };
  }
  const ends = u.out.map((b) => (u.atoms.has(b.a) ? { bond: b, inner: b.a, outer: b.b } : { bond: b, inner: b.b, outer: b.a }));
  const [first, last] = ends;
  const headToHead = u.connect === "HH";
  // (a unit of one atom at both its ends is joined one way only, whatever is said of it)
  if (u.connect === "EU" && first.inner !== last.inner) return { why: REPEATS_WHY.ends };
  const wedged = (e: (typeof ends)[number]) => !!e.bond.stereo && e.bond.stereo !== "none" && e.bond.stereo !== "either" && (e.bond.narrow == null || e.bond.narrow === e.inner);
  if (headToHead ? wedged(first) || wedged(last) : wedged(first) && wedged(last)) return { why: REPEATS_WHY.wedges };
  // (what lies past its far end: carried on to the end of the last copy - unless it comes round to the unit again)
  const beyond = new Set([last.outer]);
  const reach = [last.outer];
  while (reach.length) {
    const x = reach.pop()!;
    for (const b of model.bonds) {
      const y = b.a === x ? b.b : b.b === x ? b.a : null;
      if (y == null || beyond.has(y) || u.atoms.has(y)) continue;
      beyond.add(y);
      reach.push(y);
    }
  }
  const closes = beyond.has(first.outer);
  const states = (x: number) =>
    model.bonds.some((b) => ((b.stereo === "up" || b.stereo === "down" || b.stereo === "wavy") && b.narrow === x) || (b.order === 2 && (b.a === x || b.b === x) && model.bonds.some((c) => c !== b && [c.a, c.b].includes(b.a === x ? b.b : b.a))));
  if (closes && (states(last.inner) || states(last.outer))) return { why: REPEATS_WHY.ring };
  const at = (x: number) => byId.get(x)!;
  const way = (e: (typeof ends)[number]) => ({ x: at(e.outer).x - at(e.inner).x, y: at(e.outer).y - at(e.inner).y });
  // (where a copy lies: how far it is turned, and where its atom at the end it is joined by goes)
  type Lies = { turn: number; enter: (typeof ends)[number]; leave: (typeof ends)[number]; to: { x: number; y: number } };
  const placed = (l: Lies, p: { x: number; y: number }) => {
    const o = at(l.enter.inner);
    const q = turned({ x: p.x - o.x, y: p.y - o.y }, l.turn);
    return { x: l.to.x + q.x, y: l.to.y + q.y };
  };
  const lies: Lies[] = [{ turn: 0, enter: first, leave: last, to: { x: at(first.inner).x, y: at(first.inner).y } }];
  for (let k = 1; k < u.n; k++) {
    const before = lies[k - 1];
    const on = turned(way(before.leave), before.turn);
    const enter = headToHead ? before.leave : first;
    const leave = headToHead ? before.enter : last;
    const from = placed(before, at(before.leave.inner));
    const d = way(enter);
    lies.push({ turn: ownMath.atan2(-on.y, -on.x) - ownMath.atan2(d.y, d.x), enter, leave, to: { x: from.x + on.x, y: from.y + on.y } });
  }
  // (each copy's neighbours across its brackets, for what its atoms keep of their configuration: the end of the next, the end of the one before, or what the first and the last were bonded to)
  const near = lies.map((l, k) => {
    const m = new Map([...byId.keys()].map((x) => [x, x]));
    for (const [p, q] of maps[k]) m.set(p, q);
    if (k > 0) m.set(l.enter.outer, maps[k - 1].get(lies[k - 1].leave.inner)!);
    if (k < u.n - 1) m.set(l.leave.outer, maps[k + 1].get(lies[k + 1].enter.inner)!);
    return m;
  });
  const end = lies[u.n - 1];
  const endAt = maps[u.n - 1].get(end.leave.inner)!;
  const outside = new Map([...byId.keys()].map((x) => [x, x]));
  outside.set(last.inner, endAt);
  // (what lies past it goes where the last copy's end points, turned with it)
  const lead = way(last);
  const shift = turned(way(end.leave), end.turn);
  const endPlace = placed(end, at(end.leave.inner));
  const pastTurn = ownMath.atan2(shift.y, shift.x) - ownMath.atan2(lead.y, lead.x);
  const past = (a: Atom): Atom => {
    if (closes || !beyond.has(a.id)) return a;
    const o = at(last.outer);
    const q = turned({ x: a.x - o.x, y: a.y - o.y }, pastTurn);
    return { ...a, x: endPlace.x + shift.x + q.x, y: endPlace.y + shift.y + q.y };
  };
  const atoms: Atom[] = model.atoms.map((a) => (u.atoms.has(a.id) ? atomMoved(a, a, near[0]) : atomMoved(past(a), a, outside)));
  for (let k = 1; k < u.n; k++) for (const a of unit) atoms.push(atomMoved({ ...copied(a), id: maps[k].get(a.id)!, ...placed(lies[k], a) }, a, near[k]));
  const bonds: Bond[] = model.bonds.map((b) => {
    if (b === last.bond) {
      const moved = { ...b, ...(b.a === last.inner ? { a: endAt } : { b: endAt }), ...(b.narrow === last.inner ? { narrow: endAt } : {}) };
      return u.n > 1 ? bondMoved(moved, b, outside) : b;
    }
    return bondMoved(b, b, u.atoms.has(b.a) && u.atoms.has(b.b) ? near[0] : outside);
  });
  for (let k = 1; k < u.n; k++) {
    bonds.push(...bondCopies(maps[k], near[k]));
    // (the bond between two units: drawn as whichever of the two through the brackets has a wedge that is the unit's own)
    const [p, q] = [lies[k - 1].leave, lies[k].enter];
    const [from, to] = [maps[k - 1].get(p.inner)!, maps[k].get(q.inner)!];
    const own = wedged(p) ? { stereo: p.bond.stereo, narrow: from } : wedged(q) ? { stereo: q.bond.stereo, narrow: to } : {};
    const link = id();
    bondOf.set(link, source(bondOf, p.bond.id));
    bonds.push({ id: link, a: from, b: to, order: 1, ...own });
  }
  return { atoms, bonds };
}

/** `a` with what `was` keeps of its configuration, its neighbours by their new ids. */
function atomMoved(a: Atom, was: Atom, near: ReadonlyMap<number, number>): Atom {
  if (!was.config) return a;
  const config = keptCentreMoved(was.config, near);
  const { config: _c, ...rest } = a;
  return config ? { ...rest, config } : rest;
}

/** `b` with what `was` keeps of its configuration, likewise. */
function bondMoved(b: Bond, was: Bond, near: ReadonlyMap<number, number>): Bond {
  if (!was.config) return b;
  const config = keptBondMoved(was.config, near);
  const { config: _c, ...rest } = b;
  return config ? { ...rest, config } : rest;
}
