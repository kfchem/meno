/**
 * A salt nobody has placed, its ions set in their row by the ink they have in the end (lib/chem/saltRow). The layout sets the row, but its
 * groups may be written by name then - N(nBu)4 - and drawn out after it, and each ion is laid out once more by itself (./cleanUp
 * `eachAgain`): a cation wider by then stood over its anion.
 *
 * Pure: no DOM, no store.
 */
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { BETWEEN_IONS, BETWEEN_STRUCTURES, setInRow } from "../../../../lib/chem/saltRow";
import { canonicalOrder } from "../../../../lib/layout/canonical";
import { inkAcross } from "../../../../lib/layout/labelsRead";
import { isMetal } from "../../../../lib/layout/perceive";
import type { Model } from "../store/types";
import { drawingOf, readAs } from "./drawing";
import { structureInputOf } from "./identityOf";
import { fragmentsOf } from "./pieces";
import { partOf } from "./structuresIn";

/** Where the ink of `part` begins and ends across the page, in bonds, as the layout measures it. */
function inkOf(part: Model): { left: number; right: number } {
  const { atoms, bonds } = drawingOf(part);
  return inkAcross(
    atoms.map(({ x, y, hs, charge }, i) => ({ x: x / L, y: y / L, el: part.atoms[i].el, hs, charge, side: part.atoms[i].labelSide, reads: part.atoms[i].reads, behind: part.atoms[i].abbrev })),
    bonds,
  );
}

/**
 * `m` with its ions in the rule's row, each moved as a whole across the page and none up or down; the first stays. As it is, where it holds
 * no salt but one with a metal bonded in an ion, whose ions stand as far apart as structures do, or a metal ion in the middle of a ring.
 */
export function saltRowSet(m: Model): Model {
  if (!m.atoms.some((a) => a.charge)) return m;
  const pieces = fragmentsOf(m, false).map((ids) => partOf(m, ids));
  if (pieces.length < 2) return m;
  const metalIons = pieces.flatMap((p) => (p.atoms.length === 1 && isMetal(readAs(p.atoms[0])) ? [p.atoms[0]] : []));
  if (metalIons.some((q) => m.atoms.filter((a) => readAs(a) === "N" && Math.hypot(a.x - q.x, a.y - q.y) < 1.7 * L).length >= 4)) return m;
  // (the pieces as the layout takes them, in the structure's own order)
  const { input } = structureInputOf(m);
  const to = input.atoms.length === m.atoms.length ? canonicalOrder(input) : m.atoms.map((_, i) => i);
  const place = new Map(m.atoms.map((a, i) => [a.id, to[i]]));
  const first = (p: Model) => Math.min(...p.atoms.map((a) => place.get(a.id)!));
  const taken = [...pieces].sort((p, q) => first(p) - first(q));
  const row = setInRow(taken.map(({ atoms }) => ({ charge: atoms.reduce((t, a) => t + (a.charge ?? 0), 0), size: atoms.length, complex: atoms.length > 1 && atoms.some((a) => isMetal(readAs(a))) })));
  if (!row.some(({ gap }) => gap === BETWEEN_IONS)) return m;
  const by = new Map<number, number>();
  let [was, ends] = [0, 0];
  row.forEach(({ piece, gap }, k) => {
    const { left, right } = inkOf(taken[piece]);
    // (two structures: as far apart as the layout set them, by its own count of a label's width, and no nearer)
    const shift = !k ? 0 : ends - left + (gap === BETWEEN_IONS ? gap : Math.max(BETWEEN_STRUCTURES, left - was));
    for (const a of taken[piece].atoms) by.set(a.id, shift * L);
    [was, ends] = [right, right + shift];
  });
  return { ...m, atoms: m.atoms.map((a) => (Math.abs(by.get(a.id)!) > 1e-6 ? { ...a, x: a.x + by.get(a.id)! } : a)) };
}
