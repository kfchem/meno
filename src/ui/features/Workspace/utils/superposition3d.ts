/**
 * Structures in 3D laid on each other (docs/WORKSPACE.md, *Superposition*): molecules of their own that stand and turn as one. Each says
 * which superposition it is one of and what it was laid by (`Superposed3D`); where it is, and how it is turned, follows from the first of
 * them, so that nothing done to one - a move, a turn, another conformer shown - parts them:
 *
 * - Each has a rigid move from its own coordinates into those they share (`movesOf`): its fit made over its pairs in the frames shown, or,
 *   without a fit, the move it keeps.
 * - From where the first stands and how it is turned, those moves give every other's place and turn (`placedOnFirst`): what the store
 *   shows (../store/superposedAsOne).
 * - What a change of the document does to them follows from it (`superpositionsSettled`): one left alone is no superposition; atoms gone
 *   take their pairs with them, and a fit too few are left for; one of them magnified, all are.
 *
 * Pure: no store, no style.
 */
import { WORLD_PER_ANGSTROM, magnifiedOf } from "./molecule3d";
import { inDocument } from "./shownAs";
import { CHAIN_COLOURS } from "./ribbon";
import { apart, carried, fitted, fittedNear, fixesTurn, turnOf, type Point, type RigidMove } from "../../../../lib/chem/rigidFit";
import { APART, heldNow, type Superposed, type Superposition } from "../../../../lib/chem/superpose";
import type { Differing } from "../../../../lib/chem/pairedUnits";
import type { Carried3D, Molecule3D, Superposed3D, SuperposedFit, Turn3D } from "../store/types";

/**
 * The colours superposed structures are told apart by, in the order they are given: the chains' (./ribbon `CHAIN_COLOURS`), those first
 * that no common element has. A structure's carbons are drawn in its colour beside the other elements in theirs, and blue ones, which
 * the chains begin with, would be taken for nitrogens.
 */
export const LAID_COLOURS = [5, 1, 3, 2, 4, 6, 7, 0].map((i) => CHAIN_COLOURS[i]);
/** The elements whose own colours are close to the second of them, an orange: where one of the structures has such an atom, that colour is given last - a haem's iron or a phosphate's phosphorus is not lost among orange carbons. */
const ORANGE_ELEMENTS: ReadonlySet<string> = new Set(["Fe", "Cu", "P", "Se"]);
const coloursFor = (structures: readonly Pick<Molecule3D, "atoms">[]): readonly string[] =>
  structures.some((m) => m.atoms.some((a) => ORANGE_ELEMENTS.has(a.el))) ? [LAID_COLOURS[0], ...LAID_COLOURS.slice(2), LAID_COLOURS[1]] : LAID_COLOURS;

type Q = RigidMove["q"];
type At = Molecule3D["at"];
/** A structure of a superposition, as this reads it. */
type Laid = Pick<Molecule3D, "id" | "atoms" | "frames" | "at" | "magnified" | "superposed">;

// --- rigid moves ---------------------------------------------------------------

const turnedBy = ([a, b, c, d]: Q, [w, x, y, z]: Q): Q => [
  a * w - b * x - c * y - d * z,
  a * x + b * w + c * z - d * y,
  a * y - b * z + c * w + d * x,
  a * z + b * y - c * x + d * w,
];
const back = ([w, x, y, z]: Q): Q => [w, -x, -y, -z];
const unit = (q: Q): Q => {
  const l = Math.hypot(...q) || 1;
  return q.map((v) => v / l) as Q;
};
const ORIGIN: Point = { x: 0, y: 0, z: 0 };
/** The move that leaves everything where it is. */
export const STAYS: RigidMove = { q: [1, 0, 0, 0], from: ORIGIN, to: ORIGIN };

/** One move after another: `then` of what `first` gives. */
export function movedOn(then: RigidMove, first: RigidMove): RigidMove {
  return { q: unit(turnedBy(then.q, first.q)), from: first.from, to: carried(then, first.to) };
}
/** The move that takes back `m`. */
export const undone = (m: RigidMove): RigidMove => ({ q: back(m.q), from: m.to, to: m.from });

const quaternionOf = (t: Turn3D | undefined): Q => (t ? unit([t[3], t[0], t[1], t[2]]) : [1, 0, 0, 0]);
const turnOfQ = ([w, x, y, z]: Q): Turn3D => [x, y, z, w];

// --- the coordinates of a frame --------------------------------------------------

/** Its frames after its own geometry: each that holds every atom. */
const wholeFrames = (m: Pick<Laid, "atoms" | "frames">): number[][] => (m.frames ?? []).filter((f) => f.length === 3 * m.atoms.length);
/** Which of a molecule's frames is shown, as it is drawn (./molecule3d `solidOf`): its own geometry first, then each frame that holds every atom. */
function framed(m: Pick<Laid, "atoms" | "frames">, frame: number | undefined): { at: number; xyz: readonly number[] | null } {
  const whole = wholeFrames(m);
  const at = Math.min(Math.max(0, Math.round(frame ?? 0)), whole.length);
  return { at, xyz: at === 0 ? null : whole[at - 1] };
}
const pointIn = (m: Pick<Laid, "atoms">, xyz: readonly number[] | null, i: number): Point =>
  xyz ? { x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] } : { x: m.atoms[i].x, y: m.atoms[i].y, z: m.atoms[i].z };

/** The atoms of the frame a molecule shows, where they are in its own coordinates. */
export function pointsShown(m: Pick<Laid, "atoms" | "frames">, frame?: number): Point[] {
  const { xyz } = framed(m, frame);
  return m.atoms.map((_, i) => pointIn(m, xyz, i));
}

const middles = new WeakMap<object, Point>();
/** The middle of its atoms, in the frame it shows: what it is drawn, and turned, about. */
function middleShown(m: Pick<Laid, "atoms" | "frames">, frame: number | undefined): Point {
  const { xyz } = framed(m, frame);
  const key = xyz ?? m.atoms;
  let c = middles.get(key);
  if (!c) {
    const n = m.atoms.length || 1;
    c = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < m.atoms.length; i++) {
      const p = pointIn(m, xyz, i);
      c.x += p.x / n;
      c.y += p.y / n;
      c.z += p.z / n;
    }
    middles.set(key, c);
  }
  return c;
}

