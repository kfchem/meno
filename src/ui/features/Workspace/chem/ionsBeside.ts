/**
 * A salt's ions beside each other after a Clean-up as they stood before it (docs/EDITOR-2D.md, *Clean up with options*, *Shape*). Clean-up
 * lays each piece of a drawing out about its own middle: a stearate folded square is a third as wide, and its counterion stood as far
 * off as the chain had been long; unfolded again it would lie across the ion. So the largest stays, and each of the others is set as
 * far from what stands there already as it was, on the side it was on.
 */
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Relayout } from "../document";
import type { Model } from "../store/types";
import { labelsDrawnOut } from "./identityOf";
import { placesAfter, relayoutMoved } from "./wayRound";

type Pt = { x: number; y: number };
type Box = { x0: number; x1: number; y0: number; y1: number };

/** How far apart, at most, two charged pieces stand that are ions of one salt: twice as far as a layout sets them. */
const NEAR = 3 * L;
/** And how near, at least, a Clean-up leaves two that stood further apart: a bond. */
const CLEAR = L;

const boxOf = (ps: Iterable<Pt>): Box => {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const { x, y } of ps) {
    b.x0 = Math.min(b.x0, x);
    b.x1 = Math.max(b.x1, x);
    b.y0 = Math.min(b.y0, y);
    b.y1 = Math.max(b.y1, y);
  }
  return b;
};
const both = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) });
/** How much room there is between two outlines, across and up; less than none where they lie over each other so. */
const room = (a: Box, b: Box): Pt => ({ x: Math.max(b.x0 - a.x1, a.x0 - b.x1), y: Math.max(b.y0 - a.y1, a.y0 - b.y1) });
const off = (a: Box, b: Box) => {
  const r = room(a, b);
  return Math.hypot(Math.max(0, r.x), Math.max(0, r.y));
};

/** A piece of the page a Clean-up takes: as it is, and what it is laid out as (its labels written, and the change to that) - null, one left as it is, as an ion of one atom is. */
export type Ion = { part: Model; laid: { part: Model; change: Relayout } | null };

const NONE: Ion = { part: { atoms: [], bonds: [] }, laid: null };

/**
 * Which pieces of a page (`all`, by their places; null: none there) stand together as one thing of several: the ions of a salt, near each
 * other with no plus sign (`between`) amid them, and the pieces of one structure of several parts (`Atom.joined`). None shown magnified.
 */
export function setsTogether(all: readonly (Model | null)[], between: readonly Pt[]): number[][] {
  const pieces = all.map((m) => m ?? NONE.part);
  const charged = (m: Model) => m.atoms.some((a) => a.charge || /[+-]/.test(a.el));
  const joined = (m: Model) => m.atoms[0]?.joined;
  const asked = pieces.flatMap((m, i) => ((charged(m) || joined(m) != null) && !m.atoms.some((a) => a.magnified) ? [i] : []));
  if (asked.length < 2) return [];
  const was = new Map(asked.map((i) => [i, boxOf(pieces[i].atoms)]));
  const together = (i: number, j: number) => {
    const [a, b] = [was.get(i)!, was.get(j)!];
    if (joined(pieces[i]) != null || joined(pieces[j]) != null) return joined(pieces[i]) === joined(pieces[j]);
    const over = both(a, b);
    return off(a, b) <= NEAR && !between.some((p) => off(over, boxOf([p])) < L / 2);
  };
  const out: number[][] = [];
  const left = new Set(asked);
  for (const first of asked) {
    if (!left.delete(first)) continue;
    const group = [first];
    for (const i of group) {
      for (const j of left) {
        if (!together(i, j)) continue;
        left.delete(j);
        group.push(j);
      }
    }
    if (group.length > 1 && (joined(pieces[first]) != null || isSalt(group.map((i) => pieces[i])))) out.push(group);
  }
  return out;
}

