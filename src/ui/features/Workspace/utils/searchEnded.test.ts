import { describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Grown3D, Molecule3D } from "../store/types";
import { onSearchEnded } from "./searchEnded";

const grown: Grown3D = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "O", x: 1.4, y: 0, z: 0 },
  ],
  energies: [-1],
};
const first = { ...grown, bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 0, y: 0 }, conformerSet: true } as Omit<Molecule3D, "id">;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const [id] = store.getState().riseMolecules3d([{ m: first, turn: [0, 0, 0, 1], from: { x: 0, y: 0 } }], [], "made3d:1");
  store.getState().startGrowing3d(id, grown, "made3d:1");
  return { doc, store, id };
}

describe("the end of a search that goes on, told as it happens", () => {
  it("is not told while its molecule is being searched", () => {
    const { store, id } = editor();
    const told = vi.fn();
    onSearchEnded(store, [id], told);
    store.getState().grow3d(id, grown);
    expect(told).not.toHaveBeenCalled();
  });

  it("is told once, at the undo that takes its molecule away, and not again by the redo that brings it back", () => {
    const { doc, store, id } = editor();
    const told = vi.fn();
    onSearchEnded(store, [id], told);
    doc.undo();
    expect(told).toHaveBeenCalledTimes(1);
    doc.redo();
    expect(told).toHaveBeenCalledTimes(1);
    expect(store.getState().growing3d[id]).toBeUndefined();
  });

  it("is told when the search settles, and only once every molecule it is for has left it", () => {
    const { store, id } = editor();
    const [other] = store.getState().riseMolecules3d([{ m: first, turn: [0, 0, 0, 1], from: { x: 0, y: 0 } }], [], "made3d:2");
    store.getState().startGrowing3d(other, grown, "made3d:2");
    const told = vi.fn();
    onSearchEnded(store, [id, other], told);
    store.getState().settleGrown3d(id);
    expect(told).not.toHaveBeenCalled();
    store.getState().settleGrown3d(other);
    expect(told).toHaveBeenCalledTimes(1);
  });

  it("is not told once the listening is stopped", () => {
    const { doc, store, id } = editor();
    const told = vi.fn();
    onSearchEnded(store, [id], told)();
    doc.undo();
    expect(told).not.toHaveBeenCalled();
  });
});
