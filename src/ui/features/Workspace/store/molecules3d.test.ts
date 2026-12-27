import * as THREE from "three";
import { principalTurn } from "../utils/align3d";
import { describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { addMolecule3d, createWorkspaceDocument, schemeOf } from "../document";
import { molecules3dIn } from "../utils/selection";
import { readRecord, recordText } from "../utils/copyPaste";
import { menuWords } from "../../../../lib/doc/stepWords";
import { linkOf, signatureOf } from "../utils/drawnLink";
import type { CalcInfo } from "../../../../lib/calc/output";
import type { Turn3D } from "./types";

const water = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
    { el: "H", x: 0, y: -0.9, z: 0.3 },
    { el: "H", x: 0, y: -0.9, z: -0.3 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
};

/** A canvas's store over a document holding two molecules in 3D, side by side. */
function editor() {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(addMolecule3d(d, { ...water, at: { x: 0, y: 0 } }), { ...water, at: { x: 6, y: 0 } }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, state: () => store.getState() };
}

describe("molecules in 3D turned together, as one body", () => {
  const half: [number, number, number, number] = [0, 1, 0, 0]; // (a half turn about the upright)

  // (the maintainer, 2026-10-12: Escape during a turn puts everything back as it was)
  it("go back where they stood, turned as they were, when the turn is let go of by Escape", () => {
    const { doc, state } = editor();
    state().setTurn3d(1, [0, 0, 0, 1]);
    state().turnMolecules3d(
      [
        { id: 1, at: { x: 6, y: 0, z: 2 }, turn: half },
        { id: 2, at: { x: 0, y: 0, z: 2 }, turn: half },
      ],
      "turn-1",
    );
    state().dropTurnMolecules3d("turn-1", { 1: [0, 0, 0, 1], 2: undefined });
    expect(state().molecules3d.map((m) => m.at)).toEqual([
      { x: 0, y: 0 },
      { x: 6, y: 0 },
    ]);
    expect(state().turns3d).toEqual({ 1: [0, 0, 0, 1] });
    expect(doc.history()).toMatchObject({ undoLabel: "add", redoDepth: 0 });
  });

  it("move as the turn takes them, as one undo step, and the undo puts their turns back too", () => {
    const { doc, state } = editor();
    state().setTurn3d(1, [0, 0, 0, 1]);
    state().turnMolecules3d(
      [
        { id: 1, at: { x: 6, y: 0, z: 2 }, turn: half },
        { id: 2, at: { x: 0, y: 0, z: 2 }, turn: half },
      ],
      "turn-1",
    );
    state().turnMolecules3d(
      [
        { id: 1, at: { x: 6, y: 0, z: 2.5 }, turn: half },
        { id: 2, at: { x: 0, y: 0, z: 2.5 }, turn: half },
      ],
      "turn-1",
    );
    expect(state().molecules3d.map((m) => m.at)).toEqual([
      { x: 6, y: 0, z: 2.5 },
      { x: 0, y: 0, z: 2.5 },
    ]);
    expect(state().turns3d).toEqual({ 1: half, 2: half });
    expect(doc.history().undoLabel).toBe("turn molecules");
    doc.undo();
    expect(state().molecules3d.map((m) => m.at)).toEqual([
      { x: 0, y: 0 },
      { x: 6, y: 0 },
    ]);
    expect(state().turns3d).toEqual({ 1: [0, 0, 0, 1] });
    doc.redo();
    expect(state().turns3d).toEqual({ 1: half, 2: half });
  });

  it("stay one undo step, turns and all, however long the hand pauses in the turn", () => {
    vi.useFakeTimers();
    try {
      const { doc, state } = editor();
      const depth = doc.history().undoDepth;
      state().turnMolecules3d([{ id: 1, at: { x: 1, y: 0, z: 2 }, turn: [0, 0, 1, 0] }], "turn-1");
      vi.advanceTimersByTime(2000);
      state().turnMolecules3d([{ id: 1, at: { x: 2, y: 0, z: 2 }, turn: half }], "turn-1");
      expect(doc.history().undoDepth).toBe(depth + 1);
      doc.undo();
      expect(state().molecules3d[0].at).toEqual({ x: 0, y: 0 });
      expect(state().turns3d[1]).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("turned where they stand by the handle: one undo step, which puts the turns back", () => {
    const { doc, state } = editor();
    state().setTurn3d(1, [0, 0, 0, 1]);
    const at = state().molecules3d.map((m) => m.at);
    const before = { 1: state().turns3d[1], 2: state().turns3d[2] };
    state().setTurn3d(1, half);
    state().setTurn3d(2, half);
    state().keepTurns3d(before, { 1: half, 2: half });
    expect(doc.history().undoLabel).toBe("turn molecules");
    doc.undo();
    expect(state().turns3d).toEqual({ 1: [0, 0, 0, 1] });
    expect(state().molecules3d.map((m) => m.at)).toEqual(at);
    doc.redo();
    expect(state().turns3d).toEqual({ 1: half, 2: half });
    // (one turned alone, likewise)
    state().setTurn3d(2, [0, 0, 1, 0]);
    state().keepTurns3d({ 2: half }, { 2: [0, 0, 1, 0] });
    expect(doc.history().undoLabel).toBe("turn molecule");
    doc.undo();
    expect(state().turns3d[2]).toEqual(half);
  });

  it("leave the turns alone on an undo of something else", () => {
    const { doc, state } = editor();
    state().turnMolecules3d([{ id: 1, at: { x: 1, y: 0, z: 2 }, turn: half }], "turn-1");
    state().moveMolecules3d([{ id: 2, at: { x: 9, y: 0 } }]);
    state().setTurn3d(1, [0, 0, 1, 0]);
    doc.undo();
    expect(state().turns3d[1]).toEqual([0, 0, 1, 0]);
    // and a move keeps how high one stands
    expect(state().molecules3d[0].at).toEqual({ x: 1, y: 0, z: 2 });
  });
});

describe("molecules in 3D, chosen and selected", () => {
  it("choose atoms one by one, in order, a fifth or another molecule's starting afresh", () => {
    const { state } = editor();
    for (const a of [0, 1, 2]) state().chooseAtom3d(1, a);
    expect(state().chosen3d).toEqual({ id: 1, atoms: [0, 1, 2], bonds: [] });
    // chosen again: let go
    state().chooseAtom3d(1, 1);
    expect(state().chosen3d).toEqual({ id: 1, atoms: [0, 2], bonds: [] });
    state().chooseAtom3d(1, 3);
    state().chooseAtom3d(1, 4);
    state().chooseAtom3d(1, 1);
    expect(state().chosen3d).toEqual({ id: 1, atoms: [1], bonds: [] });
    state().chooseAtom3d(2, 0);
    expect(state().chosen3d).toEqual({ id: 2, atoms: [0], bonds: [] });
  });

  it("choose many at once, in the place of what was; an atom clicked then starts afresh, though it is one of them", () => {
    const { state } = editor();
    state().chooseAtom3d(2, 0);
    // (each once, and none the molecule has not)
    state().chooseAtoms3d(1, [4, 2, 2, 0, 1, 3, 99, -1]);
    expect(state().chosen3d).toEqual({ id: 1, atoms: [4, 2, 0, 1, 3], bonds: [] });
    state().chooseAtom3d(1, 2);
    expect(state().chosen3d).toEqual({ id: 1, atoms: [2], bonds: [] });
    // (none at all, or no molecule: the selection as it is)
    state().chooseAtoms3d(1, [99]);
    state().chooseAtoms3d(77, [0]);
    expect(state().chosen3d).toEqual({ id: 1, atoms: [2], bonds: [] });
    // (one selection: the molecules selected let go)
    state().selectMolecules3d([2]);
    state().chooseAtoms3d(1, [0, 1]);
    expect(state().sel3d.size).toBe(0);
  });

  it("choose bonds too, with atoms, and let them go likewise", () => {
    const { state } = editor();
    state().chooseBond3d(1, 0);
    state().chooseAtom3d(1, 2);
    expect(state().chosen3d).toEqual({ id: 1, atoms: [2], bonds: [0] });
    state().chooseBond3d(1, 0);
    state().chooseAtom3d(1, 2);
    expect(state().chosen3d).toBeNull();
  });

  it("measure what is chosen, as one step, and let it go", () => {
    const { doc, state } = editor();
    state().chooseAtom3d(1, 1);
    state().chooseAtom3d(1, 0);
    state().chooseAtom3d(1, 2);
    state().measureChosen3d();
    expect(state().molecules3d[0].measures).toEqual([{ id: 1, atoms: [1, 0, 2] }]);
    expect(state().chosen3d).toBeNull();
    expect(doc.history().undoLabel).toBe("measure angle");
  });

  it("are moved, turned together and set to a value each in one step, however long the hand rests in the drag", () => {
    const { doc, state } = editor();
    state().chooseAtom3d(1, 1);
    state().chooseAtom3d(1, 0);
    state().chooseAtom3d(1, 2);
    state().measureChosen3d();
    const drags: Record<string, (k: number, gesture: string) => void> = {
      move: (k, g) => state().moveMolecules3d([{ id: 1, at: { x: k, y: 0 } }], g),
      turn: (k, g) => state().turnMolecules3d([{ id: 2, at: { x: 6, y: k, z: 0 }, turn: [0, 1, 0, 0] }], g),
      value: (k, g) => void state().setMeasure3d(1, 1, 100 + 5 * k, g),
    };
    vi.useFakeTimers({ toFake: ["Date", "performance"] });
    try {
      for (const [name, drag] of Object.entries(drags)) {
        const depth = doc.history().undoDepth;
        for (const k of [1, 2, 3]) {
          drag(k, name);
          vi.advanceTimersByTime(60_000);
        }
        expect([name, doc.history().undoDepth - depth]).toEqual([name, 1]);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it("measure a bond chosen as its length, and two bonds as the angle between them", () => {
    const { state } = editor();
    state().chooseBond3d(1, 1);
    state().measureChosen3d();
    expect(state().molecules3d[0].measures).toEqual([{ id: 1, atoms: [0, 2] }]);
    state().chooseBond3d(1, 0);
    state().chooseBond3d(1, 1);
    state().measureChosen3d();
    expect(state().molecules3d[0].measures?.[1].atoms).toEqual([2, 0, 1]);
  });

  it("are selected whole, alone or with others, and all with everything", () => {
    const { state } = editor();
    state().selectMolecules3d([1]);
    expect([...state().sel3d]).toEqual([1]);
    state().toggleMolecule3dSel(2);
    expect([...state().sel3d]).toEqual([1, 2]);
    state().toggleMolecule3dSel(1);
    expect([...state().sel3d]).toEqual([2]);
    state().clearSel();
    expect(state().sel3d.size).toBe(0);
    state().chooseAtom3d(1, 0);
    state().selectAll();
    expect([...state().sel3d]).toEqual([1, 2]);
    state().clearSel();
    expect(state().chosen3d).toBeNull();
  });

  it("are deleted with the selection, in the same step, and come back with an undo", () => {
    const { doc, state } = editor();
    state().selectMolecules3d([2]);
    state().deleteSelection();
    expect(state().molecules3d.map((m) => m.id)).toEqual([1]);
    expect(state().sel3d.size).toBe(0);
    doc.undo();
    expect(state().molecules3d.map((m) => m.id)).toEqual([1, 2]);
  });

  it("come back from an undo of their deletion turned as they were, showing the frame they showed", () => {
    const { doc, state } = editor();
    const half: [number, number, number, number] = [0, 1, 0, 0];
    state().setTurn3d(2, half);
    state().setFrame3d(2, 0);
    state().selectMolecules3d([2]);
    state().deleteSelection();
    expect(state().turns3d).toEqual({});
    doc.undo();
    expect(state().turns3d).toEqual({ 2: half });
    expect(state().frames3d).toEqual({ 2: 0 });
    doc.redo();
    expect(state().turns3d).toEqual({});
    doc.undo();
    expect(state().turns3d).toEqual({ 2: half });
    // (one new where one was undone, numbered as it was, is seen as its file has it)
    doc.edit("add", (d) => addMolecule3d(d, { ...water, at: { x: 12, y: 0 } }));
    state().setTurn3d(3, half);
    doc.undo();
    doc.edit("add", (d) => addMolecule3d(d, { ...water, at: { x: 12, y: 0 } }));
    expect(state().molecules3d.map((m) => m.id)).toEqual([1, 2, 3]);
    expect(state().turns3d).toEqual({ 2: half });
  });

  it("are forgotten by the view when the document no longer has them", () => {
    const { doc, state } = editor();
    state().selectMolecules3d([1, 2]);
    state().setTurn3d(2, [0, 0, 0, 1]);
    state().setFrame3d(2, 0);
    state().setHovered3d({ id: 2 });
    doc.edit("delete", (d) => ({ ...d, molecules3d: d.molecules3d!.filter((m) => m.id !== 2) }));
    expect([...state().sel3d]).toEqual([1]);
    expect(state().turns3d).toEqual({});
    expect(state().frames3d).toEqual({});
    expect(state().hovered3d).toBeNull();
    // (and the atoms selected in one taken away)
    state().chooseAtom3d(1, 1);
    doc.edit("delete", (d) => ({ ...d, molecules3d: d.molecules3d!.filter((m) => m.id !== 1) }));
    expect(state().chosen3d).toBeNull();
  });

  it("are taken by a box or a lasso round their centres", () => {
    const ms = [
      { id: 1, at: { x: 0, y: 0 } },
      { id: 2, at: { x: 6, y: 0 } },
    ];
    expect(molecules3dIn(ms, "box", [{ x: -1, y: -1 }, { x: 1, y: 1 }])).toEqual([1]);
    expect(molecules3dIn(ms, "box", [{ x: 7, y: 1 }, { x: -1, y: -1 }])).toEqual([1, 2]);
    const lasso = [
      { x: 5, y: -1 },
      { x: 7, y: -1 },
      { x: 7, y: 1 },
      { x: 5, y: 1 },
    ];
    expect(molecules3dIn(ms, "lasso", lasso)).toEqual([2]);
  });
});

describe("molecules in 3D and their drawings", () => {
  it("rise as one undo step, turned and rising from over the drawing, several one after another", () => {
    const { doc, state } = editor();
    const ids = state().riseMolecules3d([
      { m: { ...water, at: { x: 10, y: 0 } }, turn: [0, 0, 0, 1], from: { x: 1, y: 1 } },
      { m: { ...water, at: { x: 14, y: 0 } }, turn: [0, 1, 0, 0], from: { x: 1, y: 1 } },
    ]);
    expect(ids).toEqual([3, 4]);
    expect(doc.history().undoLabel).toBe("make 2 3D structures");
    expect(menuWords(doc.history().undoLabel)).toBe("2 structures in 3D");
    expect(state().turns3d[4]).toEqual([0, 1, 0, 0]);
    expect(state().rising3d[4].start).toBeGreaterThan(state().rising3d[3].start);
    state().risen3d(3);
    expect(state().rising3d[3]).toBeUndefined();
    doc.undo();
    expect(state().molecules3d.map((m) => m.id)).toEqual([1, 2]);
  });

  it("are made again in place of the one before, as one step, which an undo puts back as it was turned", () => {
    const { doc, state } = editor();
    const turned: [number, number, number, number] = [0, 0, 1, 0];
    state().setTurn3d(1, turned);
    state().riseMolecules3d([{ m: { ...water, at: { x: 0, y: 0 } }, turn: [0, 1, 0, 0], from: { x: 0, y: 0 } }], [1]);
    expect(state().molecules3d.map((m) => m.id)).toEqual([2, 3]);
    expect(state().turns3d[1]).toBeUndefined();
    expect(doc.history().undoLabel).toBe("make 3D structure again");
    doc.undo();
    expect(state().molecules3d.map((m) => m.id)).toEqual([1, 2]);
    expect(state().turns3d[1]).toEqual(turned);
    expect(state().turns3d[3]).toBeUndefined();
    // (and a redo, the new one as it was made)
    doc.redo();
    expect(state().turns3d[3]).toEqual([0, 1, 0, 0]);
    expect(state().turns3d[1]).toBeUndefined();
  });

  it("are drawn as a formula, added to the drawing and tied to it, as one step", () => {
    const { doc, state } = editor();
    const formula = {
      atoms: [{ id: 7, x: -5, y: 0, r: 0.9, el: "O" }],
      bonds: [],
    };
    state().drawFormula3d(1, formula, [7, null, null, null, null]);
    const atom = state().model.atoms[0];
    expect(atom.el).toBe("O");
    const m = state().molecules3d[0];
    expect(m.drawnFrom).toEqual([atom.id, null, null, null, null]);
    expect(linkOf(m, state().model)).toBe("live");
    expect(doc.history().undoLabel).toBe("draw as formula");
    doc.undo();
    expect(state().model.atoms).toEqual([]);
    expect(state().molecules3d[0].drawnFrom).toBeUndefined();
  });

  it("are left tied as they were by a formula none of whose atoms is known to be theirs, put down all the same", () => {
    const { doc, state } = editor();
    const formula = { atoms: [{ id: 7, x: -5, y: 0, r: 0.9, el: "O" }], bonds: [] };
    state().drawFormula3d(1, formula, [null, null, null, null, null]);
    expect(state().model.atoms.map((a) => a.el)).toEqual(["O"]);
    expect(linkOf(state().molecules3d[0], state().model)).toBeNull();
    // (and one tied to a drawing still stands to that one as it did)
    state().drawFormula3d(1, formula, [7, null, null, null, null]);
    const tied = state().molecules3d[0];
    state().drawFormula3d(1, formula, [null, null, null, null, null]);
    expect(state().model.atoms).toHaveLength(3);
    expect(state().molecules3d[0].drawnFrom).toEqual(tied.drawnFrom);
    expect(linkOf(state().molecules3d[0], state().model)).toBe("live");
    doc.undo();
    expect(state().model.atoms).toHaveLength(2);
  });

  it("pasted with their drawing, are tied to the pasted drawing; pasted alone, to none", () => {
    const { state } = editor();
    const drawing = { atoms: [{ id: 50, x: 0, y: 0, r: 0.9, el: "O" }], bonds: [] };
    const made = { ...water, at: { x: 3, y: 0 }, drawnFrom: [50, null, null, null, null], drawnAs: signatureOf(drawing, [50]) };
    state().pasteModel({ ...drawing, molecules3d: [made] });
    const pasted = state().molecules3d[2];
    const atom = state().model.atoms[0];
    expect(atom.id).not.toBe(50);
    expect(pasted.drawnFrom).toEqual([atom.id, null, null, null, null]);
    expect(linkOf(pasted, state().model)).toBe("live");
    state().pasteModel({ atoms: [], bonds: [], molecules3d: [made] });
    expect(state().molecules3d[3].drawnFrom).toBeUndefined();
  });

  it("copied with their drawing and pasted from the clipboard's record, are tied to the pasted drawing", () => {
    const { state } = editor();
    const drawing = { atoms: [{ id: 50, x: 0, y: 0, r: 0.9, el: "O" }], bonds: [] };
    const made = { ...water, at: { x: 3, y: 0 }, drawnFrom: [50, null, null, null, null], drawnAs: signatureOf(drawing, [50]) };
    state().pasteModel(readRecord(recordText({ ...drawing, molecules3d: [made] }))!);
    const pasted = state().molecules3d[2];
    expect(pasted.drawnFrom).toEqual([state().model.atoms[0].id, null, null, null, null]);
    expect(linkOf(pasted, state().model)).toBe("live");
  });

  it("show their frames overlaid, or not, as the view has it", () => {
    const { state } = editor();
    state().setOverlay3d(2, true);
    expect(state().overlay3d).toEqual({ 2: true });
    state().setOverlay3d(2, false);
    expect(state().overlay3d).toEqual({});
  });

  it("show those as pale as their shares, or as is usual, as the view has it: apart from their being shown", () => {
    const { state } = editor();
    state().setOverlayByShare3d(2, true);
    expect(state().overlayByShare3d).toEqual({ 2: true });
    expect(state().overlay3d).toEqual({});
    // (shown and hidden again: still so)
    state().setOverlay3d(2, true);
    state().setOverlay3d(2, false);
    expect(state().overlayByShare3d).toEqual({ 2: true });
    state().setOverlayByShare3d(2, false);
    expect(state().overlayByShare3d).toEqual({});
  });
});

describe("a document's object opened again (on Windows, a double-click on it in Word or PowerPoint)", () => {
  it("shows its molecules in 3D as they were copied: turned, and showing the frame they showed - not as a file is first seen", () => {
    // (copied turned a quarter round x, showing its second frame: its record, as the document keeps it)
    const turn: Turn3D = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
    const shown = { ...water, frames: [water.atoms.flatMap((a) => [a.x, a.y, a.z]), water.atoms.flatMap((a) => [a.x, a.y, a.z + 0.1])], at: { x: 0, y: 0 } };
    const record = readRecord(recordText({ atoms: [], bonds: [], molecules3d: [{ ...shown, turn, frame: 2 }] }))!;
    expect(record.molecules3d![0].turn).toEqual(turn);
    const { state } = editor();
    state().openModel(record, schemeOf(record));
    expect(state().turns3d[1]).toEqual(turn);
    expect(state().frames3d[1]).toBe(2);
    // (one copied as it was first seen, never turned: seen as a file's is, along its principal axes)
    const plain = readRecord(recordText({ atoms: [], bonds: [], molecules3d: [{ ...water, at: { x: 0, y: 0 } }] }))!;
    state().openModel(plain, schemeOf(plain));
    expect(state().turns3d[1]).toEqual(principalTurn(water.atoms.flatMap((a) => [a.x, a.y, a.z])) ?? undefined);
    expect(state().frames3d).toEqual({});
  });
});

describe("molecules in 3D a file brings", () => {
  // an optimisation's three steps, read from a calculation: the file says to show its last
  const steps = { ...water, frames: [water.atoms.flatMap((a) => [a.x, a.y, a.z]), water.atoms.flatMap((a) => [a.x, a.y, a.z + 0.1])], frame: 2 };

  it("show the frame the file says, opened or added beside what is there - and the document keeps no frame of its own", () => {
    const { doc, state } = editor();
    state().openModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...steps, at: { x: 0, y: 0 } }] });
    expect(state().frames3d).toEqual({ 1: 2 });
    expect("frame" in doc.getState().molecules3d![0]).toBe(false);
    state().appendModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...water, at: { x: 9, y: 0 } }, { ...steps, at: { x: 18, y: 0 } }] });
    expect(state().frames3d).toEqual({ 1: 2, 3: 2 });
  });

  it("are first seen along their principal axes, their coordinates as the file has them - one tied to a drawing as the drawing lies", () => {
    // (HCN along z, end-on to the canvas, as a calculation's output may give it)
    const hcn = { ...water, atoms: [{ el: "H", x: 0, y: 0, z: -1.066 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 0, y: 0, z: 1.153 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3 }] };
    const { doc, state } = editor();
    state().openModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...hcn, at: { x: 0, y: 0 } }] });
    const turn = state().turns3d[1];
    expect(turn).toBeDefined();
    // (its coordinates untouched: the view turned, not the molecule)
    expect(doc.getState().molecules3d![0].atoms.map((a) => a.z)).toEqual([-1.066, 0, 1.153]);
    // (seen side-on: its axis turned across the canvas, out of the line of sight)
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...turn!));
    expect(Math.abs(axis.z)).toBeLessThan(1e-6);
    state().appendModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...hcn, at: { x: 9, y: 0 }, drawnFrom: [1, 2, 3] }] });
    expect(state().turns3d[2]).toBeUndefined();
  });

  it("are turned back as they were when a file opened over them is undone - turned by hand, or as first seen - and as it had them on redo", () => {
    const hcn = { ...water, atoms: [{ el: "H", x: 0, y: 0, z: -1.066 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 0, y: 0, z: 1.153 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3 }] };
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const state = () => store.getState();
    // (HCN opened, a second molecule added; the first turned by hand)
    state().appendModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...hcn, at: { x: 0, y: 0 } }] });
    state().appendModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...water, at: { x: 9, y: 0 } }] });
    const byHand: Turn3D = [0, 0, Math.sin(0.3), Math.cos(0.3)];
    state().setTurn3d(1, byHand);
    const firstOfWater = state().turns3d[2];
    expect(firstOfWater).toBeDefined();
    // (another file opened over the canvas: its own molecule, its own first view)
    state().replaceModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...water, atoms: water.atoms.map((a) => ({ ...a, z: a.x })), at: { x: 0, y: 0 } }] });
    const replacing = state().turns3d[1];
    expect(replacing).not.toEqual(byHand);
    // (undone: the two back, each turned as it was)
    doc.undo();
    expect(doc.getState().molecules3d).toHaveLength(2);
    expect(state().turns3d[1]).toEqual(byHand);
    expect(state().turns3d[2]).toEqual(firstOfWater);
    // (redone: the file's, as it first saw it - and none left of the second)
    doc.redo();
    expect(state().turns3d[1]).toEqual(replacing);
    expect(state().turns3d[2]).toBeUndefined();
  });

  it("is turned back, on Reset, to how it was first seen - along its principal axes - not to its file's own lie", () => {
    const hcn = { ...water, atoms: [{ el: "H", x: 0, y: 0, z: -1.066 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 0, y: 0, z: 1.153 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3 }] };
    const { state } = editor();
    state().appendModel({ atoms: [], bonds: [] }, { molecules3d: [{ ...hcn, at: { x: 20, y: 0 } }] });
    const first = state().turns3d[3];
    state().setTurn3d(3, [1, 0, 0, 0]);
    state().resetTurn3d(3);
    expect(state().turns3d[3]).toEqual(first);
    expect(state().turns3d[3]).toEqual(principalTurn(hcn.atoms.flatMap((a) => [a.x, a.y, a.z])));
  });
});

