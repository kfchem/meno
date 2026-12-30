/**
 * The letters of the page while the first one its typeface has not is typed - a degree sign, a Japanese letter: IBM Plex Sans JP is read
 * for it, and the drawing is laid out anew with its letters. Every letter there stays drawn till those of the new layout are set, off
 * the page's thread, a frame or more after they are asked for. Through the real Labels2D and its real batch, the files read as the app
 * reads them; troika's setting of letters alone is told by the test when it ends.
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Text } from "troika-three-text";
import { act, useMemo } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, LettersWaiting, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { labelSetOf, layoutMolecule, type Atom } from "../../../../lib/chem/layout2d";
import { wordsSet } from "../../../../lib/chem/captions";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { useTypefaces } from "../../../fonts/typefaces";
import Labels2D, { WholeTexts2D } from "./Labels2D";
import { TextBatch } from "./textBatch";
import { PageSeenContext, usePageShown } from "./pageSeen";
import { WholeFrame } from "./wholeFrame";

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

/** The Japanese typeface's file, let go of by the test. */
let japanese: (() => void) | null = null;
/** The letters being set, each finished by the test. */
let setting: (() => void)[] = [];
/** The batches on the page. */
let batches: Set<TextBatch>;
const mounted: (() => Promise<void>)[] = [];
beforeEach(() => {
  [japanese, setting, batches] = [null, [], new Set()];
  vi.stubGlobal("fetch", async (url: string) => {
    const path = /(?:src|src-tauri)\/(?:assets|resources)\/.*$/.exec(url)![0];
    if (path.includes("SansJP")) await new Promise<void>((done) => (japanese = done));
    const b = readFileSync(new URL(`../../../../../${path}`, import.meta.url));
    return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) };
  });
  vi.spyOn(Text.prototype, "sync").mockImplementation(function (this: Text) {
    const t = this as Text & { _needsSync: boolean; _isSyncing: boolean };
    if (!t._needsSync) return t;
    t._needsSync = false;
    t._isSyncing = true;
    setting.push(() => {
      t._isSyncing = false;
      t.dispatchEvent({ type: "synccomplete" } as never);
    });
    return t;
  });
  const set = TextBatch.prototype.set;
  vi.spyOn(TextBatch.prototype, "set").mockImplementation(function (this: TextBatch, ...a) {
    batches.add(this);
    return set.apply(this, a);
  });
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The letters seen in a frame drawn now: of each label drawn, on a batch that is on the page and shown. */
function seen(): string[] {
  const shown = (o: THREE.Object3D | null): boolean => o === null || (o.visible && shown(o.parent));
  return [...batches]
    .filter((b) => b.root.parent && shown(b.root))
    .flatMap((b) => [...(b as unknown as { held: Map<string, { members: Text[] }> }).held].filter(([key]) => b.shown(key)).map(([, h]) => h.members.map((t) => t.text).join("")))
    .sort();
}

const STYLE = styleOf(DEFAULT_STYLE_CHOICE);
/** Methanol: its OH the label. */
const atoms: Atom[] = [
  { id: 10, x: 0, y: 0, el: "C" },
  { id: 11, x: L * 0.866, y: L / 2, el: "O" },
];
/** A page with a drawing and `words` on it, its options made anew as a typeface's letters come in (components/DrawnLayout). */
function Page({ words, front, whole }: { words: string; front: boolean; whole?: () => void }) {
  const fonts = useTypefaces(STYLE.fontFamily);
  const letters = useMemo(() => new LettersWaiting(), []);
  const drawn = useMemo(() => {
    const opts = editorLayoutOptions(STYLE);
    return { atoms, bonds: [], opts, layout: layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 1 }], opts, 1), laidAt: 1, letters } as unknown as DrawnLayout;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fonts: made anew as a typeface's letters come in
  }, [fonts, letters]);
  const items = useMemo(() => wordsSet({ text: words, x: 0, y: 3 }, drawn.opts, labelSetOf(drawn.opts), { x: 0, y: 0 }).items, [words, drawn]);
  const shown = usePageShown(whole, front);
  return (
    <PageSeenContext.Provider value={shown.seen}>
      <DrawnLayoutContext.Provider value={drawn}>
        <Labels2D />
        <WholeTexts2D texts={items} fadeIn />
        {shown.drawn && <WholeFrame active={front} drawn={shown.drawn} />}
      </DrawnLayoutContext.Provider>
    </PageSeenContext.Provider>
  );
}

