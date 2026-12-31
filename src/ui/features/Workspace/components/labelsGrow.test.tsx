/**
 * The labels of a structure coming into view or leaving, through the real Labels2D, its batch's drawing told by the test: they tell
 * which atoms' letters are asked for and not drawn yet (drawnLayoutContext `LettersWaiting`) - set off the page's thread, a frame or
 * more after they are asked for - so that the whole structure is held for them; they are set at the structure's whole size at every
 * size it is drawn at, drawn smaller by their transform (never set again as it grows, so never a frame behind it); and they are as
 * strong as the rest of it (utils/appear `strengthOf`), with no rule of their own.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, LettersWaiting, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { layoutMolecule, type Atom } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { magnifiedOptions } from "../../../../lib/chem/layoutStructures";
import { scaledAbout, strengthAt } from "../utils/appear";
import Labels2D from "./Labels2D";

// (the page's typeface, read)
vi.mock("../../../fonts/typefaces", () => ({ useLabelFontUrl: () => "typeface-a.woff", useRunFontUrls: () => ({}), useCutUrls: () => ({}), cutName: () => "", needsFallback: () => false }));
// (the batch the labels are drawn by: what it holds, and drawn as the test says - troika sets letters off the page's thread)
const batch = vi.hoisted(() => ({
  held: new Map<string, unknown>(),
  drawn: new Set<string>(),
  told: new Set<() => void>(),
  runs: new Map<string, readonly { size: number; scale?: number }[]>(),
  level: new Map<string, number>(),
}));
vi.mock("./textBatch", async () => {
  const THREE = await import("three");
  const real = await vi.importActual<typeof import("./textBatch")>("./textBatch");
  class TextBatch {
    readonly root = new THREE.Group();
    has(key: string, item: unknown) {
      return batch.held.get(key) === item;
    }
    holds(key: string) {
      return batch.held.has(key);
    }
    set(key: string, item: unknown, runs: readonly { size: number; scale?: number }[], level: number) {
      batch.held.set(key, item);
      batch.runs.set(key, runs);
      batch.level.set(key, level);
    }
    keepOnly(keep: ReadonlySet<string>) {
      for (const k of [...batch.held.keys()]) if (!keep.has(k)) batch.held.delete(k);
    }
    due(key: string) {
      return this.shown(key);
    }
    unseen() {
      return ![...batch.held.keys()].some((key) => this.shown(key));
    }
    shown(key: string) {
      return batch.held.has(key) && batch.drawn.has(key);
    }
    members() {
      return [][Symbol.iterator]();
    }
    fadeKey(key: string, level: number) {
      batch.level.set(key, level);
    }
    setting() {
      return false;
    }
    onSynced(f: () => void) {
      batch.told.add(f);
      return () => void batch.told.delete(f);
    }
    dispose() {}
  }
  return { TextBatch, BOLD: 0, ITALIC_SLANT: 0, atSize: real.atSize };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done - WebGL 2 as far as anyone asks. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = {
    render: none,
    getPixelRatio: () => 1,
    capabilities: { isWebGL2: true },
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  batch.held.clear();
  batch.drawn.clear();
  batch.told.clear();
  batch.runs.clear();
  batch.level.clear();
});

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** Methylammonium: its N+ (id 11) labelled, its C (id 10) not. */
const atoms: Atom[] = [
  { id: 10, x: 0, y: 0, el: "C" },
  { id: 11, x: L * 0.866, y: L / 2, el: "N", charge: 1 },
];
/** It laid out at `k` of its size, about its middle, as a structure coming into view is (utils/appear `scaledAbout`, lib/chem/layoutStructures `magnifiedOptions`). */
const layoutAt = (k: number) => {
  const at = scaledAbout(atoms, k);
  return { atoms: at, layout: layoutMolecule(at, [{ a1: 0, a2: 1, order: 1 }], magnifiedOptions(opts, k), 1) };
};
const drawnAt = (letters: LettersWaiting, growing?: Map<number, number>, leaving?: Set<number>, held?: Set<number>): DrawnLayout => {
  const k = growing?.get(11) ?? 1;
  return { ...layoutAt(k), bonds: [], opts, laidAt: 1, letters, ...(growing ? { growing } : {}), ...(leaving ? { leaving } : {}), ...(held ? { held } : {}) } as DrawnLayout;
};

async function mount(first: DrawnLayout) {
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const doc = createWorkspaceDocument();
  const drawn = (value: DrawnLayout) => (
    <EditorProvider tabId="t" document={doc}>
      <DrawnLayoutContext.Provider value={value}>
        <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
          <Labels2D />
        </DrawnZoomContext.Provider>
      </DrawnLayoutContext.Provider>
    </EditorProvider>
  );
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(drawn(first));
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { advance(t: number): void } } }>).get(canvas)!.store.getState();
  // (frames drawn till the batch's letters have faded in, as they do once its typeface is read)
  let clock = 0;
  const frames = async () => {
    for (let i = 0; i < 60; i++) await act(async () => state.advance((clock += 50)));
  };
  await frames();
  return (value: DrawnLayout) => act(async () => void root.render(drawn(value)));
}

