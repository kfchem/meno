/**
 * The labels of a structure being turned, through the real Labels2D, its batch told by the test: set at each place of the turn as they
 * go there, one set otherwise from one frame to the next - NH become HN - goes over as the one it was fades out by its atom and the one
 * it is fades in, by a key of its own; one only carried round is the same label all through, and nothing goes over as it is let go set
 * as it was last. (docs/EDITOR-2D.md, *Pointer and keys, in 2D and 3D*)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { selectionMoving } from "../utils/dragSelection";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { layoutMolecule, type Atom } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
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
// (what goes is kept until the test ends: no timer of the page's runs)
beforeEach(() => void vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout: () => 0, clearTimeout: () => undefined }));
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  batch.held.clear();
  batch.drawn.clear();
  batch.told.clear();
  batch.runs.clear();
  batch.level.clear();
  selectionMoving.active = false;
  vi.unstubAllGlobals();
});

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** Methylamine and its ammonium beside it, each turned by `degrees` about its carbon: the labels of N (ids 11 and 21) upright, their H on the side they go. */
const turnedBy = (degrees: number): DrawnLayout => {
  const t = (degrees * Math.PI) / 180;
  const atoms: Atom[] = [
    { id: 10, x: 0, y: 0, el: "C" },
    { id: 11, x: L * Math.cos(t), y: L * Math.sin(t), el: "N" },
    { id: 20, x: 6 * L, y: 0, el: "C" },
    { id: 21, x: 6 * L + L * Math.cos(t), y: L * Math.sin(t), el: "O" },
    { id: 22, x: 6 * L + 2 * L * Math.cos(t), y: 2 * L * Math.sin(t), el: "C" },
  ];
  const bonds = [
    { a1: 0, a2: 1, order: 1 as const },
    { a1: 2, a2: 3, order: 1 as const },
    { a1: 3, a2: 4, order: 1 as const },
  ];
  return { atoms, layout: layoutMolecule(atoms, bonds, opts, 1), bonds, opts, laidAt: 1 } as unknown as DrawnLayout;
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
  return { store: storeOf(doc), render: (value: DrawnLayout) => act(async () => void root.render(drawn(value))) };
}

const letters = (d: DrawnLayout, atom: number) => d.layout.texts.find((t) => t.atom === atom)!.text;

describe("the labels of a structure being turned", () => {
  it("go over from one side to the other as one fading out and the other in, at the frame they are set so", async () => {
    // (NH2 on the right of its bond, H2N on its left)
    expect([letters(turnedBy(10), 1), letters(turnedBy(170), 1)]).toEqual(["NH2", "H2N"]);
    const { store, render } = await mount(turnedBy(10));
    expect([...batch.held.keys()].sort()).toEqual(["atom-11", "atom-21"]);
    await act(async () => {
      selectionMoving.active = true;
      store.getState().beginPanHold(1);
    });
    // (carried round, set as it was: the same label)
    await render(turnedBy(30));
    expect([...batch.held.keys()].sort()).toEqual(["atom-11", "atom-21"]);
    // (past upright, set the other way round: both there, the one going by its atom; the O's, which has no side, the same label still)
    await render(turnedBy(150));
    expect([...batch.held.keys()].sort()).toEqual(["atom-11", "atom-11~1", "atom-21"]);
    const going = batch.held.get("atom-11") as { text: string; x: number; y: number };
    const n = turnedBy(150).atoms[1];
    expect(going.text).toBe("NH2");
    expect(Math.hypot(going.x - n.x, going.y - n.y)).toBeLessThan(L / 2);
    expect((batch.held.get("atom-11~1") as { text: string }).text).toBe("H2N");
    // (let go set as it was last: nothing goes over again)
    await act(async () => {
      selectionMoving.active = false;
      store.getState().endPanHold(1);
    });
    await render(turnedBy(150));
    expect([...batch.held.keys()].filter((k) => k.startsWith("atom-11~"))).toEqual(["atom-11~1"]);
  });
  it("are as they are while a selection is only held: nothing goes over but in a turn", async () => {
    const { store, render } = await mount(turnedBy(10));
    await act(async () => store.getState().beginPanHold(1));
    await render(turnedBy(150));
    expect([...batch.held.keys()].sort()).toEqual(["atom-11", "atom-21"]);
  });
  it("go over likewise as many structures set off for a drawing laid out already, one set there as it was the same label", async () => {
    const { render } = await mount(turnedBy(10));
    const way = {};
    await render({ ...turnedBy(150), way });
    expect([...batch.held.keys()].sort()).toEqual(["atom-11", "atom-11~1", "atom-21"]);
    expect((batch.held.get("atom-11") as { text: string }).text).toBe("NH2");
    expect((batch.held.get("atom-11~1") as { text: string }).text).toBe("H2N");
    // (the same way, a frame on: nothing goes over again)
    await render({ ...turnedBy(150), way });
    expect([...batch.held.keys()].filter((k) => k.startsWith("atom-11~"))).toEqual(["atom-11~1"]);
  });
});
