import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { DOUBLE_CLICK_MS } from "../constants";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { gestureUnderWay } from "../store/gesture";
import { thingInHand } from "../utils/emptyPage";
import { tableFrom } from "./tableFrom";

// A table put down from Quick Add, through the press on its icon, the pointer's moves and the button (docs/EDITOR-2D.md, *A table*).
// On the screen a bond is 100 px long, and the page's y is up.

const PX = 100 / NOMINAL_BOND_LENGTH;
type Ev = { clientX: number; clientY: number; button: number; buttons: number; pointerId: number; type: string; key?: string; altKey: boolean; metaKey: boolean; swallowed: boolean };
const listeners = new Map<string, Map<(e: Ev) => void, boolean>>();
const was = (globalThis as { window?: unknown }).window;
let button = 0;

function fire(type: string, x = 0, y = 0, more: Partial<Ev> = {}): boolean {
  const e = { type, clientX: x, clientY: y, button: 0, buttons: button, pointerId: 1, altKey: false, metaKey: false, shiftKey: false, ctrlKey: false, swallowed: false, stopPropagation: () => void (e.swallowed = true), preventDefault: () => undefined, ...more };
  for (const [f, once] of [...(listeners.get(type) ?? [])]) {
    if (once) listeners.get(type)!.delete(f);
    f(e);
  }
  return e.swallowed;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  button = 0;
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: (e: Ev) => void, o?: { once?: boolean } | boolean) => void (listeners.get(t) ?? listeners.set(t, new Map()).get(t)!).set(f, typeof o === "object" && !!o.once),
    removeEventListener: (t: string, f: (e: Ev) => void) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
  };
});
afterEach(() => {
  vi.useRealTimers();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
});

/** A page with a "+" on it at its middle; Quick Add's icon pressed so far to the left of it that nothing there is near it. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().addPlus(0, 0);
  const undo = doc.history().undoDepth;
  button = 1;
  tableFrom(store, { pointerId: 1, clientX: -4000, clientY: 0 }, (x, y) => ({ x: x / PX, y: -y / PX }));
  const up = (x: number, y: number) => {
    button = 0;
    return fire("pointerup", x, y);
  };
  return {
    doc,
    st,
    up,
    move: (x: number, y: number, more: Partial<Ev> = {}) => fire("pointermove", x, y, more),
    down: (x: number, y: number, b = 0) => ((button = b === 2 ? 2 : 1), fire("pointerdown", x, y, { button: b })),
    /** Let go on the icon: carried from there with the button up. */
    carried: () => {
      up(-4000, 0);
      vi.advanceTimersByTime(DOUBLE_CLICK_MS + 1);
    },
    steps: () => doc.history().undoDepth - undo,
  };
}
// (well away from the "+": nothing to line up with)
const [X, Y] = [1900, -1700];

describe("a table from Quick Add", () => {
  it("comes along with the button up and is put down by a click: three rows of three cells, one step, selected, written in from its first cell", () => {
    const p = page();
    p.carried();
    p.move(X, Y);
    expect(p.st().tableDraft!.x).toBeCloseTo(X / PX, 6);
    expect(p.st().tableDraft!.y).toBeCloseTo(-Y / PX, 6);
    expect(gestureUnderWay(p.st())).toBe(true);
    expect(thingInHand(p.st())).toBe(true);
    expect(p.st().captions).toHaveLength(0);
    p.down(X, Y);
    p.up(X, Y);
    const [c] = p.st().captions;
    expect(c).toMatchObject({ text: "\t\t\n\t\t\n\t\t", grid: {} });
    expect(p.steps()).toBe(1);
    expect(p.st().tableDraft).toBeNull();
    expect(p.st().guides).toBeNull();
    expect([...p.st().selCaptions]).toEqual([c.id]);
    const edit = p.st().captionEdit!;
    expect([edit.id, edit.put]).toEqual([c.id, true]);
    // (up and to the left of its middle: the first of its nine cells)
    expect(edit.press!.at.x).toBeLessThan(c.x);
    expect(edit.press!.at.y).toBeGreaterThan(c.y);
    p.doc.undo();
    expect(p.st().captions).toHaveLength(0);
  });

  it("led by a drag from the icon, it is put down where the button comes up", () => {
    const p = page();
    p.move(0, Y);
    p.move(X, Y);
    p.up(X, Y);
    expect(p.st().captions).toHaveLength(1);
    expect(p.st().captions[0].x).toBeCloseTo(X / PX, 6);
  });

  it("snaps to what is near it as it comes, and not with the guides held off", () => {
    const p = page();
    p.carried();
    // (its middle three pixels off the "+"'s)
    p.move(3, Y);
    expect(p.st().tableDraft!.x).toBeCloseTo(0, 6);
    expect(p.st().guides).not.toBeNull();
    p.move(3, Y, { altKey: true, metaKey: true });
    expect(p.st().tableDraft!.x).toBeCloseTo(3 / PX, 6);
    expect(p.st().guides).toBeNull();
  });

  it("is let go by Escape, and by another button: nothing put down, no step", () => {
    for (const end of ["Escape", "right"]) {
      const p = page();
      p.carried();
      p.move(X, Y);
      if (end === "Escape") expect(fire("keydown", 0, 0, { key: "Escape" })).toBe(true);
      else p.down(X, Y, 2);
      p.move(X + 50, Y);
      expect(p.st().tableDraft).toBeNull();
      expect(p.st().captions).toHaveLength(0);
      expect(p.steps()).toBe(0);
    }
  });
});
