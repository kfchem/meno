import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { EditorState } from "../store/types";
import { addConversation } from "../conversation/ops";
import { pressCard } from "../conversation/cardPress";
import { watchHold } from "./holdPress";
import { longPressMs } from "../longPress";
import { MOV_PX } from "../constants";

// A long press on a conversation's card, through its own press (conversation/cardPress, utils/holdPress), the pointer's moves and release
// on a window of the test's own: held still, the conversation is taken with what lies in its frame - or the selection kept, all of that in
// it already - lit as it is held from where it was pressed, and a drag from there moves the selection as one step; moved first, let go
// first, with a key held or another button joining, there is no hold. Known answers by hand. (docs/EDITOR-2D.md, *A long press*)

/** A conversation 30 across and 14 high from the origin (1) - its card from x 13.35 to 29.55 - and two carbons inside it, left of the card, their middle at (5, 7). */
const FRAME = { x0: 0, y0: 0, x1: 30, y1: 14 };

const withStructure = (d: WorkspaceDocument): WorkspaceDocument => ({
  ...d,
  model: { atoms: [{ id: 1, el: "C", x: 4.25, y: 7, r: 0.3 }, { id: 2, el: "C", x: 5.75, y: 7, r: 0.3 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] },
  nextId: 10,
});

function page() {
  const doc = createWorkspaceDocument();
  doc.reset(withStructure(addConversation(doc.getState(), FRAME)));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

// (zoom 2: two pixels of the screen to a unit of the page, its y turned up - (46, -14) is (23, 7), on the card)
const toWorld = (cx: number, cy: number) => ({ x: cx / 2, y: -cy / 2 });
const AT = { x: 46, y: -14 };

let gone: (() => void) | null = null;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => {
  gone?.();
  gone = null;
  vi.useRealTimers();
});

/** A window of the test's own, events fired on it as the page fires them; returns the firing. */
function withWindow() {
  const w = new EventTarget();
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "boolean" ? { capture: o } : (o as AddEventListenerOptions | undefined));
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => add(type, f, opts(o));
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => take(type, f, opts(o));
  Object.assign(w, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => undefined });
  (globalThis as { window?: unknown }).window = w;
  gone = () => delete (globalThis as { window?: unknown }).window;
  return (type: string, x: number, y: number, more: Record<string, unknown> = {}) =>
    void w.dispatchEvent(Object.assign(new Event(type), { clientX: x, clientY: y, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, button: 0, buttons: type === "pointerup" ? 0 : 1, pointerId: 1, ...more }));
}
const press = (more: Record<string, unknown> = {}) => ({ clientX: AT.x, clientY: AT.y, pointerId: 1, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...more }) as unknown as PointerEvent;
const held = () => vi.advanceTimersByTime(longPressMs() + 10);
const frameOf = (st: EditorState) => {
  const c = st.conversations.find((x) => x.id === 1)!;
  return [c.x0, c.y0, c.x1, c.y1].map((v) => +v.toFixed(9));
};
const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);

