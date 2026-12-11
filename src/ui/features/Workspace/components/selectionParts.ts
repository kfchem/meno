import { allylCurveOf, hapticStars } from "../chem/eta";
import type { Model } from "../store/types";

type Point = { x: number; y: number };

/**
 * A part of the drawing shaded as selected: an atom where it stands, or a bond between its atoms - `alone` (its id) where it is
 * shaded without them, in the shape of its highlight under the pointer (components/hoverBand `bondBand`; the maintainer on a bond
 * selected alone, 2026-12-11: never a square band).
 */
export type ShadedPart = { atom?: Point; bond?: { p: Point; q: Point; alone?: number } };

/** How many instances a mesh is made with: room for `n`, doubling, so that it is made again seldom. */
export function roomFor(n: number): number {
  let room = 64;
  while (room < n) room *= 2;
  return room;
}

/**
 * The parts selected now - each atom, and each bond between two atoms
 * there are - with where each stands, keyed as their shading is: `a<id>`,
 * `b<id>` (`b<id>~alone` alone). A bond with an atom of its not selected is `alone`: shaded in
 * its highlight's shape, an η3-allyl's curve in it (SelectionShade2D); one
 * with both its atoms selected is as it always was, a band, its ends under
 * their discs, an η3-allyl's curve in four pieces.
 */
export function selectedParts(shown: Model, atoms: ReadonlySet<number>, bonds: ReadonlySet<number>): Map<string, ShadedPart> {
  const at = new Map(shown.atoms.map((a) => [a.id, a]));
  const parts = new Map<string, ShadedPart>();
  // (a haptic bond's star no disc of its own: its bond is shaded to it - chem/eta)
  const stars = hapticStars(shown);
  for (const id of atoms) {
    const a = at.get(id);
    if (a && !stars.has(id)) parts.set(`a${id}`, { atom: { x: a.x, y: a.y } });
  }
  for (const b of shown.bonds) {
    if (!bonds.has(b.id)) continue;
    const p = at.get(b.a);
    const q = at.get(b.b);
    const alone = !atoms.has(b.a) || !atoms.has(b.b);
    // (keyed apart from its band: one coming as the other goes, as its atoms are selected or let go)
    if (p && q) parts.set(alone ? `b${b.id}~alone` : `b${b.id}`, { bond: { p: { x: p.x, y: p.y }, q: { x: q.x, y: q.y }, ...(alone ? { alone: b.id } : {}) } });
    if (alone) continue;
    // (an η3-allyl's bond: its curve shaded with it, in four pieces - few, so that where they overlap shows little - chem/eta)
    const arc = b.endpoints?.length === 3 ? allylCurveOf(b, at, shown.bonds) : null;
    const step = arc ? (arc.length - 1) / 4 : 0;
    for (let k = 1; arc && k <= 4; k++) parts.set(`b${b.id}~${k}`, { bond: { p: arc[(k - 1) * step], q: arc[k * step] } });
  }
  return parts;
}
