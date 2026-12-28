/**
 * Which way round one Clean-up lays a structure (docs/EDITOR-2D.md, *Clean up with options*, *Way round*; lib/chem/cleanUpOptions
 * `wayRound`): the standard drawing - the one door's (chem/cleanUp `drawnAfresh`) - turned as a whole about its middle, never mirrored,
 * so nothing of it changes but which way it faces on the page. *As it lies*: by the step of the lattice (30 degrees) that leaves its
 * principal part nearest where it lay. *This bond level* or *upright*: until that bond lies so, by the smaller of the two turns that
 * do it. A ring system drawn in perspective - a chair, a cage, a solid - is never turned: a structure that holds one is not.
 */
import { cageCore, isCage } from "../../../../lib/chem/perception/cages";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { BondLies } from "../../../../lib/chem/cleanUpOptions";
import { emptyWorkspaceDocument } from "../emptyDocument";
import { relayout, type Relayout } from "./relayout";
import type { Model } from "../store/types";
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { cageViews } from "../../../../lib/layout/recognised";
import { drawingOf, readAs } from "./drawing";
import { nextFree } from "./engineLayout";
import * as ownMath from "../../../../lib/ownMath";

type Pt = { x: number; y: number };

/** The lattice's step, which *As it lies* turns by: 30 degrees (docs/LAYOUT-2D.md: every bond of the standard drawing on it). */
export const LATTICE_STEP = Math.PI / 6;

/** Two sums of squared moves within this share of the larger are one: a tie, settled by the smaller turn. */
const TIE = 1e-9;

/** Said where a structure that holds a ring system in perspective is asked to be turned. */
export const NOT_TURNED = "it holds a ring system drawn in perspective, which is never turned, so nothing was moved";

/** Said where the bond named to lie level or upright is not drawn once the structure is cleaned up. */
export const BOND_NOT_DRAWN = "the bond named is not drawn once it is cleaned up, so nothing was moved";

/** The structure's own heavy atoms and bonds as the core reads them, by index, with their ids. */
export function heavyGraph(part: Model) {
  const atoms = part.atoms.filter((a) => readAs(a) !== "H");
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const bonds = part.bonds.filter((b) => ofTheStructure(b) && index.has(b.a) && index.has(b.b) && b.a !== b.b);
  const graph = { atoms: atoms.map((a) => ({ el: readAs(a) })), bonds: bonds.map((b) => ({ a: index.get(b.a)!, b: index.get(b.b)!, order: b.order })) };
  return { ids: atoms.map((a) => a.id), graph, facts: factsOf(graph) };
}

/**
 * The atoms of a structure's principal part, by id (Brecher 2008, GR-3.4.1): its largest ring system - the first of the largest -
 * else its longest chain, H's left out. What *As it lies* keeps nearest where it lay.
 */
export function principalPart(part: Model): number[] {
  const { ids, facts } = heavyGraph(part);
  if (!ids.length) return [];
  if (facts.ringSystems.length) {
    const largest = facts.ringSystems.reduce((best, s) => (s.atoms.length > best.atoms.length ? s : best));
    return largest.atoms.map((i) => ids[i]);
  }
  // (the longest chain: the farthest atom from any, then the farthest from that - in the largest piece, a structure of several parts)
  const piece = facts.pieces.reduce((best, p) => (p.length > best.length ? p : best));
  return longestChain(facts.around, piece[0]).map((i) => ids[i]);
}

/** The longest chain through what `from` is bonded to, in no ring, end to end: `around`, each atom's neighbours; only through those `may` allows. */
export function longestChain(around: readonly (readonly number[])[], from: number, may: (i: number) => boolean = () => true): number[] {
  const far = (start: number) => {
    const back = new Map<number, number>([[start, -1]]);
    let last = start;
    for (const todo = [start]; todo.length; ) {
      last = todo.shift()!;
      for (const n of around[last]) {
        if (back.has(n) || !may(n)) continue;
        back.set(n, last);
        todo.push(n);
      }
    }
    const path: number[] = [];
    for (let at = last; at !== -1; at = back.get(at)!) path.push(at);
    return path;
  };
  return far(far(from)[0]);
}

