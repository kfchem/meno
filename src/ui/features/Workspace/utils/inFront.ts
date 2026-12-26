/**
 * What is in front where several things of a drawing lie under the pointer
 * (docs/EDITOR-2D.md, *Selecting*): the one the hover lights is the one a
 * press takes hold of, and there is one rule for both.
 *
 * Atoms, or bonds, that lie at one place - a copy just pasted over what it is
 * of - are told apart by the selection: the one selected is in front, so that
 * the copy, which a paste selects, is what a drag from there moves; none of
 * them selected, or all, the last drawn. Bonds that only cross are told apart
 * by the pointer: the one whose line it is nearer.
 */

import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { newmansIn } from "../projections/newman";

type Pt = { x: number; y: number };
type Atom = Pt & { id: number };
type Bond = { id: number; a: number; b: number };
type Drawn = { model: { atoms: readonly Atom[]; bonds: readonly Bond[] }; sel: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> } };

/** How far apart two atoms may lie and be at one place: a tenth of a bond. */
const ONE_PLACE = 0.1 * NOMINAL_BOND_LENGTH;
const together = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y) <= ONE_PLACE;

/** Of things at one place, in the order they are drawn: the last one selected, else the last. */
const front = <T extends { id: number }>(all: readonly T[], selected: ReadonlySet<number>): T | undefined => all.filter((x) => selected.has(x.id)).pop() ?? all[all.length - 1];

/**
 * The atom in front of all that lie where the atom `id` does - itself, where
 * it lies alone, and where it is one of a Newman projection's pair, which lie
 * at one place by what they are and are told apart by where they are pressed.
 */
export function atomInFront(st: Drawn, id: number): number {
  const at = st.model.atoms.find((a) => a.id === id);
  if (!at) return id;
  const here = st.model.atoms.filter((a) => together(a, at));
  if (here.length < 2) return id;
  const model = st.model as Parameters<typeof newmansIn>[0];
  if (newmansIn(model).some((p) => p.front === id || p.back === id)) return id;
  return front(here, st.sel.atoms)?.id ?? id;
}

/** How far `p` lies from the line of a bond between `a` and `b`. */
export function fromLine(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/**
 * The bond in front at `p` (on the page) of those of `ids`, the bonds the
 * pointer is on: the one nearest it - as near as another, the last drawn -
 * and of those that lie at one place with that one, the one selected. A bond
 * is selected here where it is itself, or where both its atoms are.
 */
export function bondInFront(st: Drawn, ids: readonly number[], p: Pt): number | null {
  if (ids.length < 2) return ids[0] ?? null;
  const on = new Set(ids);
  const at = new Map(st.model.atoms.map((a) => [a.id, a]));
  const here = st.model.bonds.flatMap((b) => {
    const a1 = at.get(b.a);
    const a2 = at.get(b.b);
    return on.has(b.id) && a1 && a2 ? [{ id: b.id, a: b.a, b: b.b, a1, a2, d: fromLine(p, a1, a2) }] : [];
  });
  let near = here[0];
  if (!near) return ids[0];
  for (const b of here) if (b.d <= near.d + 1e-9) near = b;
  const over = here.filter((b) => (together(b.a1, near.a1) && together(b.a2, near.a2)) || (together(b.a1, near.a2) && together(b.a2, near.a1)));
  const selected = new Set(over.filter((b) => st.sel.bonds.has(b.id) || (st.sel.atoms.has(b.a) && st.sel.atoms.has(b.b))).map((b) => b.id));
  return front(over, selected)?.id ?? near.id;
}
