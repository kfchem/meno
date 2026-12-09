import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";
import { CORNER_GAP, usePageCorner } from "../../pageCorner";
import { followPageEdge, pageSeenRight } from "./followPageEdge";

describe("where what is seen of the page ends", () => {
  it("is the canvas's right edge less the column over it", () => {
    expect(pageSeenRight({ left: 0, right: 1000 }, 0)).toBe(1000);
    expect(pageSeenRight({ left: 0, right: 1000 }, 380)).toBe(620);
    expect(pageSeenRight({ left: 0, right: 1000 }, 380.5)).toBe(619.5);
    // (a canvas that does not begin at the window's left edge)
    expect(pageSeenRight({ left: 200, right: 1000 }, 300)).toBe(700);
  });

  it("is never past the canvas's left edge: a column as wide as the canvas, or wider", () => {
    expect(pageSeenRight({ left: 200, right: 1000 }, 800)).toBe(200);
    expect(pageSeenRight({ left: 200, right: 1000 }, 1200)).toBe(200);
  });

  it("is the canvas's own right edge where nothing sensible is said of the column", () => {
    expect(pageSeenRight({ left: 0, right: 1000 }, -40)).toBe(1000);
    expect(pageSeenRight({ left: 0, right: 1000 }, Number.NaN)).toBe(1000);
  });
});

/** A stand-in for the browser's watcher of sizes: what it watches kept, and told only when a test tells it. */
class SizeWatcher {
  static made: SizeWatcher[] = [];
  watched: Element[] = [];
  constructor(readonly told: () => void) {
    SizeWatcher.made.push(this);
  }
  observe(el: Element) {
    this.watched.push(el);
  }
  disconnect() {
    this.watched = [];
  }
}

/** A canvas's box on the screen, its right edge as `right()` has it now; and how often it was measured. */
function canvasBox(right: () => number, left = 0) {
  const box = { measured: 0, getBoundingClientRect: () => (box.measured++, { left, right: right() }) };
  return box as typeof box & Element;
}

describe("what keeps to the page's corner, as the column slides", () => {
  beforeEach(() => {
    SizeWatcher.made = [];
    vi.stubGlobal("ResizeObserver", SizeWatcher);
    vi.stubGlobal("window", { innerWidth: 1280 });
    usePageCorner.setState({ right: CORNER_GAP, of: null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is told the column's width as the store has it, at once - no size of a box waited for", () => {
    const canvas = canvasBox(() => 1280);
    const store = createStore(() => ({ cover: 0 }));
    const letGo = followPageEdge("tab-a", canvas, store);
    expect(usePageCorner.getState()).toMatchObject({ of: "tab-a", right: 12 });
    // (the column eased open frame by frame: 400 of the window past the page, the corner 12 left of it)
    store.setState({ cover: 400 });
    expect(usePageCorner.getState().right).toBe(412);
    store.setState({ cover: 401.5 });
    expect(usePageCorner.getState().right).toBe(413.5);
    // (no notice of a size came meanwhile)
    expect(SizeWatcher.made).toHaveLength(1);
    letGo();
    expect(usePageCorner.getState()).toMatchObject({ of: null, right: 12 });
    // (let go: the column's width no longer told, nothing watched)
    store.setState({ cover: 100 });
    expect(usePageCorner.getState()).toMatchObject({ of: null, right: 12 });
    expect(SizeWatcher.made[0].watched).toEqual([]);
  });

  it("watches the canvas's own box alone, which the column's width never sizes", () => {
    const canvas = canvasBox(() => 1280);
    followPageEdge("tab-a", canvas, createStore(() => ({ cover: 300 })));
    expect(SizeWatcher.made).toHaveLength(1);
    expect(SizeWatcher.made[0].watched).toEqual([canvas]);
  });

  it("is told again as the canvas's box changes size, with the column's width as it stands", () => {
    let right = 1280;
    const canvas = canvasBox(() => right);
    followPageEdge("tab-a", canvas, createStore(() => ({ cover: 300 })));
    expect(usePageCorner.getState().right).toBe(312);
    // (a panel 320 wide slid open right of the canvas: 1280 - (960 - 300) of the window past the page)
    right = 960;
    SizeWatcher.made[0].told();
    expect(usePageCorner.getState().right).toBe(632);
  });

  it("keeps to the window's left edge beside a column filling the workspace", () => {
    const canvas = canvasBox(() => 1280);
    const store = createStore(() => ({ cover: 0 }));
    followPageEdge("tab-a", canvas, store);
    store.setState({ cover: 1280 });
    // (1280 - 12 - 320: the notices' left edge 12 from the window's)
    expect(usePageCorner.getState().right).toBe(948);
  });

  it("measures nothing for the store's other changes", () => {
    const canvas = canvasBox(() => 1280);
    const store = createStore(() => ({ cover: 200, other: 0 }));
    followPageEdge("tab-a", canvas, store);
    const was = canvas.measured;
    store.setState({ other: 1 });
    store.setState({ cover: 200 });
    expect(canvas.measured).toBe(was);
    expect(usePageCorner.getState().right).toBe(212);
  });
});
