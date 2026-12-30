import { describe, expect, it } from "vitest";
import { drawnFoot, footOf, freePlace, labelBoxes, labelledPart, pageBoxes, shownBeside, takenBy3d } from "./freePlace";
import { bracketedGroups } from "../../../../lib/chem/layout2d";
import { blocksOf, boxOf } from "../chem/blocks3d";
import { placeBeside } from "../chem/besideDrawings";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";
import type { ProcessedFileResult } from "./io";
import { CHIP, PX } from "../workflow/look";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";

const foot = { x0: -2, y0: -1, x1: 2, y1: 1 };

describe("where a file opened onto a page goes", () => {
  it("goes in the middle of the view where nothing is there", () => {
    expect(freePlace([], foot, { x: 3, y: 4 }, 1.5)).toEqual({ x: 3, y: 4 });
    // (nor anything near: what is there, well clear of it)
    expect(freePlace([{ x0: 20, y0: 20, x1: 30, y1: 30 }], foot, { x: 0, y: 0 }, 1.5)).toEqual({ x: 0, y: 0 });
  });

  it("goes in the nearest clear place where something is drawn there, kept a step from it", () => {
    const drawn = { x0: -5, y0: -3, x1: 5, y1: 3 };
    const at = freePlace([drawn], foot, { x: 0, y: 0 }, 1.5);
    const box = { x0: at.x + foot.x0, y0: at.y + foot.y0, x1: at.x + foot.x1, y1: at.y + foot.y1 };
    const apart = Math.max(box.x0 - drawn.x1, drawn.x0 - box.x1, box.y0 - drawn.y1, drawn.y0 - box.y1);
    expect(apart).toBeGreaterThanOrEqual(1.5 - 1e-9);
    // (above or below it, the nearer way out: its box is wider than it is tall)
    expect(at.x).toBe(0);
    expect(Math.abs(at.y)).toBe(6);
  });

  it("goes below what is there, of places as near where right and left are taken", () => {
    const one = { x0: -0.5, y0: -0.5, x1: 0.5, y1: 0.5 };
    const there = [{ x0: -0.4, y0: -0.4, x1: 0.4, y1: 0.4 }, { x0: 0.6, y0: -0.4, x1: 1.4, y1: 0.4 }, { x0: -1.4, y0: -0.4, x1: -0.6, y1: 0.4 }];
    // (above and below as near, and both clear: below - the y axis up)
    expect(freePlace(there, one, { x: 0, y: 0 }, 1, 0)).toEqual({ x: 0, y: -1 });
  });

  it("goes past the right of all there is where nothing near is clear, never over it", () => {
    // (a drawing far wider than the reach - 24 steps - about the view's middle)
    const wide = { x0: -200, y0: -200, x1: 200, y1: 200 };
    const at = freePlace([wide], foot, { x: 0, y: 0 }, 1.5);
    expect(at.x + foot.x0).toBeGreaterThanOrEqual(wide.x1 + 1.5);
    expect(at.y).toBe(0);
  });

  it("goes to the right of what is there, of places as near", () => {
    const at = freePlace([{ x0: -3, y0: -3, x1: 3, y1: 3 }], { x0: -1, y0: -1, x1: 1, y1: 1 }, { x: 0, y: 0 }, 1);
    expect(at).toEqual({ x: 5, y: 0 });
  });

  it("goes past the right of a page that fills all near the view, at the view's height", () => {
    const everywhere = { x0: -1000, y0: -1000, x1: 1000, y1: 1000 };
    const at = freePlace([everywhere], foot, { x: 1, y: 2 }, 1.5);
    expect(at.y).toBe(2);
    expect(at.x + foot.x0).toBeGreaterThanOrEqual(1000 + 1.5);
  });
});