describe("a molecule's calculation's lists", () => {
  // water read from a calculation: its vibrations - the last with no
  // displacements given - and its orbitals, a list with no motion
  const disp = (z: number) => [0, 0, z, 0, -0.43, -0.56, 0, 0.43, -0.56, 0, 0, 0, 0, 0, 0];
  const calc: CalcInfo = {
    readers: ["manyread 1.9rc1"],
    results: [
      {
        id: "vibrations",
        on: "list",
        group: "Vibrations",
        label: "Vibrations",
        columns: [{ label: "Frequency", quantity: "wavenumber" }],
        rows: [{ cells: [1650], move: disp(0.07) }, { cells: [3700], move: disp(0.05) }, { cells: [-120] }],
      },
      { id: "orbitals", on: "list", group: "Orbitals", label: "Molecular orbitals", columns: [{ label: "Orbital" }], rows: [{ cells: ["LUMO"] }, { cells: ["HOMO"], atoms: [0] }] },
    ],
  };
  function calcEditor() {
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(addMolecule3d(d, { ...water, at: { x: 0, y: 0 }, calc }), { ...water, at: { x: 6, y: 0 } }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, state: () => store.getState() };
  }

  it("are opened one at a time with no row chosen, a row chosen, pointed at, and closed", () => {
    const { state } = calcEditor();
    state().openList3d(1, "vibrations");
    expect(state().lists3d).toEqual({ 1: { list: "vibrations", row: null, pointed: null } });
    state().chooseRow3d(1, 0);
    state().pointRow3d(1, 1);
    expect(state().lists3d[1]).toEqual({ list: "vibrations", row: 0, pointed: 1 });
    state().chooseRow3d(1, null);
    expect(state().lists3d[1].row).toBeNull();
    // (another opened in its place, nothing chosen in it)
    state().chooseRow3d(1, 1);
    state().openList3d(1, "orbitals");
    expect(state().lists3d).toEqual({ 1: { list: "orbitals", row: null, pointed: null } });
    state().closeList3d(1);
    expect(state().lists3d).toEqual({});
  });

  it("are forgotten when their molecule is gone, or has the list no more", () => {
    const { doc, state } = calcEditor();
    state().openList3d(1, "vibrations");
    state().chooseRow3d(1, 1);
    doc.edit("forget", (d) => ({ ...d, molecules3d: d.molecules3d!.map((m) => (m.id === 1 ? { ...m, calc: { readers: ["manyread"] } } : m)) }));
    expect(state().lists3d).toEqual({});
    const again = calcEditor();
    again.state().openList3d(1, "orbitals");
    again.doc.edit("delete", (d) => ({ ...d, molecules3d: d.molecules3d!.filter((m) => m.id !== 1) }));
    expect(again.state().lists3d).toEqual({});
  });
});

