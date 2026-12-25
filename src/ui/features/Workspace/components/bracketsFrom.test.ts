import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { bracketsFrom } from "./bracketsFrom";

type Listener = (e: unknown) => void;
const listeners = new Map<string, Set<Listener>>();
const win = globalThis as { window?: unknown };
const before = win.window;

beforeEach(() => {
  vi.useFakeTimers();
  listeners.clear();
  win.window = {
    addEventListener: (k: string, f: Listener) => void (listeners.get(k) ?? listeners.set(k, new Set()).get(k)!).add(f),
    removeEventListener: (k: string, f: Listener) => void listeners.get(k)?.delete(f),
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
    clearTimeout: (t: number) => clearTimeout(t),
  };
});
afterEach(() => {
  vi.useRealTimers();
  win.window = before;
});

const send = (type: string, x: number, y: number, more: object = {}) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ type, pointerId: 1, button: 0, buttons: 0, clientX: x, clientY: y, stopPropagation: () => undefined, preventDefault: () => undefined, ...more });
};

/** A page a pixel a tenth of a unit, y up: butane about (0, 0), and Quick Add's icon pressed far from it. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const state = () => store.getState();
  const ids = [state().addAtom(0, 0)];
  for (let i = 1; i < 6; i++) {
    state().addAtomBonded(ids[i - 1], 1.8 * i, i % 2 ? 1 : 0);
    ids.push(Math.max(...state().model.atoms.map((a) => a.id)));
  }
  state().clearSel();
  const begin = () => bracketsFrom(store, { pointerId: 1, clientX: 500, clientY: 500 }, (x, y) => ({ x: x / 10, y: -y / 10 }));
  return { doc, state, ids, begin };
}
/** Where a page's point is on the screen. */
const at = (x: number, y: number): [number, number] => [x * 10, -y * 10];
const settled = () => {
  vi.advanceTimersByTime(600);
};

describe("brackets taken from Quick Add", () => {
  it("come along with the button up, a click putting them down on empty page, selected, one step; nothing listens after", () => {
    const { doc, state, begin } = page();
    begin();
    send("pointerup", 500, 500);
    expect(state().shapeDraft?.pair?.key).toBe("free");
    settled();
    send("pointermove", ...at(40, 40));
    const depth = doc.history().undoDepth;
    send("pointerdown", ...at(40, 40));
    send("pointerup", ...at(40, 40));
    expect(state().shapes).toHaveLength(1);
    const s = state().shapes[0];
    expect((s.x0 + s.x1) / 2).toBeCloseTo(40, 9);
    expect((s.y0 + s.y1) / 2).toBeCloseTo(40, 9);
    expect([...state().selShapes]).toEqual([s.id]);
    expect(state().shapeDraft).toBeNull();
    expect(doc.history().undoDepth).toBe(depth + 1);
    vi.advanceTimersByTime(1000);
    expect([...listeners.values()].reduce((n, l) => n + l.size, 0)).toBe(0);
  });

  it("go round the structure under the pointer, and follow it once put down", () => {
    const { state, ids, begin } = page();
    begin();
    send("pointermove", ...at(20, 20), { buttons: 1 });
    expect(state().shapeDraft?.pair?.key).toBe("free");
    send("pointermove", ...at(4, 0.5), { buttons: 1 });
    expect(state().shapeDraft?.pair?.key).toMatch(/^round/);
    send("pointerup", ...at(4, 0.5));
    expect([...state().shapes[0].around!].sort((a, b) => a - b)).toEqual(ids);
  });

  it("go on the bonds of a repeat unit where a part of a chain is selected, and are put on it as its brackets", () => {
    const { state, ids, begin } = page();
    state().setSel({ atoms: new Set([ids[2], ids[3]]), bonds: new Set() });
    begin();
    send("pointermove", ...at(4.5, 0.5), { buttons: 1 });
    expect(state().shapeDraft?.pair?.key).toMatch(/^unit/);
    // (a line at each of the two bonds, at its middle)
    const mids = state().shapeDraft!.pair!.lines.map((l) => (l[1].x + l[2].x) / 2);
    expect(mids[0]).toBeCloseTo(2.7, 6);
    expect(mids[1]).toBeCloseTo(6.3, 6);
    send("pointerup", ...at(4.5, 0.5));
    expect(state().shapes).toEqual([]);
    expect(state().model.atoms.filter((a) => a.sgroups).map((a) => a.id)).toEqual([ids[2], ids[3]]);
    expect(state().selMarks.size).toBe(1);
  });

  it("come off what they are round as the pointer holds still, free there until it has left it", () => {
    const { state, begin } = page();
    begin();
    send("pointermove", ...at(4, 0.5), { buttons: 1 });
    vi.advanceTimersByTime(800);
    expect(state().shapeDraft?.pair?.key).toBe("free");
    send("pointermove", ...at(4.2, 0.5), { buttons: 1 });
    expect(state().shapeDraft?.pair?.key).toBe("free");
    send("pointermove", ...at(30, 0.5), { buttons: 1 });
    send("pointermove", ...at(4, 0.5), { buttons: 1 });
    expect(state().shapeDraft?.pair?.key).toMatch(/^round/);
    send("pointerup", ...at(4, 0.5));
  });

  it("are drawn out by a drag on empty page", () => {
    const { state, begin } = page();
    begin();
    send("pointerup", 500, 500);
    settled();
    send("pointermove", ...at(30, 30));
    send("pointerdown", ...at(30, 30));
    send("pointermove", ...at(40, 24), { buttons: 1 });
    send("pointerup", ...at(40, 24));
    const { x0, y0, x1, y1 } = state().shapes[0];
    expect([x0, y0, x1, y1]).toEqual([30, 24, 40, 30]);
  });

  it("are let go by Escape and by the right button: nothing put down", () => {
    for (const end of [() => send("keydown", 0, 0, { key: "Escape" }), () => send("pointerdown", ...at(30, 30), { button: 2 })]) {
      const { state, begin } = page();
      begin();
      send("pointerup", 500, 500);
      settled();
      send("pointermove", ...at(30, 30));
      end();
      expect(state().shapeDraft).toBeNull();
      expect(state().shapes).toEqual([]);
      vi.advanceTimersByTime(1000);
    }
  });
});
