import { afterEach, describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore, type EditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Drawn } from "../store/types";
import { dragCopy, dragPressed, pressWithKeys } from "./dragCopy";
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
  // (a listener added and taken away with `true` for capture, as a browser takes it - the runtime's own takes only an object)
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "boolean" ? { capture: o } : (o as AddEventListenerOptions | undefined));
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => add(type, f, opts(o));
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => take(type, f, opts(o));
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

describe("a copy dragged of a scheme as a box selects it", () => {
  // (two rings and the arrow between them with words over it, the atoms and bonds selected as a box takes them - the arrow and
  //  the words carried by where they lie, not selected for themselves)
  function scheme(store: EditorStore) {
    const left = ring(store, 0, 0);
    const right = ring(store, 12, 0);
    const arrow = store.getState().addArrow(6, 0, 0, 4);
    const words = store.getState().addCaption("heat", 6, 0.8, arrow);
    const atoms = new Set([...left, ...right]);
    const bonds = new Set(store.getState().model.bonds.filter((b) => atoms.has(b.a)).map((b) => b.id));
    store.getState().clearSel();
    store.getState().setSel({ atoms, bonds }, left[0]);
    return { left, right, arrow, words };
  }

  for (const on of ["atom", "arrow"] as const) {
    it(`pressed on ${on === "atom" ? "an atom" : "the arrow"}: the first scheme stays whole where it was, the copy has its own arrow and words, selected; one undo takes the copy away and redo brings it back`, () => {
      const fire = withWindow();
      const { doc, store, state } = editor();
      const { left, arrow, words } = scheme(store);
      const was = { atoms: state().model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y })), arrow: { ...state().arrows[0] }, words: { ...state().captions[0] } };
      const depth = doc.history().undoDepth;
      dragCopy(store, toWorld, { x: 0, y: 0 }, on === "atom" ? { kind: "atom", id: left[0] } : { kind: "arrow", id: arrow }, () => undefined);
      // (the guides held off - ⌘ on a Mac, Alt elsewhere: the copy goes exactly as far as the pointer)
      const off = { altKey: true, metaKey: true };
      fire("pointermove", 0, 1500, off);
      fire("pointerup", 0, 1500, off);
      const st = state();
      expect(st.model.atoms.length).toBe(24);
      for (const a of was.atoms) expect(st.model.atoms.find((x) => x.id === a.id)).toMatchObject({ x: a.x, y: a.y });
      // (the first arrow and its words where they were)
      expect(st.arrows.find((a) => a.id === arrow)).toMatchObject({ x: was.arrow.x, y: was.arrow.y });
      expect(st.captions.find((c) => c.id === words)).toMatchObject({ x: was.words.x, y: was.words.y, arrow });
      // (the copy's own, moved with it and selected)
      expect(st.arrows.length).toBe(2);
      const copied = st.arrows.find((a) => a.id !== arrow)!;
      expect(copied.x).toBeCloseTo(was.arrow.x);
      expect(copied.y).toBeCloseTo(was.arrow.y + 15);
      const copiedWords = st.captions.find((c) => c.id !== words)!;
      expect(copiedWords.arrow).toBe(copied.id);
      expect(copiedWords.y).toBeCloseTo(was.words.y + 15);
      expect(st.selArrows.has(copied.id) && !st.selArrows.has(arrow)).toBe(true);
      expect(doc.history().undoDepth).toBe(depth + 1);
      doc.undo();
      expect(state().model.atoms.length).toBe(12);
      expect(state().arrows.map((a) => [a.id, a.x, a.y])).toEqual([[arrow, was.arrow.x, was.arrow.y]]);
      expect(state().captions.length).toBe(1);
      doc.redo();
      expect(state().model.atoms.length).toBe(24);
      expect(state().arrows.length).toBe(2);
      expect(state().arrows.find((a) => a.id === arrow)).toMatchObject({ x: was.arrow.x, y: was.arrow.y });
      expect(state().captions.length).toBe(2);
    });
  }
});

