import { beforeEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "./index";
import { givenKept, lookedAt, putToUse } from "./lookedAt";

/** Water's own places, in angstroms: O-H 0.9572, H-O-H 104.52 degrees. */
const HALF = (104.52 / 2) * (Math.PI / 180);
const WATER = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.9572 * Math.sin(HALF), y: 0.9572 * Math.cos(HALF), z: 0 },
    { el: "H", x: -0.9572 * Math.sin(HALF), y: 0.9572 * Math.cos(HALF), z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
};

function given() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const a = store.getState().addAtom(0, 0, "C");
  store.getState().addAtomBonded(a, 1, 0);
  store.getState().addCaption({ x: 3, y: 0 }, "words");
  doc.reset({ ...doc.getState(), molecules3d: [{ id: 90, ...WATER, at: { x: 5, y: 5 } }] } as never);
  return { doc, store };
}

describe("a page looked at", () => {
  let { doc, store } = given();
  beforeEach(() => ({ doc, store } = given()));

  it("holds back every call not said to leave what was given alone, and gives them back for editing", () => {
    const before = { ...store.getState() } as unknown as Record<string, unknown>;
    putToUse(store, doc, "looked at");
    const now = store.getState() as unknown as Record<string, (...given: unknown[]) => unknown>;
    const was = JSON.stringify(doc.getState());
    const held = Object.keys(before).filter((k) => typeof before[k] === "function" && now[k] !== before[k]);
    expect(held).toEqual(expect.arrayContaining(["moveAtoms", "deleteSelection", "setQuickAdd", "beginLabelEdit", "pasteModel", "setMeasure3d"]));
    for (const k of held) now[k](1, 2, 3);
    expect(JSON.stringify(doc.getState())).toBe(was);
    expect(doc.history().undoDepth).toBe(0);
    putToUse(store, doc, "edited");
    expect(lookedAt(store)).toBe(false);
    for (const k of held) expect((store.getState() as unknown as Record<string, unknown>)[k]).toBe(before[k]);
  });

  it("measures, goes back over what it measured and no further, and keeps the molecule's other look", () => {
    const was = doc.getState();
    putToUse(store, doc, "looked at");
    const s = store.getState();
    s.measure3d(90, [1, 0, 2]);
    expect(doc.getState().molecules3d![0].measures).toHaveLength(1);
    expect(givenKept(doc.getState(), was)).toBe(true);
    s.setLook3d([90], "secondary");
    expect(doc.getState().molecules3d![0].look).toBe("secondary");
    expect(doc.undo()).toBe(true);
    expect(doc.undo()).toBe(true);
    expect(doc.getState().molecules3d![0].measures ?? []).toHaveLength(0);
    expect(doc.undo()).toBe(false);
  });

  it("goes back over no step made before it was looked at", () => {
    store.getState().addAtom(7, 7, "N");
    putToUse(store, doc, "looked at");
    const was = doc.getState();
    expect(doc.undo()).toBe(false);
    expect(doc.travel(-1)).toBe(false);
    expect(doc.getState()).toBe(was);
  });

  it("refuses what comes to the document by another way, naming it, and takes in what a reader learns", () => {
    putToUse(store, doc, "looked at");
    const was = doc.getState();
    expect(() => doc.edit("recolour", (d) => ({ ...d, model: { ...d.model } }))).toThrow(/"recolour" changes what this page was given/);
    expect(() => doc.amend((d) => ({ ...d, captions: [] }))).toThrow(/"amend"/);
    expect(doc.getState()).toBe(was);
    store.getState().learnMolecule3d(90, (m) => ({ ...m, title: "water" }));
    expect(doc.getState().molecules3d![0].title).toBe("water");
  });
});
