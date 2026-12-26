import type { Model } from "../store/types";
import { mergeTarget, PLACE_CLEAR } from "./dropMerge";
import { computeMoveSnap, onAnotherAtom, reachAbout, snapAngleAbout } from "./moveSnap";
import { bondLengthFrom } from "./magnified";
import { carriedTo, carriedWith, projectionDrop } from "../projections/extend";
import { junctionChanged } from "../projections/junction";

type Point = { x: number; y: number };

/**
 * What dropping a dragged atom does: it becomes another atom, goes to a place (`along`: with it the rest of a projection's group), changes places with a projection's other group (`swap`: every
 * atom that moves, and where), changes the junction of a pair of chairs (`junction`: every atom that moves, and where, depth too), is refused
 * that in words (`refused`: nothing moves), or stays where it was.
 */
export type DropOutcome =
  | { merge: number }
  | { move: Point; along?: { id: number; x: number; y: number }[] }
  | { swap: { id: number; x: number; y: number }[] }
  | { junction: { id: number; x: number; y: number; z?: number }[] }
  | { refused: string }
  | { stay: true };

/**
 * Whether the place `to` of a projection is taken for the group `movingId`: an atom stands on it (`PLACE_CLEAR`; `L`, its structure's
 * bond as shown). The places are the drawing's own, reached however near its ring's atoms and the places beside them.
 */
export const placeTaken = (model: Model, movingId: number, to: Point, L: number): boolean => onAnotherAtom(model, movingId, to, L, PLACE_CLEAR);

/** The drawing without some of its atoms. */
export const without = (model: Model, ids: readonly number[]): Model => ({ ...model, atoms: model.atoms.filter((a) => !ids.includes(a.id)) });

/**
 * What the button's release does to an atom dragged, the pointer at
 * `pointer`: it becomes the atom the pointer is on, where it may
 * (utils/dropMerge); else it goes where it snaps to - to the pointer
 * itself, once held still (`free`), unless that is on an atom - and where
 * that is on an atom, or all places are taken, it stays. A drag merges
 * nothing but by the first, which the preview shows before the drop.
 * `grab` is how far the atom lay from the pointer as it was taken.
 */
export function dropOutcome(model: Model, movingId: number, pointer: Point, grab: Point, free: boolean): DropOutcome {
  const moving = model.atoms.find((a) => a.id === movingId);
  if (!moving) return { stay: true };
  // (as long as the bonds of its structure are shown)
  const L = bondLengthFrom(model.atoms, movingId);
  // (a longer group of a chair or a Haworth ring goes whole, held still too; none of its own atoms in its way: projections/extend `carriedWith`)
  const carried = carriedWith(model, movingId);
  const others = carried ? without(model, carried.ids) : model;
  const moved = (to: Point): DropOutcome => ({ move: to, ...(carried ? { along: carriedTo(model, movingId, carried, to) } : {}) });
  // (a group of a chair, a Haworth ring or a Newman pair: to one of its atom's positions, joined to nothing - projections/extend; held still, it
  //  goes where the pointer is, as any atom, and changes places with nothing - but not onto an atom, where it keeps to its positions)
  const place = free && !onAnotherAtom(others, movingId, pointer, L) ? null : projectionDrop(model, movingId, pointer);
  // (let go on the place the other ring's bond holds at a pair's ring-fusion atom: the junction changed, or refused in words - projections/junction)
  if (place?.junction != null) {
    const change = junctionChanged(model, place.junction, movingId);
    return change ? ("moves" in change ? { junction: change.moves } : change) : { stay: true };
  }
  if (place?.swap) return { swap: [...place.swap].map(([id, p]) => ({ id, x: p.x, y: p.y })) };
  if (place) return placeTaken(others, movingId, place.to, L) ? { stay: true } : moved(place.to);
  if (carried) return moved(pointer);
  const onto = mergeTarget(model, movingId, pointer);
  if (onto != null) return { merge: onto };
  const nbrs: number[] = [];
  for (const b of model.bonds) {
    if (b.a === movingId) nbrs.push(b.b);
    else if (b.b === movingId) nbrs.push(b.a);
  }
  const only = nbrs.length === 1 ? model.atoms.find((a) => a.id === nbrs[0]) : undefined;
  let at: Point = { x: pointer.x + grab.x, y: pointer.y + grab.y };
  if (free && !onAnotherAtom(model, movingId, pointer, L)) {
    at = pointer;
  } else if (only) {
    const reach = reachAbout(model, movingId, only, L);
    const turn = snapAngleAbout(model, movingId, only, pointer, L, reach);
    at = { x: only.x + reach * Math.cos(turn), y: only.y + reach * Math.sin(turn) };
  } else if (nbrs.length >= 2) {
    const snap = computeMoveSnap(model, movingId, pointer);
    if (Number.isFinite(snap.px) && Number.isFinite(snap.py)) at = { x: snap.px, y: snap.py };
  }
  return onAnotherAtom(model, movingId, at, L) ? { stay: true } : { move: at };
}
