import { afterEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { longPressMs } from "../longPress";
import { pressSelects, type PressedThing } from "./pressSelects";

// A press on an electron-pushing arrow, a mark or a wire (docs/EDITOR-2D.md, *Selecting*): a click selects it alone, Ctrl (Cmd)
// toggles it, a drag is its own - or, selected where its drag moves the selection, the selection's - and held still it is taken hold
// of: the selection kept where it holds it, else it alone.

// (a hundred pixels of the screen to a unit of the page)
const toWorld = (cx: number, cy: number) => ({ x: cx / 100, y: cy / 100 });

let gone: (() => void) | null = null;
afterEach(() => {
  gone?.();
  gone = null;
  vi.useRealTimers();
});
/** A window to press on: pointer events and frames as the page has them, its timers the test's. */
function withWindow() {
  vi.useFakeTimers();
  const w = new EventTarget() as EventTarget & Record<string, unknown>;
  const frames = new Map<number, () => void>();
  let n = 0;
  w.requestAnimationFrame = (f: () => void) => (frames.set(++n, f), n);
  w.cancelAnimationFrame = (k: number) => void frames.delete(k);
  w.setTimeout = (f: () => void, ms: number) => setTimeout(f, ms);
  w.clearTimeout = (k: ReturnType<typeof setTimeout>) => clearTimeout(k);
  const add = w.addEventListener.bind(w);
  const take = w.removeEventListener.bind(w);
  const opts = (o: unknown) => (typeof o === "boolean" ? { capture: o } : (o as AddEventListenerOptions | undefined));
  w.addEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => add(type, f, opts(o));
  w.removeEventListener = (type: string, f: EventListenerOrEventListenerObject | null, o?: unknown) => take(type, f, opts(o));
  (globalThis as { window?: unknown }).window = w;
  gone = () => delete (globalThis as { window?: unknown }).window;
  const event = (type: string, x: number, y: number, more: Record<string, unknown> = {}) =>
    Object.assign(new Event(type), { clientX: x, clientY: y, shiftKey: false, metaKey: false, ctrlKey: false, altKey: false, button: 0, pointerId: 1, ...more }) as unknown as PointerEvent;
  const fire = (type: string, x: number, y: number, more: Record<string, unknown> = {}) => {
    w.dispatchEvent(event(type, x, y, more));
    for (const [k, f] of [...frames]) {
      frames.delete(k);
      f();
    }
  };
  return { fire, event };
}

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const c = st().addAtom(0, 0, "C");
  const n = st().addAtomBonded(c, 1.5, 0, "N", 1);
  st().stepCharge(n, 1);
  const push = st().addPush({ atom: n }, { atom: c }, false);
  st().clearSel();
  return { doc, store, st, c, n, push };
}

/** A thing pressed, as the page's press on it would have it, with what it was told. */
function thing(over: Partial<PressedThing> & Pick<PressedThing, "selected" | "alone" | "toggle">) {
  const told: string[] = [];
  const t: PressedThing = {
    drag: (first) => told.push(`drag ${first.clientX}`),
    holdsView: true,
    movesSelected: false,
    ...over,
    alone: () => (told.push("alone"), over.alone()),
    toggle: () => (told.push("toggle"), over.toggle()),
  };
  return { t, told };
}

