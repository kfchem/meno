// Every way of taking a whole structure off the page keeps it, as it was, for the drawing to shrink (utils/appear `leftNow`): Delete and
// Backspace, the menu's Delete, a cut, a conversation's delete, an undo of a put-down and a redo of a delete. The document is changed at
// once all the same: the structure is not in the model, not selected, not in the saved file. Part of a structure is not a structure
// leaving; nor is a file opened, nor a structure made over.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { deleteFromMenu } from "./menuDelete";
import { LEAVE_MS, MARK_KEPT_MS, stillLeaving } from "./utils/appear";
import type { Drawn, Model } from "./store/types";

/** Three atoms in a row, made up, and a lone one beside them. */
const row = (at = 0): Model => ({
  atoms: [
    { id: 1, x: at, y: 0, r: 0.9, el: "C" },
    { id: 2, x: at + 1.3, y: 0.75, r: 0.9, el: "C" },
    { id: 3, x: at + 2.6, y: 0, r: 0.9, el: "O" },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ],
});

/**
 * The time these tests run at: it stands still but where a test moves it, so that a runner that stalls between two lines - for longer than
 * a structure takes to leave - finds the same as one that does not.
 */
let now = 0;
beforeEach(() => {
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
});
afterEach(() => vi.restoreAllMocks());

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const put = (m: Model = row()) => st().pasteModel({ ...m, arrows: [], pluses: [] } as Drawn);
  /** The ids of the atoms of every structure now leaving. */
  const leaving = () => st().leaving.flatMap((l) => l.atoms.map((a) => a.id));
  return { doc, store, st, put, leaving };
}

