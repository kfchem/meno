/**
 * A label's other letters are its atom: the H of HO is the O, to the
 * pointer as to a press - hovered, clicked, double-clicked, dragged,
 * right-clicked - and not empty space (the maintainer, 2026-10-12). Where
 * each label reaches on the page, as the drawing was last laid out
 * (workflow/selectionSet#labelReach), is kept here for each canvas (its
 * store), for what finds the atom under the pointer outside the drawing's
 * own hit areas (hooks/useStructureEvents).
 */

import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Ref } from "../../../../lib/chem/reference";
import { ATOM_HOVER_RING_RADIUS_RATIO, BOND_PICK_THICKNESS_RATIO } from "../constants";
import type { Model } from "../store/types";
import { atomInFront, bondInFront, fromLine } from "./inFront";
import { topLevelAt } from "./onTop";
import { atomLevels } from "./pageOrder";

type Pt = { x: number; y: number };
type Frame = { x0: number; x1: number; y0: number; y1: number };

const reaches = new WeakMap<object, ReadonlyMap<number, Frame>>();

/** Where each labelled atom's label reaches on `store`'s canvas now, by the atom's id. */
export function setLabelReach(store: object, reach: ReadonlyMap<number, Frame>): void {
  reaches.set(store, reach);
}

/** Where each labelled atom's label reaches on `store`'s canvas, as last laid out. */
export function labelReachOf(store: object): ReadonlyMap<number, Frame> | undefined {
  return reaches.get(store);
}

/** The atom whose label `p` (on the page) is on, if any. */
export function atomOfLabelAt(reach: ReadonlyMap<number, Frame> | undefined, p: Pt): number | null {
  if (!reach) return null;
  for (const [id, f] of reach) if (p.x >= f.x0 && p.x <= f.x1 && p.y >= f.y0 && p.y <= f.y1) return id;
  return null;
}

/**
 * The atom the pointer at `p` (on the page) lights on `store`'s canvas: the nearest within its hover ring, or the one whose label's letters
 * `p` is on; where several lie at that one place, the one in front (./inFront) - for the hover and for whatever must act on what the
 * hover shows (components/Atoms2D, components/BondsPick2D). Not one that lies under something there (docs/EDITOR-2D.md, *Front and
 * back*): of those, the nearest that is on top.
 */
export function atomLitAt(
  store: {
    getState: () => { model: Pick<Model, "atoms" | "bonds">; findAtomNear: (x: number, y: number, tol?: number, excludeId?: number | null) => number | null } & Parameters<typeof atomInFront>[0];
  },
  p: Pt,
): number | null {
  const st = store.getState();
  const reach = ATOM_HOVER_RING_RADIUS_RATIO * NOMINAL_BOND_LENGTH;
  const near = st.findAtomNear(p.x, p.y, reach, null) ?? atomOfLabelAt(labelReachOf(store), p);
  if (near == null) return null;
  const top = topLevelAt(store, p);
  const levels = atomLevels(st.model);
  const seen = (atom: number) => (levels.get(atom) ?? 0) >= top;
  // (of those at one place, one that is on top)
  const front = atomInFront(st, near);
  if (seen(front)) return front;
  let best: { id: number; d: number } | null = null;
  for (const a of st.model.atoms) {
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    // (as near as another, the last drawn)
    if (d <= reach && seen(a.id) && (!best || d <= best.d)) best = { id: a.id, d };
  }
  return best?.id ?? null;
}

/**
 * The atom or the bond that lies at `p` (on the page) on `store`'s canvas, whatever else took the pointer there - an arrow's handle, a
 * bracket: the atom the pointer would light (`atomLitAt`), or else the bond, as wide as it is taken hold of (components/BondsPick2D),
 * the one in front of several. None that lies under something there.
 */
export function partUnder(store: Parameters<typeof atomLitAt>[0], p: Pt): Ref | null {
  const atom = atomLitAt(store, p);
  if (atom != null) return { atom };
  const st = store.getState();
  const at = new Map(st.model.atoms.map((a) => [a.id, a]));
  const half = (BOND_PICK_THICKNESS_RATIO / 2) * NOMINAL_BOND_LENGTH;
  const top = topLevelAt(store, p);
  const levels = atomLevels(st.model);
  const met = st.model.bonds.filter((b) => {
    const a1 = at.get(b.a);
    const a2 = at.get(b.b);
    return !!a1 && !!a2 && (levels.get(b.a) ?? 0) >= top && fromLine(p, a1, a2) <= half;
  });
  const bond = bondInFront(st, met.map((b) => b.id), p);
  return bond != null ? { bond } : null;
}
