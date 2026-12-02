import { afterEach, describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore, type EditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Drawn } from "../store/types";
import { dragCopy } from "./dragCopy";
import { guideMove } from "./guiding";

// A copy dragged from a thing (the copy key held at the press): put down where it stands and moved, as one step.

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, state: () => store.getState() };
}

// (a hundred pixels of the screen to a unit of the page)
const toWorld = (cx: number, cy: number) => ({ x: cx / 100, y: cy / 100 });

// (a page with a window to drag on: pointer events, keys and frames as the page has them)
let gone: (() => void) | null = null;
afterEach(() => {
  gone?.();
  gone = null;
});
function withWindow() {
  const w = new EventTarget() as EventTarget & { requestAnimationFrame: (f: () => void) => number; cancelAnimationFrame: (n: number) => void };
  const frames = new Map<number, () => void>();
  let n = 0;
  w.requestAnimationFrame = (f) => (frames.set(++n, f), n);
  w.cancelAnimationFrame = (k) => void frames.delete(k);
  (globalThis as { window?: unknown }).window = w;
  gone = () => delete (globalThis as { window?: unknown }).window;
  const fire = (type: string, x: number, y: number, more: Record<string, unknown> = {}) => {
    w.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, button: 0, pointerId: 1, ...more }));
    for (const [k, f] of [...frames]) {
      frames.delete(k);
      f();
    }
  };
  return fire;
}

/** A ring of six carbons about (x, y), put down and let go of: its atoms' ids. */
function ring(store: EditorStore, x: number, y: number): number[] {
  const atoms = Array.from({ length: 6 }, (_, k) => ({ id: k + 1, x: x + 1.5 * Math.cos((k * Math.PI) / 3), y: y + 1.5 * Math.sin((k * Math.PI) / 3), el: "C" }));
  const bonds = atoms.map((a, k) => ({ id: 10 + k, a: a.id, b: atoms[(k + 1) % 6].id, order: 1 as const }));
  const before = new Set(store.getState().model.atoms.map((a) => a.id));
  store.getState().pasteModel({ atoms, bonds } as Drawn);
  store.getState().clearSel();
  return store.getState().model.atoms.filter((a) => !before.has(a.id)).map((a) => a.id);
}

const places = (store: EditorStore, ids: readonly number[]) => store.getState().model.atoms.filter((a) => ids.includes(a.id)).map((a) => ({ x: +a.x.toFixed(6), y: +a.y.toFixed(6) }));