async function mount(whole?: () => void) {
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const doc = createWorkspaceDocument();
  const page = (words: string, front: boolean, whole?: () => void) => (
    <EditorProvider tabId="t" document={doc}>
      <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
        <Page words={words} front={front} whole={whole} />
      </DrawnZoomContext.Provider>
    </EditorProvider>
  );
  await act(async () => void (await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true })));
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { advance(t: number): void } } }>).get(canvas)!.store.getState();
  let clock = 0;
  return {
    type: (words: string, front = true, told = whole) => act(async () => void root.render(page(words, front, told))),
    /** Put by and brought in front again, for `told` to be told, before it is drawn in between. */
    putByAndBack: (words: string, told: () => void) => act(async () => [false, true].forEach((front) => root.render(page(words, front, front ? told : whole)))),
    frame: () => act(async () => state.advance((clock += 16))),
  };
}
/** Every letter asked for set, and the batches packed with them. */
const lettersSet = () =>
  act(async () => {
    while (setting.length) {
      setting.shift()!();
      await new Promise((done) => setImmediate(done));
    }
  });

describe("the letters of the page as the first one its typeface has not is typed", () => {
  it("stay drawn, every one, till the page's are set again with the typeface read for it", async () => {
    const { type, frame } = await mount();
    await type("CH2Cl2, 0 ");
    await vi.waitFor(async () => {
      await lettersSet();
      expect(seen()).toHaveLength(2);
    }, { timeout: 8000 });
    const before = seen();
    expect(before.some((t) => t.includes("OH"))).toBe(true);
    // (the degree sign typed: IBM Plex Sans JP asked for, the words as they were till it is read)
    await type("CH2Cl2, 0 \u00B0");
    await vi.waitFor(() => expect(japanese).not.toBeNull());
    await frame();
    expect(seen()).toEqual(before);
    // (read: the page laid out anew, and not one of its letters set again yet)
    await act(async () => japanese!());
    await vi.waitFor(async () => {
      await frame();
      expect(setting.length).toBeGreaterThan(0);
    }, { timeout: 20_000 });
    expect(seen()).toEqual(before);
    // (set: the words with the sign, the label as it was)
    await lettersSet();
    await frame();
    expect(seen()).toHaveLength(2);
    expect(seen().some((t) => t.includes("\u00B0"))).toBe(true);
    expect(seen().some((t) => t.includes("OH"))).toBe(true);
  }, 60_000);
});

describe("the first whole frame of a page", () => {
  it("is told once each time the page comes in front, never before every letter is set and at its full strength", async () => {
    const told: string[][] = [];
    const { type, frame } = await mount(() => told.push(seen()));
    await type("CH2Cl2, 0 ");
    // (the letters asked for and none of them set, however many frames are drawn)
    await vi.waitFor(async () => {
      await frame();
      expect(setting.length).toBeGreaterThan(0);
    }, { timeout: 20_000 });
    for (let i = 0; i < 30; i++) await frame();
    expect(told).toEqual([]);
    await vi.waitFor(async () => {
      await lettersSet();
      await frame();
      expect(told).toHaveLength(1);
    }, { timeout: 8000 });
    expect(told[0]).toHaveLength(2);
    expect(told[0].some((t) => t.includes("OH"))).toBe(true);
    for (let i = 0; i < 5; i++) await frame();
    expect(told).toHaveLength(1);
    // (left, and come back to: told again, at its first frame)
    await type("CH2Cl2, 0 ", false);
    await frame();
    expect(told).toHaveLength(1);
    await type("CH2Cl2, 0 ");
    await frame();
    expect(told).toHaveLength(2);
  }, 60_000);

  it("is told to who shows it again before it was drawn put by, and once", async () => {
    let [first, again] = [0, 0];
    const { type, frame, putByAndBack } = await mount(() => first++);
    await type("CH2Cl2, 0 ");
    await vi.waitFor(async () => {
      await lettersSet();
      await frame();
      expect(first).toBe(1);
    }, { timeout: 20_000 });
    await putByAndBack("CH2Cl2, 0 ", () => again++);
    for (let i = 0; i < 5; i++) await frame();
    expect([first, again]).toEqual([1, 1]);
  }, 60_000);

  it("waits for no letter's easing in, which nobody would see: it is whole at the frame after the last is set", async () => {
    let told = 0;
    const { type, frame } = await mount(() => told++);
    await type("CH2Cl2, 0 ");
    await vi.waitFor(async () => {
      await frame();
      expect(setting.length).toBeGreaterThan(0);
    }, { timeout: 20_000 });
    let frames = 0;
    await vi.waitFor(async () => {
      await lettersSet();
      expect(setting).toHaveLength(0);
      expect(seen()).toHaveLength(2);
    }, { timeout: 8000 });
    while (!told && frames < 60) {
      await frame();
      frames++;
    }
    expect(frames).toBe(1);
  }, 60_000);
});