const reaches = new WeakMap<object, number>();
/** How far its furthest atom is from that middle, in ångströms. */
function furthestShown(m: Pick<Laid, "atoms" | "frames">, frame: number | undefined): number {
  const { xyz } = framed(m, frame);
  const key = xyz ?? m.atoms;
  let r = reaches.get(key);
  if (r == null) {
    const c = middleShown(m, frame);
    r = 0;
    for (let i = 0; i < m.atoms.length; i++) r = Math.max(r, apart(c, pointIn(m, xyz, i)));
    reaches.set(key, r);
  }
  return r;
}

// --- the structures of a superposition ---------------------------------------------

/** The structures of each superposition on the page, by its id, each in the order of their numbers: the first first. One alone is none. */
export function superpositionsIn<M extends Pick<Molecule3D, "superposed">>(molecules: readonly M[]): Map<number, M[]> {
  const by = new Map<number, M[]>();
  for (const m of molecules) {
    if (!m.superposed) continue;
    const of = by.get(m.superposed.id);
    if (of) of.push(m);
    else by.set(m.superposed.id, [m]);
  }
  for (const [id, of] of by) {
    if (of.length < 2) by.delete(id);
    else of.sort((a, b) => a.superposed!.n - b.superposed!.n);
  }
  return by;
}

/** The structures `m` is laid on or with, itself among them, the first first; none, where it is in no superposition. */
export function laidWith<M extends Pick<Molecule3D, "superposed">>(molecules: readonly M[], m: M | undefined): M[] {
  return m?.superposed ? (superpositionsIn(molecules.filter((x) => x.superposed?.id === m.superposed!.id)).get(m.superposed.id) ?? []) : [];
}

/** Molecules by id, and with each that is one of a superposition all of that superposition: what moves, turns and is magnified together. */
export function wholesOf(molecules: readonly Pick<Molecule3D, "id" | "superposed">[], ids: Iterable<number>): number[] {
  const asked = new Set(ids);
  const of = new Set(molecules.flatMap((m) => (m.superposed && asked.has(m.id) ? [m.superposed.id] : [])));
  if (!of.size) return [...asked];
  const there = molecules.filter((m) => asked.has(m.id) || (m.superposed && of.has(m.superposed.id))).map((m) => m.id);
  return [...there, ...[...asked].filter((id) => !there.includes(id))];
}

/** The page with, of each superposition one of whose structures is selected, all of them selected: what a move or a turn of the selection takes. The page itself, where that is what is selected. */
export function wholesSelected<S extends { molecules3d: readonly Pick<Molecule3D, "id" | "superposed">[]; sel3d: ReadonlySet<number> }>(st: S): S {
  if (!st.sel3d.size || !st.molecules3d.some((m) => m.superposed && st.sel3d.has(m.id))) return st;
  const ids = wholesOf(st.molecules3d, st.sel3d);
  return ids.length === st.sel3d.size ? st : { ...st, sel3d: new Set(ids) };
}

/** A molecule in no superposition: what is made of a structure of one - a step's result, a copy with an angle set - is no structure of it. */
export function byItself<M extends object>(m: M): M {
  if (!("superposed" in m)) return m;
  const { superposed: _with, ...rest } = m as M & { superposed?: unknown };
  return rest as M;
}

const inRange = (fit: SuperposedFit, m: Pick<Laid, "atoms">, on: Pick<Laid, "atoms">) => fit.pairs.every(([i, j]) => i < m.atoms.length && j < on.atoms.length);

/** Each pair's two points as the structures are shown, a structure's own coordinates each. */
function pairPoints(pairs: readonly (readonly [number, number])[], m: Laid, frame: number | undefined, on: Laid, onFrame: number | undefined): [Point[], Point[]] {
  const [a, b] = [framed(m, frame).xyz, framed(on, onFrame).xyz];
  return [pairs.map(([i]) => pointIn(m, a, i)), pairs.map(([, j]) => pointIn(on, b, j))];
}

/** The frame that tells how a structure is turned by the atoms `of`: the one shown; or where they lie in a line there, or on one point, the last before it in which they do not - else the first after it. Null, none does. */
function toldIn(m: Laid, frame: number | undefined, of: readonly number[]): number | null {
  const { at } = framed(m, frame);
  const tells = (f: number) => {
    const { xyz } = framed(m, f);
    return fixesTurn(of.map((i) => pointIn(m, xyz, i)));
  };
  for (let f = at; f >= 0; f--) if (tells(f)) return f;
  for (let f = at + 1; f <= wholeFrames(m).length; f++) if (tells(f)) return f;
  return null;
}

/** How a structure is turned from one of its frames into another, by all its atoms: a file may turn each of its frames as it likes. */
function turnedInto(m: Laid, from: number | undefined, into: number): Q {
  if (framed(m, from).at === into) return STAYS.q;
  const [a, b] = [pointsShown(m, from), pointsShown(m, into)];
  return (fixesTurn(a) && fixesTurn(b) ? fitted(a, b) : fittedNear(a, b, STAYS.q)).q;
}

/**
 * The move that lays one structure on another by `pairs`, in a frame of each. Where the pairs' atoms are in a line there, or on one point, they do not say how it
 * is turned about it: it keeps the turn it had, in the frame before that told one (`toldIn`), brought on by the least that lays the line on its like. Null, where no frame tells one.
 */
function laidBy(pairs: readonly (readonly [number, number])[], m: Laid, frame: number | undefined, on: Laid, onFrame: number | undefined): RigidMove | null {
  const [f, g] = [toldIn(m, frame, pairs.map(([i]) => i)), toldIn(on, onFrame, pairs.map(([, j]) => j))];
  if (f === null || g === null) return null;
  const then = fitted(...pairPoints(pairs, m, f, on, g));
  if (f === framed(m, frame).at && g === framed(on, onFrame).at) return { q: then.q, from: then.from, to: then.to };
  const had = turnedBy(back(turnedInto(on, onFrame, g)), turnedBy(then.q, turnedInto(m, frame, f)));
  return fittedNear(...pairPoints(pairs, m, frame, on, onFrame), unit(had));
}

