import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState } from "../store/types";
import { selectedOf } from "../store/slices/selectionSlice";
import { addConversation } from "./ops";
import { inScope } from "./scope";
import { cardRect } from "../pageGl/conversationCard";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DOUBLE_CLICK_MS } from "../constants";
import { clickConversation } from "./cardPress";
import { arrowMoveOf, arrowMoves, type ArrowOwners } from "../utils/arrowMove";
import { dragSelection } from "../utils/dragSelection";
import { pressedSelected } from "../utils/dragCopy";
import { selectionCount } from "../utils/menuScope";
import { cardMiddle, conversationsIn, selectable } from "./selected";
import { pressCard, pressTab } from "./cardPress";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import "../parts/all";

// A conversation is selected by its card as the page's other things are, and moves with the rest of the selection - by the arrow keys
// and by a drag - as its tab drags it: its frame with its card, what lies inside left where it is, and what the card comes to cover eased
// off it to its left as the move ends (docs/CONVERSATIONS.md, *Selected and moved with the rest*). Known answers by hand.

/** A conversation put down 30 across and 14 high from the origin (1): its card from x 13.35 to 29.55, y 0.45 to 13.55, its middle at (21.45, 7). */
const FRAME = { x0: 0, y0: 0, x1: 30, y1: 14 };
/** One of the whole page (2), put down beside it: no card. */
const WHOLE = { x0: 40, y0: 0, x1: 70, y1: 14 };
const CARD = cardRect(FRAME)!;

