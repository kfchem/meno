import { afterEach, describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore, type EditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { arrowsSelected } from "../utils/arrowMove";
import { selectionMover } from "../utils/dragSelection";
import { hideMark, markKey, showMark, type MarkShown } from "../utils/markPlaces";
import { partTaken } from "../utils/partTaken";
import { selectedOf, selectionMoves } from "./slices/selectionSlice";
import type { EditorState } from "./types";

// Electron-pushing arrows, marks and wires are selected (docs/EDITOR-2D.md, *Selecting*; docs/WORKFLOWS.md, *Wires*): a click
// selects one alone, Ctrl (Cmd) adds or takes out, Select All takes them, Delete takes the arrows and the wires away and puts the marks
// back, one step; a selection is never a step.

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  // (methylamine's cation: C-N+, and a third atom to push to)
  const c = st().addAtom(0, 0, "C");
  const n = st().addAtomBonded(c, 1.5, 0, "N", 1);
  const o = st().addAtom(3, 3, "O");
  st().stepCharge(n, 1);
  const push = st().addPush({ atom: o }, { atom: c }, false);
  // (a workflow of two steps, a wire between them: the first's result set into the second)
  const set = st().addSet({ x0: -60, y0: -60, x1: -40, y1: -40 });
  const first = st().addStep("conformers", "sketchkit", -100, 0);
  st().connect({ set }, first);
  st().clearSel();
  return { doc, store, st, c, n, o, push, set, first };
}

/** What is selected of each kind, by its ids. */
const selected = (s: EditorState) => ({
  atoms: [...s.sel.atoms],
  bonds: [...s.sel.bonds],
  pushes: [...s.selPushes],
  marks: [...s.selMarks],
  wires: [...(s.selFlow.wires ?? [])],
  sets: [...s.selFlow.sets],
  steps: [...s.selFlow.steps],
  any: selectedOf(s).any,
});
const NONE = { atoms: [], bonds: [], pushes: [], marks: [], wires: [], sets: [], steps: [], any: false };

// (marks shown to the page as MarkHold2D shows them: let go of after each test)
const shownNow: [EditorStore, MarkShown][] = [];
afterEach(() => {
  for (const [store, m] of shownNow.splice(0)) hideMark(store, m);
});
function shown(store: EditorStore, m: MarkShown) {
  showMark(store, m);
  shownNow.push([store, m]);
}