describe("a long press on a conversation's card", () => {
  it("held still: it with what lies in its frame selected, whatever else was let go; a drag from there moves all of it as one step, its release no click", () => {
    const fire = withWindow();
    const { doc, store, st } = page();
    const word = st().addCaption("outside", 50, 7);
    st().selectCaptions([word]);
    const depth = doc.history().undoDepth;
    pressCard(store, toWorld, 1, press(), false);
    vi.advanceTimersByTime(longPressMs() - 10);
    expect(st().selConversations.size).toBe(0);
    vi.advanceTimersByTime(20);
    expect(sorted(st().selConversations)).toEqual([1]);
    expect(sorted(st().sel.atoms)).toEqual([1, 2]);
    expect(sorted(st().sel.bonds)).toEqual([3]);
    expect(st().selCaptions.size).toBe(0);
    expect(st().pressHold).toBeNull();
    expect(doc.history().undoDepth).toBe(depth);
    // (20 pixels right: 10 along the page, the frame and the structure inside both)
    fire("pointermove", AT.x + 10, AT.y);
    fire("pointermove", AT.x + 20, AT.y);
    fire("pointerup", AT.x + 20, AT.y);
    expect(frameOf(st())).toEqual([10, 0, 40, 14]);
    expect(st().model.atoms.map((a) => +a.x.toFixed(9))).toEqual([14.25, 15.75]);
    expect(sorted(st().sel.atoms)).toEqual([1, 2]);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("lit as it is held, from where it was pressed, over all it would take; let go first, the light goes and it is a click", () => {
    const fire = withWindow();
    const { store, st } = page();
    pressCard(store, toWorld, 1, press(), false);
    const lit = st().pressHold?.group;
    expect(lit?.from).toEqual({ x: 23, y: 7 });
    expect(lit?.of.conversations).toEqual([1]);
    expect(lit?.of.atoms).toEqual([1, 2]);
    expect(lit?.of.bonds).toEqual([3]);
    vi.advanceTimersByTime(longPressMs() / 2);
    fire("pointerup", AT.x, AT.y);
    expect(st().pressHold).toBeNull();
    held();
    // (the click's: it alone)
    expect(sorted(st().selConversations)).toEqual([1]);
    expect(st().sel.atoms.size).toBe(0);
  });

  it("all of that selected already, with more: the selection kept, and dragged whole", () => {
    const fire = withWindow();
    const { store, st } = page();
    const word = st().addCaption("outside", 50, 7);
    st().selectStructure(1);
    st().selectConversations([1], true);
    st().selectCaptions([word], true);
    pressCard(store, toWorld, 1, press(), false);
    held();
    expect(sorted(st().selConversations)).toEqual([1]);
    expect(sorted(st().sel.atoms)).toEqual([1, 2]);
    expect(sorted(st().selCaptions)).toEqual([word]);
    fire("pointermove", AT.x + 20, AT.y);
    fire("pointerup", AT.x + 20, AT.y);
    expect(st().captions.find((c) => c.id === word)!.x).toBeCloseTo(60, 9);
  });

  it("moved first: no hold - the drag's own, it alone selected and moved", () => {
    const fire = withWindow();
    const { store, st } = page();
    pressCard(store, toWorld, 1, press(), false);
    fire("pointermove", AT.x + MOV_PX + 1, AT.y);
    expect(st().pressHold).toBeNull();
    held();
    expect(sorted(st().selConversations)).toEqual([1]);
    expect(st().sel.atoms.size).toBe(0);
    fire("pointerup", AT.x + MOV_PX + 1, AT.y);
  });

  for (const key of ["shiftKey", "ctrlKey", "metaKey", "altKey"] as const) {
    it(`with ${key.replace("Key", "")} held: no hold, no light`, () => {
      const fire = withWindow();
      const { store, st } = page();
      pressCard(store, toWorld, 1, press({ [key]: true }), false);
      expect(st().pressHold).toBeNull();
      held();
      expect(st().sel.atoms.size).toBe(0);
      fire("pointerup", AT.x, AT.y, { [key]: true });
      expect(st().sel.atoms.size).toBe(0);
    });
  }

  it("another button joining the press: no hold, and no click", () => {
    const fire = withWindow();
    const { store, st } = page();
    pressCard(store, toWorld, 1, press(), false);
    fire("pointermove", AT.x, AT.y, { buttons: 3 });
    expect(st().pressHold).toBeNull();
    held();
    fire("pointerup", AT.x, AT.y);
    expect(st().selConversations.size).toBe(0);
    expect(st().sel.atoms.size).toBe(0);
  });
});

describe("a long press watched for by a kind's own press", () => {
  it("another button joining it, told nothing of chords: no hold, and its light gone", () => {
    const fire = withWindow();
    const { store, st } = page();
    let asked = 0;
    watchHold(store, toWorld, press(), { kind: "conversation", id: 1 }, () => ++asked > 0);
    expect(st().pressHold?.group?.of.conversations).toEqual([1]);
    fire("pointermove", AT.x, AT.y, { buttons: 3 });
    expect(st().pressHold).toBeNull();
    held();
    expect(asked).toBe(0);
    expect(st().selConversations.size).toBe(0);
    expect(st().sel.atoms.size).toBe(0);
  });

  it("held still, the kind's own listening let go first: taken", () => {
    withWindow();
    const { store, st } = page();
    let asked = 0;
    watchHold(store, toWorld, press(), { kind: "conversation", id: 1 }, () => ++asked > 0);
    held();
    expect(asked).toBe(1);
    expect(sorted(st().selConversations)).toEqual([1]);
    expect(sorted(st().sel.atoms)).toEqual([1, 2]);
  });
});

describe("a hand that shakes after a long press", () => {
  for (const px of [1, MOV_PX - 1]) {
    it(`${px} px off where it pressed: nothing moves, and no undo step - let go, or led back`, () => {
      const fire = withWindow();
      const { doc, store, st } = page();
      const word = st().addCaption("free", 50, 7);
      const depth = doc.history().undoDepth;
      watchHold(store, toWorld, press(), { kind: "caption", id: word }, () => true);
      held();
      fire("pointermove", AT.x + px, AT.y);
      fire("pointermove", AT.x, AT.y - px);
      fire("pointerup", AT.x, AT.y - px);
      expect(st().captions.find((c) => c.id === word)).toMatchObject({ x: 50, y: 7 });
      expect(doc.history().undoDepth).toBe(depth);
    });
  }

  it("gone as far as a drag begins, it moves by all of the way from the press; and led back within that, it follows still", () => {
    const fire = withWindow();
    const { doc, store, st } = page();
    const word = st().addCaption("free", 50, 7);
    const depth = doc.history().undoDepth;
    const from = toWorld(AT.x, AT.y);
    watchHold(store, toWorld, press(), { kind: "caption", id: word }, () => true);
    held();
    fire("pointermove", AT.x + 300, AT.y);
    fire("pointermove", AT.x + 2, AT.y, { metaKey: true, altKey: false });
    fire("pointerup", AT.x + 2, AT.y, { metaKey: true, altKey: false });
    expect(st().captions.find((c) => c.id === word)!.x - 50).toBeCloseTo(toWorld(AT.x + 2, AT.y).x - from.x, 6);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });
});
