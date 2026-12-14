import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, Model } from "../store/types";
import { movedByKeys } from "../components/buttonHeld";
import { pressHeld } from "../components/pressHeld";
import { ARROW_STEP_PX, arrowMoveOf, arrowMoves, arrowsSelected, type ArrowOwners } from "./arrowMove";

// The arrow keys move what is selected on the page, as a drag of it does (docs/EDITOR-2D.md, *Moving by the arrow keys*): a pixel of
// the screen at any zoom, ten with Shift; a press, or a hold until the last arrow comes up, one undo step; never the keys another has.
// Known answers by hand: a page at zoom 2 (two pixels of the screen to a unit of the page), the page's y up and the screen's down.

const ZOOM = 2;
/** The screen's point on the page: at zoom 2, y turned up. */
const toWorld = (cx: number, cy: number) => ({ x: 10 + cx / ZOOM, y: 20 - cy / ZOOM });

const atom = (id: number, x: number, y: number) => ({ id, x, y, r: 0.9, el: "C" });
/** Ethane, C1-C2, bond 11; and an atom far off (3) not selected. */
const ETHANE: Model = { atoms: [atom(1, 0, 0), atom(2, 1.3, 0.75), atom(3, 9, 9)], bonds: [{ id: 11, a: 1, b: 2, order: 1 }] };

function page(more: Record<string, unknown> = {}) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: ETHANE, nextId: 100, ...more } as never);
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}
const at = (st: EditorState, id: number) => {
  const a = st.model.atoms.find((x) => x.id === id)!;
  return { x: +a.x.toFixed(9), y: +a.y.toFixed(9) };
};

// (frames: none come in a test, so what is let go two frames on is let go at once)
afterEach(() => void delete (globalThis as { window?: unknown }).window);

describe("the step", () => {
  const owners: ArrowOwners = { selected: true, busy: false, menuOpen: false, presenting: false, pdfUnderPointer: false, pdfSelected: false };
  it("is a pixel of the screen each way, ten with Shift", () => {
    expect(arrowMoveOf({ key: "ArrowRight" }, owners)).toEqual({ x: 1, y: 0 });
    expect(arrowMoveOf({ key: "ArrowLeft" }, owners)).toEqual({ x: -1, y: 0 });
    expect(arrowMoveOf({ key: "ArrowUp" }, owners)).toEqual({ x: 0, y: -1 });
    expect(arrowMoveOf({ key: "ArrowDown" }, owners)).toEqual({ x: 0, y: 1 });
    expect(arrowMoveOf({ key: "ArrowDown", shiftKey: true }, owners)).toEqual({ x: 0, y: 10 });
    expect(ARROW_STEP_PX).toEqual({ alone: 1, shift: 10 });
  });

  it("moves the selection 1/zoom of the page each press, and 10/zoom with Shift - the same on the screen at any zoom", () => {
    const { store, st } = page();
    store.setState({ sel: { atoms: new Set([1, 2]), bonds: new Set([11]) } } as Partial<EditorState>);
    const keys = arrowMoves(store, toWorld);
    keys.press("ArrowRight", { x: 1, y: 0 });
    keys.up("ArrowRight");
    expect(at(st(), 1)).toEqual({ x: 0.5, y: 0 });
    expect(at(st(), 2)).toEqual({ x: 1.8, y: 0.75 });
    // (up on the screen is up the page)
    keys.press("ArrowUp", { x: 0, y: -10 });
    keys.up("ArrowUp");
    expect(at(st(), 1)).toEqual({ x: 0.5, y: 5 });
    // (and what is not selected stays)
    expect(at(st(), 3)).toEqual({ x: 9, y: 9 });
  });
});

describe("undo", () => {
  it("takes back a press as one step, and a hold - the key given again and again - as one step too", () => {
    const { doc, store, st } = page();
    store.setState({ sel: { atoms: new Set([1, 2]), bonds: new Set([11]) } } as Partial<EditorState>);
    const keys = arrowMoves(store, toWorld);
    const depth = doc.history().undoDepth;
    keys.press("ArrowRight", { x: 1, y: 0 });
    for (let n = 0; n < 9; n++) keys.press("ArrowRight", { x: 1, y: 0 }, true);
    // (Up pressed while Right is held: the same hold)
    keys.press("ArrowUp", { x: 0, y: -1 });
    keys.up("ArrowRight");
    keys.up("ArrowUp");
    expect(at(st(), 1)).toEqual({ x: 5, y: 0.5 });
    expect(doc.history().undoDepth).toBe(depth + 1);
    // (a press after: a step of its own)
    keys.press("ArrowLeft", { x: -1, y: 0 });
    keys.up("ArrowLeft");
    expect(doc.history().undoDepth).toBe(depth + 2);
    doc.undo();
    expect(at(st(), 1)).toEqual({ x: 5, y: 0.5 });
    doc.undo();
    expect(at(st(), 1)).toEqual({ x: 0, y: 0 });
  });

  it("makes a fresh press of a key held already - its coming up never heard - a step of its own", () => {
    const { doc, store } = page();
    store.setState({ sel: { atoms: new Set([1]), bonds: new Set() } } as Partial<EditorState>);
    const keys = arrowMoves(store, toWorld);
    const depth = doc.history().undoDepth;
    keys.press("ArrowRight", { x: 1, y: 0 });
    keys.press("ArrowRight", { x: 1, y: 0 });
    keys.end();
    expect(doc.history().undoDepth).toBe(depth + 2);
  });

  it("has what moves follow at once while the keys move it, as a drag has", () => {
    const { store } = page();
    store.setState({ sel: { atoms: new Set([1]), bonds: new Set() } } as Partial<EditorState>);
    const keys = arrowMoves(store, toWorld);
    expect(pressHeld()).toBe(false);
    keys.press("ArrowRight", { x: 1, y: 0 });
    expect(movedByKeys()).toBe(true);
    expect(pressHeld()).toBe(true);
    keys.up("ArrowRight");
    expect(movedByKeys()).toBe(false);
  });
});