describe("all there is on a page, as what is put down takes it", () => {
  it("takes a structure's labels as far as the layout sets their letters: put down beside an NHBoc, clear of all of it", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().appendModel({
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: NOMINAL_BOND_LENGTH, y: 0, r: 0.9, el: "NHBoc" },
      ],
      bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
    });
    const st = store.getState();
    const style = styleOf(st.docStyle);
    const letters = labelBoxes(labelledPart(st.model), style);
    const font = editorLayoutOptions(style).fontPx;
    const n = st.model.atoms.find((a) => a.el === "NHBoc")!;
    // (its letters reach far past the pad round its atom)
    expect(Math.max(...letters.map((b) => b.x1))).toBeGreaterThan(n.x + 2 * font);
    // (something small asked to go among them, two letters on from its atom: put clear of every letter)
    const foot = { x0: -font / 4, y0: -font / 4, x1: font / 4, y1: font / 4 };
    const at = freePlace(pageBoxes(st, style), foot, { x: n.x + 2 * font, y: n.y }, font / 2, 0);
    const box = { x0: at.x + foot.x0, y0: at.y + foot.y0, x1: at.x + foot.x1, y1: at.y + foot.y1 };
    expect(letters.some((b) => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)).toBe(false);
  });
});

describe("a molecule in 3D as what is put down takes it", () => {
  // (HCN read from an optimisation of three steps, its last the entry: a frames chip under it, a note over it)
  const hcn = (at = { x: 0, y: 0 }): Molecule3D => ({
    id: 1,
    atoms: [{ el: "H", x: 0, y: 0, z: -1.066 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 0, y: 0, z: 1.153 }] as never,
    bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3 }],
    frames: [[0, 0, -1.07, 0, 0, 0, 0, 0, 1.15], [0, 0, -1.066, 0, 0, 0, 0, 0, 1.153]],
    energies: [-93.41, -93.42, -93.43],
    entryFrames: [2],
    at,
  });

  it("takes its frames chip under it and its notes' mark beside its top right corner, besides its atoms", () => {
    const seen = { x0: -1, x1: 1, y0: -1, y1: 1 };
    const [chip, notes] = shownBeside(hcn(), seen, STYLE_3D);
    expect(chip.y1).toBe(seen.y0);
    expect(chip.y0).toBeCloseTo(seen.y0 - CHIP, 9);
    expect(chip.x1 - chip.x0).toBeGreaterThan(2);
    // (the mark: 6 page pixels right of its right side, 15 across, its top level with the molecule's top)
    expect(notes.x0).toBe(seen.x1);
    expect(notes.x1).toBeCloseTo(seen.x1 + 21 * PX, 9);
    expect(notes.y1).toBe(seen.y1);
    expect(notes.y0).toBeCloseTo(seen.y1 - 15 * PX, 9);
  });

  it("takes one from a file as it will first be seen - HCN along z, side-on: wider than it is tall, its chip and note with it", () => {
    const m = hcn();
    const result = { model: { atoms: [], bonds: [] }, centroid: { x: 0, y: 0 }, molecules3d: [m] } as unknown as ProcessedFileResult;
    const foot = footOf(result, { molecules3d: [{ ...m, at: { x: 0, y: 0 } }] }, styleOf({} as never), STYLE_3D);
    // (its atoms across, about 2.2 Å and their balls, and its notes' mark beside them, 21 page pixels; its chip below; nothing over its atoms' top, about 0.42)
    expect(foot.x1 - foot.x0).toBeGreaterThan(2 + 21 * PX);
    expect(foot.y0).toBeLessThan(-CHIP);
    expect(foot.y1).toBeLessThan(0.5);
  });
});

