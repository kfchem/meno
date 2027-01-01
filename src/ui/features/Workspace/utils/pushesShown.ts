/**
 * The electron-pushing arrows and the arrows between atoms as they are drawn now, for a box or a lasso to take
 * (docs/EDITOR-2D.md, *Selecting*): each where its curve begins and ends, and the top of its bend.
 */
import { pointAt, type PushShape } from "../../../../lib/chem/pushArrow";
import { inPlace } from "./selection";

type Pt = { x: number; y: number };

/** An arrow on the atoms as it is drawn: by id, its curve - with the dots at its tail, for what draws it again (presenting/TalkMorphs). */
export type PushShown = { id: number; shape: Pick<PushShape, "start" | "c1" | "c2" | "end"> & Partial<Pick<PushShape, "dots">> };

/** How many pieces a curve is looked along in for the top of its bend. */
const PIECES = 32;

const shownBy = new WeakMap<object, readonly PushShown[]>();

/** The arrows drawn now on `owner`'s page (its store): none before they are drawn. */
export function pushesShown(owner: object): readonly PushShown[] {
  return shownBy.get(owner) ?? [];
}

/** The arrows drawn now on `owner`'s page, as they are drawn again. */
export function showPushes(owner: object, pushes: readonly PushShown[]): void {
  shownBy.set(owner, pushes);
}

/** The top of a curve's bend: the point of it farthest from the line between its ends (its middle, a straight one). */
export function bendTop(shape: PushShown["shape"]): Pt {
  const { start: a, end: b } = shape;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  let top = pointAt(shape, 0.5);
  if (len < 1e-12) return top;
  let far = Math.abs((top.x - a.x) * dy - (top.y - a.y) * dx) / len;
  for (let k = 1; k < PIECES; k++) {
    const p = pointAt(shape, k / PIECES);
    const d = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
    if (d > far + 1e-12) {
      far = d;
      top = p;
    }
  }
  return top;
}

/** The arrows a box or a lasso takes, by id: those whose two ends and the top of whose bend it holds. */
export function pushesIn(pushes: readonly PushShown[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  return pushes.filter(({ shape }) => [shape.start, shape.end, bendTop(shape)].every((q) => inPlace(q, kind, points))).map((p) => p.id);
}

/** An orbital as it is drawn: by id, the middle of each of its lobes. */
export type OrbitalShown = { id: number; points: readonly Pt[] };

const orbitalsBy = new WeakMap<object, readonly OrbitalShown[]>();

/** The orbitals drawn now on `owner`'s page (its store): none before they are drawn. */
export function orbitalsShown(owner: object): readonly OrbitalShown[] {
  return orbitalsBy.get(owner) ?? [];
}

/** The orbitals drawn now on `owner`'s page, as they are drawn again. */
export function showOrbitals(owner: object, orbitals: readonly OrbitalShown[]): void {
  orbitalsBy.set(owner, orbitals);
}

/** The orbitals a box or a lasso takes, by id: those the middle of whose every lobe it holds. */
export function orbitalsIn(orbitals: readonly OrbitalShown[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  return orbitals.filter((o) => o.points.every((q) => inPlace(q, kind, points))).map((o) => o.id);
}
