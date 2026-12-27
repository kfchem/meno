/**
 * A structure a conversation puts down keeps clear of the letters of what lies there, not only of its atoms (conversation/change
 * `clearSpot`): a drawing with a label at each end - NH2, OH, CO2Me, Boc, NMe3+ - with no room after it in the frame, so that the next
 * goes in the row above or below, or beside it; in each of the drawing styles. Known by the letters as the page lays them (utils/labelBoxes):
 * between the ink of the two, at least the gap everything put down is given.
 */
import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf, type DrawingStyle } from "../../../../lib/chem/style";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { clearSpot, inkBox, planStructure } from "./change";
import { placingFrameOf } from "./scope";
import type { Atom, Model } from "../store/types";
import { labelBoxes } from "../utils/labelBoxes";

/** The gap kept round what is put down (conversation/change `MARGIN`). */
const GAP = 1.5;

/** Label - CH2 - CH2 - label, as drawn flat: its two labels the ends. */
const LABELS: Record<string, Partial<Atom>> = {
  NH2: { el: "N" },
  OH: { el: "O" },
  CO2Me: { el: "CO2Me" },
  Boc: { el: "Boc" },
  "NMe3+": { el: "NMe3+" },
};

const drawn = (label: Partial<Atom>): Model => ({
  atoms: [
    { id: 1, el: "C", x: 0, y: 0, r: 0.3, ...label },
    { id: 2, el: "C", x: 1.3, y: 0.75, r: 0.3 },
    { id: 3, el: "C", x: 2.6, y: 0, r: 0.3 },
    { id: 4, el: "C", x: 3.9, y: 0.75, r: 0.3, ...label },
  ],
  bonds: [
    { id: 5, a: 1, b: 2, order: 1 },
    { id: 6, a: 2, b: 3, order: 1 },
    { id: 7, a: 3, b: 4, order: 1 },
  ],
});

const pageOf = (label: Partial<Atom>, preset: string): WorkspaceDocument => {
  const doc = createWorkspaceDocument(undefined, { preset, changes: {} } as WorkspaceDocument["style"]);
  doc.edit("placed", (d) => ({ ...d, model: drawn(label), nextId: 8 }));
  return doc.getState();
};

type Box = ReturnType<typeof inkBox>;
/** How far a box is from the nearest of a drawing's labels and atoms, side by side or one over the other: below nought, it lies on one. */
const apart = (a: Box, model: Model, style: DrawingStyle) =>
  Math.min(...[...labelBoxes(model, style), ...model.atoms.map((p) => ({ x0: p.x, x1: p.x, y0: p.y, y1: p.y }))].map((b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1)));

describe("a structure put down by a conversation", () => {
  it("has five styles to be seen in", () => expect(STYLE_PRESETS.length).toBeGreaterThanOrEqual(5));

  for (const [name, label] of Object.entries(LABELS))
    it(`keeps clear of the letters of ${name}, at either end, in every style`, async () => {
      for (const { id } of STYLE_PRESETS) {
        const page = pageOf(label, id);
        const style = styleOf(page.style);
        const there = inkBox(page.model, style);
        // (its letters reach past its atoms: what an atom's middle alone does not tell)
        expect(there.x1, id).toBeGreaterThan(3.9);
        // (frames that leave room at the right alone, at the left alone, and over it: the piece is put in each)
        for (const [side, frame] of Object.entries({
          right: { x0: 3.9 - 0.5, y0: -3, x1: 3.9 + 14, y1: 4 },
          left: { x0: -14, y0: -3, x1: 0.5, y1: 4 },
          over: { x0: -8, y0: -4, x1: 12, y1: 14 },
        })) {
          const [w, h] = [2.6, 0.75];
          const spot = clearSpot(page, frame, w, h);
          expect(spot.clear, `${id} ${side}`).toBe(true);
          const put = { x0: spot.at.x - w / 2, x1: spot.at.x + w / 2, y0: spot.at.y - h / 2, y1: spot.at.y + h / 2 };
          expect(apart(put, page.model, style), `${id} ${side}`).toBeGreaterThanOrEqual(GAP - 1e-6);
        }
      }
    });

  it("as it was seen: fluoroethane put beside an NH2 stands clear of its letters, not only of its N", async () => {
    for (const { id } of STYLE_PRESETS) {
      const page = pageOf({ el: "N" }, id);
      // (a frame that begins just past its N, one row high)
      const wide = { x0: 4.1, y0: -2, x1: 200, y1: 4 };
      const frame = { ...wide, x1: 20 + (wide.x1 - placingFrameOf(wide).x1) };
      const planned = await planStructure(page, { frame }, "CCF");
      expect(planned.ok, id).toBe(true);
      if (!planned.ok) continue;
      expect(apart(inkBox(planned.plan, styleOf(page.style)), page.model, styleOf(page.style)), id).toBeGreaterThanOrEqual(GAP - 1e-6);
    }
  });

  it("keeps clear of words written on the page, their whole width", () => {
    const doc = createWorkspaceDocument();
    doc.edit("words", (d) => ({ ...d, captions: [{ id: 1, x: 0, y: 0, text: "stirred overnight at room temperature" }], nextCaptionId: 2 }));
    const spot = clearSpot(doc.getState(), { x0: 3, y0: -2, x1: 40, y1: 3 }, 2, 1);
    expect(spot.clear).toBe(true);
    // (half the words' width is some 9 or more: a point's test took the place beside their middle)
    expect(spot.at.x - 1).toBeGreaterThan(6);
  });
});
