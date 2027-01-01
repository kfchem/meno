import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState } from "../store/types";
import { onceFree } from "../store/gesture";
import { guidedAlone, guideMove } from "./guiding";
import { PAGE_PX } from "./pageScale";

// A step, a set or a conversation dragged by its tab, by itself, as its tab drags it (components/Workflow2D, conversation/
// ConversationFrames): it goes as the pointer does, lined up with what is near; a key pressed or let go as it is held still puts it
// where that key says at once; one undo puts it back; let go, the keys are no longer listened to (docs/PRESENTING.md, *Guides*).

const PX = PAGE_PX;
// (the view at its first zoom: a pixel of the screen a page pixel)
const world = (cx: number, cy: number) => ({ x: cx * PX, y: cy * PX });

let gone: (() => void) | null = null;
afterEach(() => {
  gone?.();
  gone = null;
});
/** A window to drag on, its key listeners counted: the keys pressed and let go, as the page has them. */
function withWindow() {
  const w = new EventTarget();
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "boolean" ? { capture: o } : (o as AddEventListenerOptions | undefined));
  let listening = 0;
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => (type.startsWith("key") && listening++, add(type, f, opts(o)));
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => (type.startsWith("key") && listening--, take(type, f, opts(o)));
  (globalThis as { window?: unknown }).window = w;
  gone = () => delete (globalThis as { window?: unknown }).window;
  const key = (type: "keydown" | "keyup", more: Record<string, unknown>) => w.dispatchEvent(Object.assign(new Event(type), { key: "Shift", shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...more }));
  return { key, listening: () => listening };
}

const pointer = (x: number, y: number, more: object = {}) => ({ clientX: x, clientY: y, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, ...more }) as PointerEvent;

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  // (a step's card at 10 across, 7.8 wide; the set it gives, beside it, its top as the card's; and a box below, from 11.4 to 13.4)
  store.getState().addShape({ kind: "rect", x0: 11.4, y0: -20, x1: 13.4, y1: -16 });
  store.getState().addStep("filter", "meno", 10, 0.1);
  const id = store.getState().steps[0].id;
  return { doc, store, id, st: () => store.getState() as EditorState };
}

/** The step's card dragged as its card drags it: each place it is put, one step of the page's history for the whole drag. */
function dragStep(store: ReturnType<typeof page>["store"], id: number) {
  const s = store.getState().steps.find((x) => x.id === id)!;
  const gesture = "drag";
  const puts: { x: number; y: number }[] = [];
  const g = guidedAlone(store, world, { x: 0, y: 0 }, { step: id }, (by) => {
    puts.push(by);
    store.getState().moveStep(id, s.x + by.x, s.y + by.y, gesture);
  });
  return { g, puts };
}