type Fitted = { of: readonly [object, object]; move: RigidMove | null };
const fits = new WeakMap<object, Fitted>();
/** A structure's fit onto the one it is laid on, made over its pairs in the frames shown (`laidBy`): from its own coordinates into that one's. Null where the pairs no longer fix a turn. Made once for the frames shown. */
function fitShown(fit: SuperposedFit, m: Laid, frame: number | undefined, on: Laid, onFrame: number | undefined): RigidMove | null {
  const of = [framed(m, frame).xyz ?? m.atoms, framed(on, onFrame).xyz ?? on.atoms] as const;
  const known = fits.get(fit.pairs);
  if (known && known.of[0] === of[0] && known.of[1] === of[1]) return known.move;
  const move = inRange(fit, m, on) ? laidBy(fit.pairs, m, frame, on, onFrame) : null;
  fits.set(fit.pairs, { of, move });
  return move;
}

/** The move of each structure of one superposition (`laid`, all of them) from its own coordinates into those they share, as they are shown: by its number. */
export function movesOf(laid: readonly Laid[], frames: Readonly<Record<number, number>>): Map<number, RigidMove> {
  const by = new Map(laid.map((m) => [m.superposed!.n, m]));
  const moves = new Map<number, RigidMove>();
  const under = new Set<number>();
  const moveOf = (n: number): RigidMove => {
    const known = moves.get(n);
    if (known) return known;
    const m = by.get(n)!;
    const { fit, move } = m.superposed!;
    const on = fit && by.get(fit.onto);
    let out = move ?? STAYS;
    // (laid on one that is laid on it, which a file could say: never followed round)
    if (fit && on && !under.has(n)) {
      under.add(n);
      const laidOn = fitShown(fit, m, frames[m.id], on, frames[on.id]);
      if (laidOn) out = movedOn(moveOf(fit.onto), laidOn);
      under.delete(n);
    }
    moves.set(n, out);
    return out;
  };
  for (const m of laid) moveOf(m.superposed!.n);
  return moves;
}

// --- where each stands ----------------------------------------------------------

/** Where a structure is shown, and how it is turned. */
export type PlacedShown = { at: At; turn: Turn3D };

/** Room kept between the structures and the page under them, past their atoms' centres, in ångströms: the radius of a large atom. */
const ATOM_ROOM = 2.5;

/** How high above the page the first stands where nothing says: as high as keeps every one of them in front of it however they are turned. */
function heightNeeded(laid: readonly Laid[], frames: Readonly<Record<number, number>>, moves: ReadonlyMap<number, RigidMove>, k: number): number {
  const c = carried(moves.get(laid[0].superposed!.n)!, middleShown(laid[0], frames[laid[0].id]));
  let r = 0;
  for (const m of laid) r = Math.max(r, apart(c, carried(moves.get(m.superposed!.n)!, middleShown(m, frames[m.id]))) + furthestShown(m, frames[m.id]));
  return (r + ATOM_ROOM) * k;
}

/**
 * Where each structure of a superposition stands on the page and how it is turned, by id, from where its first stands and how that is
 * turned (`turn`): each drawn about its own middle, as every molecule is.
 */
export function placedOnFirst(laid: readonly Laid[], frames: Readonly<Record<number, number>>, turn: Turn3D | undefined, moves = movesOf(laid, frames)): Map<number, PlacedShown> {
  const [first] = laid;
  const k = WORLD_PER_ANGSTROM * magnifiedOf(first);
  const own = moves.get(first.superposed!.n)!;
  const z = first.at.z ?? heightNeeded(laid, frames, moves, k);
  const shared = turnedBy(quaternionOf(turn), back(own.q));
  const c = carried(own, middleShown(first, frames[first.id]));
  const spin: RigidMove = { q: unit(shared), from: c, to: ORIGIN };
  return new Map(
    laid.map((m) => {
      if (m === first) return [m.id, { at: { ...first.at, z }, turn: turn ?? [0, 0, 0, 1] }];
      const move = moves.get(m.superposed!.n)!;
      const d = carried(spin, carried(move, middleShown(m, frames[m.id])));
      return [m.id, { at: { x: first.at.x + k * d.x, y: first.at.y + k * d.y, z: z + k * d.z }, turn: turnOfQ(unit(turnedBy(shared, move.q))) }];
    }),
  );
}

/**
 * Where the structures of the superpositions among `molecules`, as a copy carries them, stand and how they are turned, by their places in
 * the list, each in the frame `frames` gives for it. `trueSize`: as far from the first as they are at their true size, however large they
 * are shown - for a writer, which is given their atoms at true size.
 */
export function placesAmong(molecules: readonly Carried3D[], frames: readonly (number | undefined)[], trueSize = false): Map<number, PlacedShown> {
  const shown = Object.fromEntries(frames.map((f, i) => [i, f ?? 0]));
  const places = new Map<number, PlacedShown>();
  for (const [first, ...others] of superpositionsIn(molecules.map((m, id) => ({ ...m, id }))).values())
    for (const [i, place] of placedOnFirst([trueSize ? { ...first, magnified: undefined } : first, ...others], shown, first.turn)) places.set(i, place);
  return places;
}

/** Molecules as they are written in one set of coordinates, in the frames `frames` gives, else those they show: superposed structures on each other there as on the page, however large they are shown. The others as they are. */
export function writtenTogether(molecules: readonly Carried3D[], frames: readonly (number | undefined)[] = molecules.map((m) => m.frame)): readonly Carried3D[] {
  const places = placesAmong(molecules, frames, true);
  return places.size ? molecules.map((m, i) => (places.has(i) ? { ...m, ...places.get(i)! } : m)) : molecules;
}

/**
 * A structure's frames as a film goes through them, each its atoms' places in its own coordinates. One laid by its pairs is laid anew at
 * every moment, so that how its file turns one frame against another is not seen; and each is given turned as the one shown is, by those
 * pairs' atoms: halfway between two turned apart, the atoms would be drawn in towards their middle.
 */
