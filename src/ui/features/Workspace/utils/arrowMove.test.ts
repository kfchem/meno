import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState, Model } from "../store/types";
import { movedByKeys } from "../components/buttonHeld";
import { pressHeld } from "../components/pressHeld";
import { ARROW_STEP_PX, arrowMoveOf, arrowMoves, arrowsSelected, type ArrowOwners } from "./arrowMove";
import { selectionMover } from "./dragSelection";
import { addConversation } from "../conversation/ops";
import { inScope } from "../conversation/scope";
import { cardRect } from "../pageGl/conversationCard";
import { addSet } from "../workflow/model";
import { structureBox } from "../workflow/fitFrames";
import { SET_PAD } from "../workflow/look";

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
    // (far from the rest: nothing lies on its frame - a move's settle would ease what was moved onto it out of it, *as a drag is let go* below)
    sets: [{ id: 32, x0: 60, x1: 62, y0: 2, y1: 4 }],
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

describe("as a drag is let go: the frames settled as the move ends", () => {
  // (two carbons, 1 and 2 (bond 11), from x 10 to 11.3 about y 7; another (3) far off. Moved 4 right - eight presses at zoom 2 - they
  //  come to lie from x 14 to 15.3: on the card of a conversation put down 0..30 x 0..14 (its card from x 13.35, its middle there), or
  //  over the left edge of a set's frame from x 15, their middle left of it. Whatever is selected, the move ended is settled as a drag
  //  of it by as much is as it is let go: from the page as it began (store `settleFrames`), in its one undo step.)
  const PAIR: Model = { atoms: [atom(1, 10, 7), atom(2, 11.3, 7.75), atom(3, 80, 80)], bonds: [{ id: 11, a: 1, b: 2, order: 1 }] };
  const FRAME = { x0: 0, y0: 0, x1: 30, y1: 14 };
  const onCard = () => page({ model: PAIR, ...{ conversations: addConversation(createWorkspaceDocument().getState(), FRAME).conversations } });
  const onSet = () => page({ model: PAIR, sets: addSet(createWorkspaceDocument().getState(), { x0: 15, y0: 0, x1: 30, y1: 14 }).sets });
  const PAIR_SEL = { sel: { atoms: new Set([1, 2]), bonds: new Set([11]) } } as Partial<EditorState>;
  /** The pair's box, as the frames are settled by it (workflow/fitFrames `structureBox`). */
  const box = (st: EditorState) => structureBox(st.model, new Map(st.model.atoms.map((a) => [a.id, a])), [1, 2]);
  const xs = (st: EditorState) => st.model.atoms.map((a) => +a.x.toFixed(9));
  const frameOf = (f: { x0: number; y0: number; x1: number; y1: number }) => [f.x0, f.y0, f.x1, f.y1];
  /** Eight presses of Right, held: 4 along the page. */
  const fourRight = (keys: ReturnType<typeof arrowMoves>) => {
    keys.press("ArrowRight", { x: 1, y: 0 });
    for (let n = 0; n < 7; n++) keys.press("ArrowRight", { x: 1, y: 0 }, true);
  };
  /** The same page dragged by as much: the selection moved, and let go - the mover settled, then the frames from the page as it was pressed. */
  const dragged = (made: () => ReturnType<typeof page>) => {
    const { doc, store, st } = made();
    store.setState(PAIR_SEL);
    const down = doc.getState();
    const mover = selectionMover(store, "drag");
    mover.to(4, 0);
    mover.settle();
    st().settleFrames(down);
    return doc.getState();
  };
  /** A window whose frames come when asked: what waits two frames waits for two calls. */
  function withFrames() {
    const waiting: (() => void)[] = [];
    (globalThis as { window?: unknown }).window = { requestAnimationFrame: (f: () => void) => waiting.push(f) };
    return () => waiting.splice(0).forEach((f) => f());
  }

  it("eases a structure moved onto a conversation's card off it, to just left of the card - as a drag let go there does", () => {
    const { doc, store, st } = onCard();
    store.setState(PAIR_SEL);
    const card = cardRect(FRAME)!;
    const depth = doc.history().undoDepth;
    const keys = arrowMoves(store, toWorld);
    fourRight(keys);
    // (held: on the card, not yet eased - as under a drag still held)
    expect(xs(st())).toEqual([14, 15.3, 80]);
    keys.up("ArrowRight");
    // (let go: its box's right edge a set's padding left of the card, no higher or lower; what was not moved where it was)
    expect(+box(st()).x1.toFixed(9)).toBe(+(card.x0 - SET_PAD).toFixed(9));
    expect(st().model.atoms.map((a) => a.y)).toEqual([7, 7.75, 80]);
    expect(xs(st())[2]).toBe(80);
    // (the conversation sees it, as it does what a drag lets go on its card)
    expect(inScope(doc.getState(), { frame: FRAME }).structure).toEqual([1]);
    expect(doc.getState().model).toEqual(dragged(onCard).model);
    // (one step: one undo, and it is where it was)
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(xs(store.getState())).toEqual([10, 11.3, 80]);
  });

  it("eases a structure moved over a set's frame out of it, by the least way - as a drag let go there does", () => {
    const { doc, store, st } = onSet();
    store.setState(PAIR_SEL);
    const keys = arrowMoves(store, toWorld);
    fourRight(keys);
    expect(xs(st())).toEqual([14, 15.3, 80]);
    keys.up("ArrowRight");
    // (out to its left - the least of the four ways: its box's right edge a padding left of the frame; not the set's, its middle outside it)
    expect(+box(st()).x1.toFixed(9)).toBe(+(15 - SET_PAD).toFixed(9));
    expect(st().model.atoms.map((a) => a.y)).toEqual([7, 7.75, 80]);
    expect(st().sets[0].members ?? []).toEqual([]);
    expect(frameOf(st().sets[0])).toEqual([15, 0, 30, 14]);
    expect(doc.getState().model).toEqual(dragged(onSet).model);
    expect(doc.getState().sets).toEqual(dragged(onSet).sets);
  });

  it("settles once the last step is drawn, as what moves stops following at once: what the settle moves goes over to its place", () => {
    const frame = withFrames();
    const { doc, store, st } = onCard();
    store.setState(PAIR_SEL);
    const depth = doc.history().undoDepth;
    const keys = arrowMoves(store, toWorld);
    fourRight(keys);
    // (how the moves are shown as the settle is made: at once, or gone over to)
    const atOnce: boolean[] = [];
    const stop = store.subscribe((s, was) => void (s.model !== was.model && atOnce.push(movedByKeys())));
    keys.up("ArrowRight");
    expect(xs(st())).toEqual([14, 15.3, 80]);
    frame();
    expect(xs(st())).toEqual([14, 15.3, 80]);
    expect(movedByKeys()).toBe(true);
    frame();
    stop();
    expect(xs(st())).toEqual(xs(dragged(onCard) as never));
    expect(atOnce).toEqual([false]);
    expect(movedByKeys()).toBe(false);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("settles a move ended by something else at once, before it acts - another key, a press, the window left - in the move's step", () => {
    const frame = withFrames();
    const { doc, store, st } = onCard();
    store.setState(PAIR_SEL);
    const depth = doc.history().undoDepth;
    const keys = arrowMoves(store, toWorld);
    fourRight(keys);
    // (Shift keeps the move going: nothing settled yet)
    keys.keyDown("Shift");
    expect(xs(st())).toEqual([14, 15.3, 80]);
    // (another key - Delete, say - ends it: settled before it acts)
    keys.keyDown("Delete");
    expect(xs(st())).toEqual(xs(dragged(onCard) as never));
    expect(doc.history().undoDepth).toBe(depth + 1);
    // (and one let go, its settle waiting for its step to be drawn: settled as another key, or a press, comes)
    fourRight(keys);
    keys.up("ArrowRight");
    keys.keyDown("Delete");
    const eased = +(cardRect(FRAME)!.x0 - SET_PAD).toFixed(9);
    expect(+box(st()).x1.toFixed(9)).toBe(eased);
    expect(doc.history().undoDepth).toBe(depth + 2);
    fourRight(keys);
    keys.up("ArrowRight");
    keys.end();
    expect(+box(st()).x1.toFixed(9)).toBe(eased);
    expect(doc.history().undoDepth).toBe(depth + 3);
    doc.undo();
    doc.undo();
    doc.undo();
    expect(xs(store.getState())).toEqual([10, 11.3, 80]);
    frame();
    frame();
  });

  it("settles a move ended as a fresh press of an arrow begins another, first, in its own step: the next moves the page settled", () => {
    const frame = withFrames();
    const { doc, store, st } = onCard();
    store.setState(PAIR_SEL);
    const depth = doc.history().undoDepth;
    const keys = arrowMoves(store, toWorld);
    fourRight(keys);
    keys.up("ArrowRight");
    const settled = xs(dragged(onCard) as never);
    keys.press("ArrowUp", { x: 0, y: -1 });
    keys.end();
    // (settled, then moved half a unit up)
    expect(xs(st())).toEqual(settled);
    expect(st().model.atoms.map((a) => +a.y.toFixed(9))).toEqual([7.5, 8.25, 80]);
    expect(doc.history().undoDepth).toBe(depth + 2);
    doc.undo();
    expect(xs(store.getState())).toEqual(settled);
    expect(store.getState().model.atoms.map((a) => a.y)).toEqual([7, 7.75, 80]);
    frame();
    frame();
  });
});