describe("a molecule in 3D switched to its other look", () => {
  it("goes to the secondary and back, one undo step each - alone, or with those selected with it", () => {
    const { doc, state } = editor();
    state().switchLook3d(1);
    expect(state().molecules3d.map((m) => m.look)).toEqual(["secondary", undefined]);
    expect(doc.history().undoLabel).toBe("use secondary style");
    state().switchLook3d(1);
    expect(state().molecules3d.map((m) => m.look)).toEqual([undefined, undefined]);
    // selected together, both go over to the other look of the one switched
    state().switchLook3d(2);
    state().selectMolecules3d([1, 2], false);
    state().switchLook3d(1);
    expect(state().molecules3d.map((m) => m.look)).toEqual(["secondary", "secondary"]);
    state().switchLook3d(2);
    expect(state().molecules3d.map((m) => m.look)).toEqual([undefined, undefined]);
    doc.undo();
    expect(state().molecules3d.map((m) => m.look)).toEqual(["secondary", "secondary"]);
  });
});

describe("a measurement on a molecule in 3D set to a value", () => {
  /** Propane, C0-C1-C2, with a hydrogen on C2 (3): a molecule of its own, or a conformer set's. */
  const propane = (extra: object = {}) => ({
    atoms: [
      { el: "C", x: 0, y: 0, z: 0 },
      { el: "C", x: 1.5, y: 0, z: 0 },
      { el: "C", x: 2, y: 1.4, z: 0 },
      { el: "H", x: 3, y: 1.5, z: 0.3 },
    ],
    bonds: [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 1 },
      { a1: 2, a2: 3, order: 1 },
    ],
    at: { x: 0, y: 0 },
    measures: [{ id: 1, atoms: [0, 1, 2] }],
    ...extra,
  });
  const store = (m: object) => {
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(d, m as Parameters<typeof addMolecule3d>[1]));
    const s = createEditorStore(doc);
    connectStoreToDocument(s, doc);
    return { doc, state: () => s.getState() };
  };
  const angle = (xyz: { x: number; y: number; z: number }[]) => {
    const u = [xyz[0].x - xyz[1].x, xyz[0].y - xyz[1].y, xyz[0].z - xyz[1].z];
    const v = [xyz[2].x - xyz[1].x, xyz[2].y - xyz[1].y, xyz[2].z - xyz[1].z];
    const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    return (Math.acos(dot / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI;
  };

  it("moves a molecule of its own in place, the last atom's side, one undo step for a whole drag", () => {
    const { doc, state } = store(propane());
    expect(state().setMeasure3d(1, 1, 120, "drag")).toBe(1);
    expect(state().setMeasure3d(1, 1, 112, "drag")).toBe(1);
    const m = state().molecules3d[0];
    expect(angle(m.atoms)).toBeCloseTo(112, 6);
    expect(m.atoms[0]).toEqual({ el: "C", x: 0, y: 0, z: 0 });
    expect(doc.history().undoLabel).toBe("set angle");
    doc.undo();
    expect(state().molecules3d[0].atoms[2]).toEqual({ el: "C", x: 2, y: 1.4, z: 0 });
  });

  it("takes a ring bound by its middle along with its metal, as the bond beside is turned", () => {
    const ring = [0, 1, 2, 3, 4].map((k) => ({ el: "C", x: 1.2 * Math.cos((72 * k * Math.PI) / 180), y: 1.2 * Math.sin((72 * k * Math.PI) / 180), z: 1.7 }));
    const atoms = [{ el: "Fe", x: 0, y: 0, z: 0 }, ...ring, { el: "Cl", x: 1.4, y: 0, z: -1.7 }, { el: "P", x: -1.4, y: 1, z: -1.3 }, { el: "C", x: -3.1, y: 0.6, z: -1.5 }];
    const bonds = [...[1, 2, 3, 4, 5].map((k) => ({ a1: k, a2: (k % 5) + 1, order: 1 })), { a1: 0, a2: 6, order: 1 }, { a1: 0, a2: 7, order: 1 }, { a1: 7, a2: 8, order: 1 }];
    const { state } = store({ ...propane(), atoms, bonds, centres: [{ metal: 0, atoms: [1, 2, 3, 4, 5] }], measures: [{ id: 1, atoms: [8, 7, 0, 6] }] });
    state().setMeasure3d(1, 1, 90);
    const now = state().molecules3d[0].atoms;
    const far = (p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    expect(far(now[6], atoms[6])).toBeGreaterThan(0.5);
    for (const k of [1, 2, 3, 4, 5]) {
      expect(far(now[k], now[0])).toBeCloseTo(far(atoms[k], atoms[0]), 6);
      expect(far(now[k], now[6])).toBeCloseTo(far(atoms[k], atoms[6]), 6);
    }
  });

  it("never edits a result: the edit is a copy beside it, saying what it was made from - one undo step with it", () => {
    const frames = [[0, 0, 0, 1.5, 0, 0, 2.1, 1.3, 0, 3.1, 1.4, 0.3]];
    const { doc, state } = store(propane({ conformerSet: true, frames, energies: [-1, -1.001], numbers: [4, 9] }));
    state().setFrame3d(1, 1);
    const id = state().setMeasure3d(1, 1, 125, "drag");
    expect(id).toBe(2);
    // (dragged on, the copy goes on being edited)
    expect(state().setMeasure3d(id!, 1, 118, "drag")).toBe(2);
    const [orig, copy] = state().molecules3d;
    expect(orig.frames).toEqual(frames);
    expect(copy.edited).toEqual({ from: "conformer 9" });
    expect(copy.frames).toBeUndefined();
    expect(copy.energies).toBeUndefined();
    expect(copy.conformerSet).toBeUndefined();
    expect(angle(copy.atoms)).toBeCloseTo(118, 6);
    expect(copy.at.x).toBeGreaterThan(orig.at.x);
    doc.undo();
    expect(state().molecules3d).toHaveLength(1);
  });

  it("notes each copy a distance, an angle or a torsion angle set on a result makes - taken back into it by one undo, made again by its redo", () => {
    const frames = [[0, 0, 0, 1.5, 0, 0, 2.1, 1.3, 0, 3.1, 1.4, 0.3]];
    const measures = [
      { id: 1, atoms: [0, 1] },
      { id: 2, atoms: [0, 1, 2] },
      { id: 3, atoms: [0, 1, 2, 3] },
    ];
    for (const [measure, value, label] of [
      [1, 1.7, "set distance"],
      [2, 118, "set angle"],
      [3, 60, "set torsion angle"],
    ] as const) {
      const { doc, state } = store(propane({ conformerSet: true, frames, energies: [-1, -1.001], numbers: [4, 9], measures }));
      expect(state().copied3d).toBeNull();
      const id = state().setMeasure3d(1, measure, value);
      expect(id).toBe(2);
      expect(state().copied3d).toMatchObject({ from: 1, copy: 2 });
      expect(state().copied3d?.undone).toBeUndefined();
      expect(doc.history().undoLabel).toBe(label);
      // (one undo: the copy gone, noted as undone - it goes back into the one it came from)
      doc.undo();
      expect(state().molecules3d.map((m) => m.id)).toEqual([1]);
      expect(state().copied3d?.undone).toBeGreaterThan(0);
      // (its redo: made again, noted afresh - it splits off again)
      const was = state().copied3d!.at;
      doc.redo();
      expect(state().molecules3d.map((m) => m.id)).toEqual([1, 2]);
      expect(state().copied3d?.undone).toBeUndefined();
      expect(state().copied3d!.at).toBeGreaterThanOrEqual(was);
      // (gone some other way - deleted - nothing goes back into anything)
      state().removeMolecule3d(2);
      expect(state().molecules3d.map((m) => m.id)).toEqual([1]);
      expect(state().copied3d).toBeNull();
    }
  });

  it("notes no copy where a molecule of its own is edited in place", () => {
    const { state } = store(propane());
    expect(state().setMeasure3d(1, 1, 120)).toBe(1);
    expect(state().copied3d).toBeNull();
  });

  it("measures what is chosen, in the order chosen, and opens its value to be typed", () => {
    const { state } = store(propane());
    // (measured already the other way along: put in the order chosen)
    for (const a of [2, 1, 0]) state().chooseAtom3d(1, a);
    state().setChosen3d();
    expect(state().molecules3d[0].measures).toEqual([{ id: 1, atoms: [2, 1, 0] }]);
    expect(state().measureEdit3d).toEqual({ id: 1, measure: 1 });
    expect(state().chosen3d).toBeNull();
    // and a new one, measured
    for (const a of [0, 1]) state().chooseAtom3d(1, a);
    state().setChosen3d();
    expect(state().molecules3d[0].measures?.[1]).toEqual({ id: 2, atoms: [0, 1] });
    expect(state().measureEdit3d).toEqual({ id: 1, measure: 2 });
  });
});

describe("a molecule in 3D shown overlaid, undone away", () => {
  it("is not shown overlaid in the next molecule made with its id, nor as pale as its shares, and is again when redone", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const state = () => store.getState();
    const frames = [water.atoms.flatMap((a) => [a.x, a.y, a.z + 0.1])];
    doc.edit("3D structure", (d) => addMolecule3d(d, { ...water, frames, at: { x: 0, y: 0 } }));
    const first = state().molecules3d[0].id;
    state().setOverlay3d(first, true);
    state().setOverlayByShare3d(first, true);
    doc.undo();
    expect(state().overlay3d[first]).toBeUndefined();
    expect(state().overlayByShare3d[first]).toBeUndefined();
    // redone: the same molecule, overlaid as it was
    doc.redo();
    expect(state().overlay3d[first]).toBe(true);
    expect(state().overlayByShare3d[first]).toBe(true);
    // undone, and another made in its place, with its id: not overlaid
    doc.undo();
    doc.edit("3D structure", (d) => addMolecule3d(d, { ...water, frames, at: { x: 9, y: 0 } }));
    expect(state().molecules3d[0].id).toBe(first);
    expect(state().overlay3d[first]).toBeUndefined();
    expect(state().overlayByShare3d[first]).toBeUndefined();
  });
});

