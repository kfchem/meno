/**
 * The labels tell which atoms' letters are asked for and not drawn yet (drawnLayoutContext `LettersWaiting`): the letters of a
 * structure coming into view are set off the page's thread, a frame or more after they are asked for, and the marks of a label - a
 * charge's sign and circle, a radical's dots - wait for them. Through the real Labels2D, its batch's drawing told by the test.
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
import Labels2D from "./Labels2D";

// (the page's typeface, read)
vi.mock("../../../fonts/typefaces", () => ({ useLabelFontUrl: () => "typeface-a.woff", useRunFontUrls: () => ({}), needsFallback: () => false }));
// (the batch the labels are drawn by: what it holds, and drawn as the test says - troika sets letters off the page's thread)
const batch = vi.hoisted(() => ({ held: new Map<string, unknown>(), drawn: new Set<string>(), told: new Set<() => void>() }));
vi.mock("./textBatch", async () => {
  const THREE = await import("three");
  class TextBatch {
    readonly root = new THREE.Group();
    has(key: string, item: unknown) {
      return batch.held.get(key) === item;
    }
    holds(key: string) {
      return batch.held.has(key);
    }
    set(key: string, item: unknown) {
      batch.held.set(key, item);
    }
    keepOnly(keep: ReadonlySet<string>) {
      for (const k of [...batch.held.keys()]) if (!keep.has(k)) batch.held.delete(k);
    }
    shown(key: string) {
      return batch.held.has(key) && batch.drawn.has(key);
    }
    members() {
      return [][Symbol.iterator]();
    }
    fadeKey() {}
    setting() {
      return false;
    }
    onSynced(f: () => void) {
      batch.told.add(f);
      return () => void batch.told.delete(f);
    }
    dispose() {}
  }
  return { TextBatch, BOLD: 0, ITALIC_SLANT: 0 };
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
});

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** Methylammonium: its N+ (id 11) labelled, its C (id 10) not. */
const atoms: Atom[] = [
  { id: 10, x: 0, y: 0, el: "C" },
  { id: 11, x: L * 0.866, y: L / 2, el: "N", charge: 1 },
];
const layout = layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 1 }], opts, 1);
const drawnAt = (letters: LettersWaiting, growing?: Map<number, number>, leaving?: Set<number>): DrawnLayout =>
  ({ atoms, bonds: [], opts, layout, laidAt: 1, letters, ...(growing ? { growing } : {}), ...(leaving ? { leaving } : {}) }) as DrawnLayout;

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
  void _roots;
  return (value: DrawnLayout) => act(async () => void root.render(drawn(value)));
}

describe("the letters a structure coming into view waits for", () => {
  it("are its labelled atoms' from the commit that asks for them until the batch draws them", async () => {
    const letters = new LettersWaiting();
    const both = (k: number) => new Map([[10, k], [11, k]]);
    // (under half its size: none asked for)
    const render = await mount(drawnAt(letters, both(0.42)));
    expect([...letters.get()]).toEqual([]);
    expect(batch.held.size).toBe(0);
    // (past half its size: the N's letters asked for, not drawn yet)
    await render(drawnAt(letters, both(0.56)));
    expect([...batch.held.keys()]).toEqual(["atom-11"]);
    expect([...letters.get()]).toEqual([11]);
    // (drawn: told as the batch says so)
    batch.drawn.add("atom-11");
    act(() => batch.told.forEach((f) => f()));
    expect([...letters.get()]).toEqual([]);
    // (set again at the next size: drawn still)
    await render(drawnAt(letters, both(0.68)));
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
