/**
 * The labels of a structure being turned, through the real Labels2D, its batch told by the test: set at each place of the turn as they
 * go there, one set otherwise from one frame to the next - NH become HN - goes over as the one it was fades out by its atom and the one
 * it is fades in, by a key of its own; one only carried round is the same label all through, and nothing goes over as it is let go set
 * as it was last. (docs/EDITOR-2D.md, *Pointer and keys, in 2D and 3D*)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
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
    // (letters asked for are set by the next frame, as nearly always)
    due(key: string) {
      return this.holds(key);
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
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    root.render(drawn(first));
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let t = 0;
  return { store: storeOf(doc), render: (value: DrawnLayout) => act(async () => void root.render(drawn(value))), frame: (dt = 1 / 60) => act(async () => three.advance((t += dt), true)) };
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

describe("a label that becomes another where it stands", () => {
  /** An atom `el` with a bond to its left, and, `more`, one out of it to the right: NH2 and NH, OH and O. */
  const label = (el: string, more: boolean | 2, over?: object): DrawnLayout => {
    const atoms: Atom[] = [{ id: 10, x: 0, y: 0, el: "C" }, { id: 11, x: L * 0.866, y: L / 2, el }, ...(more ? [{ id: 12, x: 2 * L * 0.866, y: 0, el: "C" }] : []), ...(more === 2 ? [{ id: 13, x: L * 0.866, y: 1.5 * L, el: "C" }] : [])];
    const bonds = [{ a1: 0, a2: 1, order: 1 as const }, ...(more ? [{ a1: 1, a2: 2, order: 1 as const }] : []), ...(more === 2 ? [{ a1: 1, a2: 3, order: 1 as const }] : [])];
    return { atoms, layout: layoutMolecule(atoms, bonds, opts, 1), bonds, opts, laidAt: 1, over } as unknown as DrawnLayout;
  };
  /** What is drawn, each by its letters and how strong, the symbol first. */
  const seen = () => [...batch.held.keys()].filter((k) => k.startsWith("atom-11")).sort().map((k) => [(batch.runs.get(k) as unknown as { text: string }[]).map((r) => r.text).join(""), Math.round(batch.level.get(k)! * 100) / 100] as const);
  const of = (text: string) => seen().filter(([t]) => t === text).map(([, v]) => v);

  /** Mounted, its letters all come into view. */
  const there = async (d: DrawnLayout) => {
    const page = await mount(d);
    for (let i = 0; i < 60; i++) await page.frame();
    await page.render({ ...d, layout: { ...d.layout, texts: d.layout.texts.map((t) => ({ ...t })) } });
    return page;
  };

  it("keeps its symbol whole in every frame, the letters that go and come fading each where it stands, and is whole again at the end", async () => {
    const { render, frame } = await there(label("N", false));
    expect(seen()).toEqual([["NH2", 1]]);
    const way = {};
    await render(label("N", true, way));
    let [out, into] = [1, 0];
    for (let i = 0; i < 4; i++) {
      await frame();
      expect(of("N")).toEqual([1]);
      expect(of("2")[0]).toBeLessThan(out);
      expect(Math.min(...of("H"))).toBeLessThan(1);
      expect(of("H")).toHaveLength(2);
      expect(Math.max(...of("H").filter((v) => v !== of("2")[0]))).toBeGreaterThan(into);
      [out, into] = [of("2")[0], Math.max(...of("H").filter((v) => v !== of("2")[0]))];
      await render(label("N", true, way));
    }
    for (let i = 0; i < 8; i++) await frame();
    expect(of("H").sort()).toEqual([0, 1]);
    await render(label("N", true));
    expect(seen()).toEqual([["NH", 1]]);
  });

  it("goes back from where its letters are, changed again on the way", async () => {
    const { render, frame } = await there(label("O", false));
    await render(label("O", true, {}));
    for (let i = 0; i < 3; i++) await frame();
    const [half] = of("H");
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.95);
    const back = {};
    await render(label("O", false, back));
    expect(of("H")).toEqual([half]);
    expect(of("O")).toEqual([1]);
    await frame();
    expect(of("H")[0]).toBeGreaterThan(half);
    for (let i = 0; i < 10; i++) await frame();
    expect(seen()).toEqual([["O", 1], ["H", 1]]);
  });

  it("begins one step on, however long the page drew nothing before it", async () => {
    const { render, frame } = await there(label("O", true));
    await frame();
    await render(label("O", false, {}));
    await frame(3);
    expect(of("H")[0]).toBeGreaterThan(0);
    expect(of("H")[0]).toBeLessThan(0.6);
  });

  it("lets the letters gone before go on fading as it changes once more, none of them there or gone at once", async () => {
    const { render, frame } = await there(label("N", false));
    await render(label("N", true, {}));
    for (let i = 0; i < 2; i++) await frame();
    const [two] = of("2");
    const both = of("H").sort();
    await render(label("N", 2, {}));
    expect(of("N")).toEqual([1]);
    expect(of("2")).toEqual([two]);
    expect(of("H").sort()).toEqual(both);
    for (let i = 0; i < 10; i++) await frame();
    expect([...of("2"), ...of("H")]).toEqual([0, 0, 0]);
    await render(label("N", 2));
    expect(seen()).toEqual([["N", 1]]);
  });

  it("is the new one at once where its symbol is another, or where no drawing goes over", async () => {
    const { render } = await there(label("N", false));
    await render(label("O", false, {}));
    expect(seen()).toEqual([["OH", 1]]);
    await render(label("O", true));
    expect(seen()).toEqual([["O", 1]]);
  });
});