/** `d` with two carbons, 1 and 2 (bond 3), their middle at (x, 7). */
const structureAt = (d: WorkspaceDocument, x: number): WorkspaceDocument => ({
  ...d,
  model: { atoms: [{ id: 1, el: "C", x: x - 0.75, y: 7, r: 0.3 }, { id: 2, el: "C", x: x + 0.75, y: 7, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] },
  nextId: 10,
});

/** A page with the conversation, one of the whole page, and two carbons with their middle at `x`. */
function page(x = 5) {
  const doc = createWorkspaceDocument();
  doc.reset(structureAt(addConversation(addConversation(doc.getState(), FRAME), WHOLE, true), x));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}
const frameOf = (st: EditorState, id = 1) => {
  const c = st.conversations.find((x) => x.id === id)!;
  return [c.x0, c.y0, c.x1, c.y1].map((v) => +v.toFixed(9));
};
const atomsX = (st: EditorState) => st.model.atoms.map((a) => +a.x.toFixed(9));

// (zoom 2: two pixels of the screen to a unit of the page, its y turned up)
const toWorld = (cx: number, cy: number) => ({ x: cx / 2, y: -cy / 2 });

// (a page with a window: pointer events, keys, frames and the next turn as the page has them)
let gone: (() => void) | null = null;
afterEach(() => {
  gone?.();
  gone = null;
});
function withWindow() {
  const w = new EventTarget() as EventTarget & { requestAnimationFrame: (f: () => void) => number; cancelAnimationFrame: (n: number) => void; setTimeout: typeof setTimeout };
  const frames = new Map<number, () => void>();
  let n = 0;
  w.requestAnimationFrame = (f) => (frames.set(++n, f), n);
  w.cancelAnimationFrame = (k) => void frames.delete(k);
  w.setTimeout = setTimeout;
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
const press = (x: number, y: number, more: Record<string, unknown> = {}) => ({ clientX: x, clientY: y, pointerId: 1, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...more });
const nextTurn = () => new Promise((r) => setTimeout(r, 0));

describe("a conversation is selected by its card", () => {
  it("has its card's middle as where a box takes it; one of the whole page has no card, and is never selected", () => {
    expect(cardMiddle({ id: 1, ...FRAME })).toEqual({ x: (CARD.x0 + CARD.x1) / 2, y: 7 });
    expect(cardMiddle({ id: 1, ...FRAME })!.x).toBeCloseTo(21.45, 9);
    expect(cardMiddle({ id: 1, ...FRAME })!.y).toBeCloseTo(7, 9);
    expect(cardMiddle({ id: 2, ...WHOLE, wholePage: true })).toBeNull();
    expect(selectable({ id: 2, ...WHOLE, wholePage: true })).toBe(false);
    const { st } = page();
    st().selectConversations([1, 2, 99]);
    expect([...st().selConversations]).toEqual([1]);
    st().selectAlone("conversation", 2);
    expect([...st().selConversations]).toEqual([1]);
  });

  it("is taken by Select All with the rest, let go of with the rest, and selected alone lets go of the rest", () => {
    const { st } = page();
    st().selectAll();
    expect([...st().selConversations]).toEqual([1]);
    expect([...st().sel.atoms].sort()).toEqual([1, 2]);
    st().clearSel();
    expect(st().selConversations.size).toBe(0);
    st().selectStructure(1);
    st().selectAlone("conversation", 1);
    expect([...st().selConversations]).toEqual([1]);
    expect(st().sel.atoms.size).toBe(0);
    // (and the other way: a thing selected alone lets the card go)
    st().selectAlone("atom", 1);
    expect(st().selConversations.size).toBe(0);
  });

  it("is the page's one selection: atoms chosen inside a 3D view let go of it, and it selected lets go of them", () => {
    const { store, st } = page();
    st().selectConversations([1]);
    store.setState({ chosen3d: { id: 7, atoms: [1], bonds: [] } } as Partial<EditorState>);
    expect(st().selConversations.size).toBe(0);
    st().selectConversations([1]);
    expect(st().chosen3d).toBeNull();
  });

  it("is something selected: what the keys act on, counted in the page's menu", () => {
    const { st } = page();
    st().selectConversations([1]);
    expect(selectedOf(st())).toEqual({ any: true, drawing: false });
    expect(selectionCount(st())).toBe("1 conversation");
    st().selectStructure(1);
    st().selectConversations([1], true);
    expect(selectionCount(st())).toBe("2 atoms, 1 bond, 1 conversation");
    expect(pressedSelected(st(), { kind: "conversation", id: 1 })).toBe(true);
    st().selectConversations([]);
    expect(pressedSelected(st(), { kind: "conversation", id: 1 })).toBe(false);
  });

  it("is let go of when the conversation is gone - an undo that takes it away", () => {
    const { doc, store, st } = page();
    doc.edit("put", (d) => addConversation(d, { x0: 0, y0: 30, x1: 30, y1: 44 }));
    const id = st().conversations[st().conversations.length - 1].id;
    st().selectConversations([1, id]);
    expect(st().selConversations.size).toBe(2);
    doc.undo();
    expect([...store.getState().selConversations]).toEqual([1]);
  });

  it("is taken by a box or a lasso round its card's middle - not by one round its frame's alone", () => {
    const { st } = page();
    const all = st().conversations;
    expect(conversationsIn(all, "box", [{ x: 21, y: 6 }, { x: 22, y: 8 }])).toEqual([1]);
    // (round the frame's middle, (15, 7), and the card's left edge: the card's middle is not in it)
    expect(conversationsIn(all, "box", [{ x: 10, y: 0 }, { x: 21.4, y: 14 }])).toEqual([]);
    expect(conversationsIn(all, "lasso", [{ x: 21, y: 6 }, { x: 23, y: 6 }, { x: 22, y: 9 }])).toEqual([1]);
    expect(conversationsIn(all, "lasso", [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 10, y: 14 }])).toEqual([]);
    // (round all: the whole page's never)
    expect(conversationsIn(all, "box", [{ x: -100, y: -100 }, { x: 100, y: 100 }])).toEqual([1]);
  });
});

describe("a press on its card", () => {
  it("clicked: selects it alone; Ctrl and a click add it to the selection and take it out again", () => {
    const fire = withWindow();
    const { store, st } = page();
    st().selectStructure(1);
    pressCard(store, toWorld, 1, press(46, -14) as PointerEvent, false);
    fire("pointerup", 46, -14);
    expect([...st().selConversations]).toEqual([1]);
    expect(st().sel.atoms.size).toBe(0);
    st().clearSel();
    st().selectStructure(1);
    pressCard(store, toWorld, 1, press(46, -14, { ctrlKey: true }) as PointerEvent, false);
    fire("pointerup", 46, -14, { ctrlKey: true });
    expect([...st().selConversations]).toEqual([1]);
    expect([...st().sel.atoms].sort()).toEqual([1, 2]);
    pressCard(store, toWorld, 1, press(46, -14, { ctrlKey: true }) as PointerEvent, false);
    fire("pointerup", 46, -14, { ctrlKey: true });
    expect(st().selConversations.size).toBe(0);
    expect([...st().sel.atoms].sort()).toEqual([1, 2]);
  });

  it("clicked, selected with more: it selected alone, as a file browser does; selected alone, a click changes nothing", async () => {
    const fire = withWindow();
    const { store, st } = page();
    st().selectStructure(1);
    st().selectConversations([1], true);
    pressCard(store, toWorld, 1, press(46, -14) as PointerEvent, false);
    fire("pointerup", 46, -14);
    expect([...st().selConversations]).toEqual([1]);
    expect(st().sel.atoms.size).toBe(0);
    // (a click again, past a double-click's reach: it stays selected alone, and is not read in the column)
    await new Promise((r) => setTimeout(r, DOUBLE_CLICK_MS + 20));
    const was = st().selConversations;
    pressCard(store, toWorld, 1, press(46, -14) as PointerEvent, false);
    fire("pointerup", 46, -14);
    expect(st().selConversations).toBe(was);
    expect(st().conversationShown).toBeNull();
  });

  it("double-clicked: read in the column - selected by the first click, read by the second; one of the column's at a time", () => {
    const fire = withWindow();
    const { store, st } = page();
    pressCard(store, toWorld, 1, press(46, -14) as PointerEvent, false);
    fire("pointerup", 46, -14);
    expect([[...st().selConversations], st().conversationShown]).toEqual([[1], null]);
    pressCard(store, toWorld, 1, press(46, -14) as PointerEvent, false);
    fire("pointerup", 46, -14);
    expect([[...st().selConversations], st().conversationShown, st().textsOpen]).toEqual([[1], 1, true]);
  });

  it("dragged, not selected: it selected alone and moved by as much as the pointer, as one step; selected with more, all of it moved", () => {
    const fire = withWindow();
    const { doc, store, st } = page();
    st().selectStructure(1);
    const depth = doc.history().undoDepth;
    pressCard(store, toWorld, 1, press(46, -14) as PointerEvent, false);
    fire("pointermove", 66, -14);
    fire("pointerup", 66, -14);
    // (20 pixels right at zoom 2: 10 along the page, the structure inside where it was)
    expect(frameOf(st())).toEqual([10, 0, 40, 14]);
    expect([...st().selConversations]).toEqual([1]);
    expect(st().sel.atoms.size).toBe(0);
    expect(atomsX(st())).toEqual([4.25, 5.75]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    // (with the structure selected too: both moved, 4 down the page)
    st().selectStructure(1);
    st().selectConversations([1], true);
    pressCard(store, toWorld, 1, press(46, -14) as PointerEvent, false);
    fire("pointermove", 46, -6);
    fire("pointerup", 46, -6);
    expect(frameOf(st())).toEqual([10, -4, 40, 10]);
    expect(st().model.atoms.map((a) => a.y)).toEqual([3, 3]);
  });
});

describe("a press on its tab", () => {
  it("with Ctrl: it added to the selection or taken out; not selected, the tab's own - its frame dragged alone, as before", () => {
    withWindow();
    const { store, st } = page();
    st().selectStructure(1);
    expect(pressTab(store, toWorld, 1, press(0, 0, { ctrlKey: true }), () => {}, false)).toBe(true);
    expect([...st().selConversations]).toEqual([1]);
    expect(st().sel.atoms.size).toBe(2);
    expect(pressTab(store, toWorld, 1, press(0, 0, { ctrlKey: true }), () => {}, false)).toBe(true);
    expect(st().selConversations.size).toBe(0);
    expect(pressTab(store, toWorld, 1, press(0, 0), () => {}, false)).toBe(false);
  });

  it("selected: a drag moves the selection; a click selects it alone, and a double-click reads it - never one click", () => {
    const fire = withWindow();
    const { store, st } = page();
    st().selectStructure(1);
    st().selectConversations([1], true);
    let read = 0;
    expect(pressTab(store, toWorld, 1, press(0, 0), () => (read += 1), false)).toBe(true);
    fire("pointermove", 10, 0);
    fire("pointerup", 10, 0);
    expect(frameOf(st())).toEqual([5, 0, 35, 14]);
    expect(atomsX(st())).toEqual([9.25, 10.75]);
    expect(read).toBe(0);
    pressTab(store, toWorld, 1, press(0, 0), () => (read += 1), false);
    fire("pointerup", 0, 0);
    expect([read, [...st().selConversations], st().sel.atoms.size]).toEqual([0, [1], 0]);
    pressTab(store, toWorld, 1, press(0, 0), () => (read += 1), false);
    fire("pointerup", 0, 0);
    expect([read, [...st().selConversations]]).toEqual([1, [1]]);
  });

  it("clicked, not selected: it selected alone, not read; one of the whole page, which has no card, is not selected but is read by a double-click", () => {
    const { store, st } = page();
    st().selectStructure(1);
    let read = 0;
    clickConversation(store, 1, () => (read += 1), 1000);
    expect([read, [...st().selConversations], st().sel.atoms.size]).toEqual([0, [1], 0]);
    st().clearSel();
    st().selectStructure(1);
    clickConversation(store, 2, () => (read += 1), 5000);
    expect([read, st().selConversations.size, st().sel.atoms.size]).toEqual([0, 0, 2]);
    clickConversation(store, 2, () => (read += 1), 5000 + DOUBLE_CLICK_MS);
    expect(read).toBe(1);
  });
});

describe("a double-click on its card or tab", () => {
  it("is two clicks on one conversation within DOUBLE_CLICK_MS; a third begins another; two on two conversations are none", () => {
    const { store } = page();
    const reads: number[] = [];
    const click = (id: number, at: number) => clickConversation(store, id, () => reads.push(at), at);
    click(1, 1000);
    click(1, 1000 + DOUBLE_CLICK_MS + 1);
    expect(reads).toEqual([]);
    click(1, 1000 + DOUBLE_CLICK_MS + 1 + DOUBLE_CLICK_MS);
    expect(reads).toEqual([1000 + 2 * DOUBLE_CLICK_MS + 1]);
    // (a third click soon after the double-click begins another pair: it reads nothing)
    click(1, 1000 + 2 * DOUBLE_CLICK_MS + 101);
    expect(reads).toHaveLength(1);
    click(1, 3000);
    expect(reads).toHaveLength(1);
    click(2, 3100);
    click(1, 3200);
    expect(reads).toHaveLength(1);
    // (each page its own: a click on another page's conversation makes no double-click here)
    const other = page();
    clickConversation(other.store, 1, () => reads.push(-1), 3300);
    click(1, 3400);
    expect(reads).toEqual([1000 + 2 * DOUBLE_CLICK_MS + 1, 3400]);
  });
});

describe("the column", () => {
  it("shows a conversation only when it is opened there: a conversation put down from Quick Add is not read in it", () => {
    // (Quick Add's conversation, as each of its icons, is put down by utils/quickAddPut: read as written - added, and nothing read)
    const put = readFileSync(join(__dirname, "../utils/quickAddPut.ts"), "utf8");
    const quickAdd = put.match(/case "conversation": \{[\s\S]*?\n {4}\}/)?.[0] ?? "";
    expect(quickAdd).toMatch(/st\.addConversation\(/);
    expect(quickAdd).not.toMatch(/readConversation|showText|showPdf/);
    // (its tab, not selected, clicked: as its card is - selected alone, read only by a double-click; the tab is drawn by WebGL, its
    //  presses handed on by the page's regions: read as written)
    const frames = readFileSync(join(__dirname, "./ConversationFrames.tsx"), "utf8");
    const tab = frames.match(/tabDown: \(key, e\) => \{[\s\S]*?\n {10}\},/)?.[0] ?? "";
    expect(tab).toMatch(/!moved\)?\s*(?:&&\s*)?clickConversation\(store, c\.id, \(\) => store\.getState\(\)\.readConversation\(c\.id\)\)/);
    expect(tab).not.toMatch(/!moved\)?\s*(?:&&\s*)?store\.getState\(\)\.readConversation/);
    // (a conversation added by the store: nothing in the column)
    const { st } = page();
    expect(st().addConversation({ x0: 0, y0: 30, x1: 30, y1: 44 })).toBe(3);
    expect([st().conversationShown, st().textsOpen]).toEqual([null, false]);
  });
});

describe("moved by the arrow keys", () => {
  it("moves its frame with its card a step each press, a hold as one undo step - what lies inside left where it is", () => {
    const { doc, store, st } = page();
    st().selectConversations([1]);
    const depth = doc.history().undoDepth;
    const keys = arrowMoves(store, toWorld);
    keys.press("ArrowRight", { x: 1, y: 0 });
    for (let n = 0; n < 5; n++) keys.press("ArrowRight", { x: 1, y: 0 }, true);
    keys.up("ArrowRight");
    // (six pixels at zoom 2: 3 along the page)
    expect(frameOf(st())).toEqual([3, 0, 33, 14]);
    const card = cardRect(st().conversations[0])!;
    expect(+(card.x0 - CARD.x0).toFixed(9)).toBe(3);
    expect(atomsX(st())).toEqual([4.25, 5.75]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(frameOf(store.getState())).toEqual([0, 0, 30, 14]);
    // (ten pixels with Shift: 5 up the page)
    keys.press("ArrowUp", { x: 0, y: -10 });
    keys.up("ArrowUp");
    expect(frameOf(st())).toEqual([0, 5, 30, 19]);
  });

  it("changes what the conversation sees as its tab's drag does, no more: what the card comes to cover eased off it to its left, as the move ends", () => {
    // (two carbons with their middle at 31, right of the frame: the frame and card moved 2 right, the card covers them)
    const viaKeys = page(31);
    viaKeys.st().selectConversations([1]);
    expect(inScope(viaKeys.doc.getState(), { frame: FRAME }).structure).toEqual([]);
    const depth = viaKeys.doc.history().undoDepth;
    const keys = arrowMoves(viaKeys.store, toWorld);
    keys.press("ArrowRight", { x: 1, y: 0 });
    for (let n = 0; n < 3; n++) keys.press("ArrowRight", { x: 1, y: 0 }, true);
    // (while held: not yet eased - it lies on the card, unseen, as under a tab's drag still held)
    expect(atomsX(viaKeys.st())).toEqual([30.25, 31.75]);
    keys.up("ArrowRight");
    const moved = viaKeys.st().conversations[0];
    expect(frameOf(viaKeys.st())).toEqual([2, 0, 32, 14]);
    // (eased: its right edge a padding left of the card, inside the frame - one undo step with the move)
    expect(Math.max(...atomsX(viaKeys.st()))).toBeLessThan(cardRect(moved)!.x0);
    expect(inScope(viaKeys.doc.getState(), { frame: moved }).structure).toEqual([1]);
    expect(viaKeys.doc.history().undoDepth).toBe(depth + 1);

    // (the same page, the frame dragged 2 right by its tab - the move, then the frames settled from the page as it was pressed)
    const viaTab = page(31);
    const down = viaTab.doc.getState();
    viaTab.st().moveConversation(1, 2, 0, "tab");
    viaTab.st().settleFrames(down);
    expect(viaKeys.doc.getState().conversations).toEqual(viaTab.doc.getState().conversations);
    expect(viaKeys.doc.getState().model).toEqual(viaTab.doc.getState().model);

    // (undone: the frame and the structure back where they were, in one step)
    viaKeys.doc.undo();
    expect(frameOf(viaKeys.store.getState())).toEqual([0, 0, 30, 14]);
    expect(atomsX(viaKeys.store.getState())).toEqual([30.25, 31.75]);
  });

  it("leaves what lies inside where it is, and eases nothing, where the card covers nothing", () => {
    const { doc, store, st } = page(5);
    st().selectConversations([1]);
    const keys = arrowMoves(store, toWorld);
    keys.press("ArrowLeft", { x: -10, y: 0 });
    keys.up("ArrowLeft");
    expect(frameOf(st())).toEqual([-5, 0, 25, 14]);
    expect(atomsX(st())).toEqual([4.25, 5.75]);
    expect(inScope(doc.getState(), { frame: st().conversations[0] }).structure).toEqual([1]);
  });

  it("leaves the arrows to the card's own message box while it is typed in", () => {
    const owners: ArrowOwners = { selected: true, busy: false, menuOpen: false, presenting: false, pdfUnderPointer: false, pdfSelected: false };
    const box = { tagName: "TEXTAREA", closest: () => null };
    expect(arrowMoveOf({ key: "ArrowLeft", target: box as never }, owners)).toBeNull();
    expect(arrowMoveOf({ key: "ArrowLeft" }, owners)).toEqual({ x: -1, y: 0 });
  });
});

describe("dragged with the selection", () => {
  it("lands, the guides held off, as the arrows put it, and as its tab's drag does: the card's cover eased as the pointer is let go", async () => {
    const fire = withWindow();
    const { doc, store, st } = page(31);
    const stop = st().watchFrames();
    st().selectConversations([1]);
    fire("pointerdown", 0, 0);
    dragSelection(store, toWorld, { x: 0, y: 0 }, () => {});
    // (the guides held off - Alt, or Cmd on a Mac: guided, its frame's right would line up with the structure's right, 0.25 short)
    // (past a click's wobble, and back to 2 units to the right of where it was)
    fire("pointermove", 10, 0, IS_MAC ? { metaKey: true } : { altKey: true });
    fire("pointermove", 4, 0, IS_MAC ? { metaKey: true } : { altKey: true });
    fire("pointerup", 4, 0);
    await nextTurn();
    stop();
    const viaTab = page(31);
    const down = viaTab.doc.getState();
    viaTab.st().moveConversation(1, 2, 0, "tab");
    viaTab.st().settleFrames(down);
    expect(doc.getState().conversations).toEqual(viaTab.doc.getState().conversations);
    expect(doc.getState().model).toEqual(viaTab.doc.getState().model);
    expect(inScope(doc.getState(), { frame: st().conversations[0] }).structure).toEqual([1]);
  });
});

describe("deleted with the selection", () => {
  it("is taken away by Delete with the rest, in one step - but not one whose turn is running, which stays selected", () => {
    const { doc, store, st } = page();
    st().selectConversations([1]);
    st().deleteSelection();
    expect(st().conversations.map((c) => c.id)).toEqual([2]);
    expect(st().selConversations.size).toBe(0);
    doc.undo();
    expect(store.getState().conversations.map((c) => c.id)).toEqual([1, 2]);
    st().selectAll();
    store.setState({ talking: { 1: { running: true } } } as unknown as Partial<EditorState>);
    st().deleteSelection();
    expect(st().conversations.map((c) => c.id)).toEqual([1, 2]);
    expect(st().model.atoms.length).toBe(0);
    expect([...st().selConversations]).toEqual([1]);
  });

  it("is never pasted: a paste lets the card go, what is pasted alone selected", () => {
    const { st } = page();
    st().selectConversations([1]);
    st().pasteModel({ atoms: [{ id: 1, el: "C", x: 50, y: 50 }], bonds: [] } as never);
    expect(st().selConversations.size).toBe(0);
    expect(st().sel.atoms.size).toBe(1);
    expect(st().conversations.length).toBe(2);
  });
});