describe("a copy dragged", () => {
  it("of a structure selected: the originals stay, the copies go by as much as the pointer, selected; one undo takes the copy away", () => {
    const fire = withWindow();
    const { doc, store, state } = editor();
    const ids = ring(store, 0, 0);
    state().selectStructure(ids[0]);
    const was = places(store, ids);
    const depth = doc.history().undoDepth;
    let told: boolean | null = null;
    expect(dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: ids[1] }, (_, moved) => (told = moved))).toBe(true);
    fire("pointermove", 3000, 0);
    fire("pointerup", 3000, 0);
    expect(told).toBe(true);
    expect(state().model.atoms.length).toBe(12);
    expect(places(store, ids)).toEqual(was);
    const copies = state().model.atoms.filter((a) => !ids.includes(a.id));
    expect(copies.map((a) => ({ x: +(a.x - 30).toFixed(6), y: +a.y.toFixed(6) }))).toEqual(was);
    expect([...state().sel.atoms].sort()).toEqual(copies.map((a) => a.id).sort());
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(state().model.atoms.length).toBe(6);
    expect(places(store, ids)).toEqual(was);
    expect(state().model.bonds.length).toBe(6);
  });

  it("let go of by Escape before the button comes up: nothing added, no step, the selection as it was", () => {
    const fire = withWindow();
    const { doc, store, state } = editor();
    const ids = ring(store, 0, 0);
    state().selectStructure(ids[0]);
    const depth = doc.history().undoDepth;
    let told: boolean | null = null;
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: ids[1] }, (_, moved) => (told = moved));
    fire("pointermove", 3000, 0);
    expect(state().model.atoms.length).toBe(12);
    fire("keydown", 3000, 0, { key: "Escape" });
    expect(state().model.atoms.length).toBe(6);
    expect(doc.history().undoDepth).toBe(depth);
    expect([...state().sel.atoms].sort()).toEqual([...ids].sort());
    fire("pointerup", 3000, 0);
    expect(told).toBe(true);
    expect(state().model.atoms.length).toBe(6);
  });

  it("from an atom not selected: its whole ring, and the ring pressed on left where it was, not selected", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const ids = ring(store, 0, 0);
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: ids[2] }, () => undefined);
    fire("pointermove", 0, 2000);
    fire("pointerup", 0, 2000);
    expect(state().model.atoms.length).toBe(12);
    expect(state().model.bonds.length).toBe(12);
    const copies = state().model.atoms.filter((a) => !ids.includes(a.id)).map((a) => a.id);
    expect([...state().sel.atoms].sort()).toEqual(copies.sort());
    expect(ids.some((id) => state().sel.atoms.has(id))).toBe(false);
  });

  it("of a scheme selected - two structures, an arrow with words over it: each thing once, the copied words over the copied arrow", () => {
    const fire = withWindow();
    const { doc, store, state } = editor();
    const left = ring(store, 0, 0);
    ring(store, 12, 0);
    const arrow = state().addArrow(6, 0, 0, 4);
    state().addCaption("heat", 6, 0.8, arrow);
    state().clearSel();
    state().selectAll();
    const depth = doc.history().undoDepth;
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: left[0] }, () => undefined);
    fire("pointermove", 0, 1500);
    fire("pointerup", 0, 1500);
    const st = state();
    expect(st.model.atoms.length).toBe(24);
    expect(st.arrows.length).toBe(2);
    expect(st.captions.length).toBe(2);
    const copied = st.arrows.find((a) => a.id !== arrow)!;
    expect(copied.y).toBeCloseTo(15);
    const words = st.captions.find((c) => c.arrow !== arrow)!;
    expect(words.arrow).toBe(copied.id);
    expect(words.y).toBeCloseTo(15.8);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(state().model.atoms.length).toBe(12);
    expect(state().arrows.length).toBe(1);
    expect(state().captions.length).toBe(1);
  });

  it("of an arrow alone, not selected: it alone copied, the copy selected", () => {
    const fire = withWindow();
    const { store, state } = editor();
    ring(store, 0, 0);
    const arrow = state().addArrow(6, 0, 0, 4);
    state().clearSel();
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "arrow", id: arrow }, () => undefined);
    fire("pointermove", 0, 1500);
    fire("pointerup", 0, 1500);
    expect(state().model.atoms.length).toBe(6);
    expect(state().arrows.length).toBe(2);
    expect([...state().selArrows]).toEqual([state().arrows.find((a) => a.id !== arrow)!.id]);
  });

  it("brought back to where it began: taken back, as if not made", () => {
    const fire = withWindow();
    const { doc, store, state } = editor();
    const ids = ring(store, 0, 0);
    const depth = doc.history().undoDepth;
    let told: boolean | null = null;
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: ids[0] }, (_, moved) => (told = moved));
    fire("pointermove", 800, 0);
    fire("pointermove", 0, 0);
    fire("pointerup", 0, 0);
    expect(told).toBe(false);
    expect(state().model.atoms.length).toBe(6);
    expect(doc.history().undoDepth).toBe(depth);
  });
});

describe("Shift held as what is selected is moved", () => {
  it("keeps it the way it has gone most, held from the press as well as pressed during it", () => {
    const { store, state } = editor();
    const ids = ring(store, 0, 0);
    state().selectStructure(ids[0]);
    const g = guideMove(store, toWorld, { x: 0, y: 0 });
    expect(g.step(10, 3, { shiftKey: true, metaKey: false, ctrlKey: false, altKey: false })).toEqual({ x: 10, y: 0 });
    g.end();
  });
});