/**
 * Whether a structure holds a ring system drawn in perspective, as it is on the page: an atom with a depth (a chair, a cage, a solid,
 * a ring the chemist drew so; not a flat drawing's bridge, in front or behind: `layersOnly`), a ring read as drawn in perspective with none (lib/chem/perception/projection/depth), or a cage, or a
 * cage inside a ring system, which the layout draws so (lib/chem/perception/cages). What the screen asks before it offers a turn;
 * Clean-up asks again of what it lays out (`heldInDepth`).
 */
export function inPerspective(part: Model): boolean {
  if (drawnInDepth(part)) return true;
  const { graph, facts } = heavyGraph(part);
  const rings = { el: graph.atoms.map((a) => a.el), rings: facts.rings.map((r) => [...r]), neighbours: facts.around };
  return facts.ringSystems.some((sys) => isCage(rings, sys) || cageCore(rings, sys) != null);
}

/** Whether a drawing shows a ring system in perspective (`atomsInDepth`). */
const drawnInDepth = (part: Model): boolean => atomsInDepth(part).size > 0;

/**
 * Whether the depths of a drawing say only which of two crossing bonds passes in front: a ring system laid flat with a bridge across it, one
 * bond before the rest or behind (lib/layout/bridge, bridgeInside), no centre shown by them - morphine, and cocaine under *Perspective* *Flat*.
 */
const layersOnly = (part: Model): boolean => {
  const is = (z: number, to: number) => Math.abs(z - to) < 1e-6 * NOMINAL_BOND_LENGTH;
  return part.atoms.every((a) => !a.stereoCentre && (a.z == null || is(a.z, 0) || is(Math.abs(a.z), NOMINAL_BOND_LENGTH)));
};

/** The atoms, by id, of what a drawing shows in perspective: each with a depth, other than a flat drawing's (`layersOnly`), and each of a ring read as drawn so with none. */
export function atomsInDepth(part: Model): Set<number> {
  const drawing = drawingOf(part);
  return new Set([...(layersOnly(part) ? [] : part.atoms.filter((a) => a.z != null).map((a) => a.id)), ...[...recognisedSaid(drawing.atoms, drawing.bonds, cageViews).keys()].map((i) => part.atoms[i].id)]);
}

/**
 * Whether `part`, once `change` is made, is drawn with a ring system in perspective, which is never turned. A chair or a Haworth ring drawn
 * bond by bond, or read from a file or a figure, has no depth, and Clean-up, which keeps it as it lies, gives it none (chem/depthHeld): it is
 * read by which of its atoms lie lower on the page, so turned it would be another compound. The drawing made is asked, not what kind of ring
 * system it is: a cage laid out flat, with wedges, may be turned. Asked of the drawing before a turn and of the same drawing turned: a ring
 * with its near edge bold that is read as no projection where it lies - seen from too high or slantwise, or laid out flat, that edge bold
 * still - has none of its centres read, and may be read as one once turned: a compound nobody drew.
 */
export function heldInDepth(part: Model, change: Relayout): boolean {
  return drawnInDepth(relayout({ ...emptyWorkspaceDocument(), model: part, nextId: nextFree(part) }, change).model);
}

/** Where each atom of `part` is once `change` is made: as it was, moved where the change moves it, none taken away. */
export function placesAfter(part: Model, change: Relayout): Map<number, Pt> {
  const gone = new Set(change.removed ?? []);
  const at = new Map(part.atoms.flatMap((a) => (gone.has(a.id) ? [] : [[a.id, { x: a.x, y: a.y }] as const])));
  for (const a of change.atoms) if (!gone.has(a.id)) at.set(a.id, { x: a.x, y: a.y });
  return at;
}

/** The middle of some places: their mean. */
export function middleOf(ps: Iterable<Pt>): Pt {
  let [x, y, n] = [0, 0, 0];
  for (const p of ps) {
    x += p.x;
    y += p.y;
    n++;
  }
  return n ? { x: x / n, y: y / n } : { x: 0, y: 0 };
}

