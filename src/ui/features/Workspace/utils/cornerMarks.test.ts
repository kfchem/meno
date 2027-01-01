import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { HANDLE_ABOVE, HANDLE_PX, handleOf } from "../components/selectionExtent";
import { MARK_HIGH_PX, MARK_OUT_PX, SIGN_ROOM_PX, cornerMarksReach, magnifiedMarkShift, signLift } from "./cornerMarks";
import { NOTES_HIT_PX, NOTES_MARK_GAP_PX, NOTES_MARK_PX, NOTES_SIGN_PX } from "./molecule3d";
import { PAGE_PX, pageLength } from "./pageScale";

const ZOOMS = [0.2, 1, 5, 27, 80, 400];

/** The sign's box from the corner (page units, y up), at `zoom`: beside it, hanging, or in the magnification mark's row. */
function signBox(zoom: number, inRow: boolean) {
  const top = signLift(zoom, inRow ? 1 : 0);
  return { x0: pageLength(NOTES_MARK_GAP_PX), x1: pageLength(NOTES_MARK_GAP_PX + NOTES_MARK_PX), y0: top - pageLength(NOTES_MARK_PX), y1: top };
}

/** The magnification mark's box from the corner, at `zoom`, as its HTML is moved: its foot on the corner's level, right of it - and of a sign there. */
function markBox(zoom: number, signed: boolean, wide = 40) {
  const x0 = (signed ? pageLength(SIGN_ROOM_PX) : 0) + MARK_OUT_PX / zoom;
  return { x0, x1: x0 + wide / zoom, y0: 0, y1: MARK_HIGH_PX / zoom };
}

describe("the marks at a structure's top right corner", () => {
  it("hang the notice's sign beside the corner, its top level with the top, where it has no magnification mark", () => {
    for (const zoom of ZOOMS) {
      const s = signBox(zoom, false);
      expect(s.y1).toBe(0);
      expect(s.x0).toBeCloseTo(6 * PAGE_PX, 12);
      expect(s.x1 - s.x0).toBeCloseTo(15 * PAGE_PX, 12);
      expect(s.y1 - s.y0).toBeCloseTo(15 * PAGE_PX, 12);
    }
    // (its drawing 18 page pixels square, the triangle in it about the mark's 15 across; the round it takes the pointer in 7 past the drawing)
    expect(NOTES_SIGN_PX).toBe(18);
    expect(NOTES_HIT_PX).toBe(16);
  });

  it("put the sign and the magnification mark in one row, the sign first: their middles level, the mark past the sign, neither over the other - at every zoom", () => {
    for (const zoom of ZOOMS) {
      const s = signBox(zoom, true);
      const m = markBox(zoom, true);
      expect((s.y0 + s.y1) / 2).toBeCloseTo((m.y0 + m.y1) / 2, 12);
      expect(m.x0 - s.x1).toBeCloseTo(MARK_OUT_PX / zoom, 12);
      expect(s.x1).toBeLessThan(m.x0);
    }
    // (the magnification mark's HTML moved so: past the sign's room, in page pixels, and its own gap, in the screen's)
    expect(magnifiedMarkShift(false)).toBe("translate(4px, -100%)");
    expect(magnifiedMarkShift(true)).toBe("translate(calc(4px + calc(21px * var(--page, 1) * var(--page-k, 1))), -100%)");
    expect(SIGN_ROOM_PX).toBe(21);
  });

  it("reach, for the 3D button to keep clear of: the corner's level down a sign's height; up a magnification mark's height; in one row, the taller of the two", () => {
    expect(cornerMarksReach({ top: 2, magnified: false, signed: false }, 1)).toBeNull();
    expect(cornerMarksReach({ top: 2, magnified: false, signed: true }, 10)).toEqual({ foot: 2 - pageLength(NOTES_MARK_PX), head: 2 });
    expect(cornerMarksReach({ top: 2, magnified: true, signed: false }, 10)).toEqual({ foot: 2, head: 2 + MARK_HIGH_PX / 10 });
    const both = cornerMarksReach({ top: 2, magnified: true, signed: true }, 10)!;
    expect(both.head).toBeCloseTo(2 + MARK_HIGH_PX / 10, 12);
    expect(both.foot).toBe(2);
    // (close in, the sign - scaled with the page - stands above the mark's head: the row's head is its own)
    const close = cornerMarksReach({ top: 2, magnified: true, signed: true }, 400)!;
    expect(close.head).toBeCloseTo(2 + MARK_HIGH_PX / 2 / 400 + pageLength(NOTES_MARK_PX) / 2, 12);
  });

  it("never meet the turn handle over a molecule in 3D (or a structure): the handle three quarters of a bond over the top, above the middle - the sign at the corner, hanging or in its row, at every zoom", () => {
    const r = pageLength(HANDLE_PX);
    for (const w of [0.2 * L, L, 3 * L]) {
      const extent = { mid: { x: 0, y: 0 }, top: 1 };
      const handle = handleOf(extent);
      expect(handle.y - extent.top).toBeCloseTo(HANDLE_ABOVE * L, 12);
      const corner = { x: w / 2, y: extent.top };
      for (const zoom of ZOOMS) {
        for (const inRow of [false, true]) {
          const s = signBox(zoom, inRow);
          const box = { x0: corner.x + s.x0, x1: corner.x + s.x1, y0: corner.y + s.y0, y1: corner.y + s.y1 };
          // (the nearest point of the sign's box to the handle's middle: farther than the handle reaches)
          const dx = Math.max(box.x0 - handle.x, 0, handle.x - box.x1);
          const dy = Math.max(box.y0 - handle.y, 0, handle.y - box.y1);
          expect(Math.hypot(dx, dy), `${w} ${zoom} ${inRow}`).toBeGreaterThan(r);
          // (and sideways alone, whatever its height or how far it is lifted: the sign begins its gap right of the corner, the
          //  corner right of the middle, and the handle reaches no farther than that gap - so at every zoom between these too)
          expect(dx, `${w} ${zoom} ${inRow}`).toBeGreaterThan(r);
        }
      }
    }
    expect(NOTES_MARK_GAP_PX).toBeGreaterThanOrEqual(HANDLE_PX);
  });
});
