import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { isFree, orbitalsOf, type FreeOrbital } from "../../../../lib/chem/relation";
import { ACS_1996 } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument, isBlankDocument, placeMarks } from "../document";
import type { EditorState } from "../store/types";
import { drawingLayout, drawnOf } from "../fileActions";
import { frameContents } from "../presenting/printPage";
import { arrowMoves, arrowsSelected } from "./arrowMove";
import { centredAt, clipItems, readRecord, recordText } from "./copyPaste";
import { selectedBox } from "./extent";
import { lineUpOf } from "./lineUp";
import { selectionCount } from "./menuScope";
import { orbitalTurned } from "./orbitals";
import { partTaken } from "./partTaken";
import { readWorkspace, workspaceText } from "./workspace";

// An orbital free on the page (docs/EDITOR-2D.md, *Orbital lobes*): an object of its own, with a place, a way and a size - moved, turned,
// copied, lined up and written as a shape is - until it is put on an atom or a bond, which then holds it; taken off, it stays where it is.
// Known answers by hand: a regular p's lobes reach 0.86 of a bond either way; the page's y is up, a way anticlockwise from the right.

const L = NOMINAL_BOND_LENGTH;
const REACH = 0.86;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

/** Ethene, its double bond level: its two carbons and its bond, by id. */
function ethene(st: () => EditorState) {
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtomBonded(a, L, 0);
  const bond = st().model.bonds[0].id;
  st().setBondOrder(bond, 2);
  return { a, b, bond };
}

const one = (st: () => EditorState, id: number) => orbitalsOf(st().relations).find((r) => r.id === id)!;
const free = (st: () => EditorState, id: number) => one(st, id) as FreeOrbital;
const near = (p: { x: number; y: number }) => ({ x: expect.closeTo(p.x, 9), y: expect.closeTo(p.y, 9) });

afterEach(() => void delete (globalThis as { window?: unknown }).window);

