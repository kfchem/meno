/**
 * Where the selection reaches, and where its turn handle stands
 * (Selection2D) - the 3D button standing level with that handle
 * (make3dButton).
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { greatest, least } from "../../../../lib/chem/lists";
import type { Style3D } from "../../../../lib/chem/style3d";
import type { Model, Molecule3D, PictureItem, Turn3D } from "../store/types";
import { lookOf, poseOf, seenBounds, solidOf } from "../utils/molecule3d";
import { cornersOf, middleOf } from "../utils/selection";

/** The turn handle's radius on the page, in page px. */
export const HANDLE_PX = 6;

/** Where a selection reaches, and its middle and top. */
export type Extent = { mid: { x: number; y: number }; top: number; box?: { x0: number; x1: number; y0: number; y1: number } };

/** How far above the selection its turning handle stands, as a share of a bond. */
export const HANDLE_ABOVE = 0.75;

/**
 * How far the selection reaches on the page, the drawing's atoms, the
 * molecules in 3D - each as it is turned and shown now, seen straight from
 * above (orthographic), or from `eyeHeight` above it by a camera in
 * perspective - and the pictures, and its middle; null with nothing
 * selected.
 */
export function selectionExtent(
  model: Model,
  atoms: ReadonlySet<number>,
  molecules: readonly Molecule3D[],
  sel3d: ReadonlySet<number>,
  turns: Record<number, Turn3D>,
  frames: Record<number, number>,
  style: Style3D,
  eyeHeight?: number,
  pictures: readonly PictureItem[] = [],
): Extent | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const a of model.atoms) {
    if (!atoms.has(a.id)) continue;
    xs.push(a.x);
    ys.push(a.y);
  }
  for (const m of molecules) {
    if (!sel3d.has(m.id)) continue;
    const pose = poseOf(m, solidOf(m, style), lookOf(m), turns[m.id], frames[m.id]);
    const b = seenBounds(pose, eyeHeight == null ? undefined : { x: m.at.x, y: m.at.y, z: eyeHeight });
    xs.push(b.minX, b.maxX);
    ys.push(b.minY, b.maxY);
  }
  for (const p of pictures) {
    for (const q of cornersOf(p)) {
      xs.push(q.x);
      ys.push(q.y);
    }
  }
  if (!xs.length) return null;
  // (the drawing alone: its atoms' middle, as ever)
  const mid = sel3d.size || pictures.length ? { x: (least(xs) + greatest(xs)) / 2, y: (least(ys) + greatest(ys)) / 2 } : middleOf(model, atoms);
  return mid ? { mid, top: greatest(ys), box: { x0: least(xs), x1: greatest(xs), y0: least(ys), y1: greatest(ys) } } : null;
}

/** Where the turn handle stands for a selection that reaches as far as `extent`: above its middle, `HANDLE_ABOVE` of a bond over its top. */
export function handleOf(extent: { mid: { x: number; y: number }; top: number }): { x: number; y: number } {
  return { x: extent.mid.x, y: extent.top + NOMINAL_BOND_LENGTH * HANDLE_ABOVE };
}