/**
 * What is made of each of the pieces a Clean-up of a page takes (`all`; null: one edited since, which stays), moved so that the ions of a
 * salt - and the pieces of one structure of several parts (`Atom.joined`) - stand beside each other as they did: folded to a shape
 * (`shaped`), always; else only where one came to lie on another; null for one left just as it is. `between`: the plus signs of the page,
 * which keep two structures apart.
 */
export function ionsBeside(all: readonly (Ion | null)[], shaped: boolean, between: readonly Pt[]): (Relayout | null)[] {
  const out = all.map((p) => p?.laid?.change ?? null);
  const pieces = all.map((p) => p ?? NONE);
  for (const group of setsTogether(all.map((p) => p?.part ?? null), between)) {
    const was = new Map(group.map((i) => [i, boxOf(pieces[i].part.atoms)]));
    const now = new Map(group.map((i) => [i, boxOf(placesOf(pieces[i]))]));
    const crowded = group.some((i) => group.some((j) => i < j && off(now.get(i)!, now.get(j)!) < Math.min(CLEAR, off(was.get(i)!, was.get(j)!) - 1e-6)));
    if (!shaped && !crowded) continue;
    const main = group.reduce((p, q) => (pieces[q].part.atoms.length > pieces[p].part.atoms.length ? q : p));
    let [stood, stands] = [was.get(main)!, now.get(main)!];
    for (const i of group.filter((g) => g !== main).sort((p, q) => off(was.get(p)!, was.get(main)!) - off(was.get(q)!, was.get(main)!))) {
      const [b, n] = [was.get(i)!, now.get(i)!];
      const by = beside(stood, b, stands, n);
      const set = { x0: n.x0 + by.x, x1: n.x1 + by.x, y0: n.y0 + by.y, y1: n.y1 + by.y };
      if (Math.hypot(by.x, by.y) > 1e-6 * L) out[i] = pieces[i].laid ? relayoutMoved(pieces[i].laid!.part, pieces[i].laid!.change, by) : relayoutMoved(pieces[i].part, { atoms: [], bonds: [] }, by);
      [stood, stands] = [both(stood, b), both(stands, set)];
    }
  }
  return out;
}

/** Where the atoms of a piece are once it is laid out. */
const placesOf = ({ part, laid }: Ion): Iterable<Pt> => (laid ? placesAfter(laid.part, laid.change).values() : part.atoms);

/** Whether charged pieces are one salt: ions of either sign, their charges together none. */
function isSalt(parts: readonly Model[]): boolean {
  const charges = parts.map((m) => labelsDrawnOut(m).atoms.reduce((t, a) => t + (a.charge ?? 0), 0));
  return charges.some((c) => c > 0) && charges.some((c) => c < 0) && charges.reduce((s, c) => s + c, 0) === 0;
}

/** How far `n` is to be moved to stand to `stands` as `b` stood to `stood`: as far off, on the side it was on, and level with it - no further along that side than it goes. */
function beside(stood: Box, b: Box, stands: Box, n: Box): Pt {
  const r = room(stood, b);
  // (one within the other's outline, a cation drawn at the O of a ring's side chain, has no side: it stays where it is)
  if (r.x <= 0 && r.y <= 0) return { x: 0, y: 0 };
  const across = r.x >= r.y;
  const [lo, hi] = across ? (["x0", "x1"] as const) : (["y0", "y1"] as const);
  const [low, high] = across ? (["y0", "y1"] as const) : (["x0", "x1"] as const);
  const along = b[lo] > stood[hi] ? stands[hi] + (b[lo] - stood[hi]) - n[lo] : stands[lo] - (stood[lo] - b[hi]) - n[hi];
  const middle = (q: Box) => (q[low] + q[high]) / 2;
  const level = Math.max(stands[low], Math.min(stands[high], middle(stands) + middle(b) - middle(stood))) - middle(n);
  return across ? { x: along, y: level } : { x: level, y: along };
}