export function framesThrough(m: Carried3D): number[][] {
  const frames = [m.atoms.flatMap((a) => [a.x, a.y, a.z]), ...wholeFrames(m)];
  const fit = m.superposed?.fit;
  if (!fit) return frames;
  const [one, itself] = [{ ...m, id: 0 }, fit.pairs.map(([i]) => [i, i] as const)];
  return frames.map((xyz, f) => {
    const move = laidBy(itself, one, f, one, m.frame);
    if (!move) return xyz;
    return m.atoms.flatMap((_, i) => {
      const p = carried(move, pointIn(m, xyz, i));
      return [p.x, p.y, p.z];
    });
  });
}

/**
 * One on which others are laid, on its way from one of `frames` (`framesThrough`) into another, `w` of the way: turned as its atoms are from the
 * one to the other, evenly and the shorter way round - half round, by one of the two ways, kept to its end -, and what else they go taken
 * in a straight line as it turns. Gone straight, atoms that a file turns are drawn in towards the axis, and half round run through it: those
 * laid on them would change over at once.
 */
export function turnsThrough(frames: readonly number[][]): (at: { from: number; to: number; w: number }) => number[] {
  const points = (xyz: readonly number[]): Point[] => Array.from({ length: xyz.length / 3 }, (_, i) => ({ x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] }));
  const ways = new Map<string, { a: Point[]; b: Point[]; move: RigidMove }>();
  const wayOf = (from: number, to: number) => {
    const key = `${from} ${to}`;
    const known = ways.get(key);
    if (known) return known;
    const [a, b] = [points(frames[from]), points(frames[to])];
    const way = { a, b, move: fixesTurn(a) && fixesTurn(b) ? fitted(a, b) : fittedNear(a, b, STAYS.q) };
    ways.set(key, way);
    return way;
  };
  return ({ from, to, w }) => {
    if (w === 0 || from === to) return frames[from];
    const { a, b, move } = wayOf(from, to);
    // (its first number never below 0: the shorter way round)
    const { q } = move;
    const [half, sine] = [Math.acos(Math.min(1, q[0])), Math.hypot(q[1], q[2], q[3])];
    const by = (share: number): Q => (sine < 1e-9 ? STAYS.q : [Math.cos(half * share), ...([q[1], q[2], q[3]].map((v) => (v / sine) * Math.sin(half * share)) as [number, number, number])]);
    const middle = { x: move.from.x + (move.to.x - move.from.x) * w, y: move.from.y + (move.to.y - move.from.y) * w, z: move.from.z + (move.to.z - move.from.z) * w };
    // (each atom from where it is in the one, turned on so far; and from where it is in the other, turned back as far as is left)
    const [on, off] = [
      { q: by(w), from: move.from, to: middle },
      { q: by(w - 1), from: move.to, to: middle },
    ].map((m) => ({ ...m, r: turnOf(m.q) }));
    return a.flatMap((_, i) => {
      const [p, r] = [carried(on, a[i]), carried(off, b[i])];
      return [p.x + (r.x - p.x) * w, p.y + (r.y - p.y) * w, p.z + (r.z - p.z) * w];
    });
  };
}

/** How the first of a superposition is turned where another of it (`n`) is turned to `turn`. */
export function firstTurnedBy(moves: ReadonlyMap<number, RigidMove>, first: number, n: number, turn: Turn3D | undefined): Turn3D {
  return turnOfQ(unit(turnedBy(turnedBy(quaternionOf(turn), back(moves.get(n)!.q)), moves.get(first)!.q)));
}

// --- what the store shows, for the document to go on from ----------------------------

/**
 * Where each structure of a superposition was last seen, and its move then, by the molecule as the document holds it. How they are turned
 * and which frames they show are the view's, and with them where the others stand; but an edit can end what held one there - the first of
 * them deleted, the atoms gone that it was laid by - and it is to stay where it is seen.
 */
const seen = new WeakMap<object, { at: At; move: RigidMove }>();
/** Says where `m`, a molecule the store shows, is seen, and by what move. */
export const noteSeen = (m: object, at: At, move: RigidMove): void => void seen.set(inDocument(m), { at, move });
/** Where a molecule of the document is seen: a structure of a superposition where the store shows it; else where it stands. */
export const standsAt = (m: Pick<Molecule3D, "at" | "superposed">): At => (m.superposed ? (seen.get(m)?.at ?? m.at) : m.at);

// --- what follows from an edit --------------------------------------------------------

const sameAt = (a: At, b: At) => a.x === b.x && a.y === b.y && a.z === b.z;
const alikeAt = (a: Molecule3D["atoms"][number], b: Molecule3D["atoms"][number]) => a.x === b.x && a.y === b.y && a.z === b.z;

/** Where each atom of a molecule went in an edit: null, each where it was in the list; else, by its place before, its place now - found by its element and where it is -, undefined for one gone. */
function atomsWent(was: Molecule3D["atoms"], now: Molecule3D["atoms"]): ((i: number) => number | undefined) | null {
  if (was === now || (was.length === now.length && was.every((a, i) => a.el === now[i].el))) return null;
  const key = (a: Molecule3D["atoms"][number]) => `${a.el} ${a.x} ${a.y} ${a.z}`;
  const at = new Map(now.map((a, i) => [key(a), i]));
  return (i) => at.get(key(was[i]));
}

/** The orders of the bonds between a molecule's heavy atoms, all told: the same wherever the double bonds of one compound are drawn. Null, where they are not known. */
const ordersIn = (m: Molecule3D): number | null =>
  m.bondOrders === "unknown" || m.unknownOrders?.length ? null : m.bonds.reduce((s, b) => s + (m.atoms[b.a1].el === "H" || m.atoms[b.a2].el === "H" ? 0 : b.order), 0);

