import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { blocksOf, boxOf } from "../chem/make3d";
import type { Model } from "../store/types";
import { pageLength } from "../utils/pageScale";
import { MAKE3D_BUTTON_PX, MAKE3D_GAP_PX, make3dButtonAt } from "./make3dButton";

const R = pageLength(MAKE3D_BUTTON_PX);
const GAP = pageLength(MAKE3D_GAP_PX);

/** A benzene ring of ids `from`..`from + 5`, its bonds `from + 10`.., about `(cx, cy)`, a vertex at its top. */
function benzene(from: number, cx = 0, cy = 0): Model {
  const atoms = Array.from({ length: 6 }, (_, i) => ({ id: from + i, el: "C", x: cx + L * Math.sin((i * Math.PI) / 3), y: cy + L * Math.cos((i * Math.PI) / 3), r: 0 }));
  const bonds = atoms.map((a, i) => ({ id: from + 10 + i, a: a.id, b: atoms[(i + 1) % 6].id, order: i % 2 ? 1 : 2 }));
  return { atoms, bonds } as unknown as Model;
}

const joined = (...ms: Model[]): Model => ({ atoms: ms.flatMap((m) => m.atoms), bonds: ms.flatMap((m) => m.bonds) });

/** Where the button stands beside `part`'s ink, worked out by hand: its middle a gap and a radius right of the ink, a radius below its top. */
const beside = (part: Model) => {
  const b = boxOf(part);
  return { x: b.x1 + GAP + R, y: b.y1 - R };
};

describe("the 3D button of a selection", () => {
  it("stands to the right of a benzene selected whole, its top level with the ring's, by the gap", () => {
    const ring = benzene(1);
    const at = make3dButtonAt(ring, [1, 2, 3, 4, 5, 6])!;
    const box = boxOf(ring);
    expect(at.x - R - box.x1).toBeCloseTo(GAP, 9);
    expect(at.y + R).toBeCloseTo(box.y1, 9);
    // (clear of the ring's ink, right of it - and beside its top, not its middle)
    expect(at.x - R).toBeGreaterThan(box.x1);
    expect(at.y).toBeGreaterThan((box.y0 + box.y1) / 2);
  });

  it("is not shown for a bare atom alone, nor for a selection that holds no atom of the drawing - a molecule in 3D, a picture", () => {
    const na = { atoms: [{ id: 1, el: "Na", x: 0, y: 0, r: 0, charge: 1 }], bonds: [] } as unknown as Model;
    expect(make3dButtonAt(na, [1])).toBeNull();
    // (what the menu's item makes of it is nothing too)
    expect(blocksOf(na, [1])).toEqual([]);
    expect(make3dButtonAt(benzene(1), [])).toBeNull();
  });

  it("stands beside the whole structure when a part of it is selected", () => {
    const ring = benzene(1);
    expect(make3dButtonAt(ring, [4])).toEqual(make3dButtonAt(ring, [1, 2, 3, 4, 5, 6]));
    expect(make3dButtonAt(ring, [4])).toEqual(beside(ring));
  });

  it("stands beside the two structures' ink together when two are selected: right of the right one, level with the higher top", () => {
    const low = benzene(1, 0, 0);
    const high = benzene(21, -4 * L, 2 * L);
    const both = joined(low, high);
    const at = make3dButtonAt(both, [1, 21])!;
    expect(at.x).toBeCloseTo(boxOf(low).x1 + GAP + R, 9);
    expect(at.y).toBeCloseTo(boxOf(high).y1 - R, 9);
    // (beside what the menu's item would make of the same atoms)
    const made = blocksOf(both, [1, 21]).map((b) => b.part);
    expect(made.length).toBe(2);
    expect(at.x).toBeCloseTo(Math.max(...made.map((p) => boxOf(p).x1)) + GAP + R, 9);
  });

  it("stands clear of a label at the structure's right: an OH there", () => {
    // (ethanol, its O the rightmost atom: its label "OH" reaches right of the O)
    const ethanol = {
      atoms: [
        { id: 1, el: "C", x: 0, y: 0, r: 0 },
        { id: 2, el: "C", x: L * Math.cos(Math.PI / 6), y: L / 2, r: 0 },
        { id: 3, el: "O", x: 2 * L * Math.cos(Math.PI / 6), y: 0, r: 0 },
      ],
      bonds: [
        { id: 4, a: 1, b: 2, order: 1 },
        { id: 5, a: 2, b: 3, order: 1 },
      ],
    } as unknown as Model;
    const at = make3dButtonAt(ethanol, [1])!;
    const o = ethanol.atoms[2];
    // (the ink reaches past the O's middle by its label, and the button stands past the ink by the gap)
    expect(boxOf(ethanol).x1).toBeGreaterThan(o.x + pageLength(10));
    expect(at.x - R).toBeCloseTo(boxOf(ethanol).x1 + GAP, 9);
  });

  it("stands as far again lower where a structure selected is shown magnified: clear of its mark above the top edge", () => {
    const ring = benzene(1);
    const shown = { ...ring, atoms: ring.atoms.map((a) => ({ ...a, magnified: 1.5 })) } as Model;
    const at = make3dButtonAt(shown, [1])!;
    expect(at.y + R).toBeCloseTo(boxOf(shown).y1 - GAP, 9);
  });
});