describe("every path that takes a structure off the page keeps it leaving", () => {
  it("Delete or Backspace on the selection: the model is changed at once, the copy is kept", () => {
    const { st, put, leaving } = editor();
    put();
    expect(st().model.atoms).toHaveLength(3);
    expect(leaving()).toEqual([]);
    st().deleteSelection();
    // (at once: nothing in the model, nothing selected, nothing under the pointer)
    expect(st().model.atoms).toHaveLength(0);
    expect(st().model.bonds).toHaveLength(0);
    expect(st().sel.atoms.size).toBe(0);
    expect(st().fullModel.atoms).toHaveLength(0);
    expect(leaving()).toEqual([1, 2, 3]);
    expect(st().leaving[0].bonds).toHaveLength(2);
    expect(stillLeaving(st().leaving, now + LEAVE_MS - 1)).toBe(true);
  });

  it("the menu's Delete, on the selection", () => {
    const { st, put, leaving } = editor();
    put();
    deleteFromMenu(st(), { selection: "here" } as never, () => {});
    expect(st().model.atoms).toHaveLength(0);
    expect(leaving()).toEqual([1, 2, 3]);
  });

  it("a cut", () => {
    const { st, put, leaving } = editor();
    put();
    const part = { atoms: st().model.atoms, bonds: st().model.bonds, arrows: [], pluses: [] } as unknown as Drawn;
    st().deleteDrawn(part);
    expect(st().model.atoms).toHaveLength(0);
    expect(leaving()).toEqual([1, 2, 3]);
  });

  it("a conversation's delete (the same call the Delete key's step makes, by name)", () => {
    const { st, put, leaving } = editor();
    put();
    expect(st().deleteNamed({ atoms: [1, 2, 3], bonds: [1, 2] })).toBe(true);
    expect(st().model.atoms).toHaveLength(0);
    expect(leaving()).toEqual([1, 2, 3]);
  });

  it("an undo of a put-down, and a redo of a delete", () => {
    const { doc, st, put, leaving } = editor();
    put();
    doc.undo();
    expect(st().model.atoms).toHaveLength(0);
    expect(leaving()).toEqual([1, 2, 3]);
    // (redone: the structure is back at once, and no copy is left to draw over it)
    doc.redo();
    expect(st().model.atoms).toHaveLength(3);
    expect(leaving()).toEqual([]);
    st().selectAll();
    st().deleteSelection();
    doc.undo();
    expect(st().model.atoms).toHaveLength(3);
    expect(leaving()).toEqual([]);
    doc.redo();
    expect(st().model.atoms).toHaveLength(0);
    expect(leaving()).toEqual([1, 2, 3]);
  });

  it("one that was still coming in starts from how far it had come", () => {
    const { doc, st, put } = editor();
    put();
    expect(Object.keys(st().appeared)).toHaveLength(3);
    now += LEAVE_MS / 2;
    doc.undo();
    expect(st().leaving[0].from).toBeLessThan(1);
    expect(st().leaving[0].from).toBeGreaterThan(0);
  });

  it("each of several structures deleted together, by itself", () => {
    const { st, put, leaving } = editor();
    st().pasteModel({
      atoms: [...row().atoms, { id: 4, x: 9, y: 0, r: 0.9, el: "N" }, { id: 5, x: 10, y: 0, r: 0.9, el: "O" }],
      bonds: [...row().bonds, { id: 3, a: 4, b: 5, order: 1 }],
      arrows: [],
      pluses: [],
    } as unknown as Drawn);
    void put;
    st().deleteSelection();
    expect(st().leaving.map((l) => l.atoms.length).sort()).toEqual([2, 3]);
    expect(leaving().sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("what leaves is only a copy to draw: the document, the hits and a new put-down are not held up", () => {
  it("a structure put down in the same spot while one leaves goes on the page at once", () => {
    const { st, put } = editor();
    put();
    st().deleteSelection();
    const before = st().leaving;
    put();
    expect(st().model.atoms).toHaveLength(3);
    // (atoms numbered on, never again: the copy leaving shares no id with it, and is still leaving)
    expect(new Set(st().model.atoms.map((a) => a.id)).size).toBe(3);
    expect(st().model.atoms.every((a) => !before[0].atoms.some((b) => b.id === a.id))).toBe(true);
    expect(st().leaving).toHaveLength(1);
    expect(st().leaving[0]).toBe(before[0]);
  });

  it("the copy is the document's no more: a saved file has none of it", () => {
    const { doc, st, put } = editor();
    put();
    st().deleteSelection();
    expect(doc.getState().model.atoms).toHaveLength(0);
    expect(JSON.stringify(doc.getState())).not.toContain('"el":"O"');
  });

  it("the copy is kept past its time by the page's own - the drawing counts by the frames it draws, however slow - and let go of long after, at the next change", () => {
    const { st, put } = editor();
    put();
    st().deleteSelection();
    expect(st().leaving[0].at).toBe(now);
    now += LEAVE_MS + 1;
    put();
    expect(st().leaving).toHaveLength(1);
    now += MARK_KEPT_MS;
    put();
    expect(st().leaving).toEqual([]);
  });

  it("a ring's circle and its fill, which the undo of a put-down takes from the document with it, are kept with the copy", () => {
    const { doc, st } = editor();
    const ring = { atoms: row().atoms, bonds: [...row().bonds, { id: 3, a: 3, b: 1, order: 1 }] };
    st().pasteModel({ ...ring, arrows: [], pluses: [], ringFills: { "1-2-3": "#ff0000" }, aromaticRings: { "1-2-3": true } } as unknown as Drawn);
    const fills = st().ringFills;
    const circles = Object.keys(st().aromaticRings).filter((k) => st().aromaticRings[k]);
    expect(Object.values(fills)).toEqual(["#ff0000"]);
    doc.undo();
    expect(st().model.atoms).toHaveLength(0);
    expect(st().ringFills).toEqual({});
    expect(st().leaving).toHaveLength(1);
    expect(st().leaving[0].fills).toEqual(fills);
    expect(st().leaving[0].circles ?? []).toEqual(circles);
  });

  it("an undo that takes one structure off the page and puts another on keeps the one leaving", () => {
    const { doc, st, put, leaving } = editor();
    put();
    // (one step: the structure out, another in its place somewhere else)
    doc.edit("replace", (d) => ({ ...d, model: { atoms: row(20).atoms.map((a) => ({ ...a, id: a.id + 10 })), bonds: row(20).bonds.map((b) => ({ id: b.id + 10, a: b.a + 10, b: b.b + 10, order: b.order })) } }));
    expect(st().model.atoms.map((a) => a.id)).toEqual([11, 12, 13]);
    // (by a hand: a structure made over is not one that left)
    expect(leaving()).toEqual([]);
    now += 1;
    doc.undo();
    expect(leaving()).toEqual([11, 12, 13]);
    expect([1, 2, 3].every((id) => st().appeared[id] === now)).toBe(true);
  });
});

describe("what is not a structure leaving is not kept", () => {
  it("an atom or a bond taken from a structure, which stays: a change to it", () => {
    const { st, put } = editor();
    put();
    st().deleteAtom(3);
    expect(st().model.atoms).toHaveLength(2);
    expect(st().leaving).toEqual([]);
    st().deleteBond(1);
    expect(st().leaving).toEqual([]);
  });

  it("a file opened or a tab's page put in anew, which has no structure leaving", () => {
    const { doc, st, put } = editor();
    put();
    doc.reset(createWorkspaceDocument().getState());
    expect(st().model.atoms).toHaveLength(0);
    expect(st().leaving).toEqual([]);
  });

  it("a copy dragged away and back, or an atom moved: nothing leaves", () => {
    const { st, put } = editor();
    put();
    st().moveAtom(1, 5, 5);
    expect(st().leaving).toEqual([]);
  });
});