describe("the letters a structure coming into view waits for", () => {
  it("are its labelled atoms', set at no strength from the commit that brings it held, until the batch draws them", async () => {
    const letters = new LettersWaiting();
    const both = (k: number) => new Map([[10, k], [11, k]]);
    // (put down, held: its letters set - at no strength - and waited for)
    const held = drawnAt(letters, both(0.05), undefined, new Set([10, 11]));
    const render = await mount(held);
    expect([...batch.held.keys()]).toEqual(["atom-11"]);
    expect(batch.level.get("atom-11")).toBe(0);
    expect([...letters.get()]).toEqual([11]);
    // (drawn: told as the batch says so)
    batch.drawn.add("atom-11");
    act(() => batch.told.forEach((f) => f()));
    expect([...letters.get()]).toEqual([]);
    // (let go, at its first size - the same layout, the same letters, not set again: made as strong as the rest of it)
    const item = batch.held.get("atom-11");
    await render({ ...held, held: new Set<number>() });
    expect(batch.held.get("atom-11")).toBe(item);
    const first = batch.level.get("atom-11")!;
    // (of what it is at its size, which the view's ink makes fainter)
    await render(drawnAt(letters));
    const whole = batch.level.get("atom-11")!;
    expect(whole).toBeGreaterThan(0);
    expect(first / whole).toBeCloseTo(strengthAt(0.05), 6);
    await render(drawnAt(letters, both(0.05)));
    expect(batch.level.get("atom-11")! / whole).toBeCloseTo(strengthAt(0.05), 6);
    // (set again at the next size: drawn still)
    await render(drawnAt(letters, both(0.25)));
    expect([...letters.get()]).toEqual([]);
  });
  it("are none once nothing comes in", async () => {
    const letters = new LettersWaiting();
    const render = await mount(drawnAt(letters, new Map([[10, 0.6], [11, 0.6]])));
    expect([...letters.get()]).toEqual([11]);
    await render(drawnAt(letters));
    expect([...letters.get()]).toEqual([]);
  });
});

describe("the letters of a structure coming into view and leaving", () => {
  it("are set at its whole size at every size it is drawn at, drawn that much smaller by their transform: never set again as it grows", async () => {
    const letters = new LettersWaiting();
    const both = (k: number) => new Map([[10, k], [11, k]]);
    const render = await mount(drawnAt(letters));
    const whole = batch.runs.get("atom-11")!.map((r) => r.size);
    expect(whole.length).toBeGreaterThan(1);
    expect(batch.runs.get("atom-11")!.every((r) => r.scale == null)).toBe(true);
    for (const k of [0.05, 0.25, 0.4197, 0.7723]) {
      await render(drawnAt(letters, both(k)));
      const runs = batch.runs.get("atom-11")!;
      // (the same sizes, to the number: troika sets a member's letters again only as its size changes)
      expect(runs.map((r) => r.size)).toEqual(whole);
      expect(runs.every((r) => r.scale === k)).toBe(true);
    }
  });
  it("are as strong as the rest of it at each size, coming in and going: the one curve, no rule of their own", async () => {
    const letters = new LettersWaiting();
    const both = (k: number) => new Map([[10, k], [11, k]]);
    // (of what it is at its size, which the view's ink makes fainter)
    const render = await mount(drawnAt(letters, both(0.05)));
    await render(drawnAt(letters));
    const whole = batch.level.get("atom-11")!;
    expect(whole).toBeGreaterThan(0);
    for (const k of [0.05, 0.25, 0.4197, 0.5617, 0.7723, 1]) {
      await render(drawnAt(letters, k < 1 ? both(k) : undefined));
      expect(batch.level.get("atom-11")! / whole).toBeCloseTo(strengthAt(k), 6);
    }
    // (leaving: the mirror, by its size)
    for (const k of [0.7723, 0.4197, 0.25, 0.05]) {
      await render(drawnAt(letters, both(k), new Set([10, 11])));
      expect(batch.level.get("atom-11")! / whole).toBeCloseTo(strengthAt(k), 6);
    }
  });
  it("are drawn at their size where the structure is, one too large to be laid out at each size: as strong as it, and no smaller", async () => {
    const letters = new LettersWaiting();
    const render = await mount(drawnAt(letters, new Map([[10, 0.05], [11, 0.05]])));
    await render(drawnAt(letters));
    const whole = batch.level.get("atom-11")!;
    for (const k of [0.05, 0.25, 0.7723]) {
      await render({ ...drawnAt(letters), growing: new Map([[10, k], [11, k]]), faded: new Set([10, 11]) });
      expect(batch.runs.get("atom-11")!.every((r) => (r.scale ?? 1) === 1)).toBe(true);
      expect(batch.level.get("atom-11")! / whole).toBeCloseTo(strengthAt(k), 6);
    }
  });
});
