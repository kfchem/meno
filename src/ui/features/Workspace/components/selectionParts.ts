import { allylCurveOf, hapticStars } from "../chem/eta";
import type { Model } from "../store/types";

type Point = { x: number; y: number };

/**
 * A part of the drawing shaded as selected: an atom where it stands, a bond
 * between its atoms, or a bond's round end at an atom not selected.
 */
export type ShadedPart = { atom?: Point; bond?: { p: Point; q: Point }; end?: Point; /** How large it is shaded, as a share of its size: less than 1 for a structure on its way out (utils/appear). */ k?: number };

/** How many instances a mesh is made with: room for `n`, doubling, so that it is made again seldom. */
export function roomFor(n: number): number {
  let room = 64;
  while (room < n) room *= 2;
  return room;
}

/**
 * The parts selected now - each atom, and each bond between two atoms
 * there are - with where each stands, keyed as their shading is: `a<id>`,
 * `b<id>`; and `e<id>`, a round end at each atom a bond selected ends at
 * that is not selected itself - one, where several such bonds meet there.
 * A bond with both its atoms selected is shaded as it always was, its ends
 * under their discs.
 */
export function selectedParts(shown: Model, atoms: ReadonlySet<number>, bonds: ReadonlySet<number>, sizes?: ReadonlyMap<number, number>): Map<string, ShadedPart> {
  const at = new Map(shown.atoms.map((a) => [a.id, a]));
  const parts = new Map<string, ShadedPart>();
  // (a structure leaving the page shaded as small as it is drawn: each part the size of its atom)
  const sized = (id: number): { k?: number } => {
    const k = sizes?.get(id);
    return k != null && k < 1 ? { k } : {};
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
    // (an η3-allyl's bond: its curve shaded with it, in four pieces - few, so that where they overlap shows little - chem/eta)
    const arc = b.endpoints?.length === 3 ? allylCurveOf(b, at, shown.bonds) : null;
    const step = arc ? (arc.length - 1) / 4 : 0;
    for (let k = 1; arc && k <= 4; k++) parts.set(`b${b.id}~${k}`, { bond: { p: arc[(k - 1) * step], q: arc[k * step] }, ...sized(b.a) });
  }
  return parts;
}