describe("a press on an arrow on the atoms", () => {
  it("let go where it was pressed: it selected alone, the view held still until then", () => {
    const { fire, event } = withWindow();
    const { store, st, c, push } = page();
    st().selectStructure(c);
    const { t, told } = thing({ selected: () => st().selPushes.has(push), alone: () => st().selectAlone("push", push), toggle: () => st().togglePushSel(push) });
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    expect(st().panHold.active).toBe(true);
    fire("pointermove", 3, 0);
    fire("pointerup", 3, 0);
    expect(told).toEqual(["alone"]);
    expect([[...st().selPushes], st().sel.atoms.size, st().panHold.active]).toEqual([[push], 0, false]);
  });

  it("with Ctrl: added to the selection, or taken out", () => {
    const { fire, event } = withWindow();
    const { store, st, c, push } = page();
    st().selectStructure(c);
    const { t, told } = thing({ selected: () => st().selPushes.has(push), alone: () => st().selectAlone("push", push), toggle: () => st().togglePushSel(push) });
    for (const _ of [0, 1]) {
      pressSelects(store, toWorld, event("pointerdown", 0, 0, { ctrlKey: true }), { x: 0, y: 0 }, t, false);
      fire("pointerup", 0, 0, { ctrlKey: true });
    }
    expect(told).toEqual(["toggle", "toggle"]);
    expect([[...st().selPushes], st().sel.atoms.size]).toEqual([[], 2]);
    // (and no long press with it: nothing taken hold of)
    pressSelects(store, toWorld, event("pointerdown", 0, 0, { ctrlKey: true }), { x: 0, y: 0 }, t, false);
    vi.advanceTimersByTime(longPressMs() + 50);
    fire("pointerup", 0, 0, { ctrlKey: true });
    expect(told).toEqual(["toggle", "toggle", "toggle"]);
  });

  it("dragged: its own drag from the move past a click's wobble, selected or not - nothing selected by it", () => {
    const { fire, event } = withWindow();
    const { store, st, push } = page();
    st().selectAlone("push", push);
    const { t, told } = thing({ selected: () => st().selPushes.has(push), alone: () => st().selectAlone("push", push), toggle: () => st().togglePushSel(push) });
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    fire("pointermove", 4, 0);
    fire("pointermove", 40, 0);
    fire("pointermove", 80, 0);
    fire("pointerup", 80, 0);
    expect(told).toEqual(["drag 40"]);
    expect(st().panHold.active).toBe(false);
  });

  it("held still: taken hold of - selected alone where it was not, the selection kept where it was in it - and let go, nothing more", () => {
    const { fire, event } = withWindow();
    const { store, st, c, push } = page();
    st().selectStructure(c);
    const { t, told } = thing({ selected: () => st().selPushes.has(push), alone: () => st().selectAlone("push", push), toggle: () => st().togglePushSel(push) });
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    expect(st().pressHold).not.toBeNull();
    vi.advanceTimersByTime(longPressMs() + 10);
    expect(st().pressHold).toBeNull();
    expect([[...st().selPushes], st().sel.atoms.size]).toEqual([[push], 0]);
    fire("pointerup", 0, 0);
    expect(told).toEqual(["alone"]);
    // (in the selection already: kept as it was)
    st().clearSel();
    st().selectStructure(c);
    st().togglePushSel(push);
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    vi.advanceTimersByTime(longPressMs() + 10);
    fire("pointerup", 0, 0);
    expect(told).toEqual(["alone"]);
    expect([[...st().selPushes], st().sel.atoms.size]).toEqual([[push], 2]);
  });

  it("held still, as the page's own press on it has it (`held`): by the rule of every long press - a mark selected let go, the arrow alone; with more, kept", () => {
    const { fire, event } = withWindow();
    const { store, st, c, push } = page();
    st().selectStructure(c);
    st().selectMarks(["charge:9"], true);
    const { t, told } = thing({ selected: () => st().selPushes.has(push), alone: () => st().selectAlone("push", push), toggle: () => st().togglePushSel(push), held: { kind: "push", id: push } });
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    vi.advanceTimersByTime(longPressMs() + 10);
    fire("pointerup", 0, 0);
    // (not by its own `alone`: by utils/smartSelect, the one rule)
    expect(told).toEqual([]);
    expect([[...st().selPushes], st().sel.atoms.size, [...st().selMarks]]).toEqual([[push], 0, []]);
    // (in a selection with more already: kept as it was)
    st().clearSel();
    st().selectStructure(c);
    st().togglePushSel(push);
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    vi.advanceTimersByTime(longPressMs() + 10);
    fire("pointerup", 0, 0);
    expect([[...st().selPushes], st().sel.atoms.size]).toEqual([[push], 2]);
  });

  it("held still in a selection with atoms: a drag from there moves the selection, one step", () => {
    const { fire, event } = withWindow();
    const { doc, store, st, c, push } = page();
    st().selectStructure(c);
    st().togglePushSel(push);
    const { t, told } = thing({ selected: () => st().selPushes.has(push), alone: () => st().selectAlone("push", push), toggle: () => st().togglePushSel(push) });
    const depth = doc.history().undoDepth;
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    vi.advanceTimersByTime(longPressMs() + 10);
    fire("pointermove", 100, 0);
    fire("pointermove", 200, 0);
    fire("pointerup", 200, 0);
    expect(told).toEqual([]);
    expect(st().model.atoms.find((a) => a.id === c)!.x).toBeCloseTo(2, 6);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });
});

describe("a press on an orbital free on the page", () => {
  /** One selected with a place of its own, whose own drag moves it (`ownAlone`) but where more that moves is selected with it. */
  function free() {
    const { fire, event } = withWindow();
    const p = page();
    const id = p.st().putOrbital("p", { at: { x: 5, y: 5 } })!;
    const { t, told } = thing({ selected: () => p.st().selPushes.has(id), alone: () => p.st().selectAlone("push", id), toggle: () => p.st().togglePushSel(id), ownAlone: () => !p.st().sel.atoms.size, held: { kind: "push", id } });
    const heldThenMoved = () => {
      pressSelects(p.store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
      vi.advanceTimersByTime(longPressMs() + 10);
      fire("pointermove", 100, 0);
      fire("pointermove", 200, 0);
      fire("pointerup", 200, 0);
    };
    return { ...p, id, told, heldThenMoved, x: () => p.st().relations.find((r) => r.id === id)!.at!.x };
  }

  it("held still and dragged: its own drag, by which it catches on an atom", () => {
    const { st, id, told, heldThenMoved, x } = free();
    heldThenMoved();
    expect([told, [...st().selPushes], x()]).toEqual([["drag 100"], [id], 5]);
  });

  it("with atoms selected too: the selection dragged, it with them", () => {
    const { st, c, id, told, heldThenMoved, x } = free();
    st().selectStructure(c);
    st().togglePushSel(id);
    heldThenMoved();
    expect(told).toEqual([]);
    expect(x()).toBeCloseTo(7, 6);
    expect(st().model.atoms.find((a) => a.id === c)!.x).toBeCloseTo(2, 6);
  });
});

describe("a press on a mark selected", () => {
  it("dragged: moves the selection - let go where it was pressed, it alone selected", () => {
    const { fire, event } = withWindow();
    const { doc, store, st, c, n } = page();
    const key = `charge:${n}`;
    st().selectStructure(c);
    st().toggleMarkSel(key);
    const { t, told } = thing({ selected: () => st().selMarks.has(key), alone: () => st().selectMarkAlone(key), toggle: () => st().toggleMarkSel(key), movesSelected: true });
    const depth = doc.history().undoDepth;
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    fire("pointermove", 0, 100);
    fire("pointermove", 0, 150);
    fire("pointerup", 0, 150);
    expect(told).toEqual([]);
    expect(st().model.atoms.find((a) => a.id === c)!.y).toBeCloseTo(1.5, 6);
    expect(doc.history().undoDepth).toBe(depth + 1);
    pressSelects(store, toWorld, event("pointerdown", 0, 0), { x: 0, y: 0 }, t, false);
    fire("pointerup", 0, 0);
    expect(told).toEqual(["alone"]);
    expect([[...st().selMarks], st().sel.atoms.size]).toEqual([[key], 0]);
  });
});