describe("a press with ⌘ and Option held on what is selected among more (a Mac)", () => {
  // (keys as a Mac's: ⌘ adds or takes out, Option is the copy key; this test's machine may be either, so both say so for it)
  const press = (x: number, y: number) => ({ clientX: x, clientY: y, pointerId: 1, shiftKey: false, ctrlKey: false, metaKey: true, altKey: true });

  it("dragged: the selection as it stood at the press, all of it copied - nothing taken out at the press", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const left = ring(store, 0, 0);
    const right = ring(store, 12, 0);
    const atoms = new Set([...left, ...right]);
    state().setSel({ atoms, bonds: new Set(state().model.bonds.map((b) => b.id)) }, left[0]);
    const bond = state().model.bonds.find((b) => b.a === left[0])!.id;
    let clicked: string | null = null;
    pressWithKeys(store, toWorld, press(0, 0), { kind: "bond", id: bond }, { path: true, click: (k) => (clicked = k) }, true);
    // (nothing changed as the press lands)
    expect(state().sel.atoms.size).toBe(12);
    fire("pointermove", 0, 1500);
    fire("pointerup", 0, 1500);
    expect(clicked).toBeNull();
    expect(state().model.atoms.length).toBe(24);
    expect(state().sel.atoms.size).toBe(12);
    expect([...state().sel.atoms].some((id) => atoms.has(id))).toBe(false);
  });

  it("with ⌘ alone, dragged: the selection as it stood at the press moved whole, nothing taken out and nothing copied", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const left = ring(store, 0, 0);
    const right = ring(store, 12, 0);
    const atoms = new Set([...left, ...right]);
    state().setSel({ atoms, bonds: new Set(state().model.bonds.map((b) => b.id)) }, left[0]);
    const bond = state().model.bonds.find((b) => b.a === left[0])!.id;
    const y0 = state().model.atoms.map((a) => a.y);
    let clicked: string | null = null;
    pressWithKeys(store, toWorld, { ...press(0, 0), altKey: false }, { kind: "bond", id: bond }, { path: true, click: (k) => (clicked = k) }, true);
    fire("pointermove", 0, 1500, { metaKey: true, altKey: true });
    fire("pointerup", 0, 1500, { metaKey: true, altKey: true });
    expect(clicked).toBeNull();
    expect(state().model.atoms.length).toBe(12);
    expect(state().sel.atoms.size).toBe(12);
    state().model.atoms.forEach((a, k) => expect(a.y).toBeCloseTo(y0[k] + 15));
  });

  it("pressed on a bond of it with only its atoms selected (as Ctrl/⌘-clicks leave it): dragged, all of the selection copied", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const left = ring(store, 0, 0);
    const right = ring(store, 12, 0);
    state().setSel({ atoms: new Set([...left, ...right]), bonds: new Set() }, left[0]);
    const bond = state().model.bonds.find((b) => b.a === left[0])!.id;
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "bond", id: bond }, () => undefined);
    fire("pointermove", 0, 1500);
    fire("pointerup", 0, 1500);
    expect(state().model.atoms.length).toBe(24);
  });

  it("let go where it was pressed: added or taken out as before - a click, and nothing copied", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const left = ring(store, 0, 0);
    state().selectStructure(left[0]);
    const bond = state().model.bonds.find((b) => b.a === left[0])!.id;
    let clicked: string | null = null;
    pressWithKeys(store, toWorld, press(0, 0), { kind: "bond", id: bond }, { path: true, click: (k) => (clicked = k) }, true);
    fire("pointermove", 2, 0);
    fire("pointerup", 2, 0);
    expect(clicked).toBe("toggle");
    expect(state().model.atoms.length).toBe(6);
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

// An arrow and the words over it are two things (the maintainer, 2026-12-10): a selection that holds the arrow and not its words moves
// the arrow alone, the words standing where they stood - over it again where it is put within their reach, else over none - and a copy
// of it dragged holds no words (docs/EDITOR-2D.md, *Arrows and "+" signs are selected for themselves too*).
describe("an arrow selected without the words over it, dragged", () => {
  // (the guides held off - ⌘ on a Mac, Alt elsewhere: it goes exactly as far as the pointer)
  const off = { altKey: true, metaKey: true };

  it("alone, as a press with a key held drags the selection: the words stand where they stood, over it while near, else over none; each drag one step", () => {
    const fire = withWindow();
    const { doc, store, state } = editor();
    const arrow = state().addArrow(6, 0, 0, 4);
    const words = state().addCaption("heat", 6, 0.8, arrow);
    const was = { ...state().captions[0] };
    state().clearSel();
    state().selectArrows([arrow]);
    const depth = doc.history().undoDepth;
    dragPressed(store, toWorld, { x: 0, y: 0 }, { kind: "arrow", id: arrow }, () => undefined);
    fire("pointermove", 50, 0, off);
    fire("pointermove", 100, 0, off);
    fire("pointerup", 100, 0, off);
    expect(state().arrows[0].x).toBeCloseTo(7);
    // (a bond along it: still within their reach)
    expect(state().captions[0]).toEqual(was);
    expect(doc.history().undoDepth).toBe(depth + 1);
    // (put far from them: they stand where they stood, words of their own)
    dragPressed(store, toWorld, { x: 0, y: 0 }, { kind: "arrow", id: arrow }, () => undefined);
    fire("pointermove", 0, 1500, off);
    fire("pointerup", 0, 1500, off);
    expect(state().arrows[0].y).toBeCloseTo(15);
    expect(state().captions.find((c) => c.id === words)).toEqual({ id: words, x: was.x, y: was.y, text: "heat" });
    expect(doc.history().undoDepth).toBe(depth + 2);
    // (undo: the arrow back, and the words over it again)
    doc.undo();
    expect(state().captions[0]).toEqual(was);
  });

  it("away and back in one drag: the words over it again, as if it had gone no farther", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const arrow = state().addArrow(6, 0, 0, 4);
    state().addCaption("heat", 6, 0.8, arrow);
    const was = { ...state().captions[0] };
    state().clearSel();
    state().selectArrows([arrow]);
    dragPressed(store, toWorld, { x: 0, y: 0 }, { kind: "arrow", id: arrow }, () => undefined);
    fire("pointermove", 0, 1500, off);
    expect(state().captions[0].arrow).toBeUndefined();
    fire("pointermove", 100, 0, off);
    fire("pointerup", 100, 0, off);
    expect(state().captions[0]).toEqual(was);
  });

  it("with a structure: the structure and the arrow go, the words stand where they stood", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const ids = ring(store, 0, 0);
    const arrow = state().addArrow(6, 0, 0, 4);
    const words = state().addCaption("heat", 6, 0.8, arrow);
    state().clearSel();
    state().selectStructure(ids[0]);
    state().selectArrows([arrow], true);
    dragPressed(store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: ids[0] }, () => undefined);
    fire("pointermove", 0, 1500, off);
    fire("pointerup", 0, 1500, off);
    expect(state().arrows[0]).toMatchObject({ x: 6, y: 15 });
    expect(state().model.atoms.every((a) => a.y > 10)).toBe(true);
    expect(state().captions.find((c) => c.id === words)).toEqual({ id: words, x: 6, y: 0.8, text: "heat" });
  });

  it("with its words selected too: both go, the words over it still", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const arrow = state().addArrow(6, 0, 0, 4);
    const words = state().addCaption("heat", 6, 0.8, arrow);
    state().clearSel();
    state().selectArrows([arrow]);
    state().selectCaptions([words], true);
    dragPressed(store, toWorld, { x: 0, y: 0 }, { kind: "arrow", id: arrow }, () => undefined);
    fire("pointermove", 0, 1500, off);
    fire("pointerup", 0, 1500, off);
    expect(state().captions[0]).toMatchObject({ x: 6, y: 15.8, arrow });
  });

  it("as a copy, the arrow selected alone: the copy has no words; the first arrow keeps its own, where they were", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const arrow = state().addArrow(6, 0, 0, 4);
    state().addCaption("heat", 6, 0.8, arrow);
    const was = { ...state().captions[0] };
    state().clearSel();
    state().selectArrows([arrow]);
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "arrow", id: arrow }, () => undefined);
    fire("pointermove", 0, 1500, off);
    fire("pointerup", 0, 1500, off);
    expect(state().arrows.length).toBe(2);
    expect(state().captions).toEqual([was]);
  });
});