describe("a step's card dragged by itself", () => {
  it("lines up with the box as it goes, shown; let go, the lines go and one undo puts it back", () => {
    withWindow();
    const { doc, store, id, st } = page();
    const depth = doc.history().undoDepth;
    const { g } = dragStep(store, id);
    // (40 pixels right: 1.5 in the page's units - its left 0.1 past the box's, 2.7 pixels: taken back onto it)
    g.move(pointer(40, 0));
    expect(st().steps[0].x).toBeCloseTo(11.4, 12);
    expect(st().steps[0].y).toBeCloseTo(0.1, 12);
    expect(st().guides?.lines.length).toBeGreaterThan(0);
    // (80 pixels: 3, nothing near across - as the pointer)
    g.move(pointer(80, 0));
    g.end();
    expect(st().guides).toBeNull();
    expect(st().steps[0].x).toBeCloseTo(13, 12);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(st().steps[0].x).toBe(10);
    expect(st().steps[0].y).toBe(0.1);
  });

  it("goes as the pointer does while the guides are held off, and lines up again once they are let go, the pointer still", () => {
    const w = withWindow();
    const { store, id, st } = page();
    const { g } = dragStep(store, id);
    const off = { metaKey: true, altKey: true, key: "Meta" };
    g.move(pointer(40, 0, off));
    expect(st().steps[0].x).toBeCloseTo(11.5, 12);
    expect(st().guides).toBeNull();
    w.key("keyup", { key: "Meta" });
    expect(st().steps[0].x).toBeCloseTo(11.4, 12);
    w.key("keydown", off);
    expect(st().steps[0].x).toBeCloseTo(11.5, 12);
    g.end();
  });

  it("keeps to one way while Shift is held, pressed or let go as it is held still", () => {
    const w = withWindow();
    const { store, id, st } = page();
    const { g } = dragStep(store, id);
    // (40 across and 200 up and down - 1.5 and 7.5: up and down the most)
    g.move(pointer(40, 200));
    expect(st().steps[0].x).toBeCloseTo(11.4, 12);
    expect(st().steps[0].y).toBeCloseTo(7.6, 12);
    w.key("keydown", { shiftKey: true });
    expect(st().steps[0].x).toBeCloseTo(10, 12);
    expect(st().steps[0].y).toBeCloseTo(7.6, 12);
    w.key("keyup", {});
    expect(st().steps[0].x).toBeCloseTo(11.4, 12);
    g.end();
  });

  it("is put only where the place changes", () => {
    const w = withWindow();
    const { store, id } = page();
    const { g, puts } = dragStep(store, id);
    g.move(pointer(40, 0));
    g.move(pointer(41, 0));
    // (a pixel on, still held onto the box's left: not put again; nor at a key that changes nothing)
    expect(puts.length).toBe(1);
    w.key("keydown", { key: "a" });
    expect(puts.length).toBe(1);
    g.end();
  });

  it("listens to the keys only from its first move till it is let go, and moves no more after", () => {
    const w = withWindow();
    const { store, id, st } = page();
    const { g, puts } = dragStep(store, id);
    // (a click: nothing listened to, nothing lined up)
    expect(w.listening()).toBe(0);
    g.move(pointer(40, 0));
    // (the drag's two - a key pressed, a key let go - and its guides' one, for Escape: guiding `guidesOfDrag`)
    expect(w.listening()).toBe(3);
    g.end();
    expect(w.listening()).toBe(0);
    g.move(pointer(120, 0));
    expect(puts.length).toBe(1);
    expect(st().guides).toBeNull();
  });
});

describe("a set dragged by its tab", () => {
  it("is put by how far it went since it was last put, and what it holds goes along: one undo for all", () => {
    withWindow();
    const { doc, store, st } = page();
    // (a set holding a carbon, its top 0.15 below a box's to its left)
    store.getState().addShape({ kind: "rect", x0: 20, y0: -9, x1: 24, y1: -3 });
    store.getState().pasteModel({ atoms: [{ id: 1, el: "C", x: 33, y: -10 }], bonds: [] } as never);
    const id = store.getState().addSet({ x0: 30, y0: -19, x1: 36, y1: -3.15 });
    const atom = () => st().model.atoms.find((a) => a.el === "C")!;
    const was = { ...atom() };
    const depth = doc.history().undoDepth;
    const g = guidedAlone(store, world, { x: 0, y: 0 }, { set: id }, (by, before) => store.getState().moveSet(id, by.x - before.x, by.y - before.y, "drag"));
    // (40 across: 1.5, its top onto the box's; then 80: 3)
    g.move(pointer(40, 0));
    expect(st().sets.find((b) => b.id === id)!.y1).toBeCloseTo(-3, 12);
    g.move(pointer(80, 0));
    g.end();
    const s = st().sets.find((b) => b.id === id)!;
    expect(s.x0).toBeCloseTo(33, 12);
    expect(s.y1).toBeCloseTo(-3, 12);
    expect(atom().x - was.x).toBeCloseTo(3, 12);
    expect(atom().y - was.y).toBeCloseTo(0.15, 12);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(st().sets.find((b) => b.id === id)!.x0).toBe(30);
    expect(atom().x).toBeCloseTo(was.x, 12);
  });
});