/** A fit after an edit of either structure: each pair by its atoms' places now, those with an atom gone left out - and none, where they no longer fix a turn, or it was made by the sequences of chains, whose residues are no longer those counted. */
function fitAfter(fit: SuperposedFit, was: [Molecule3D, Molecule3D], now: [Molecule3D, Molecule3D]): SuperposedFit | null {
  if (was.every((m, k) => m.atoms === now[k].atoms && m.bonds === now[k].bonds && m.frames === now[k].frames)) return fit;
  const [a, b] = [atomsWent(was[0].atoms, now[0].atoms), atomsWent(was[1].atoms, now[1].atoms)];
  const moved = [0, 1].some((k) => was[k].atoms.length !== now[k].atoms.length || was[k].atoms.some((x, i) => !alikeAt(x, now[k].atoms[i])));
  const { mirror: had, basis, ...kept } = fit;
  // (the frames they are mirror images in, by where those are among the frames now; one of them gone, or its atoms moved: not said)
  const at = (k: 0 | 1) => {
    const { xyz } = framed(was[k], had![k]);
    return xyz ? (wholeFrames(now[k]) as (readonly number[])[]).indexOf(xyz) + 1 || null : 0;
  };
  const [p, q] = had && !moved ? [at(0), at(1)] : [null, null];
  const mirror: SuperposedFit["mirror"] = p !== null && q !== null ? [p, q] : undefined;
  // (an atom gone from one of them, or come to it, or a bond of another order set: no longer the same structure twice)
  const heavy = (m: Molecule3D) => m.atoms.filter((x) => x.el !== "H").length;
  const [one, other] = now.map(ordersIn);
  const reordered = one !== null && other !== null && one !== other && now.some((m, k) => m.bonds !== was[k].bonds && ordersIn(m) !== ordersIn(was[k]));
  const after = (pairs: readonly [number, number][]) =>
    pairs.flatMap(([i, j]): [number, number][] => {
      const [x, y] = [a ? a(i) : i, b ? b(j) : j];
      return x === undefined || y === undefined ? [] : [[x, y]];
    });
  const [pairs, rest] = a || b ? [after(fit.pairs), after(fit.rest ?? [])] : [fit.pairs, fit.rest ?? []];
  const lost = pairs.length < fit.pairs.length;
  if (fit.basis === "sequence" && pairs.length + rest.length < fit.pairs.length + (fit.rest?.length ?? 0)) return null;
  if (lost && !(fixesTurn(pairs.map(([i]) => now[0].atoms[i])) && fixesTurn(pairs.map(([, j]) => now[1].atoms[j])))) return null;
  const unlike = lost || reordered || [0, 1].some((k) => heavy(was[k]) !== heavy(now[k]));
  const { rest: _rest, ...others } = kept;
  const next: SuperposedFit = { ...others, basis: unlike && (basis === "same" || basis === "skeleton") ? "shared" : basis, pairs, ...(rest.length ? { rest } : {}), ...(mirror ? { mirror } : {}) };
  return !a && !b && next.basis === basis && String(mirror) === String(had) ? fit : next;
}

/** A molecule in no superposition: standing where `at` says, as high above the page as any. */
function alone(m: Molecule3D, at: At): Molecule3D {
  const { superposed: _was, ...rest } = m;
  return { ...rest, at: { x: at.x, y: at.y } };
}

/**
 * The superpositions as an edit leaves them, made part of it (the header says what follows). `before`, the molecules before the edit: a
 * structure that no longer has what held it stays where it was seen, unless the edit itself says where it is to stand.
 */
export function superpositionsSettled(now: readonly Molecule3D[], before: readonly Molecule3D[]): readonly Molecule3D[] {
  if (now === before || !now.some((m) => m.superposed)) return now;
  const was = new Map(before.map((m) => [m.id, m]));
  const groups = superpositionsIn(now);
  const firsts = new Set([...superpositionsIn(before).values()].map(([m]) => m.id));
  const out = now.map((m): Molecule3D => {
    const s = m.superposed;
    if (!s) return m;
    const old = was.get(m.id);
    const laid = groups.get(s.id);
    // (where the edit left it alone, where it is seen: the document's own word of it may be from before a turn - but not of the first, which stands where the document says)
    const at = old && old.at === m.at && old.superposed && !firsts.has(m.id) ? standsAt(old) : m.at;
    if (!laid) return alone(m, at);
    let next = m;
    const [first] = laid;
    if (!sameAt(at, m.at)) next = { ...next, at };
    const same = old?.superposed?.id === s.id;
    if (s.fit && same) {
      const on = laid.find((x) => x.superposed!.n === s.fit!.onto);
      const onWas = on && was.get(on.id);
      const fit = !on ? null : onWas ? fitAfter(s.fit, [old, onWas], [m, on]) : s.fit;
      if (fit !== s.fit) {
        const { fit: _fit, move: _move, ...rest } = s;
        next = { ...next, superposed: fit ? { ...rest, fit } : { ...rest, move: seen.get(old)?.move ?? movesOf(before.filter((x) => x.superposed?.id === s.id), {}).get(s.n) ?? STAYS } };
      }
    }
    // (one of them magnified, all are: as the edit has the one it magnified, else as the first)
    const k = magnifiedOf(laid.find((x) => was.has(x.id) && magnifiedOf(x) !== magnifiedOf(was.get(x.id)!)) ?? first);
    if (magnifiedOf(next) !== k) {
      const { magnified: _k, ...rest } = next;
      next = k === 1 ? rest : { ...rest, magnified: k };
    }
    return next;
  });
  return out.some((m, i) => m !== now[i]) ? out : now;
}

/**
 * Where molecules moved as `moves` says stand, by id: with one of a superposition moved, all of it, as far - as far as its first is moved,
 * where that is among them. The rest as they are given.
 */