describe("who has the arrows", () => {
  const free: ArrowOwners = { selected: true, busy: false, menuOpen: false, presenting: false, pdfUnderPointer: false, pdfSelected: false };
  const el = (tagName: string, more: Record<string, unknown> = {}) => ({ tagName, closest: () => null, ...more });
  const inside = (role: string) => ({ tagName: "BUTTON", closest: (s: string) => (s.includes(`[role="${role}"]`) ? {} : null) });
  const cases: [string, Parameters<typeof arrowMoveOf>[0], Partial<ArrowOwners>][] = [
    ["a field typed in", { key: "ArrowLeft", target: el("INPUT") }, {}],
    ["a text area", { key: "ArrowUp", target: el("TEXTAREA") }, {}],
    ["words written on the page", { key: "ArrowUp", target: el("DIV", { isContentEditable: true }) }, {}],
    ["a list with the keys", { key: "ArrowDown", target: inside("listbox") }, {}],
    ["a menu with the keys", { key: "ArrowDown", target: inside("menu") }, {}],
    ["a set of choices with the keys", { key: "ArrowRight", target: inside("radiogroup") }, {}],
    ["a menu open", { key: "ArrowRight" }, { menuOpen: true }],
    ["a gesture under way", { key: "ArrowRight" }, { busy: true }],
    ["a talk", { key: "ArrowRight" }, { presenting: true }],
    ["a PDF under the pointer: Left turns its page", { key: "ArrowLeft" }, { pdfUnderPointer: true }],
    ["a PDF under the pointer: Right turns its page", { key: "ArrowRight" }, { pdfUnderPointer: true }],
    ["a conversation's card: Alt and the arrows scroll it", { key: "ArrowUp", altKey: true }, {}],
    ["Back: Alt and Left", { key: "ArrowLeft", altKey: true }, {}],
    ["Ctrl held", { key: "ArrowUp", ctrlKey: true }, {}],
    ["Cmd held", { key: "ArrowUp", metaKey: true }, {}],
    ["a key taken already", { key: "ArrowUp", defaultPrevented: true }, {}],
    ["nothing selected", { key: "ArrowUp" }, { selected: false }],
  ];
  it.each(cases)("leaves the arrows to %s", (_, e, owners) => {
    expect(arrowMoveOf(e, { ...free, ...owners })).toBeNull();
  });
  it("takes Up and Down over a PDF, which turns its pages by Left and Right only", () => {
    expect(arrowMoveOf({ key: "ArrowDown" }, { ...free, pdfUnderPointer: true })).toEqual({ x: 0, y: 1 });
  });
  it("takes Left and Right too over a PDF that is selected: they move it", () => {
    expect(arrowMoveOf({ key: "ArrowLeft" }, { ...free, pdfUnderPointer: true, pdfSelected: true })).toEqual({ x: -1, y: 0 });
    expect(arrowMoveOf({ key: "ArrowRight", shiftKey: true }, { ...free, pdfUnderPointer: true, pdfSelected: true })).toEqual({ x: 10, y: 0 });
  });
  it("counts atoms chosen inside a 3D view as something selected, and nothing chosen as nothing", () => {
    const { store, st } = page();
    expect(arrowsSelected(st())).toBe(false);
    store.setState({ chosen3d: { id: 30, atoms: [1], bonds: [] } } as Partial<EditorState>);
    expect(arrowsSelected(st())).toBe(true);
  });
  it("takes them from a button, or the canvas, with something selected", () => {
    expect(arrowMoveOf({ key: "ArrowUp", target: el("BUTTON") }, free)).toEqual({ x: 0, y: -1 });
    expect(arrowMoveOf({ key: "ArrowUp", target: el("CANVAS") }, free)).toEqual({ x: 0, y: -1 });
  });
});

