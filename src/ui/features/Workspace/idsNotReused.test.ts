/**
 * An atom's or a bond's id names it for the page's whole life (docs/REFERENCES.md): one counter hands them out, and no id is handed out a
 * second time, not even after the thing it named was deleted and the page saved and opened again - a name held outside the page (a
 * conversation's, an outside program's) would otherwise come to mean another atom.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { connectStoreToDocument, createEditorStore } from "./store";
import { createWorkspaceDocument } from "./document";
import { readWorkspace, workspaceText } from "./utils/workspace";

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
}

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

  // (known failure: the workspace file does not keep the page's counter, and opening it starts the counter one past the largest
  //  id the file holds (document `replaceModel`) - so the ids of what was made last and deleted before saving are given again.
  //  Within the file nothing is named twice; a name kept outside it would come to mean another atom. This test passes once the
  //  counter is kept: docs/REFERENCES.md, *Ids*)
  it.fails("across save and open: an id freed by a delete before saving is not given again after opening", () => {
    const { store, given } = drawnThenTrimmed();
    const d = reopened(store).getState().addAtom(3, 0);
    expect(given).not.toContain(d);
  });
});