describe("a click", () => {
  it("selects an arrow, a mark or a wire alone, whatever was selected let go - and a selection is no step", () => {
    const { doc, st, c, n, push } = page();
    const wire = st().wires[0].id;
    const depth = doc.history().undoDepth;
    st().selectStructure(c);
    st().selectAlone("push", push);
    expect(selected(st())).toEqual({ ...NONE, pushes: [push], any: true });
    st().selectMarkAlone(markKey({ atom: n, kind: "charge" }));
    expect(selected(st())).toEqual({ ...NONE, marks: [`charge:${n}`], any: true });
    st().selectAlone("wire", wire);
    expect(selected(st())).toEqual({ ...NONE, wires: [wire], any: true });
    // (one that is not there: nothing)
    st().selectAlone("push", 9999);
    expect(selected(st())).toEqual({ ...NONE, wires: [wire], any: true });
    st().clearSel();
    expect(selected(st())).toEqual(NONE);
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("with Ctrl (Cmd) adds one to the selection, or takes it out", () => {
    const { st, c, n, push } = page();
    const wire = st().wires[0].id;
    st().selectStructure(c);
    st().togglePushSel(push);
    st().toggleMarkSel(`charge:${n}`);
    st().toggleFlowSel({ wire });
    expect(selected(st())).toMatchObject({ pushes: [push], marks: [`charge:${n}`], wires: [wire] });
    expect(selected(st()).atoms.length).toBe(2);
    st().togglePushSel(push);
    st().toggleMarkSel(`charge:${n}`);
    st().toggleFlowSel({ wire });
    expect(selected(st())).toMatchObject({ pushes: [], marks: [], wires: [] });
    expect(selected(st()).atoms.length).toBe(2);
  });
});

describe("Select All", () => {
  it("takes the arrows on the atoms, the wires and the marks shown", () => {
    const { st, n, push } = page();
    st().selectAll([`charge:${n}`]);
    const s = selected(st());
    expect(s.pushes).toEqual([push]);
    expect(s.wires).toEqual(st().wires.map((w) => w.id));
    expect(s.marks).toEqual([`charge:${n}`]);
    expect(s.atoms.length).toBe(3);
  });
});

describe("Delete", () => {
  it("of an arrow, a wire and a mark moved by hand: the arrow and the wire gone, the mark back where the drawing puts it - one step", () => {
    const { doc, st, n, push, first } = page();
    const wire = st().wires[0].id;
    st().putMark({ atom: n, kind: "charge" }, { x: 2, y: 2 });
    st().clearSel();
    st().togglePushSel(push);
    st().toggleFlowSel({ wire });
    st().toggleMarkSel(`charge:${n}`);
    const depth = doc.history().undoDepth;
    st().deleteSelection();
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(st().relations.length).toBe(0);
    expect(st().wires.length).toBe(0);
    expect(st().model.atoms.find((a) => a.id === n)!.chargeAt).toBeUndefined();
    // (nothing else: the atoms, the charge, the set and the step are there)
    expect(st().model.atoms.length).toBe(3);
    expect(st().model.atoms.find((a) => a.id === n)!.charge).toBe(1);
    expect(st().steps.map((s) => s.id)).toContain(first);
    expect(selected(st())).toEqual(NONE);
    doc.undo();
    expect(st().relations.map((r) => r.id)).toEqual([push]);
    expect(st().wires.map((w) => w.id)).toEqual([wire]);
    expect(st().model.atoms.find((a) => a.id === n)!.chargeAt).toEqual({ x: 2, y: 2 });
  });

  it("of a mark where the drawing puts it: nothing changes, no step", () => {
    const { doc, st, n } = page();
    st().selectMarkAlone(`charge:${n}`);
    const depth = doc.history().undoDepth;
    st().deleteSelection();
    expect(doc.history().undoDepth).toBe(depth);
    expect(st().model.atoms.find((a) => a.id === n)!.charge).toBe(1);
  });
});

describe("what is selected, as the page changes", () => {
  it("lets go of an arrow, a wire or a mark that is gone", () => {
    const { st, n, push } = page();
    const wire = st().wires[0].id;
    st().selectAll([`charge:${n}`]);
    st().removePush(push);
    st().removeWire(wire);
    st().deleteDrawn({ atoms: st().model.atoms.filter((a) => a.id === n), bonds: [] });
    const s = selected(st());
    expect([s.pushes, s.wires, s.marks]).toEqual([[], [], []]);
  });
});

describe("the arrow keys", () => {
  it("move nothing of an arrow on the atoms or a wire selected alone - a mark, they move", () => {
    const { st, n, push } = page();
    st().selectAlone("push", push);
    expect([selectionMoves(st()), arrowsSelected(st())]).toEqual([false, false]);
    st().selectAlone("wire", st().wires[0].id);
    expect([selectionMoves(st()), arrowsSelected(st())]).toEqual([false, false]);
    st().selectMarkAlone(`charge:${n}`);
    expect([selectionMoves(st()), arrowsSelected(st())]).toEqual([true, true]);
  });
});

describe("a mark selected", () => {
  it("is moved with the selection, as far: put by hand where it then stands - one with its atom, left to it", () => {
    const { doc, store, st, c, n } = page();
    // (the charge shown at (1.7, 0.3), half a unit to the em, measured from its atom at (1.5, 0))
    shown(store, { of: { atom: n, kind: "charge" }, at: { x: 1.7, y: 0.3 }, halfW: 0.1, halfH: 0.1, from: { x: 1.5, y: 0 }, em: 0.5, own: () => null });
    st().selectMarkAlone(`charge:${n}`);
    const depth = doc.history().undoDepth;
    const mover = selectionMover(store, "keys");
    mover.to(1, -0.5);
    mover.to(2, -1);
    const at = st().model.atoms.find((a) => a.id === n)!.chargeAt!;
    expect([at.x, at.y].map((v) => +v.toFixed(9))).toEqual([4.4, -1.4]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(st().model.atoms.find((a) => a.id === n)).toMatchObject({ x: 1.5, y: 0 });
    // (its atom selected with it: the atom moves, and the mark with it as it stands)
    doc.undo();
    st().selectStructure(c);
    st().toggleMarkSel(`charge:${n}`);
    selectionMover(store, "drag").to(1, 0);
    expect(st().model.atoms.find((a) => a.id === n)).toMatchObject({ x: 2.5, y: 0 });
    expect(st().model.atoms.find((a) => a.id === n)!.chargeAt).toBeUndefined();
  });
});

describe("Copy and Cut", () => {
  it("of an arrow on the atoms selected alone: the copy holds it with the atoms it is drawn on; Cut takes the arrow alone", () => {
    const { st, c, o, push } = page();
    st().selectAlone("push", push);
    const taken = partTaken(st())!;
    expect(taken.part.atoms.map((a) => a.id).sort((p, q) => p - q)).toEqual([c, o].sort((p, q) => p - q));
    expect(taken.part.relations?.map((r) => r.id)).toEqual([push]);
    expect(taken.cut!.atoms).toEqual([]);
    expect(taken.cut!.relations?.map((r) => r.id)).toEqual([push]);
    // (what Cut takes away)
    st().deleteDrawn(taken.cut ?? taken.part, taken.ids3d);
    expect(st().relations).toEqual([]);
    expect(st().model.atoms.length).toBe(3);
  });

  it("of atoms with an arrow on them not selected: the arrow among them, as ever; one only partly on them, not", () => {
    const { st, c, n, o, push } = page();
    const both = st().addPush({ atom: n }, { atom: c }, false);
    st().setSel({ atoms: new Set([c, n]), bonds: new Set(st().model.bonds.map((b) => b.id)) });
    const taken = partTaken(st())!;
    expect(taken.part.relations?.map((r) => r.id)).toEqual([both]);
    expect(taken.part.atoms.map((a) => a.id)).not.toContain(o);
    expect(push).not.toBe(both);
  });
});
