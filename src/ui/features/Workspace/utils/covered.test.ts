import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { coveredKey, coveredLine, coveredStructures, type InkKept } from "./covered";
import { structureNoteSays, structureNotesOf } from "./layoutNotes";
import { orderedThings } from "./pageOrder";

// Which structures something hides (docs/EDITOR-2D.md, *Front and back*), on a page with 4-methoxyphenol, its ring about 0, and an ethane far to its right.

const empty = emptyWorkspaceDocument();
const at = (id: number, deg: number, r: number, el = "C") => ({ id, el, r: 0.9, x: r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
// (the ring's corners 1-6 from the top round to the left; OH on the top one, OMe on the foot)
const atoms = [at(1, 90, L), at(2, 150, L), at(3, 210, L), at(4, 270, L), at(5, 330, L), at(6, 30, L), at(7, 90, 2 * L, "O"), at(8, 270, 2 * L, "OMe"), { ...at(20, 0, 0), x: 12 * L }, { ...at(21, 0, 0), x: 13 * L }];
const bond = (id: number, a: number, b: number, order = 1) => ({ id, a, b, order });
const bonds = [bond(31, 1, 2, 2), bond(32, 2, 3), bond(33, 3, 4, 2), bond(34, 4, 5), bond(35, 5, 6, 2), bond(36, 6, 1), bond(37, 1, 7), bond(38, 4, 8), bond(39, 20, 21)];
const page = (over: object): WorkspaceDocument => ({ ...empty, model: { atoms, bonds }, ...over }) as WorkspaceDocument;
/** A shape from corner to corner, in bond lengths, on level 1 unless it is said. */
const shape = (x0: number, y0: number, x1: number, y1: number, more: object = {}) => ({ id: 1, kind: "rect", x0: x0 * L, y0: y0 * L, x1: x1 * L, y1: y1 * L, radius: 0, fill: "#ffe08a", level: 1, ...more });
/** What is covered: each structure's first atom, and p for a part, w for all of it. */
const covered = (over: object, kept?: InkKept) => coveredKey(coveredStructures(page(over), kept));

const OVER_OH = [-0.6, 1.6, 0.9, 2.5] as const;

describe("a structure something covers", () => {
  it("is one a filled shape brought to the front hides a part of, and no other", () => {
    expect(covered({ shapes: [shape(...OVER_OH)] })).toBe("1p");
    expect(covered({ shapes: [shape(...OVER_OH), shape(11, -1, 14, 1, { id: 2 })] })).toBe("1p,20w");
  });

  it("is none on a page nothing was moved on: a structure lies over every fill there", () => {
    expect(covered({ shapes: [shape(...OVER_OH, { level: undefined })], pictures: [{ id: 3, x: 0, y: 0, w: 9 * L, h: 9 * L }] })).toBe("");
  });

  it("is none where an outline without a fill, or a line, crosses it", () => {
    expect(covered({ shapes: [shape(...OVER_OH, { fill: undefined })] })).toBe("");
    expect(covered({ shapes: [shape(...OVER_OH, { fill: undefined, width: 2, stroke: "#c00000" })] })).toBe("");
    expect(covered({ shapes: [shape(-3, 0.3, 3, 0.3, { kind: "line", fill: undefined, width: 2 })] })).toBe("");
    // (a colour left on a line fills nothing)
    expect(covered({ shapes: [shape(-3, 0.3, 3, 0.4, { kind: "line" })] })).toBe("");
  });

  it("is one sent under a fill that was never moved", () => {
    const low = atoms.map((a) => (a.id < 20 ? { ...a, level: -1 } : a));
    expect(covered({ model: { atoms: low, bonds }, shapes: [shape(...OVER_OH, { level: undefined })] })).toBe("1p");
  });

  it("is so no more once it is brought to the front itself, or what covers it is sent to the back, moved off it or gone", () => {
    const doc = page({ shapes: [shape(...OVER_OH, { level: undefined })] });
    const up = orderedThings(doc, { shapes: [1] }, true);
    expect(coveredKey(coveredStructures(up))).toBe("1p");
    expect(coveredKey(coveredStructures(orderedThings(up, { atoms: [3] }, true)))).toBe("");
    expect(coveredKey(coveredStructures(orderedThings(up, { shapes: [1] }, false)))).toBe("");
    expect(covered({ shapes: [shape(3, 1.6, 4.5, 2.5)] })).toBe("");
    expect(covered({ shapes: [] })).toBe("");
  });

  it("is told from what is drawn, not from the box round it: the ring's middle is empty, a label's far letters and a double bond's second line are not", () => {
    // (the ring's empty middle)
    expect(covered({ shapes: [shape(-0.3, -0.3, 0.3, 0.3)] })).toBe("");
    // (the Me of OMe, past the O by more than half a letter)
    expect(covered({ shapes: [shape(0.45, -2.3, 2, -1.7)] })).toBe("1p");
    // (the second line of the bond at the ring's right, inside it: x = 0.87 less its gap)
    expect(covered({ shapes: [shape(0.5, -0.2, 0.8, 0.2)] })).toBe("1p");
    expect(covered({ shapes: [shape(-0.8, -0.2, -0.5, 0.2)] })).toBe("");
    // (the corner of an ellipse's box is not in the ellipse)
    expect(covered({ shapes: [shape(0.6, 0.6, 4, 4)] })).toBe("1p");
    expect(covered({ shapes: [shape(0.6, 0.6, 4, 4, { kind: "ellipse" })] })).toBe("");
  });

  it("is all covered only where nothing of it is left in sight, by one thing or by several", () => {
    expect(covered({ shapes: [shape(-3, -3, 3, 3)] })).toBe("1w");
    expect(covered({ shapes: [shape(-3, -3, 0.1, 3), shape(0, -3, 3, 3, { id: 2 })] })).toBe("1w");
    expect(covered({ shapes: [shape(-3, -3, 0.1, 3), shape(0.4, -3, 3, 3, { id: 2 })] })).toBe("1p");
  });

  it("is hidden by a picture as it is turned, by a PDF's sheet and by a text's, and not by a film seen through", () => {
    // (a strip 6 by 0.6 bonds beside the ring: level, it passes over it; upright, beside it)
    const strip = { id: 3, x: -3 * L, y: 0, w: 6 * L, h: 0.6 * L, level: 1 };
    expect(covered({ pictures: [strip] })).toBe("1p");
    expect(covered({ pictures: [{ ...strip, turn: Math.PI / 2 }] })).toBe("");
    expect(covered({ pictures: [{ ...strip, matte: {} }] })).toBe("");
    const pdf = { id: 4, x: 0, y: 0, page: 0, pages: [[90, 90]], level: 1 };
    expect(covered({ pdfs: [pdf] })).toBe("1w");
    expect(covered({ pdfs: [{ ...pdf, level: undefined }] })).toBe("");
    expect(covered({ texts: [{ id: 5, name: "a.txt", text: "ab\ncd", at: { x: -3 * L, y: 0.4 * L }, level: 1 }] })).toBe("1p");
  });

  it("is laid out once while only what is over it moves", () => {
    const kept: InkKept = new Map();
    covered({ shapes: [shape(...OVER_OH)] }, kept);
    const ink = kept.get(1)?.ink;
    expect(ink?.length).toBeGreaterThan(50);
    covered({ shapes: [shape(-0.5, 1.6, 1, 2.5)] }, kept);
    expect(kept.get(1)?.ink).toBe(ink);
    covered({ shapes: [] }, kept);
    covered({ shapes: [shape(11, -1, 14, 1)] }, kept);
    expect([...kept.keys()]).toEqual([20]);
  });
});

describe("what a covered structure's mark says", () => {
  it("is that a part of it is covered, or all of it - once, whatever covers it - in grey, with what else is said of it", () => {
    expect(coveredLine({ whole: false })).toBe("Part of this structure is covered");
    expect(coveredLine({ whole: true })).toBe("This structure is covered");
    const model = { atoms, bonds } as WorkspaceDocument["model"];
    const two = coveredStructures(page({ shapes: [shape(...OVER_OH), shape(-0.4, -2.4, 0.4, -1.7, { id: 2 })] }));
    const notes = structureNotesOf(model, [{ atoms: two[0].atoms, lines: ["C1: R, now S"] }], two);
    expect(notes).toHaveLength(1);
    expect(structureNoteSays(notes[0], "")).toEqual({ warnings: ["C1: R, now S"], info: ["Part of this structure is covered"] });
    expect(structureNotesOf(model, [], two).map((n) => structureNoteSays(n, ""))).toEqual([{ warnings: [], info: ["Part of this structure is covered"] }]);
  });
});
