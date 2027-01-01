/**
 * An atom's or a bond's id names it for the page's whole life (docs/REFERENCES.md): one counter hands them out, and no id is handed out a
 * second time, not even after the thing it named was deleted or taken back by an undo and the page saved and opened again - a name held
 * outside the page (a conversation's, an outside program's) would otherwise come to mean another atom.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { readWorkspace, workspaceText } from "./utils/workspace";

function opened() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}
const page = () => opened().store;

/** Ethane's two carbons and their bond, then a third carbon bonded on - and that third carbon and its bond deleted: the last ids made are gone. */
function drawnThenTrimmed() {
  const store = page();
  const a = store.getState().addAtom(0, 0);
  const b = store.getState().addAtom(1.5, 0);
  const ab = store.getState().addBond(a, b);
  const c = store.getState().addAtom(2.25, 1.3);
  const bc = store.getState().addBond(b, c);
  store.getState().deleteAtom(c);
  const left = store.getState().model;
  expect(left.atoms.map((x) => x.id)).toEqual([a, b]);
  expect(left.bonds.map((x) => x.id)).toEqual([ab]);
  return { store, given: [a, b, ab, c, bc] };
}

describe("an id is never handed out twice", () => {
  it("in one sitting: an id freed by a delete is not given again", () => {
    const { store, given } = drawnThenTrimmed();
    const d = store.getState().addAtom(3, 0);
    expect(given).not.toContain(d);
  });

  /** The page saved and opened on another, as a .meno is. */
  function reopened(store: ReturnType<typeof page>) {
    const other = page();
    other.getState().openWorkspace(readWorkspace(workspaceText(store.getState()))!, true);
    return other;
  }

  it("across save and open: every atom and bond keeps its id", () => {
    const { store, given } = drawnThenTrimmed();
    const model = reopened(store).getState().model;
    expect(model.atoms.map((x) => x.id)).toEqual(given.slice(0, 2));
    expect(model.bonds.map((x) => x.id)).toEqual([given[2]]);
  });

  // (the file keeps the page's counter, and the page opened goes on from it)
  it("across save and open: an id freed by a delete before saving is not given again after opening", () => {
    const { store, given } = drawnThenTrimmed();
    const d = reopened(store).getState().addAtom(3, 0);
    expect(given).not.toContain(d);
  });

  it("across undo and redo: what a step taken back was given is not given again", () => {
    const { doc, store } = opened();
    const a = store.getState().addAtom(0, 0);
    const b = store.getState().addAtom(1.5, 0);
    doc.undo();
    expect(store.getState().model.atoms.map((x) => x.id)).toEqual([a]);
    const c = store.getState().addAtom(1.5, 0);
    expect([a, b]).not.toContain(c);
    // (back to the empty page, then the first atom again: none of the three given again either)
    doc.undo();
    doc.undo();
    expect(store.getState().model.atoms).toEqual([]);
    doc.redo();
    expect(store.getState().model.atoms.map((x) => x.id)).toEqual([a]);
    const d = store.getState().addAtom(3, 0);
    expect([a, b, c]).not.toContain(d);
    // (and the page undone to and saved: opened, it goes on past them all)
    doc.undo();
    const e = reopened(store).getState().addAtom(3, 0);
    expect([a, b, c, d]).not.toContain(e);
  });

  it("in a file that kept no counter: none of its ids is given again, an Sgroup's the largest among them", () => {
    // (two carbons, their bond, and the second carbon a repeated unit whose Sgroup's id is past them all)
    const text = JSON.stringify({
      format: "meno-workspace",
      version: 1,
      atoms: [
        { id: 1, x: 0, y: 0, el: "C" },
        { id: 2, x: 1.5, y: 0, el: "C", sgroups: [{ id: 9, type: "SRU" }] },
      ],
      bonds: [{ id: 3, a: 1, b: 2, order: 1 }],
    });
    const store = page();
    store.getState().openWorkspace(readWorkspace(text)!, true);
    expect(store.getState().model.atoms[1].sgroups?.[0].id).toBe(9);
    const d = store.getState().addAtom(3, 0);
    expect(d).toBeGreaterThan(9);
  });

  it("in a file that kept its counter below an id it holds: the counter goes on past that id", () => {
    const store = page();
    store.getState().addAtom(0, 0);
    const saved = { ...JSON.parse(workspaceText(store.getState())), nextId: 1 };
    store.getState().openWorkspace(readWorkspace(JSON.stringify(saved))!, true);
    const held = store.getState().model.atoms.map((x) => x.id);
    expect(held).toHaveLength(1);
    expect(held).not.toContain(store.getState().addAtom(3, 0));
  });
});
