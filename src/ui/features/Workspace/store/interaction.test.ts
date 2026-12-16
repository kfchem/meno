import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";

describe("move drag preview", () => {
  const withDraggedAtom = () => {
    const store = createEditorStore(createWorkspaceDocument());
    const id = store.getState().addAtom(0, 0, "O");
    store.getState().beginMoveDrag(id, { x: 1, y: 1 });
    return { store, id };
  };

  it("starts at the grab point", () => {
    const { store, id } = withDraggedAtom();
    expect(store.getState().moveDrag.atomId).toBe(id);
    expect(store.getState().moveDrag.preview).toEqual({ x: 1, y: 1 });
  });

  it("follows the snapped preview position", () => {
    const { store } = withDraggedAtom();
    store.getState().setMoveDragPreview(2.5, -3);
    expect(store.getState().moveDrag.preview).toEqual({ x: 2.5, y: -3 });
  });

  it("ignores movement too small to see", () => {
    const { store } = withDraggedAtom();
    store.getState().setMoveDragPreview(2, 2);
    const before = store.getState().moveDrag;
    store.getState().setMoveDragPreview(2 + 1e-6, 2 - 1e-6);
    // same object: no re-render for sub-pixel jitter
    expect(store.getState().moveDrag).toBe(before);
  });

  it("is dropped when the drag ends", () => {
    const { store } = withDraggedAtom();
    store.getState().setMoveDragPreview(4, 4);
    store.getState().endMoveDrag();
    expect(store.getState().moveDrag.active).toBe(false);
    expect(store.getState().moveDrag.preview).toBeNull();
  });

  it("does nothing when no atom is being dragged", () => {
    const store = createEditorStore(createWorkspaceDocument());
    const before = store.getState().moveDrag;
    store.getState().setMoveDragPreview(5, 5);
    expect(store.getState().moveDrag).toBe(before);
  });
});

describe("a bond dragged by itself", () => {
  const withDraggedBond = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const a = st().addAtom(0, 0, "C");
    const b = st().addAtom(1.8, 0, "C");
    const c = st().addAtom(2.7, 1.5, "C");
    const id = st().addBond(a, b, 1);
    const bc = st().addBond(b, c, 1);
    st().beginBondDrag(id, { x: 0.9, y: 0.1 });
    return { st, a, b, c, id, bc };
  };

  it("starts with its first atom previewed where it is, the other with it, where the pointer took it, no key held", () => {
    const { st, a, b, id } = withDraggedBond();
    expect(st().moveDrag).toMatchObject({ active: true, atomId: a, pointer: { x: 0.9, y: 0.1 }, preview: { x: 0, y: 0 } });
    expect(st().moveDrag.bond).toEqual({ id, with: b, from: { x: 0.9, y: 0.1 }, shift: false, free: false });
  });

  it("keeps Shift and the key that holds the guides off as held, the same object while they stay", () => {
    const { st } = withDraggedBond();
    st().setBondDragKeys(true, false);
    expect(st().moveDrag.bond).toMatchObject({ shift: true, free: false });
    const before = st().moveDrag;
    st().setBondDragKeys(true, false);
    expect(st().moveDrag).toBe(before);
    st().setBondDragKeys(false, true);
    expect(st().moveDrag.bond).toMatchObject({ shift: false, free: true });
    st().endMoveDrag();
    st().setBondDragKeys(true, true);
    expect(st().moveDrag.active).toBe(false);
  });

  it("lights neither of its atoms, nor a bond of theirs, as the pointer passes; other atoms as ever", () => {
    const { st, a, b, c, id, bc } = withDraggedBond();
    for (const x of [a, b, id, bc]) {
      st().setHoveredFromId(x);
      expect(st().hovered).toEqual({ atomId: null, bondId: null });
    }
    st().setHoveredFromId(c);
    expect(st().hovered.atomId).toBe(c);
  });
});

describe("extend preview", () => {
  const extending = () => {
    const store = createEditorStore(createWorkspaceDocument());
    const id = store.getState().addAtom(0, 0, "C");
    store.getState().startExtend(id);
    return { store, id };
  };

  it("follows where the new atom is previewed", () => {
    const { store } = extending();
    store.getState().setExtendPreview(1.5, 0);
    expect(store.getState().extend.preview).toEqual({ x: 1.5, y: 0 });
  });

  it("ignores movement too small to see", () => {
    const { store } = extending();
    store.getState().setExtendPreview(1.5, 0);
    const before = store.getState().extend;
    store.getState().setExtendPreview(1.5 + 1e-6, 1e-6);
    expect(store.getState().extend).toBe(before);
  });

  it("is dropped when the gesture ends, and ignored when there is none", () => {
    const { store } = extending();
    store.getState().setExtendPreview(1.5, 0);
    store.getState().cancelExtend();
    expect(store.getState().extend.preview ?? null).toBeNull();
    store.getState().setExtendPreview(3, 3);
    expect(store.getState().extend.preview ?? null).toBeNull();
  });
});
