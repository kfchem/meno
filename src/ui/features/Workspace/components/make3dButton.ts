/**
 * The round 3D button of a selection (Make3dButton2D, docs/EDITOR-2D.md,
 * *What is done to a selection*): whether it is shown, and where. It is shown
 * exactly when the menu's *3D structure* would make something of the
 * selection - a structure, a part of one, several - and stands to the right
 * of the top-right corner of what that would make, its ink and labels and
 * all: clear of the structures, of the turn handle above their middle, and of
 * the magnification mark above their top edge. Pure.
 */
import { boxOf, structuresMade } from "../chem/make3d";
import { magnifiedOfAtom } from "../../../../lib/chem/magnified2d";
import type { Model } from "../store/types";
import { pageLength } from "../utils/pageScale";

/** The button's radius, in page pixels: it grows and shrinks with the page. */
export const MAKE3D_BUTTON_PX = 11;
/** How far it stands to the right of what it would make, in page pixels. */
export const MAKE3D_GAP_PX = 6;

/**
 * Where the button's middle stands on the page for these selected atoms -
 * null where a 3D structure of them would make nothing (a bare atom alone,
 * no atom of the drawing). Beside the top right of the ink of every
 * structure that would be made, whole, however little of it is selected;
 * its top level with their top - or, where one of them is shown magnified,
 * as far again below it, clear of its mark above that edge.
 */
export function make3dButtonAt(model: Model, atoms: Iterable<number>): { x: number; y: number } | null {
  const parts = structuresMade(model, atoms);
  if (!parts.length) return null;
  let right = -Infinity;
  let top = -Infinity;
  for (const part of parts) {
    const b = boxOf(part);
    right = Math.max(right, b.x1);
    top = Math.max(top, b.y1);
  }
  if (!Number.isFinite(right) || !Number.isFinite(top)) return null;
  const r = pageLength(MAKE3D_BUTTON_PX);
  const marked = parts.some((p) => p.atoms.some((a) => magnifiedOfAtom(a) !== 1));
  return { x: right + pageLength(MAKE3D_GAP_PX) + r, y: top - r - (marked ? pageLength(MAKE3D_GAP_PX) : 0) };
}
