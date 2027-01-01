import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";

/** A workspace of three steps, the third with *Don't keep raw outputs* on, saved so. */
function workspace() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const [a, b, c] = [0, 10, 20].map((x) => st().addStep("optimise", "meno", x, 0)) as [number, number, number];
  st().keepRawOutputs(c, false);
  doc.markSaved();
  return { doc, st, ids: [a, b, c], left: () => doc.getState().steps!.filter((s) => s.keepRaw === false).map((s) => s.id) };
}

describe("raw outputs left out as a save's question was answered", () => {
  it("is one step for them all, and put back as if it had never been: one left out before stays so", () => {
    const { doc, st, ids, left } = workspace();
    const [state, before] = [doc.getState(), doc.history()];
    const back = st().leaveRawOut(ids);
    expect(left()).toEqual(ids);
    expect(doc.history()).toMatchObject({ undoDepth: before.undoDepth + 1, undoLabel: "stop keeping raw outputs", dirty: true });
    back();
    expect(doc.getState()).toBe(state);
    expect(doc.history()).toMatchObject({ undoDepth: before.undoDepth, undoLabel: before.undoLabel, dirty: false });
    // (one that leaves out nothing new is no step, and puts nothing back)
    st().leaveRawOut([ids[2]])();
    expect([left(), doc.history().undoDepth]).toEqual([[ids[2]], before.undoDepth]);
  });

  it("keeps what was done, and learnt, while the file was being written", () => {
    const { doc, st, ids, left } = workspace();
    let back = st().leaveRawOut(ids);
    // (a job's result come in: every state rewritten, no step)
    doc.amend((d) => ({ ...d, steps: d.steps?.map((s) => (s.id === ids[0] ? { ...s, name: "made up" } : s)) }) as never);
    const depth = doc.history().undoDepth;
    back();
    expect([left(), doc.history().undoDepth, (doc.getState().steps![0] as { name?: string }).name]).toEqual([[ids[2]], depth - 1, "made up"]);
    // (an atom drawn: still the last step, and no Undo or Redo of it comes to a state with them left out)
    const steps = doc.steps().back;
    back = st().leaveRawOut(ids);
    const atoms = st().model.atoms.length;
    st().addAtom(0, 0, "C");
    back();
    expect([left(), st().model.atoms.length, doc.steps().back]).toEqual([[ids[2]], atoms + 1, [{ label: "add atom" }, ...steps]]);
    doc.undo();
    expect([left(), st().model.atoms.length]).toEqual([[ids[2]], atoms]);
    doc.redo();
    expect([left(), st().model.atoms.length]).toEqual([[ids[2]], atoms + 1]);
    // (an atom drawn, and taken back: no Redo of it brings the choice with it)
    back = st().leaveRawOut(ids);
    st().addAtom(9, 9, "C");
    doc.undo();
    back();
    expect(left()).toEqual([ids[2]]);
    doc.redo();
    expect(left()).toEqual([ids[2]]);
    // (undone by the person meanwhile: nothing left to put back)
    back = st().leaveRawOut(ids);
    doc.undo();
    const now = doc.getState();
    back();
    expect(doc.getState()).toBe(now);
  });

  it("keeps the choice the person makes of a step meanwhile, from there on", () => {
    const { doc, st, ids, left } = workspace();
    const back = st().leaveRawOut(ids);
    st().addAtom(0, 0, "C");
    // (kept again by the person, and then not: theirs)
    st().keepRawOutputs(ids[0], true);
    st().keepRawOutputs(ids[0], false);
    back();
    expect(left()).toEqual([ids[0], ids[2]]);
    doc.undo();
    expect(left()).toEqual([ids[2]]);
    // (a step taken off the page meanwhile, and brought back by Undo: as the others)
    const again = st().leaveRawOut(ids);
    st().removeStep(ids[1]);
    again();
    doc.undo();
    expect(left()).toEqual([ids[2]]);
  });

  it("leaves what was there to redo before the save there to redo", () => {
    const { doc, st, ids } = workspace();
    st().addAtom(0, 0, "C");
    doc.undo();
    const was = doc.steps();
    const back = st().leaveRawOut(ids);
    expect(doc.steps().forward).toEqual([]);
    back();
    expect(doc.steps()).toEqual(was);
    expect(was.forward).toEqual([{ label: "add atom" }]);
  });
});