describe("a conversation dragged by its tab", () => {
  it("is put by how far it went since it was last put, lined up by its frame: one undo for the drag", () => {
    withWindow();
    const { doc, store, st } = page();
    // (a frame whose left is 0.2 right of a box's above it - 5.3 pixels, within the guides' 6)
    store.getState().addShape({ kind: "rect", x0: -40, y0: 20, x1: -36, y1: 24 });
    const id = store.getState().addConversation({ x0: -39.8, y0: -12, x1: -20, y1: 8 })!;
    const frame = () => st().conversations.find((c) => c.id === id)!;
    const depth = doc.history().undoDepth;
    const g = guidedAlone(store, world, { x: 0, y: 0 }, { conversation: id }, (by, before) => store.getState().moveConversation(id, by.x - before.x, by.y - before.y, "drag"));
    // (a pixel down: its left taken onto the box's)
    g.move(pointer(0, 1));
    expect(frame().x0).toBeCloseTo(-40, 12);
    expect(frame().y0).toBeCloseTo(-12 + PX, 12);
    g.move(pointer(0, 4));
    g.end();
    expect(frame().x0).toBeCloseTo(-40, 12);
    expect(frame().y1).toBeCloseTo(8 + 4 * PX, 12);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(frame().x0).toBe(-39.8);
    expect(frame().y1).toBe(8);
  });
});

describe("what arrives by itself, a paste laid out or a compound looked up", () => {
  afterEach(() => void vi.useRealTimers());

  it("waits for a step, a set, a conversation or the selection being dragged, and lands once it is let go", () => {
    vi.useFakeTimers();
    withWindow();
    const { store, id } = page();
    const set = store.getState().addSet({ x0: 30, y0: -19, x1: 36, y1: -3.15 });
    const conversation = store.getState().addConversation({ x0: -39.8, y0: -12, x1: -20, y1: 8 })!;
    for (const alone of [{ step: id }, { set }, { conversation }]) {
      const landed = vi.fn();
      const g = guidedAlone(store, world, { x: 0, y: 0 }, alone, () => {});
      g.move(pointer(40, 0));
      onceFree(store, landed);
      // (the page changing meanwhile, as the drag changes it at each move, lets nothing in)
      store.getState().addAtom(50, 50, "C");
      vi.runAllTimers();
      expect(landed, JSON.stringify(alone)).not.toHaveBeenCalled();
      g.end();
      // (not into what the button coming up still does: after it)
      expect(landed).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(landed).toHaveBeenCalledTimes(1);
      store.getState().addAtom(51, 51, "C");
      expect(landed).toHaveBeenCalledTimes(1);
    }
    const landed = vi.fn();
    const g = guideMove(store, world, { x: 0, y: 0 });
    g.step(1, 0, pointer(1, 0));
    onceFree(store, landed);
    g.end();
    vi.runAllTimers();
    expect(landed).toHaveBeenCalledTimes(1);
  });

  it("waits for no press that moved nothing, and for a drag that began as another ended, till that one ends too", () => {
    vi.useFakeTimers();
    withWindow();
    const { store, id } = page();
    const clicked = guideMove(store, world, { x: 0, y: 0 });
    const landed = vi.fn();
    onceFree(store, landed);
    expect(landed).toHaveBeenCalledTimes(1);
    clicked.end();
    const first = guidedAlone(store, world, { x: 0, y: 0 }, { step: id }, () => {});
    first.move(pointer(40, 0));
    onceFree(store, landed);
    first.end();
    const second = guidedAlone(store, world, { x: 0, y: 0 }, { step: id }, () => {});
    second.move(pointer(40, 0));
    vi.runAllTimers();
    expect(landed).toHaveBeenCalledTimes(1);
    second.end();
    vi.runAllTimers();
    expect(landed).toHaveBeenCalledTimes(2);
  });

  it("dropped while it waits, never lands", () => {
    vi.useFakeTimers();
    withWindow();
    const { store, id } = page();
    const g = guidedAlone(store, world, { x: 0, y: 0 }, { step: id }, () => {});
    g.move(pointer(40, 0));
    const landed = vi.fn();
    const drop = onceFree(store, landed);
    g.end();
    drop();
    vi.runAllTimers();
    expect(landed).not.toHaveBeenCalled();
  });
});