export function movedAsOne(molecules: readonly Molecule3D[], moves: ReadonlyMap<number, At>): ReadonlyMap<number, At> {
  if (!molecules.some((m) => m.superposed && moves.has(m.id))) return moves;
  const out = new Map(moves);
  for (const laid of superpositionsIn(molecules).values()) {
    const m = laid.find((x) => moves.has(x.id));
    if (!m) continue;
    const [from, to] = [standsAt(m), moves.get(m.id)!];
    const [dx, dy, dz] = [to.x - from.x, to.y - from.y, to.z != null && from.z != null ? to.z - from.z : 0];
    for (const x of laid) {
      const at = standsAt(x);
      // (the first's height is said only where it was, or the move says it: else it stands as high as they need)
      const z = x === laid[0] ? (m === x && to.z != null ? to.z : x.at.z != null || dz ? (at.z ?? 0) + dz : undefined) : at.z != null ? at.z + dz : undefined;
      out.set(x.id, { x: at.x + dx, y: at.y + dy, ...(z != null ? { z } : {}) });
    }
  }
  return out;
}

// --- a part of the page taken ----------------------------------------------------------

/**
 * A page's molecules where only those of `ids` are taken along - copied, written, rendered: a structure laid on one that is not among
 * them holds the move it is seen by instead, as where that one is deleted, so that those taken are superposed still, as they lie. All of
 * them, in their order.
 */
export function takenAlong<M extends Laid>(molecules: readonly M[], ids: readonly number[], frames: Readonly<Record<number, number>>): readonly M[] {
  const held = new Map<number, Superposed3D>();
  for (const laid of superpositionsIn(molecules).values()) {
    const along = laid.filter((m) => ids.includes(m.id));
    const without = along.filter(({ superposed: s }) => s!.fit && !along.some((m) => m.superposed!.n === s!.fit!.onto));
    // (one alone is a molecule by itself wherever it comes)
    if (along.length < 2 || !without.length) continue;
    const moves = movesOf(laid, frames);
    for (const m of without) {
      const { fit: _fit, ...rest } = m.superposed!;
      held.set(m.id, { ...rest, move: moves.get(rest.n)! });
    }
  }
  return held.size ? molecules.map((m) => (held.has(m.id) ? { ...m, superposed: held.get(m.id) } : m)) : molecules;
}

// --- superposing and separating -------------------------------------------------------

/** An id for a new superposition: one more than any there is. */
export function freshSuperposition(molecules: readonly Pick<Molecule3D, "superposed">[]): number {
  return molecules.reduce((most, m) => Math.max(most, m.superposed?.id ?? 0), 0) + 1;
}

/** Molecules added to a page: superpositions among them numbered after the page's own, and one brought without the others it was laid with, itself alone. */
export function superposedAnew<M extends Pick<Molecule3D, "superposed" | "at">>(added: readonly M[], page: readonly Pick<Molecule3D, "superposed">[]): M[] {
  if (!added.some((m) => m.superposed)) return added as M[];
  let next = freshSuperposition(page);
  const ids = new Map([...superpositionsIn(added).keys()].map((id) => [id, next++]));
  return added.map((m) => {
    if (!m.superposed) return m;
    const id = ids.get(m.superposed.id);
    if (id != null) return { ...m, superposed: { ...m.superposed, id } };
    const { superposed: _was, ...rest } = m;
    return { ...rest, at: { x: m.at.x, y: m.at.y } } as M;
  });
}

/** What a molecule holds of the superposition `by`, laid on the structure numbered `onto`; the frames both showed, for what is true of those alone. */
export function fitHeld(by: Superposition, onto: number, frames: [number, number]): SuperposedFit {
  const { all: _all, ...chains } = by.chains ?? {};
  return {
    onto,
    basis: by.basis,
    pairs: by.pairs,
    ...(by.rest.length ? { rest: by.rest } : {}),
    ...(by.searched ? {} : { searched: false as const }),
    ...(by.mirror ? { mirror: frames } : {}),
    ...(by.chains ? { chains: chains as SuperposedFit["chains"] } : {}),
  };
}

/** What a structure was laid by, held by the one it was laid on instead: the same atoms, that one now laid on the structure numbered `onto` by them. */
function turnedRound(fit: SuperposedFit, onto: number): SuperposedFit {
  const other = (pairs: readonly [number, number][]) => pairs.map(([i, j]): [number, number] => [j, i]);
  return {
    ...fit,
    onto,
    pairs: other(fit.pairs),
    ...(fit.rest ? { rest: other(fit.rest) } : {}),
    ...(fit.mirror ? { mirror: [fit.mirror[1], fit.mirror[0]] as [number, number] } : {}),
    ...(fit.chains ? { chains: { ...fit.chains, ids: [fit.chains.ids[1], fit.chains.ids[0]] as [string, string] } } : {}),
  };
}

/**
 * Molecules laid on one that stays (`stays`), each as `laid` says: the one superposition of them all - the one that stays first, those
 * that were superposed with it still in it, as they lay - and those laid out of any other they were in, and out of a stack they stood in.
 * Each new one in the first colour none of them has (`coloursFor`). `frames`, the frame each shows; `turn`, how the one that stays is turned.
 */
