/**
 * The guides of a drag go as the button is let go, on every way it can end (docs/PRESENTING.md, *Guides*): one rule, whatever takes what
 * was dragged (./guiding `guidesOfDrag`).
 */
import { afterEach, describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { dragSelection } from "./dragSelection";
import { guideMove, guideScale, guideSides, guideWidth } from "./guiding";

const toWorld = (cx: number, cy: number) => ({ x: cx / 100, y: cy / 100 });
const keys = { shiftKey: false, metaKey: false, ctrlKey: false, altKey: false };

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
    // (a release is seen before the frame after it)
    if (!type.startsWith("pointerup")) frame();
  };
  /** The next frame, no event with it. */
  const frame = () => {
    for (const [k, f] of [...frames]) {
      frames.delete(k);
      f();
    }
  };
  return { fire, frame };
}

/** Three compounds in a row with an arrow between each two, and a fourth below them, selected. */
function scheme() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const state = () => store.getState();
  const zig = (x: number, y: number) => [{ x, y, el: "C" }, { x: x + 1.56, y: y + 0.9, el: "C" }, { x: x + 3.12, y, el: "O" }];
  const atoms = [...zig(0, 0), ...zig(11, 0), ...zig(22, 0), ...zig(5.4, -9)].map((a, id) => ({ id, ...a }));
  const bonds = [0, 1, 2, 3].flatMap((k) => [{ id: 100 + 2 * k, a: 3 * k, b: 3 * k + 1, order: 1 }, { id: 101 + 2 * k, a: 3 * k + 1, b: 3 * k + 2, order: 1 }]);
  state().putRead({ atoms, bonds } as never, { arrows: [{ x: 7, y: 0.45, angle: 0, length: 4 }, { x: 18, y: 0.45, angle: 0, length: 4 }], pluses: [], captions: [] } as never);
  const ids = state().model.atoms.map((a) => a.id);
  state().setSel({ atoms: new Set(ids.slice(9)), bonds: new Set(state().model.bonds.slice(6).map((b) => b.id)) });
  return { store, state };
}

describe("the guides of a drag", () => {
  /** The fourth compound taken from where it lies to the first arrow, a guide showing on the way. */
  const carried = () => {
    const page = withWindow();
    const { store, state } = scheme();
    let ended = 0;
    dragSelection(store, toWorld, { x: 700, y: -900 }, () => void ended++, undefined, false);
    for (let k = 1; k <= 9; k++) page.fire("pointermove", 700, -900 + 100 * k);
    expect(state().guides, "guides on the way").not.toBeNull();
    const later = () => {
      for (let k = 0; k < 40; k++) page.frame();
      return state().guides;
    };
    return { ...page, state, later, ended: () => ended };
  };

  it("go as it is let go on an arrow, and no frame after brings them back", () => {
    const d = carried();
    const arrows = d.state().arrows.length;
    d.fire("pointermove", 703, 40);
    d.fire("pointerup", 703, 40);
    expect(d.state().guides).toBeNull();
    expect(d.later()).toBeNull();
    expect(d.ended()).toBe(1);
    // (it was taken: a step more)
    expect(d.state().arrows.length).toBeGreaterThan(arrows);
  });

  it("go as Escape is pressed, the button still down", () => {
    const d = carried();
    d.fire("keydown", 0, 0, { key: "Escape" });
    expect(d.state().guides).toBeNull();
    expect(d.later()).toBeNull();
  });

  it("go as it is let go with nothing under it", () => {
    const d = carried();
    d.fire("pointermove", 700, -400);
    d.fire("pointerup", 700, -400);
    expect(d.state().guides).toBeNull();
    expect(d.later()).toBeNull();
  });

  // (whatever takes it - a frame, a set, a slide, a table - or refuses it, and an end that never comes: the button is up)
  const box = { x0: 0, y0: 0, x1: 4, y1: 2 };
  const ways: [string, (s: ReturnType<typeof two>) => () => unknown][] = [
    ["moved", ({ store }) => { const g = guideMove(store, toWorld, { x: 0, y: 0 }); return () => g.step(1, 5, keys); }],
    ["made larger", ({ store }) => { const g = guideScale(store, toWorld, { x: 0, y: 0 }, box); return () => g.step(1.24, keys, (f) => ({ x0: 0, y0: 0, x1: 4 * f, y1: 2 * f })); }],
    ["made wider", ({ store, a }) => { const g = guideWidth(store, toWorld, { x: 0, y: 0 }, a); return () => g.step({ x0: 0, y0: 0, x1: 4.98, y1: 2 }, keys); }],
    ["made larger by a side", ({ store }) => { const g = guideSides(store, toWorld, { x: 0, y: 0 }); return () => g.step({ x0: 0, y0: 0, x1: 4.98, y1: 2.97 }, { x: "x1", y: "y1" }, keys); }],
  ];
  function two() {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const a = store.getState().addCaption("Alpha", 0, 0);
    store.getState().addCaption("Beta", 6, 5.03);
    store.getState().addShape({ kind: "rect", x0: 6, y0: 0, x1: 11, y1: 3 });
    store.getState().selectCaptions([a]);
    return { store, a, state: () => store.getState() };
  }
  it.each(ways)("go as the button comes up, the press is lost or Escape is pressed, whatever takes it: %s", (_, make) => {
    for (const last of ["pointerup", "pointercancel", "keydown"]) {
      const page = withWindow();
      const s = two();
      const step = make(s);
      step();
      expect(s.state().guides, "shown").not.toBeNull();
      page.fire(last, 0, 0, last === "keydown" ? { key: "Escape" } : {});
      expect(s.state().guides).toBeNull();
      step();
      expect(s.state().guides, "a step after").toBeNull();
    }
  });
});
