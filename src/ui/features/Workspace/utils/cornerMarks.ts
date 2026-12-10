/**
 * The marks at a structure's or a molecule's top right corner: its notice
 * sign (components/NotesMark3D) and, where it is shown magnified, how large
 * it is shown - "150 %" (components/MagnifiedMark). Where it has both they
 * stand in one row, the sign first: the sign beside the corner, the
 * magnification mark after it. And how far over the corner they reach,
 * that the selection's 3D button keeps clear of (components/make3dButton).
 * Pure.
 */
import { NOTES_MARK_GAP_PX, NOTES_MARK_PX } from "./molecule3d";
import { PAGE_PX, pagePx } from "./pageScale";

/** How tall a magnification mark stands over its corner, in screen pixels: its line, 18, and its hairline above and below (MagnifiedMark). */
export const MARK_HIGH_PX = 20;

/** How far right of the corner the magnification mark begins, in screen pixels: after the sign, where it has one, as far past it. */
export const MARK_OUT_PX = 4;

/** How much room a sign takes right of the corner, in page pixels (a bond is 48): its gap and its width. */
export const SIGN_ROOM_PX = NOTES_MARK_GAP_PX + NOTES_MARK_PX;

/** Where the magnification mark stands from its corner, as its HTML is moved: its foot on the corner's level, right of the corner - and right of a sign there. */
export function magnifiedMarkShift(signed: boolean): string {
  return signed ? `translate(calc(${MARK_OUT_PX}px + ${pagePx(SIGN_ROOM_PX)}), -100%)` : `translate(${MARK_OUT_PX}px, -100%)`;
}

/**
 * How far up the sign is moved from where it hangs - beside the corner, its
 * top level with the top - in page units at `zoom` (screen pixels a page
 * unit): none, or, beside a magnification mark, into that mark's row, its
 * middle level with the mark's. `share`, 0 to 1: how far it has gone there
 * (eased between, as a magnification is set or put back).
 */
export function signLift(zoom: number, share: number): number {
  return share * (MARK_HIGH_PX / 2 / Math.max(zoom, 1e-9) + (NOTES_MARK_PX / 2) * PAGE_PX);
}

/** A structure's marks at its top right: its top edge (y up), whether it is shown magnified, and whether it has a notice. */
export type CornerMarks = { top: number; magnified: boolean; signed: boolean };

/**
 * How low and how high a structure's marks reach on the page, at `zoom`:
 * the magnification mark from the corner's level up its height; the sign
 * hanging beside the corner, its top level with the top - or, with the
 * magnification mark, up in its row. Null with neither.
 */
export function cornerMarksReach(marks: CornerMarks, zoom: number): { foot: number; head: number } | null {
  if (!marks.magnified && !marks.signed) return null;
  const z = Math.max(zoom, 1e-9);
  let foot = Infinity;
  let head = -Infinity;
  if (marks.magnified) {
    foot = marks.top;
    head = marks.top + MARK_HIGH_PX / z;
  }
  if (marks.signed) {
    const top = marks.top + signLift(zoom, marks.magnified ? 1 : 0);
    foot = Math.min(foot, top - NOTES_MARK_PX * PAGE_PX);
    head = Math.max(head, top);
  }
  return { foot, head };
}