/** `p` turned by `angle` (radians, anticlockwise) about `about`. */
function turnedPoint(p: Pt, about: Pt, angle: number): Pt {
  const [c, s] = [ownMath.cos(angle), ownMath.sin(angle)];
  const [dx, dy] = [p.x - about.x, p.y - about.y];
  return { x: about.x + dx * c - dy * s, y: about.y + dx * s + dy * c };
}

/**
 * The smaller turn first. (Two turns of one size never tie as the nearest: the sum of squared moves is a constant less a multiple of
 * cos(turn + its own angle), so where a turn and its opposite are equal another turn is nearer.)
 */
const smallerFirst = (p: number, q: number) => Math.abs(p) - Math.abs(q);

/**
 * The turn by a step of the lattice (radians, anticlockwise, from -150 to 180 degrees) that leaves the atoms `ids` of `after` nearest
 * where they are in `before`, each set about its own middle: the least sum of their squared moves - on a tie, the smaller turn. None
 * (0) where fewer than two of them are in both.
 */
export function nearestLatticeTurn(before: ReadonlyMap<number, Pt>, after: ReadonlyMap<number, Pt>, ids: readonly number[]): number {
  return nearestWay(before, after, ids.map((id) => [id, id] as const)).angle;
}

/**
 * The way round by a step of the lattice (`angle`, radians, anticlockwise, from -150 to 180 degrees) - and, where `over` may, turned
 * over first, left for right (`over`) - that leaves each atom of `after` nearest its partner in `before` (`pairs`: an atom of `after`
 * and its partner, by id), each set about its own middle: the least sum of their squared moves - on a tie, not turned over before
 * turned over, then the smaller turn. None (0, not over) where fewer than two pairs are in both.
 */
export function nearestWay(
  before: ReadonlyMap<number, Pt>,
  after: ReadonlyMap<number, Pt>,
  pairs: readonly (readonly [number, number])[],
  over = false,
): { angle: number; over: boolean } {
  const both = pairs.filter(([a, b]) => before.has(b) && after.has(a));
  if (both.length < 2) return { angle: 0, over: false };
  const [mb, ma] = [middleOf(both.map(([, b]) => before.get(b)!)), middleOf(both.map(([a]) => after.get(a)!))];
  const origin = { x: 0, y: 0 };
  const moved = (angle: number, flipped: boolean) =>
    both.reduce((sum, [ai, bi]) => {
      const a = after.get(ai)!;
      const b = before.get(bi)!;
      const t = turnedPoint({ x: flipped ? ma.x - a.x : a.x - ma.x, y: a.y - ma.y }, origin, angle);
      return sum + ownMath.sq(t.x - (b.x - mb.x)) + ownMath.sq(t.y - (b.y - mb.y));
    }, 0);
  const turns = Array.from({ length: 12 }, (_, k) => (k - 5) * LATTICE_STEP).sort(smallerFirst);
  const ways = [...turns.map((angle) => ({ angle, over: false })), ...(over ? turns.map((angle) => ({ angle, over: true })) : [])];
  let best = ways[0];
  let least = moved(best.angle, best.over);
  for (const w of ways.slice(1)) {
    const m = moved(w.angle, w.over);
    if (m < least - TIE * Math.max(m, least)) [best, least] = [w, m];
  }
  return best;
}

/**
 * The turn (radians, anticlockwise) that lays the bond from `a` to `b` level or upright: of the two that do it, the smaller - on a tie,
 * a bond lying the other way exactly, the one anticlockwise.
 */
export function bondTurn(a: Pt, b: Pt, lies: BondLies["lies"]): number {
  const now = ownMath.atan2(b.y - a.y, b.x - a.x);
  const goal = lies === "level" ? 0 : Math.PI / 2;
  // (the turn to the goal, or half a turn on: the one within a quarter turn either way, a quarter turn exactly taken anticlockwise)
  let t = goal - now;
  t -= Math.PI * Math.round(t / Math.PI);
  return t <= -Math.PI / 2 + 1e-12 ? t + Math.PI : t;
}

/**
 * `change`, made to `part`, with the whole of `part` turned by `angle` (radians, anticlockwise) about the middle of its atoms as the
 * change leaves them: every atom of it - those the change does not move too, each keeping its own depth, centre and reading - each H
 * it adds and each star it puts, turned with it; a bond, a wedge and a label kept as they are, as a turn by hand keeps them.
 */
