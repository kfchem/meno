/** The room a structure's chip of properties takes: what is put down by itself, or at a point, is not put on it (docs/WORKSPACE.md, *Properties under a structure*). */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, Model } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Box } from "./extent";
import { drawnFoot, freeRoomFor, pageBoxes, roomByItself, takenBy3d } from "./freePlace";
import { propertiesBoxes } from "./propertiesPlace";

const STYLE = styleOf(createEditorStore(createWorkspaceDocument()).getState().docStyle);
/** Methanol, its middle at (0, 0), its properties shown or not. */
const methanol = (shown: boolean) =>
  ({ atoms: [{ id: 1, el: "C", x: -L / 2, y: 0, r: 0.2, ...(shown ? { propertiesShown: true } : {}) }, { id: 2, el: "O", x: L / 2, y: 0, r: 0.2 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] }) as unknown as Model;
function page(model: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model, nextId: 20 }));
  return store.getState();
}
const SMALL: Box = { x0: -L / 2, y0: -L / 2, x1: L / 2, y1: L / 2 };
const over = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const moved = (b: Box, p: { x: number; y: number }): Box => ({ x0: b.x0 + p.x, x1: b.x1 + p.x, y0: b.y0 + p.y, y1: b.y1 + p.y });

describe("the room a chip of properties takes", () => {
  const shown = page(methanol(true));
  const [chip] = propertiesBoxes(shown, STYLE);
  const middle = { x: (chip.x0 + chip.x1) / 2, y: (chip.y0 + chip.y1) / 2 };

  it("is one box under each structure that shows them, and none else", () => {
    expect(propertiesBoxes(page(methanol(false)), STYLE)).toEqual([]);
    expect(propertiesBoxes(shown, STYLE)).toHaveLength(1);
    expect(Math.abs(middle.x)).toBeLessThan(L / 2);
    expect(chip.y1).toBeLessThan(0);
  });

  it("is kept clear by what is put down at a point of it, or comes by itself, and free where the chip is not shown", () => {
    for (const place of [freeRoomFor, roomByItself]) {
      expect(place(page(methanol(false)), SMALL, middle, STYLE)).toEqual(middle);
      const at = place(shown, SMALL, middle, STYLE);
      expect(at).not.toEqual(middle);
      expect(over(moved(SMALL, at), chip)).toBe(false);
    }
    expect(pageBoxes(shown, STYLE)).toContainEqual(chip);
  });

  it("is kept clear by a molecule in 3D made beside the structure", () => {
    expect(takenBy3d(shown, STYLE, [{ atoms: [1, 2], part: shown.model }])).toContainEqual(chip);
  });

  it("is counted with a structure that comes by itself and brings its chip, as a molecule in 3D's frames chip is", () => {
    const drawn = methanol(true) as Drawn;
    expect(drawnFoot(drawn, { x: 0, y: 0 }, STYLE, true).y0).toBeCloseTo(chip.y0, 6);
    expect(drawnFoot(drawn, { x: 0, y: 0 }, STYLE)).toEqual(drawnFoot(methanol(false) as Drawn, { x: 0, y: 0 }, STYLE));
  });
});