describe("an orbital put on empty page", () => {
  it.each(["s", "p", "sp", "sp2", "sp3", "sigma", "pi"] as const)("%s: stands there by itself, one step, undone and done again", (form) => {
    const { doc, st } = editor();
    expect(isBlankDocument(doc.getState())).toBe(true);
    const id = st().putOrbital(form, { at: { x: 3, y: 4 } })!;
    expect(one(st, id)).toMatchObject({ kind: "orbital", ends: [], at: { x: 3, y: 4 }, shape: { form } });
    expect(isFree(one(st, id))).toBe(true);
    expect([st().model.atoms, st().model.bonds]).toEqual([[], []]);
    expect(isBlankDocument(doc.getState())).toBe(false);
    const { layout } = drawingLayout(drawnOf(st()), { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    expect(layout.shapes).toHaveLength(form === "s" || form === "sigma" ? 1 : 2);
    doc.undo();
    expect(st().relations).toEqual([]);
    doc.redo();
    expect(one(st, id).at).toEqual({ x: 3, y: 4 });
  });

  it("the usual way up: a p and a hybrid upright, a bond's level, each centred on the point", () => {
    const { st } = editor();
    const ways = (["p", "sp3", "sigma", "pi"] as const).map((f) => one(st, st().putOrbital(f, { at: { x: 0, y: 0 } })!).shape!.way ?? 0);
    expect(ways).toEqual([90, 90, 0, 0]);
    st().selectPushes([1]);
    const b = selectedBox(st(), ACS_1996)!;
    expect((b.x0 + b.x1) / 2).toBeCloseTo(0, 6);
    expect((b.y0 + b.y1) / 2).toBeCloseTo(0, 6);
    expect((b.y1 - b.y0) / 2 / L).toBeCloseTo(REACH, 1);
  });
});

describe("an orbital free on the page, as any placed thing", () => {
  const page = () => {
    const e = editor();
    const p = e.st().putOrbital("p", { at: { x: 3, y: 4 }, way: 30, size: 1.35 })!;
    e.st().selectPushes([p]);
    return { ...e, p };
  };

  it("goes by the arrow keys, one press one step", () => {
    const { doc, store, st, p } = page();
    const undo = doc.history().undoDepth;
    const keys = arrowMoves(store, (x, y) => ({ x: x / 2, y: -y / 2 }));
    keys.press("ArrowRight", { x: 10, y: 0 });
    keys.up("ArrowRight");
    expect(free(st, p).at).toEqual(near({ x: 8, y: 4 }));
    expect(one(st, p).shape).toMatchObject({ way: 30, size: 1.35 });
    expect(doc.history().undoDepth).toBe(undo + 1);
    doc.undo();
    expect(free(st, p).at).toEqual(near({ x: 3, y: 4 }));
  });

  it("takes the arrow keys selected, as one on an atom does not", () => {
    const { st, p } = page();
    expect(arrowsSelected(st())).toBe(true);
    const [held] = st().addOrbitals("p", [{ atom: st().addAtom(0, 0, "C") }]);
    st().selectPushes([held]);
    expect(arrowsSelected(st())).toBe(false);
    st().selectPushes([held, p]);
    expect(arrowsSelected(st())).toBe(true);
  });

  it("goes round with what is selected with it, by its middle, and points as far round", () => {
    const { doc, st, p } = page();
    doc.edit("turn", (d) => placeMarks(d, { orbitals: [orbitalTurned(free(st, p), { x: 0, y: 0 }, Math.PI / 2)] }));
    expect(free(st, p).at).toEqual(near({ x: -4, y: 3 }));
    expect(one(st, p).shape!.way).toBeCloseTo(120, 9);
  });

  it("turned over with a structure: its middle and its way as their image, a pi's phases each on its lobe", () => {
    const { st, p } = page();
    const { a, b, bond } = ethene(st);
    const q = st().putOrbital("pi", { at: { x: 3, y: -4 } })!;
    const over = (axis: "vertical" | "horizontal") => {
      st().setSel({ atoms: new Set([a, b]), bonds: new Set([bond]) });
      st().selectPushes([p, q]);
      st().turnSelectionOver(axis);
    };
    /** Which way the pi's filled lobe lies from its middle: 1 up the page, -1 down it. */
    const filled = () => {
      const s = one(st, q).shape!;
      return Math.sin((((s.way ?? 0) + (s.swapped ? -90 : 90)) * Math.PI) / 180);
    };
    const apart = () => ({ x: free(st, p).at.x - free(st, q).at.x, y: free(st, p).at.y - free(st, q).at.y });
    expect([apart(), filled()]).toEqual([{ x: 0, y: 8 }, 1]);
    over("vertical");
    expect(one(st, p).shape!.way).toBeCloseTo(150, 9);
    expect([apart(), filled()]).toEqual([near({ x: 0, y: 8 }), expect.closeTo(1, 9)]);
    over("horizontal");
    expect(one(st, p).shape!.way).toBeCloseTo(210, 9);
    expect([apart(), filled()]).toEqual([near({ x: 0, y: -8 }), expect.closeTo(-1, 9)]);
  });

  it("is deleted, and comes back; Select all takes it", () => {
    const { doc, st, p } = page();
    const taken = partTaken(st())!;
    expect(taken.part.relations).toEqual([one(st, p)]);
    st().deleteDrawn(taken.cut ?? taken.part, taken.ids3d);
    expect(st().relations).toEqual([]);
    doc.undo();
    expect(one(st, p).shape!.way).toBe(30);
    st().clearSel();
    st().selectAll();
    expect([...st().selPushes]).toEqual([p]);
  });

  it("is copied alone and pasted where the paste goes, selected, the first left as it was", () => {
    const { doc, st, p } = page();
    const { part } = partTaken(st())!;
    expect(clipItems(part).map((i) => i.flavor)).toEqual(["meno"]);
    const read = readRecord(recordText(part))!;
    const undo = doc.history().undoDepth;
    st().pasteModel(centredAt(read, { x: 20, y: -5 }));
    expect(doc.history().undoDepth).toBe(undo + 1);
    const [q] = [...st().selPushes];
    expect(q).not.toBe(p);
    expect(one(st, q)).toMatchObject({ ends: [], shape: { form: "p", way: 30, size: 1.35 } });
    expect(free(st, q).at).toEqual(near({ x: 20, y: -5 }));
    expect(free(st, p).at).toEqual({ x: 3, y: 4 });
  });

  it("is copied with a structure selected beside it, and not with one where it is not selected", () => {
    const { st, p } = page();
    const { a, b, bond } = ethene(st);
    const [on] = st().addOrbitals("p", [{ atom: a }]);
    st().clearSel();
    st().setSel({ atoms: new Set([a, b]), bonds: new Set([bond]) });
    expect(partTaken(st())!.part.relations!.map((r) => r.id)).toEqual([on]);
    st().selectPushes([p]);
    expect(partTaken(st())!.part.relations!.map((r) => r.id).sort()).toEqual([p, on].sort());
  });

  it("lines up with a shape, by its box as it is drawn", () => {
    const { st, p } = page();
    st().addShape({ kind: "rect", x0: 10, y0: 0, x1: 12, y1: 2 });
    st().selectShapes([st().shapes[0].id]);
    st().selectPushes([p]);
    expect(st().selShapes.size).toBe(1);
    st().updateOrbitals([p], { way: 90, size: 1 });
    // (its lobes, 0.86 of a bond either way, on the shape's bottom edge)
    const [, by] = lineUpOf(st(), ACS_1996)!.by("bottom").map((x) => x.by);
    expect(by.x).toBe(0);
    expect((4 + by.y) / L).toBeCloseTo(REACH, 1);
  });

  it("is counted in the menu's first line, where one on an atom is not", () => {
    const { st } = page();
    expect(selectionCount(st())).toBe("1 orbital");
    const { a } = ethene(st);
    const [on] = st().addOrbitals("p", [{ atom: a }]);
    st().clearSel();
    st().selectPushes([on]);
    expect(selectionCount(st())).toBeNull();
  });

  it("goes with the slide it lies on, and into a printed frame's picture", () => {
    const { st, p } = page();
    const away = st().putOrbital("s", { at: { x: 90, y: 90 } })!;
    st().addSlide({ x: 0, y: 0, w: 20, h: 20 });
    st().selectOnSlide(st().slides[0].id);
    expect([...st().selPushes]).toEqual([p]);
    const { part } = frameContents(st(), st().slides[0], ACS_1996);
    expect(part!.relations!.map((r) => r.id)).toEqual([p]);
    expect(away).not.toBe(p);
  });

  it("is in the file saved, beside one on an atom, both whole", () => {
    const { st } = page();
    const { a } = ethene(st);
    st().addOrbitals("sp2", [{ atom: a }]);
    st().updateOrbitals([1], { color: "#317689", swapped: true });
    const saved = readWorkspace(workspaceText(st()))!;
    expect(saved.drawn.relations).toEqual(orbitalsOf(st().relations));
    expect(saved.drawn.relations!.map((r) => r.ends.length)).toEqual([0, 1]);
  });
});

describe("an orbital put on what is there, and off it", () => {
  it("free, then on an atom: laid as Meno lays it there, held by it; off again, it stays as it was drawn", () => {
    const { doc, st } = editor();
    const { a, b, bond } = ethene(st);
    const p = st().putOrbital("p", { at: { x: 5, y: 9 }, way: 20, size: 1.35 })!;
    const was = st().relations;
    st().placeOrbital(p, { on: { atom: a } }, "g", was);
    expect(one(st, p)).toMatchObject({ ends: [{ atom: a }], shape: { form: "p", way: 90, size: 1.35 } });
    expect(one(st, p).at).toBeUndefined();
    // (turned with its atom's drawing)
    st().setSel({ atoms: new Set([a, b]), bonds: new Set([bond]) });
    st().turnSelectionOver("horizontal");
    expect(one(st, p).shape!.way).toBeCloseTo(270, 9);
    doc.undo();
    st().placeOrbital(p, { at: { x: -4, y: 1 } }, "h", st().relations);
    expect(one(st, p)).toMatchObject({ ends: [], at: { x: -4, y: 1 }, shape: { form: "p", way: 90, size: 1.35 } });
  });

  it("lies as its atom does once it is on it, and on what it is put down on off it: seen all the way", () => {
    const { st } = editor();
    const { a } = ethene(st);
    const box = st().addShape({ kind: "rect", x0: 20, y0: -5, x1: 30, y1: 5, fill: "#ffe08a" })!;
    st().orderThings({ shapes: [box] }, true);
    const p = st().putOrbital("p", { at: { x: 25, y: 0 } })!;
    expect(one(st, p).level).toBe(1);
    st().placeOrbital(p, { on: { atom: a } }, "g", st().relations);
    expect(one(st, p).level).toBeUndefined();
    // (off its atom, over the box: each step of the drag from where it began)
    const was = st().relations;
    for (const x of [24, 25, 26]) {
      st().placeOrbital(p, { at: { x, y: 0 } }, "h", was);
      expect([x, one(st, p).level]).toEqual([x, 1]);
    }
    // (one brought over its atom stays so as it is turned there)
    st().placeOrbital(p, { on: { atom: a } }, "i", st().relations);
    st().orderThings({ relations: [p] }, true);
    const over = one(st, p).level!;
    expect(over).toBeGreaterThan(0);
    st().placeOrbital(p, { on: { atom: a }, way: 30 }, "j", st().relations);
    expect(one(st, p)).toMatchObject({ level: over, shape: { way: 30 } });
  });

  it("carried over an atom and on, all one step, is as it was; the atom's own orbitals too", () => {
    const { doc, st } = editor();
    const c = st().addAtom(0, 0, "C");
    const o = st().addAtomBonded(c, L, 0);
    st().writeLabel([o], "O");
    st().addAtomBonded(o, 1.5 * L, -0.866 * L);
    const [own] = st().addOrbitals("sp3", [{ atom: o }]);
    const laid = one(st, own).shape!.way!;
    const q = st().putOrbital("sp3", { at: { x: 5, y: 9 } })!;
    const was = st().relations;
    const undo = doc.history().undoDepth;
    st().placeOrbital(q, { on: { atom: o } }, "g", was);
    // (an ether's oxygen: the one pair it has moves over for the second)
    expect(Math.abs(one(st, own).shape!.way! - laid)).toBeGreaterThan(20);
    st().placeOrbital(q, { at: { x: 6, y: 9 } }, "g", was);
    expect(one(st, own).shape!.way).toBeCloseTo(laid, 9);
    expect(one(st, q)).toMatchObject({ ends: [], at: { x: 6, y: 9 }, shape: { way: 90 } });
    expect(doc.history().undoDepth).toBe(undo + 1);
    doc.undo();
    expect(free(st, q).at).toEqual({ x: 5, y: 9 });
  });

  it("carried over an atom and on, leaves one turned there by hand as it was, though that is a way Meno lays two", () => {
    const { st } = editor();
    const c = st().addAtom(0, 0, "C");
    const o = st().addAtomBonded(c, L, 0);
    st().writeLabel([o], "O");
    st().addAtomBonded(o, 1.5 * L, -0.866 * L);
    const [own] = st().addOrbitals("sp3", [{ atom: o }]);
    const q = st().putOrbital("sp3", { at: { x: 5, y: 9 } })!;
    const alone = st().relations;
    st().placeOrbital(q, { on: { atom: o } }, "g", alone);
    const ofTwo = one(st, own).shape!.way!;
    st().placeOrbital(q, { at: { x: 5, y: 9 } }, "g", alone);
    st().updateOrbitals([own], { way: ofTwo });
    const byHand = st().relations;
    st().placeOrbital(q, { on: { atom: o } }, "h", byHand);
    st().placeOrbital(q, { at: { x: 6, y: 9 } }, "h", byHand);
    expect(one(st, own).shape!.way).toBeCloseTo(ofTwo, 9);
  });

  it.each([
    ["rightward", 1],
    ["leftward", -1],
  ])("a pi put on a bond drawn %s stays filled on the side it was filled", (_, way) => {
    const { st } = editor();
    st().addAtomBonded(st().addAtom(0, 0, "C"), way * L, 0);
    const bond = st().model.bonds[0].id;
    const up = st().putOrbital("pi", { at: { x: 5, y: 9 } })!;
    const down = st().putOrbital("pi", { at: { x: 5, y: 9 }, swapped: true })!;
    const filledUp = (id: number) => {
      const { layout } = drawingLayout({ ...drawnOf(st()), relations: [one(st, id)] }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
      const s = layout.shapes!.find((x) => x.fill)!;
      const ys = s.curve!.points.map((p) => p.y);
      return (Math.min(...ys) + Math.max(...ys)) / 2 > (isFree(one(st, id)) ? free(st, id).at.y : 0);
    };
    expect([filledUp(up), filledUp(down)]).toEqual([true, false]);
    for (const id of [up, down]) st().placeOrbital(id, { on: { bond } }, `g${id}`, st().relations);
    expect([filledUp(up), filledUp(down)]).toEqual([true, false]);
  });

  it("goes nowhere it cannot be: a p on a bond, a sigma on an atom", () => {
    const { doc, st } = editor();
    const { a, bond } = ethene(st);
    const undo = doc.history().undoDepth;
    expect(st().putOrbital("p", { on: { bond } })).toBeNull();
    expect(st().putOrbital("sigma", { on: { atom: a } })).toBeNull();
    expect(doc.history().undoDepth).toBe(undo);
    expect(st().relations).toEqual([]);
  });

  it("goes with its atom where that is deleted, and one free beside it stays", () => {
    const { st } = editor();
    const { a, b, bond } = ethene(st);
    st().addOrbitals("p", [{ atom: a }]);
    const f = st().putOrbital("p", { at: { x: 0, y: 5 } })!;
    st().setSel({ atoms: new Set([a, b]), bonds: new Set([bond]) });
    st().deleteSelection();
    expect(orbitalsOf(st().relations).map((r) => r.id)).toEqual([f]);
  });
});