export function relayoutTurned(part: Model, change: Relayout, angle: number): Relayout {
  const after = placesAfter(part, change);
  const about = middleOf(after.values());
  const given = new Map(change.atoms.map((a) => [a.id, a]));
  const was = new Map(part.atoms.map((a) => [a.id, a]));
  const turn = <T extends Pt>(p: T): T => ({ ...p, ...turnedPoint(p, about, angle) });
  return {
    ...change,
    atoms: [...after].map(([id, p]) => {
      const g = given.get(id);
      if (g) return turn(g);
      const a = was.get(id)!;
      return { id, ...turnedPoint(p, about, angle), ...(a.z != null ? { z: a.z } : {}), ...(a.stereoCentre != null ? { stereoCentre: a.stereoCentre } : {}), ...(a.reads ? { reads: a.reads } : {}) };
    }),
    ...(change.added ? { added: change.added.map(turn) } : {}),
    ...(change.eta ? { eta: change.eta.map(turn) } : {}),
  };
}

/**
 * `change`, made to `part` and moving each of its atoms (as a layout and `relayoutTurned` do), with the whole moved along so that its middle lies
 * where it lay in `part`: the middle of its atoms other than H - or of all, where it has no other. A layout is put down about the atoms
 * the engine placed and turned about all it drew, an H at a centre among them, so a structure laid out and turned comes to lie a little
 * beside where it lay, and did so again at each Clean-up asked the same.
 */
export function whereItLay(part: Model, change: Relayout): Relayout {
  const after = placesAfter(part, change);
  const there = part.atoms.filter((a) => after.has(a.id));
  const heavy = there.filter((a) => a.el !== "*" && readAs(a) !== "H");
  const own = heavy.length ? heavy : there;
  const [was, now] = [middleOf(own), middleOf(own.map((a) => after.get(a.id)!))];
  const moved = <T extends Pt>(p: T): T => ({ ...p, x: p.x + was.x - now.x, y: p.y + was.y - now.y });
  return {
    ...change,
    atoms: change.atoms.map(moved),
    ...(change.added ? { added: change.added.map(moved) } : {}),
    ...(change.eta ? { eta: change.eta.map(moved) } : {}),
  };
}

/** `change`, made to `part`, with the whole of `part` moved along by `by`: every atom of it, those the change does not move too, as `relayoutTurned` turns it. */
export function relayoutMoved(part: Model, change: Relayout, by: Pt): Relayout {
  const moved = <T extends Pt>(p: T): T => ({ ...p, x: p.x + by.x, y: p.y + by.y });
  const all = relayoutTurned(part, change, 0);
  return { ...all, atoms: all.atoms.map(moved), ...(all.added ? { added: all.added.map(moved) } : {}), ...(all.eta ? { eta: all.eta.map(moved) } : {}) };
}

/**
 * The turn *Way round* asks of `laid` - a structure laid out afresh, `change` made to it - where it lay as `page` (radians,
 * anticlockwise): *As it lies*, the lattice's step nearest how its principal part lay (`nearestLatticeTurn`); a bond named, the turn
 * that lays it level or upright (`bondTurn`). Throws, saying why, where the bond is not drawn once laid out.
 */
export function turnAsked(page: Model, laid: Model, change: Relayout, wayRound: "asItLies" | BondLies): number {
  const after = placesAfter(laid, change);
  if (wayRound === "asItLies") {
    const before = new Map(page.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
    const principal = principalPart(page).filter((id) => after.has(id));
    const heavy = page.atoms.flatMap((a) => (readAs(a) !== "H" ? [a.id] : []));
    return nearestLatticeTurn(before, after, principal.length >= 2 ? principal : heavy);
  }
  const bond = laid.bonds.find((b) => b.id === wayRound.bond);
  const [a, b] = [bond && after.get(bond.a), bond && after.get(bond.b)];
  if (!a || !b) throw new Error(BOND_NOT_DRAWN);
  return bondTurn(a, b, wayRound.lies);
}