export function superposedOn(molecules: readonly Molecule3D[], stays: number, laid: ReadonlyMap<number, Superposition>, frames: Readonly<Record<number, number>>, turn?: Turn3D): readonly Molecule3D[] {
  const one = molecules.find((m) => m.id === stays);
  const by = new Map([...laid].filter(([id]) => id !== stays && molecules.some((m) => m.id === id)));
  if (!one || !by.size) return molecules;
  const were = laidWith(molecules, one);
  const moves = were.length ? movesOf(were, frames) : null;
  const id = were.length ? one.superposed!.id : freshSuperposition(molecules);
  const home = moves ? undone(moves.get(one.superposed!.n)!) : STAYS;
  const others = were.filter((m) => m !== one && !by.has(m.id));
  // (numbered afresh, the one that stays first: a fit says the one it is on by its number)
  const now = new Map<number, number>([[one.superposed?.n ?? 0, 1], ...others.map((m, i): [number, number] => [m.superposed!.n, i + 2])]);
  const pale = one.superposed?.pale ? { pale: true as const } : {};
  const taken = new Set([one, ...others].flatMap((m) => (m.superposed && were.length ? [m.superposed.colour] : [])));
  const colours = coloursFor(molecules.filter((m) => m === one || others.includes(m) || by.has(m.id)));
  const colour = (had?: string) => {
    const c = had && !taken.has(had) ? had : (colours.find((x) => !taken.has(x)) ?? colours[taken.size % colours.length]);
    taken.add(c);
    return c;
  };
  const held = new Map<number, Superposed3D>();
  held.set(one.id, { id, n: 1, colour: were.length ? one.superposed!.colour : colour(), ...pale });
  // (the one that stays was laid on another itself, and that one maybe on a third: each of these is laid on the one before it now, by the same atoms - up to one that is laid anew)
  const round = new Map<number, SuperposedFit>();
  for (let m: Molecule3D | undefined = one; m?.superposed?.fit && were.length && !by.has(m.id); ) {
    const { n, fit }: Superposed3D = m.superposed;
    m = were.find((x) => x.superposed!.n === fit!.onto && x !== one && !round.has(x.id));
    if (m) round.set(m.id, turnedRound(fit!, now.get(n)!));
  }
  for (const m of others) {
    const s = m.superposed!;
    const onto = s.fit && now.get(s.fit.onto);
    const fit = round.get(m.id) ?? (s.fit && onto ? { ...s.fit, onto } : undefined);
    held.set(m.id, { id, n: now.get(s.n)!, colour: s.colour, ...pale, ...(fit ? { fit } : { move: movedOn(home, moves!.get(s.n)!) }) });
  }
  let n = others.length + 1;
  for (const [mid, how] of by) {
    const m = molecules.find((x) => x.id === mid)!;
    const had = were.includes(m) ? m.superposed!.colour : undefined;
    held.set(mid, { id, n: ++n, colour: colour(had), ...pale, fit: fitHeld(how, 1, [framed(m, frames[mid]).at, framed(one, frames[stays]).at]) });
  }
  const on = molecules.map((m) => {
    const superposed = held.get(m.id);
    if (!superposed) return m;
    const { stack: _stack, ...rest } = m;
    return { ...rest, superposed };
  });
  const places = placedOnFirst(superpositionsIn(on).get(id)!, frames, turn);
  return on.map((m) => (m.id !== one.id && places.has(m.id) ? { ...m, at: places.get(m.id)!.at } : m));
}

/** Superposition `id` undone: each of its structures by itself, standing where `places` says. */
export function separated(molecules: readonly Molecule3D[], id: number, places: ReadonlyMap<number, { x: number; y: number }>): readonly Molecule3D[] {
  return molecules.map((m) => (m.superposed?.id === id ? alone(m, places.get(m.id) ?? standsAt(m)) : m));
}

/**
 * Where a superposition's structures stand as it is undone, by id: the first where it is, the others beside it, one after another, each as
 * far from the last as they reach (`reaches`, in the same order) and `gap` between - each where `clear` puts it, asked for there: clear of
 * what else is on the page.
 */
export function besideFirst(
  laid: readonly Pick<Molecule3D, "id" | "at" | "superposed">[],
  reaches: readonly number[],
  gap: number,
  clear: (i: number, at: { x: number; y: number }) => { x: number; y: number } = (_, at) => at,
): Map<number, { x: number; y: number }> {
  const [first] = laid;
  const { x, y } = standsAt(first);
  let at = x;
  return new Map(
    laid.map((m, i) => {
      if (i > 0) at += reaches[i - 1] + gap + reaches[i];
      return [m.id, i > 0 ? clear(i, { x: at, y }) : { x, y }];
    }),
  );
}

/** Superposition `id` told apart by strength (`pale`), or by colour. */
export function toldApartBy(molecules: readonly Molecule3D[], id: number, pale: boolean): readonly Molecule3D[] {
  return molecules.map((m) => {
    if (m.superposed?.id !== id || !!m.superposed.pale === pale) return m;
    const { pale: _was, ...rest } = m.superposed;
    return { ...m, superposed: pale ? { ...rest, pale: true as const } : rest };
  });
}

// --- what is said of it ------------------------------------------------------------------

/** What is said of a structure laid on another: worked out from the pairs as the two are shown. */
export type LaidSays = {
  onto: number;
  basis: SuperposedFit["basis"];
  rmsd: number;
  n: number;
  /** Of chains: laid over every pair aligned, and how many those are; `apart`, whether each of those left out is further than `APART` from its partner as the two are shown. */
  all?: { rmsd: number; n: number; apart: boolean };
  searched: boolean;
  mirror: boolean;
  /** The atoms it goes by lie in a line as the two are shown, or on one point: any turn about it would do as well, and it has the one it had. */
  inLine: boolean;
  chains?: SuperposedFit["chains"];
} & Differing;

/** A molecule as superposing reads it: its atoms as the frame it shows has them, and whether its bonds' orders are known, its chains' own apart. */
export function asSuperposed(m: Pick<Molecule3D, "atoms" | "bonds" | "frames" | "biopolymer" | "bondOrders" | "unknownOrders" | "chainOrders">, frame?: number): Superposed {
  const ps = pointsShown(m, frame);
  return {
    atoms: m.atoms.map((a, i) => ({ el: a.el, ...ps[i], ...(a.charge ? { charge: a.charge } : {}) })),
    bonds: m.bonds,
    ...(m.biopolymer ? { biopolymer: m.biopolymer } : {}),
    ...(m.bondOrders === "unknown" || m.unknownOrders?.length ? { bondOrders: "unknown" } : {}),
    ...(m.chainOrders ? { chainOrders: m.chainOrders } : {}),
  };
}

