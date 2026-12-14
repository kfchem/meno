import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore, type EditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Drawn } from "../store/types";
import { copyTakesOver, dragCopy, dragPressed, pressWithKeys } from "./dragCopy";
import { dragSelection, PUT_BACK_MS } from "./dragSelection";
import { guideMove } from "./guiding";
import { IS_MAC } from "../../../../lib/doc/shortcuts";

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
    // (Option not held as it goes: the copy key counts all through the drag, and held it would copy - "the copy key during a drag", below)
    fire("pointermove", 0, 1500, { metaKey: true });
    fire("pointerup", 0, 1500, { metaKey: true });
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
  // (the guides held off - ⌘ on a Mac, Alt elsewhere: it goes exactly as far as the pointer; not Option, on a Mac the copy key, which counts during a drag)
  const off = IS_MAC ? { metaKey: true } : { altKey: true };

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

// The copy key and Shift count all through a drag (the maintainer, asked for both): the copy key pressed during a move turns it into a copy
// dragged, let go, back into the move; Shift keeps it on one axis from the moment it is pressed. Nothing on the page changes at a jump: what
// goes back where it began, or comes on under the pointer, glides; what follows the pointer follows it at once (docs/EDITOR-2D.md, *Selecting*).
describe("the copy key during a drag (Ctrl, as on Windows and Linux)", () => {
  // (the clock the glides are timed by, moved on by hand)
  let t = 0;
  beforeEach(() => {
    t = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => t);
  });
  afterEach(() => vi.restoreAllMocks());
  const down = { key: "Control", ctrlKey: true };
  const up = { key: "Control", ctrlKey: false };

  /** A ring selected and dragged 30 across, as a drag with no key at the press: what the test needs of it. */
  function moving() {
    const fire = withWindow();
    const e = editor();
    const ids = ring(e.store, 0, 0);
    e.state().selectStructure(ids[0]);
    const was = places(e.store, ids);
    const depth = e.doc.history().undoDepth;
    let told: boolean | null = null;
    dragSelection(e.store, toWorld, { x: 0, y: 0 }, (_, moved) => (told = moved), undefined, false);
    fire("pointermove", 3000, 0);
    // (the frames of `ms` later, the pointer still)
    const later = (ms: number) => {
      t += ms;
      fire("frame", 0, 0);
    };
    // (how far across the first ring is from where it began; and its copy's, where there is one)
    const across = () => +(e.state().model.atoms.find((a) => a.id === ids[0])!.x - was[0].x).toFixed(6);
    const copies = () => e.state().model.atoms.filter((a) => !ids.includes(a.id));
    return { ...e, fire, ids, was, depth, told: () => told, later, across, copies };
  }

  it("pressed: a copy under the pointer at once, the ring gliding back where it began from where it was; one undo takes the copy away", () => {
    const m = moving();
    expect(m.across()).toBe(30);
    m.fire("keydown", 3000, 0, down);
    expect(m.copies().length).toBe(6);
    expect(m.copies().map((a) => ({ x: +(a.x - 30).toFixed(6), y: +a.y.toFixed(6) }))).toEqual(m.was);
    // (no jump: where it was, then on its way)
    expect(m.across()).toBe(30);
    m.later(PUT_BACK_MS / 2);
    expect(m.across()).toBeGreaterThan(0);
    expect(m.across()).toBeLessThan(30);
    m.later(PUT_BACK_MS);
    expect(places(m.store, m.ids)).toEqual(m.was);
    m.fire("pointerup", 3000, 0, { ctrlKey: true });
    expect(m.told()).toBe(true);
    expect(m.state().model.atoms.length).toBe(12);
    expect([...m.state().sel.atoms].sort()).toEqual(m.copies().map((a) => a.id).sort());
    expect(m.doc.history().undoDepth).toBe(m.depth + 1);
    m.doc.undo();
    expect(m.state().model.atoms.length).toBe(6);
    expect(places(m.store, m.ids)).toEqual(m.was);
  });

  it("let go: the ring glides on from where it began to under the pointer, the copy gone once the ring covers it; one undo takes the move back", () => {
    const m = moving();
    m.fire("keydown", 3000, 0, down);
    m.later(PUT_BACK_MS * 2);
    m.fire("keyup", 3000, 0, up);
    expect(m.across()).toBe(0);
    m.later(PUT_BACK_MS / 2);
    expect(m.across()).toBeGreaterThan(0);
    expect(m.across()).toBeLessThan(30);
    expect(m.copies().length).toBe(6);
    m.later(PUT_BACK_MS);
    expect(m.copies().length).toBe(0);
    expect(m.across()).toBe(30);
    expect([...m.state().sel.atoms].sort()).toEqual([...m.ids].sort());
    m.fire("pointerup", 3000, 0);
    expect(m.doc.history().undoDepth).toBe(m.depth + 1);
    m.doc.undo();
    expect(places(m.store, m.ids)).toEqual(m.was);
  });

  it("let go while the ring is still gliding: the rest of its way as it was going, no jump; then the move where the pointer is, one step", () => {
    const m = moving();
    m.fire("keydown", 3000, 0, down);
    m.later(PUT_BACK_MS * 2);
    m.fire("keyup", 3000, 0, up);
    m.later(PUT_BACK_MS / 4);
    const at = m.across();
    m.fire("pointerup", 3000, 0);
    expect(m.told()).toBe(null);
    expect(m.across()).toBe(at);
    expect(m.copies().length).toBe(6);
    m.later(PUT_BACK_MS / 4);
    expect(m.across()).toBeGreaterThan(at);
    expect(m.across()).toBeLessThan(30);
    m.later(PUT_BACK_MS);
    expect(m.told()).toBe(true);
    expect(m.copies().length).toBe(0);
    expect(m.across()).toBe(30);
    expect(m.doc.history().undoDepth).toBe(m.depth + 1);
  });

  it("let go while the ring glides back: the rest of its way, the copy put down where the pointer is", () => {
    const m = moving();
    m.fire("keydown", 3000, 0, down);
    m.later(PUT_BACK_MS / 4);
    const at = m.across();
    m.fire("pointerup", 3000, 0, { ctrlKey: true });
    expect(m.across()).toBe(at);
    m.later(PUT_BACK_MS / 4);
    expect(m.across()).toBeLessThan(at);
    expect(m.across()).toBeGreaterThan(0);
    m.later(PUT_BACK_MS);
    expect(m.told()).toBe(true);
    expect(places(m.store, m.ids)).toEqual(m.was);
    expect(m.copies().length).toBe(6);
    expect(m.doc.history().undoDepth).toBe(m.depth + 1);
  });

  it("pressed, let go and pressed again quickly: each glide taken up from where it is, never more than one copy - one copy at the end; a fourth time, none", () => {
    for (const times of [3, 4]) {
      const m = moving();
      let most = 0;
      const count = () => (most = Math.max(most, m.state().model.atoms.length));
      let at = m.across();
      for (let k = 0; k < times; k++) {
        m.fire(k % 2 ? "keyup" : "keydown", 3000, 0, k % 2 ? up : down);
        count();
        // (no jump at the turn)
        expect(m.across()).toBe(at);
        m.later(PUT_BACK_MS / 3);
        count();
        at = m.across();
        expect(at).toBeGreaterThan(0);
        expect(at).toBeLessThan(30);
      }
      m.later(PUT_BACK_MS * 2);
      m.fire("pointerup", 3000, 0);
      expect(most).toBeLessThanOrEqual(12);
      expect(m.state().model.atoms.length).toBe(times === 3 ? 12 : 6);
      expect(m.across()).toBe(times === 3 ? 0 : 30);
      expect(m.doc.history().undoDepth).toBe(m.depth + 1);
    }
  });

  it("Escape after it turned: nothing put down, the ring where it began and selected, no step", () => {
    const m = moving();
    m.fire("keydown", 3000, 0, down);
    m.later(PUT_BACK_MS / 2);
    m.fire("keydown", 3000, 0, { key: "Escape", ctrlKey: true });
    expect(m.state().model.atoms.length).toBe(6);
    expect(places(m.store, m.ids)).toEqual(m.was);
    expect([...m.state().sel.atoms].sort()).toEqual([...m.ids].sort());
    expect(m.doc.history().undoDepth).toBe(m.depth);
    m.fire("pointerup", 3000, 0, { ctrlKey: true });
    expect(m.told()).toBe(true);
    expect(m.state().model.atoms.length).toBe(6);
  });

  it("a copy dragged from the press, the key let go: a move of what was copied - the whole ring, from an atom not selected", () => {
    const fire = withWindow();
    const { doc, store, state } = editor();
    const ids = ring(store, 0, 0);
    const was = places(store, ids);
    const depth = doc.history().undoDepth;
    dragCopy(store, toWorld, { x: 0, y: 0 }, { kind: "atom", id: ids[2] }, () => undefined);
    fire("pointermove", 0, 2000, { ctrlKey: true, altKey: true });
    expect(state().model.atoms.length).toBe(12);
    fire("keyup", 0, 2000, { key: "Control", ctrlKey: false, altKey: false });
    t += PUT_BACK_MS * 2;
    fire("frame", 0, 0);
    fire("pointerup", 0, 2000);
    expect(state().model.atoms.length).toBe(6);
    expect(places(store, ids)).toEqual(was.map((p) => ({ x: p.x, y: +(p.y + 20).toFixed(6) })));
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("a press that has not gone a click's wobble: the key pressed and let go turns nothing; held as the pointer goes past it, a copy", () => {
    const fire = withWindow();
    const { store, state } = editor();
    const ids = ring(store, 0, 0);
    state().selectStructure(ids[0]);
    dragSelection(store, toWorld, { x: 0, y: 0 }, () => undefined, undefined, false);
    fire("pointermove", 2, 0);
    fire("keydown", 2, 0, down);
    fire("keyup", 2, 0, up);
    expect(state().model.atoms.length).toBe(6);
    fire("keydown", 2, 0, down);
    expect(state().model.atoms.length).toBe(6);
    fire("pointermove", 3000, 0, { ctrlKey: true });
    expect(state().model.atoms.length).toBe(12);
    fire("pointerup", 3000, 0, { ctrlKey: true });
    expect(state().model.atoms.length).toBe(12);
  });
});

describe("Shift during a drag, for every kind: on one axis from the moment it is pressed, the pointer still, and off it from the moment it is let go", () => {
  type Kind = { kind: string; make: (store: EditorStore) => void; at: (store: EditorStore) => { x: number; y: number } };
  const KINDS: Kind[] = [
    {
      kind: "a structure",
      make: (store) => store.getState().selectStructure(ring(store, 0, 0)[0]),
      at: (store) => store.getState().model.atoms[0],
    },
    { kind: "an arrow", make: (store) => store.getState().selectAlone("arrow", store.getState().addArrow(6, 0, 0, 4)), at: (store) => store.getState().arrows[0] },
    { kind: "words", make: (store) => store.getState().selectAlone("caption", store.getState().addCaption("heat", 6, 0.8)), at: (store) => store.getState().captions[0] },
    { kind: 'a "+"', make: (store) => store.getState().selectAlone("plus", store.getState().addPlus(6, 0)), at: (store) => store.getState().pluses[0] },
    {
      kind: "a shape",
      make: (store) => store.getState().selectAlone("shape", store.getState().addShape({ kind: "rect", x0: 0, y0: 0, x1: 30, y1: 10 })!),
      at: (store) => ({ x: store.getState().shapes[0].x0, y: store.getState().shapes[0].y0 }),
    },
    {
      kind: "a picture",
      make: (store) => store.getState().selectAlone("picture", store.getState().addPictures([{ name: "figure.png", sha256: "a".repeat(64), media: "image/png", width: 40, height: 30 }], { x: 0, y: 0 })[0]),
      at: (store) => store.getState().pictures[0],
    },
    {
      kind: "a PDF",
      make: (store) => {
        store.getState().addPdfs([{ name: "paper.pdf", sha256: "b".repeat(64), pages: [[595, 842]] }], { x: 0, y: 0 });
        store.getState().selectAlone("pdf", store.getState().pdfs[0].id);
      },
      at: (store) => store.getState().pdfs[0],
    },
    {
      kind: "a set",
      make: (store) => store.getState().selectAlone("set", store.getState().addSet({ x0: 0, x1: 20, y0: -10, y1: 0 })),
      at: (store) => ({ x: store.getState().sets[0].x0, y: store.getState().sets[0].y0 }),
    },
    { kind: "a step", make: (store) => store.getState().selectAlone("step", store.getState().addStep("filter", "meno", 60, -2)), at: (store) => store.getState().steps[0] },
  ];
  it.each(KINDS)("$kind", ({ make, at }) => {
    const fire = withWindow();
    const { store } = editor();
    make(store);
    const was = { ...at(store) };
    dragSelection(store, toWorld, { x: 0, y: 0 }, () => undefined, undefined, false);
    fire("pointermove", 3000, 1000);
    const by = () => ({ x: +(at(store).x - was.x).toFixed(6), y: +(at(store).y - was.y).toFixed(6) });
    expect(by()).toEqual({ x: 30, y: 10 });
    fire("keydown", 3000, 1000, { key: "Shift", shiftKey: true });
    expect(by()).toEqual({ x: 30, y: 0 });
    fire("keyup", 3000, 1000, { key: "Shift", shiftKey: false });
    expect(by()).toEqual({ x: 30, y: 10 });
    fire("keydown", 3000, 1000, { key: "Shift", shiftKey: true });
    fire("pointerup", 3000, 1000, { shiftKey: true });
    expect(by()).toEqual({ x: 30, y: 0 });
  });
});

describe("a drag of its own taken over by the copy key (copyTakesOver: words alone, an arrow alone, a molecule in 3D)", () => {
  let t = 0;
  beforeEach(() => {
    t = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => t);
  });
  afterEach(() => vi.restoreAllMocks());
  // (the copy key held, as either machine has it)
  const now = { clientX: 300, clientY: 0, shiftKey: false, ctrlKey: true, altKey: true, metaKey: false };

  it("words moved alone 3 along: a copy of them under the pointer, they gliding back from there; one undo step, Escape none", () => {
    for (const end of ["up", "escape"] as const) {
      const fire = withWindow();
      const e = editor();
      const id = e.state().addCaption("Pd", 0, 0);
      e.state().selectArrows([]);
      const depth = e.doc.history().undoDepth;
      // (their own move, as Captions2D makes it)
      e.state().updateCaption(id, { x: 3, y: 0, arrow: null }, "g");
      const took = copyTakesOver(e.store, toWorld, { x: 0, y: 0 }, { kind: "caption", id }, { x: 3, y: 0 }, now, () => e.state().dropGesture(`caption:${id}:g`), () => undefined);
      expect(took).toBe(true);
      const own = () => e.state().captions.find((c) => c.id === id)!.x;
      expect(e.state().captions.length).toBe(2);
      expect(e.state().captions.find((c) => c.id !== id)!.x).toBeCloseTo(3, 6);
      expect(own()).toBeCloseTo(3, 6);
      t += PUT_BACK_MS / 2;
      fire("frame", 0, 0);
      expect(own()).toBeGreaterThan(0);
      expect(own()).toBeLessThan(3);
      t += PUT_BACK_MS;
      fire("frame", 0, 0);
      expect(own()).toBeCloseTo(0, 6);
      if (end === "up") {
        fire("pointerup", 300, 0, now);
        expect(e.state().captions.length).toBe(2);
        expect(e.doc.history().undoDepth).toBe(depth + 1);
        e.doc.undo();
      } else {
        fire("keydown", 300, 0, { key: "Escape" } as never);
        fire("pointerup", 300, 0, now);
        expect(e.doc.history().undoDepth).toBe(depth);
      }
      expect(e.state().captions.length).toBe(1);
      expect(own()).toBeCloseTo(0, 6);
    }
  });
});