describe("every kind on the page", () => {
  // (one of each, at a place known; each selected alone and moved a pixel right and a pixel up: 0.5 right and 0.5 up the page)
  const ONE = {
    arrows: [{ id: 21, x: 1, y: 2, angle: 0, length: 3 }],
    pluses: [{ id: 22, x: 1, y: 2 }],
    captions: [{ id: 23, x: 1, y: 2, text: "heat" }],
    pictures: [{ id: 24, x: 1, y: 2, w: 4, h: 3, src: "" }],
    texts: [{ id: 25, name: "notes", body: "", at: { x: 1, y: 2 } }],
    pdfs: [{ id: 26, x: 1, y: 2, page: 0, pages: [{ w: 4, h: 3 }], sha256: "0", name: "a.pdf" }],
    slides: [{ id: 27, x: 1, y: 2, w: 16, h: 9 }],
    shapes: [{ id: 28, kind: "rect", x0: 1, y0: 2, x1: 3, y1: 4 }],
    inks: [{ id: 29, pen: 0, strokes: [{ points: [1, 2, 0.5, 3, 4, 0.5] }] }],
    molecules3d: [{ id: 30, at: { x: 1, y: 2 }, atoms: [{ id: 1, el: "C", x: 0.1, y: 0.2, z: 0.3 }], bonds: [] }],
    steps: [{ id: 31, x: 1, y: 2, kind: "conformers" }],
    sets: [{ id: 32, x0: 1, x1: 3, y0: 2, y1: 4 }],
    cycles: [{ id: 33, x: 1, y: 2, r: 3 }],
    // (far from the rest: its card covers none of it)
    conversations: [{ id: 34, x0: 100, y0: 2, x1: 130, y1: 16, rights: { read: true, propose: false }, said: [], sent: [] }],
  };
  type Kind = { sel: Partial<EditorState>; where: (st: EditorState) => { x: number; y: number } };
  const by = <T extends { id: number }>(xs: readonly T[] | undefined, id: number) => xs!.find((x) => x.id === id)!;
  const KINDS: Record<string, Kind> = {
    "a structure": { sel: { sel: { atoms: new Set([1, 2]), bonds: new Set([11]) } }, where: (st) => at(st, 1) },
    "a bond alone, its atoms with it": { sel: { sel: { atoms: new Set(), bonds: new Set([11]) } }, where: (st) => at(st, 2) },
    "an arrow": { sel: { selArrows: new Set([21]) }, where: (st) => by(st.arrows, 21) },
    'a "+" sign': { sel: { selPluses: new Set([22]) }, where: (st) => by(st.pluses, 22) },
    words: { sel: { selCaptions: new Set([23]) }, where: (st) => by(st.captions, 23) },
    "a picture": { sel: { selPictures: new Set([24]) }, where: (st) => by(st.pictures, 24) },
    "a text's sheet": { sel: { selTexts: new Set([25]) }, where: (st) => by(st.texts, 25).at! },
    "a PDF": { sel: { selPdfs: new Set([26]) }, where: (st) => by(st.pdfs, 26) },
    "a slide": { sel: { selSlides: new Set([27]) }, where: (st) => by(st.slides, 27) },
    "a shape": { sel: { selShapes: new Set([28]) }, where: (st) => ({ x: by(st.shapes, 28).x0, y: by(st.shapes, 28).y0 }) },
    "writing by hand": { sel: { selInks: new Set([29]) }, where: (st) => ({ x: by(st.inks, 29).strokes[0].points[0], y: by(st.inks, 29).strokes[0].points[1] }) },
    "a molecule in 3D": { sel: { sel3d: new Set([30]) }, where: (st) => by(st.molecules3d, 30).at },
    "a workflow's step": { sel: { selFlow: { sets: new Set(), steps: new Set([31]) } }, where: (st) => by(st.steps, 31) },
    "a workflow's set (its frame)": { sel: { selFlow: { sets: new Set([32]), steps: new Set() } }, where: (st) => ({ x: by(st.sets, 32).x0, y: by(st.sets, 32).y0 }) },
    "a catalytic cycle": { sel: { selCycles: new Set([33]) }, where: (st) => by(st.cycles, 33) },
    "a conversation, by its card (its frame)": { sel: { selConversations: new Set([34]) }, where: (st) => ({ x: by(st.conversations, 34).x0, y: by(st.conversations, 34).y0 }) },
    "atoms chosen inside a 3D view: the view whole": { sel: { chosen3d: { id: 30, atoms: [1], bonds: [] } }, where: (st) => by(st.molecules3d, 30).at },
  };
  it.each(Object.keys(KINDS))("moves %s, as one step", (name) => {
    const kind = KINDS[name];
    const { doc, store, st } = page(ONE);
    store.setState(kind.sel);
    const was = kind.where(st());
    const depth = doc.history().undoDepth;
    const keys = arrowMoves(store, toWorld);
    keys.press("ArrowRight", { x: 1, y: 0 });
    keys.press("ArrowUp", { x: 0, y: -1 });
    keys.up("ArrowRight");
    keys.up("ArrowUp");
    const now = kind.where(st());
    expect({ x: +(now.x - was.x).toFixed(9), y: +(now.y - was.y).toFixed(9) }).toEqual({ x: 0.5, y: 0.5 });
    expect(doc.history().undoDepth).toBe(depth + 1);
    // (a 3D view moved on the page alone: its 3D coordinates as they were)
    expect(st().molecules3d.find((m) => m.id === 30)!.atoms).toEqual(ONE.molecules3d[0].atoms);
  });
});