const NOTHING_OTHERWISE: Differing = { opposite: [], doubles: [], axes: [], metals: [], metalsUntold: [], handsUntold: [] };
const says = new WeakMap<object, { of: readonly [object, object, object, object]; says: LaidSays | null }>();
/** What is said of the structure `m` of a superposition (`laid`, all of it), as they are shown; null, of the one the others were laid on, or of one that is only kept as it lies. */
export function laidSays(laid: readonly Molecule3D[], m: Molecule3D, frames: Readonly<Record<number, number>>): LaidSays | null {
  const fit = m.superposed?.fit;
  const on = fit && laid.find((x) => x.superposed?.n === fit.onto);
  if (!fit || !on) return null;
  const of = [framed(m, frames[m.id]).xyz ?? m.atoms, framed(on, frames[on.id]).xyz ?? on.atoms, m.bonds, on.bonds] as const;
  const known = says.get(fit);
  if (known && known.of.every((x, k) => x === of[k])) return known.says;
  const move = fitShown(fit, m, frames[m.id], on, frames[on.id]);
  const told = () => pairPoints(fit.pairs, m, frames[m.id], on, frames[on.id]).every(fixesTurn);
  const over = (by: RigidMove, pairs: readonly [number, number][]) => {
    const [from, to] = pairPoints(pairs, m, frames[m.id], on, frames[on.id]);
    return { rmsd: Math.sqrt(from.reduce((s, p, i) => s + apart(carried(by, p), to[i]) ** 2, 0) / from.length), n: from.length };
  };
  let out: LaidSays | null = null;
  if (move) {
    const every = [...fit.pairs, ...(fit.rest ?? [])];
    const all = () => {
      const [from, to] = pairPoints(every, m, frames[m.id], on, frames[on.id]);
      return { ...over(fitted(from, to), every), apart: from.slice(fit.pairs.length).every((p, i) => apart(carried(move, p), to[fit.pairs.length + i]) > APART) };
    };
    out = {
      onto: fit.onto,
      basis: fit.basis,
      ...over(move, fit.pairs),
      ...(fit.chains ? { all: all() } : {}),
      searched: fit.searched !== false,
      mirror: !!fit.mirror && fit.mirror[0] === framed(m, frames[m.id]).at && fit.mirror[1] === framed(on, frames[on.id]).at,
      inLine: !told(),
      ...(fit.chains ? { chains: fit.chains } : {}),
      ...(fit.basis === "sequence" || fit.basis === "picked" ? NOTHING_OTHERWISE : heldNow(asSuperposed(m, frames[m.id]), asSuperposed(on, frames[on.id]), every)),
    };
  }
  says.set(fit, { of, says: out });
  return out;
}

// --- balls that lie on each other ---------------------------------------------------

/** Two balls of superposed structures nearer than this, in ångströms, lie on each other: drawn both, each cuts through the other in stripes, and neither is read. */
export const ONE_BALL_A = 0.1;

type Under = { of: readonly unknown[]; balls: Map<number, ReadonlySet<number>> };
const unders = new WeakMap<object, Under>();

/**
 * The atoms of each structure of a superposition (`laid`, all of them, the first first), by id, whose ball is not drawn, one of the same
 * element of a structure before it lying there (`ONE_BALL_A`) and drawn at least as large: of balls that coincide one is seen, always the
 * first's, however they are turned. One of another element there is drawn as it is: that the two differ is to be seen. `radii`: how large
 * each atom's ball is drawn, 0 one its look leaves out - the same list while nothing about it changes. `moves`: where each is drawn, as in a
 * picture; none given, as they are laid.
 */
export function ballsUnder<M extends Laid>(laid: readonly M[], frames: Readonly<Record<number, number>>, radii: (m: M) => ArrayLike<number>, moves?: ReadonlyMap<number, RigidMove>): ReadonlyMap<number, ReadonlySet<number>> {
  const of = laid.flatMap((m) => [m.atoms, m.frames, m.superposed, framed(m, frames[m.id]).at, radii(m)]);
  const known = moves ? undefined : unders.get(laid[0].atoms);
  if (known && known.of.length === of.length && known.of.every((x, i) => x === of[i])) return known.balls;
  const by = moves ?? movesOf(laid, frames);
  const balls = new Map<number, ReadonlySet<number>>();
  // (those drawn, by the cell of space each is in)
  const cells = new Map<string, { p: Point; el: string; r: number }[]>();
  const cell = (v: number) => Math.floor(v / ONE_BALL_A);
  for (const m of laid) {
    const { xyz } = framed(m, frames[m.id]);
    const [move, r] = [by.get(m.superposed!.n)!, radii(m)];
    const under = new Set<number>();
    const own: { p: Point; el: string; r: number }[] = [];
    m.atoms.forEach(({ el }, i) => {
      if (!(r[i] > 0)) return;
      const p = carried(move, pointIn(m, xyz, i));
      const [x, y, z] = [cell(p.x), cell(p.y), cell(p.z)];
      for (let k = 0; k < 27; k++) {
        const there = cells.get(`${x + (k % 3) - 1} ${y + (Math.floor(k / 3) % 3) - 1} ${z + Math.floor(k / 9) - 1}`);
        if (there?.some((b) => b.el === el && b.r >= r[i] * (1 - 1e-6) && apart(b.p, p) <= ONE_BALL_A)) return void under.add(i);
      }
      own.push({ p, el, r: r[i] });
    });
    for (const b of own) {
      const key = `${cell(b.p.x)} ${cell(b.p.y)} ${cell(b.p.z)}`;
      const there = cells.get(key);
      if (there) there.push(b);
      else cells.set(key, [b]);
    }
    if (under.size) balls.set(m.id, under);
  }
  if (!moves) unders.set(laid[0].atoms, { of, balls });
  return balls;
}

/** `ballsUnder` of the superpositions among molecules as a copy carries them, in the frames they show, where they stand and as they are turned. */
export function ballsUnderAmong(molecules: readonly Carried3D[], radii: (m: Carried3D) => ArrayLike<number>): ReadonlyMap<Carried3D, ReadonlySet<number>> {
  const out = new Map<Carried3D, ReadonlySet<number>>();
  for (const laid of superpositionsIn(molecules.map((m, id) => ({ ...m, id }))).values()) {
    const moves = new Map(
      laid.map((m) => {
        const k = WORLD_PER_ANGSTROM * magnifiedOf(m);
        return [m.superposed!.n, { q: quaternionOf(m.turn), from: middleShown(m, m.frame), to: { x: m.at.x / k, y: m.at.y / k, z: (m.at.z ?? 0) / k } }];
      }),
    );
    for (const [id, under] of ballsUnder(laid, Object.fromEntries(laid.map((m) => [m.id, m.frame ?? 0])), (m) => radii(molecules[m.id]), moves)) out.set(molecules[id], under);
  }
  return out;
}
