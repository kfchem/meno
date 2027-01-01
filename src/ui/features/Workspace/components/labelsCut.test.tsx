/**
 * A label with bold or italic letters, through the real Labels2D, its batch's drawing told by the test: while the file those letters
 * are drawn from is being read, what was drawn there stays as it was, and a label not drawn yet is not drawn first in upright letters
 * thickened or leaned; once it is read, the letters are the typeface's own, a label that waited fading in.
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
import { layoutMolecule, type Atom, type TextItem } from "../../../../lib/chem/layout2d";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import Labels2D from "./Labels2D";
import { readGlyphs, registerCut } from "../../../../lib/chem/labelFonts";
import { readFileSync } from "node:fs";
import { parse } from "opentype.js/dist/opentype.mjs";

type Run = { text: string; font?: string; bold: boolean; italic: boolean };
// (the page's typeface, read; its bold and italic as the test says)
const cuts = vi.hoisted(() => ({ urls: {} as Record<string, string | null>, heard: new Set<() => void>() }));
vi.mock("../../../fonts/typefaces", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (f: () => void) => (cuts.heard.add(f), () => void cuts.heard.delete(f));
  const none = {};
  return {
    useLabelFontUrl: () => "typeface-a.woff",
    useRunFontUrls: () => none,
    useCutUrls: () => useSyncExternalStore(subscribe, () => cuts.urls),
    cutName: (_: string, as: { bold?: boolean; italic?: boolean }) => `${as.bold ? "bold" : ""}${as.italic ? "italic" : ""}`,
    needsFallback: () => false,
  };
});
/** A file read, or found to be none. */
const read = (urls: Record<string, string | null>) =>
  act(async () => {
    cuts.urls = { ...cuts.urls, ...urls };
    cuts.heard.forEach((f) => f());
  });
// (the batch the labels are drawn by: what it holds)
const batch = vi.hoisted(() => ({
  held: new Map<string, unknown>(),
  drawn: new Set<string>(),
  told: new Set<() => void>(),
  runs: new Map<string, readonly Run[]>(),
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
    set(key: string, item: unknown, runs: readonly Run[], level: number) {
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
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  batch.held.clear();
  batch.drawn.clear();
  batch.told.clear();
  batch.runs.clear();
  batch.level.clear();
  cuts.urls = {};
});

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
// (what the bold's file holds, as reading it hands on)
const file = readFileSync(new URL("../../../../../src-tauri/resources/fonts/IBMPlexSans-Bold.ttf", import.meta.url));
registerCut(opts.fontFamily!, { bold: true }, readGlyphs(parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength))));
/** Methylammonium, its label set as `as` says. */
const atoms: Atom[] = [
  { id: 10, x: 0, y: 0, el: "C" },
  { id: 11, x: L * 0.866, y: L / 2, el: "N", charge: 1 },
];
const drawnAs = (as: { bold?: true; italic?: true }): DrawnLayout => {
  const layout = layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 1 }], opts, 1);
  const texts = layout.texts.map((t): TextItem => ({ ...t, runs: (t.runs ?? [{ text: t.text }]).map((r) => ({ ...r, ...as })) }));
  return { atoms, layout: { ...layout, texts }, bonds: [], opts, laidAt: 1, letters: new LettersWaiting() } as unknown as DrawnLayout;
};
const runs = () => batch.runs.get("atom-11")!;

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
  return { frames, render: (value: DrawnLayout) => act(async () => void root.render(drawn(value))) };
}

describe("a label's bold and italic letters", () => {
  it("leave the label as it was until their file is read, and are then drawn from it, neither thickened nor leaned", async () => {
    const { render } = await mount(drawnAs({}));
    const was = batch.held.get("atom-11");
    expect(was).toBeDefined();
    await render(drawnAs({ bold: true }));
    expect(batch.held.get("atom-11")).toBe(was);
    expect(runs().some((r) => r.bold)).toBe(false);
    await read({ bold: "bold.ttf" });
    expect(batch.held.get("atom-11")).not.toBe(was);
    expect(runs().map((r) => [r.text, r.font, r.bold, r.italic])).toEqual(runs().map((r) => [r.text, "bold.ttf", false, false]));
    // (one label going over to the other: at its full strength, as any label edited is)
    expect(batch.level.get("atom-11")).toBeGreaterThan(0);
  });

  it("are not drawn first in upright ones: a label new to the page waits for its file, and fades in", async () => {
    const { frames } = await mount(drawnAs({ italic: true }));
    expect(batch.held.has("atom-11")).toBe(false);
    await read({ italic: "italic.ttf" });
    expect(batch.held.has("atom-11")).toBe(true);
    expect(batch.level.get("atom-11")).toBe(0);
    await frames();
    expect(batch.level.get("atom-11")).toBeGreaterThan(0);
  });

  it("are the upright ones, thickened or leaned, where the typeface has none", async () => {
    await mount(drawnAs({ bold: true, italic: true }));
    await read({ bolditalic: null });
    expect(runs().every((r) => r.bold && r.italic && !r.font)).toBe(true);
  });
});