describe("molecules in 3D turned together, then something amended", () => {
  it("are turned back by the undo all the same - a PDF scrolled in the column replaces the document's states", () => {
    const { doc, state } = editor();
    state().addPdfs([{ name: "paper.pdf", sha256: "a".repeat(64), pages: [[595, 842]] }], { x: 0, y: -40 });
    const half: [number, number, number, number] = [0, 1, 0, 0];
    state().turnMolecules3d(
      [
        { id: 1, at: { x: 6, y: 0 }, turn: half },
        { id: 2, at: { x: 0, y: 0 }, turn: half },
      ],
      "turn-1",
    );
    // the PDF read in the column, scrolled: an amend, no step of its own
    state().setPdfReading(state().pdfs[0].id, { at: 0, zoom: 1.5 });
    doc.undo();
    expect(state().molecules3d.find((m) => m.id === 1)!.at.x).toBe(0);
    expect(state().turns3d[1]).toBeUndefined();
    doc.redo();
    expect(state().turns3d[1]).toEqual(half);
  });
});

describe("a molecule in 3D shown in its other look for a talk", () => {
  it("is the view's alone: nothing to undo, nothing unsaved, the document's look as it was - and as it was once the talk ends", () => {
    const doc = createWorkspaceDocument();
    doc.edit("open", (d) => addMolecule3d(d, { ...WATER_TALK, at: { x: 0, y: 0 } }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const depth = doc.history().undoDepth;
    const saved = doc.getState();
    st().switchTalkLook3d(1);
    expect(st().molecules3d[0].look).toBe("secondary");
    expect(doc.getState()).toBe(saved);
    expect(doc.history().undoDepth).toBe(depth);
    // (an edit meanwhile keeps it so; two clicks again, back)
    st().addAtom(9, 0, "C");
    expect(st().molecules3d[0].look).toBe("secondary");
    st().switchTalkLook3d(1);
    expect(st().molecules3d[0].look ?? "primary").toBe("primary");
    st().switchTalkLook3d(1);
    st().endTalkLooks();
    expect(st().molecules3d[0].look ?? "primary").toBe("primary");
    expect(doc.getState().molecules3d?.[0].look ?? "primary").toBe("primary");
  });
});

const WATER_TALK = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.76, y: 0.59, z: 0 },
    { el: "H", x: -0.76, y: 0.59, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
};

describe("what is seen of a PDB entry's chains, chosen", () => {
  const chain = {
    atoms: [0, 1, 2].map((k) => ({ el: "C", x: 3.8 * k, y: 0, z: 0 })),
    bonds: [],
    biopolymer: { names: ["CA", "CA", "CA"], residueOf: [0, 1, 2], residues: [1, 2, 3].map((seq) => ({ name: "ALA", chain: "A", seq, iCode: "", standard: true })), structure: [null, null, null] },
  };

  it("is one step for all of them, undone and done again, and named by what it does", () => {
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(addMolecule3d(d, { ...chain, at: { x: 0, y: 0 } }), { ...chain, at: { x: 0, y: 9 } }));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const now = () => st().molecules3d.map((m) => m.chainsDrawn);
    const label = () => doc.history().undoLabel;
    st().setChainsDrawn([1, 2], { atoms: "shown" });
    expect(now()).toEqual([{ primary: { atoms: "shown" } }, { primary: { atoms: "shown" } }]);
    expect(label()).toBe("show atoms");
    st().setChainsDrawn([1], { ribbon: false });
    expect(label()).toBe("hide ribbon");
    doc.undo();
    doc.undo();
    expect(now()).toEqual([undefined, undefined]);
    doc.redo();
    expect(now()).toEqual([{ primary: { atoms: "shown" } }, { primary: { atoms: "shown" } }]);
    st().setChainsDrawn([1], { atoms: "hidden" });
    expect(label()).toBe("hide atoms");
    // (as it is already: no step)
    const depth = doc.history().undoDepth;
    st().setChainsDrawn([1], { atoms: "hidden" });
    expect(doc.history().undoDepth).toBe(depth);
    // a ribbon's colour: each swatch a step, a run of colours in the system's chooser one
    st().setChainsDrawn([2], { chains: ["A"], colour: "#d55e00" });
    expect(label()).toBe("colour ribbon");
    st().setChainsDrawn([2], { chains: ["A"], colour: "#0072b2" });
    for (const colour of ["#111111", "#222222", "#333333"]) st().setChainsDrawn([2], { chains: ["A"], colour }, "chooser");
    expect(doc.history().undoDepth).toBe(depth + 3);
    expect(now()[1]).toEqual({ primary: { atoms: "shown", chains: [{ chain: "A", colour: "#333333" }] } });
    doc.undo();
    doc.undo();
    expect(now()[1]).toEqual({ primary: { atoms: "shown", chains: [{ chain: "A", colour: "#d55e00" }] } });
    doc.undo();
    expect(now()[1]).toEqual({ primary: { atoms: "shown" } });
  });
});