describe("what molecules in 3D made from drawings keep clear of", () => {
  it("is every drawing - those made from too - each arrow and \"+\", and the words on the page: a reaction's 3D structures never cover its reagents", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const b = NOMINAL_BOND_LENGTH;
    // (ethane, an arrow, ethane again: one row; words written under the arrow and under the first ethane)
    store.getState().appendModel({
      atoms: [
        { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
        { id: 2, x: b, y: 0, r: 0.9, el: "C" },
        { id: 3, x: 8 * b, y: 0, r: 0.9, el: "C" },
        { id: 4, x: 9 * b, y: 0, r: 0.9, el: "C" },
      ],
      bonds: [
        { id: 1, a: 1, b: 2, order: 1 },
        { id: 2, a: 3, b: 4, order: 1 },
      ],
    });
    store.getState().addArrow(4.5 * b, 0, 0, 3 * b);
    store.getState().addCaption("heat", 0.5 * b, -2.5 * b);
    const st = store.getState();
    const style = styleOf(st.docStyle);
    const blocks = blocksOf(st.model, [1, 3]);
    expect(blocks).toHaveLength(2);
    const taken = takenBy3d(st, style, blocks);
    // (the two drawings, as drawn; the arrow; the words)
    const drawn = blocks.map((k) => boxOf(k.part));
    for (const d of drawn) expect(taken).toContainEqual(d);
    expect(taken.some((t) => t.x0 < 4.5 * b && t.x1 > 4.5 * b && t.y0 < 0 && t.y1 > 0)).toBe(true);
    const words = taken.filter((t) => t.y1 < -b);
    expect(words).toHaveLength(1);
    // (made in 3D as one row: under the drawings, where the words are - so over them, each over its own drawing)
    const item = { turn: [0, 0, 0, 1] as [number, number, number, number], start: { x: 0, y: 0 }, reach: { x0: -1.5, x1: 1.5, y0: -1, y1: 1 }, flat: [], height: 1 };
    const view = { x0: -50, x1: 50, y0: -50, y1: 50 };
    const placed = placeBeside(drawn.map((d) => ({ drawing: d, items: [item] })), view, { taken });
    expect(placed.at.map((ps) => ps[0].y > 0)).toEqual([true, true]);
    expect(placed.at[0][0].x).toBeCloseTo(b / 2, 9);
    expect(placed.at[1][0].x).toBeCloseTo(8.5 * b, 9);
    // (without the words, under them)
    const below = placeBeside(drawn.map((d) => ({ drawing: d, items: [item] })), view, { taken: taken.filter((t) => !words.includes(t)) });
    expect(below.at.map((ps) => ps[0].y < 0)).toEqual([true, true]);
  });
});

describe("a drawing's labels measured by the part of it they need", () => {
  it("reach as they do in the whole of it: CHPh in a chain, in two lines by the bonds two atoms off", () => {
    const L = NOMINAL_BOND_LENGTH;
    const model = {
      atoms: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ id: i + 1, x: i * L * Math.cos(Math.PI / 6), y: (i % 2) * (L / 2), r: 0.9, el: i === 2 ? "CHPh" : "C" })),
      bonds: [0, 1, 2, 3, 4, 5].map((i) => ({ id: 20 + i, a: i + 1, b: i + 2, order: 1 as const, stereo: "none" as const })),
    };
    const style = styleOf({ preset: "meno", changes: {} });
    const [box] = labelBoxes(model, style);
    // (its second line is under the first)
    expect(box.y0).toBeLessThan(-0.5 * L);
    expect(labelBoxes(labelledPart(model), style)).toEqual([box]);
    // (and not the whole chain is taken)
    expect(labelledPart(model).atoms.map((a) => a.id)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("the room of a repeat unit at a chain's end", () => {
  it("reaches as far as the bracket past its last atom and the count at it", () => {
    const L = NOMINAL_BOND_LENGTH;
    const unit = { id: 1, type: "SRU", label: "n" } as const;
    const atoms = [0, 1, 2, 3, 4, 5].map((i) => ({ id: i + 1, el: "C", x: i * L * Math.cos(Math.PI / 6), y: (i % 2) * L * 0.5, ...(i > 2 ? { sgroups: [unit] } : {}) }));
    const bonds = [0, 1, 2, 3, 4].map((i) => ({ id: 10 + i, a: i + 1, b: i + 2, order: 1 as const }));
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.setState({ model: { atoms, bonds } } as never);
    const st = store.getState();
    const style = styleOf(st.docStyle);
    const last = atoms[5];
    // (known: one bracket across the bond the unit is left by, one past its last atom, the count beside that one)
    const [group] = bracketedGroups(atoms as never, bonds.map((b, i) => ({ a1: i, a2: i + 1, order: 1 })) as never, editorLayoutOptions(style), 1);
    const past = Math.max(...group.lines.flat().map((q) => q.x));
    expect(past).toBeGreaterThan(last.x + L / 2);
    const reach = Math.max(...pageBoxes(st, style).map((b) => b.x1));
    expect(reach).toBeGreaterThan(past);
    expect(drawnFoot(st.model, { x: 0, y: 0 }, style).x1).toBeCloseTo(reach, 9);
  });
});
