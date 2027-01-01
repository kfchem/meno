import { allylCurveOf, hapticStars } from "../chem/eta";
import type { Atom, Bond, Model } from "../store/types";
import { strengthOf, type Left } from "../utils/appear";

type Point = { x: number; y: number };

/**
 * A part of the drawing shaded as selected: an atom where it stands, a bond
 * between its atoms, or a bond's round end at an atom not selected.
 */
export type ShadedPart = {
  atom?: Point;
  bond?: { p: Point; q: Point };
  end?: Point;
  /** How large it is shaded, as a share of its size: less than 1 for a structure on its way into view, or out of it (utils/appear). */
  k?: number;
  /** Of a structure that has left the page, on its way out of view. */
  left?: boolean;
  /** How strong it is shaded, below 1 as its structure is drawn (utils/appear `strengthOf`): coming into view, leaving, or held for its letters. */
  strength?: number;
};

/** How many instances a mesh is made with: room for `n`, doubling, so that it is made again seldom. */
export function roomFor(n: number): number {
  let room = 64;
  while (room < n) room *= 2;
  return room;
}

/**
 * A curve given by its `points` in `n` pieces, each from one of those points to another, by its place from 1: as even as the points
 * allow, and fewer where there are fewer - a curve drawn straight is two or three points, not seventeen (lib/chem/allylArc).
 */
export function inPieces<P>(points: readonly P[], n: number): [number, [P, P]][] {
  const to = (k: number) => Math.round((k * (points.length - 1)) / n);
  return Array.from({ length: n }, (_, i) => i + 1).flatMap((k): [number, [P, P]][] => (to(k) > to(k - 1) ? [[k, [points[to(k - 1)], points[to(k)]]]] : []));
}

/**
 * The parts selected now - each atom, and each bond between two atoms
 * there are - with where each stands, keyed as their shading is: `a<id>`,
 * `b<id>`; and `e<id>`, a round end at each atom a bond selected ends at
 * that is not selected itself - one, where several such bonds meet there.
 * A bond with both its atoms selected is shaded as it always was, its ends
 * under their discs.
 */
export function selectedParts(
  shown: Model,
  atoms: ReadonlySet<number>,
  bonds: ReadonlySet<number>,
  sizes?: ReadonlyMap<number, number>,
  gone?: ReadonlySet<number>,
  held?: ReadonlySet<number>,
  faded?: ReadonlySet<number>,
): Map<string, ShadedPart> {
  const at = new Map(shown.atoms.map((a) => [a.id, a]));
  const parts = new Map<string, ShadedPart>();
  // (a structure coming into view, or leaving the page - one of `gone` - shaded as small as it is drawn: each part the size of its atom)
  // (and as strong as its structure is drawn: the one rule for all of it - utils/appear; at its size where its structure is, one of `faded`)
  const sized = (id: number): { k?: number; left?: boolean; strength?: number } => {
    const k = sizes?.get(id);
    const strength = strengthOf(id, sizes, held);
    const strong = strength < 1 ? { strength } : {};
    const small = k != null && k < 1 && !faded?.has(id) ? { k } : {};
    return k != null && k < 1 && gone?.has(id) ? { ...small, left: true, ...strong } : { ...small, ...strong };
  };
  // (a haptic bond's star no disc of its own: its bond is shaded to it - chem/eta)
  const stars = hapticStars(shown);
  for (const id of atoms) {
    const a = at.get(id);
    if (a && !stars.has(id)) parts.set(`a${id}`, { atom: { x: a.x, y: a.y }, ...sized(id) });
  }
  for (const b of shown.bonds) {
    if (!bonds.has(b.id)) continue;
    const p = at.get(b.a);
    const q = at.get(b.b);
    if (p && q) parts.set(`b${b.id}`, { bond: { p: { x: p.x, y: p.y }, q: { x: q.x, y: q.y } }, ...sized(b.a) });
    // (where its atom has no disc, its band ends round: never square - the maintainer, 2026-12-11)
    if (p && q) for (const end of [p, q]) if (!atoms.has(end.id) && !stars.has(end.id)) parts.set(`e${end.id}`, { end: { x: end.x, y: end.y }, ...sized(end.id) });
    // (an η3-allyl's bond: its curve shaded with it, in four pieces at most - few, so that where they overlap shows little - chem/eta)
    const arc = b.endpoints?.length === 3 ? allylCurveOf(b, at, shown.bonds) : null;
    if (arc) for (const [k, [p, q]] of inPieces(arc, 4)) parts.set(`b${b.id}~${k}`, { bond: { p, q }, ...sized(b.a) });
  }
  return parts;
}

/**
 * What the selection's shading is drawn of (components/Selection2D, SelectionShade2D): what is selected of `shown` - the model, its
 * atoms where they are drawn - and what was selected of each structure that has left the page and is still drawn going (`leaving`,
 * the store's; `drawn.leaving`, the drawing's: its atoms where it draws them), each part as small as its atom is drawn (`drawn.growing`:
 * a structure on its way into view from its first frame, or out of it - utils/appear), those that left marked as gone with it.
 */
export function selectionShadeOf(
  shown: Model,
  sel: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> },
  drawn: { atoms: readonly { id: number; x: number; y: number }[]; growing?: ReadonlyMap<number, number>; leaving?: ReadonlySet<number>; faded?: ReadonlySet<number>; held?: ReadonlySet<number> },
  leaving: readonly Left<Atom, Bond>[],
): { shown: Model; atoms: ReadonlySet<number>; bonds: ReadonlySet<number>; sizes?: ReadonlyMap<number, number>; gone?: ReadonlySet<number>; held?: ReadonlySet<number>; faded?: ReadonlySet<number> } {
  const going = drawn.leaving;
  const sizes = drawn.growing?.size ? drawn.growing : undefined;
  const held = drawn.held?.size ? drawn.held : undefined;
  const faded = drawn.faded?.size ? drawn.faded : undefined;
  if (!going?.size) return { shown, atoms: sel.atoms, bonds: sel.bonds, sizes, gone: undefined, held, faded };
  const at = new Map(drawn.atoms.filter((a) => going.has(a.id)).map((a) => [a.id, a]));
  const atoms = [...shown.atoms];
  const bonds = [...shown.bonds];
  const ids = new Set(sel.atoms);
  const joined = new Set(sel.bonds);
  for (const l of leaving) {
    if (!l.selected || !l.atoms.some((a) => at.has(a.id))) continue;
    const picked = new Set(l.selected.atoms);
    for (const b of l.bonds) {
      if (!l.selected.bonds.includes(b.id)) continue;
      bonds.push(b);
      joined.add(b.id);
      picked.add(b.a).add(b.b);
    }
    for (const a of l.atoms) {
      const d = at.get(a.id);
      if (d && picked.has(a.id)) atoms.push({ ...a, x: d.x, y: d.y });
    }
    for (const id of l.selected.atoms) ids.add(id);
  }
  return { shown: { atoms, bonds }, atoms: ids, bonds: joined, sizes, gone: going, held, faded };
}
