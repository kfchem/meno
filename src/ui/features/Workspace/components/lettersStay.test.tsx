import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Text, type BatchedText } from "troika-three-text";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Drawn } from "../store/types";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout } from "./drawnLayoutContext";
import Labels2D from "./Labels2D";
import { LETTERS_MOST_MS } from "./lettersFirst";
import { forgetLetters } from "./setLetters";
import { measured } from "../../../../testing/timeouts";

// A label that changes is never blank: in every frame drawn the letters are those of the drawing the bonds are drawn from. Through the
// real provider, labels and batch; only the setting of letters - off the page's thread, in a page - is done here, when the test says.

const face = vi.hoisted(() => ({ url: "typeface-a.woff" as string | null }));
vi.mock("../../../fonts/typefaces", () => ({ useLabelFontUrl: () => face.url, useRunFontUrls: () => ({}), useCutUrls: () => ({}), useTypefaces: () => 0, cutName: () => "", needsFallback: () => false }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, `onFrame` told as it is asked to draw. */
function nothingDrawn(onFrame: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const host = { style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy(
    { render: onFrame, getPixelRatio: () => 1, capabilities: { isWebGL2: true }, domElement: { ...host, parentElement: host }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } },
    handler,
  );
}

let clock = 0;
let timers: { id: number; at: number; f: () => void }[] = [];
const mounted: (() => Promise<void>)[] = [];
beforeEach(() => {
  const none = () => undefined;
  let next = 1;
  const setTimer = (f: () => void, ms = 0) => (timers.push({ id: next, at: clock + ms, f }), next++);
  const clearTimer = (id: number) => void (timers = timers.filter((t) => t.id !== id));
  vi.stubGlobal("window", { addEventListener: none, removeEventListener: none, setTimeout: setTimer, clearTimeout: clearTimer, requestAnimationFrame: () => 0, cancelAnimationFrame: none, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", none);
  clock = 1000;
  timers = [];
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  forgetLetters();
});


const sheet = { image: Object.assign(new EventTarget(), { width: 1, height: 1 }) };
/** Letters asked for and not set yet. */
let pending: (() => void)[] = [];
beforeEach(() => {
  pending = [];
  face.url = "typeface-a.woff";
  vi.spyOn(Text.prototype, "sync").mockImplementation(function (this: Text, callback?: () => void) {
    const t = this as Text;
    if (!t._needsSync) return;
    t._needsSync = false;
    t._isSyncing = true;
    const { text, fontSize } = t;
    pending.push(() => {
      t._isSyncing = false;
      const glyphBounds = Float32Array.from([...text].flatMap((_, i) => [i * fontSize, 0, (i + 1) * fontSize, fontSize]));
      const set = { sdfTexture: sheet as unknown as THREE.Texture, glyphBounds, glyphAtlasIndices: Float32Array.from([...text].map((c) => c.charCodeAt(0))), blockBounds: [0, 0, fontSize * text.length, fontSize] };
      t._textRenderInfo = set;
      t.geometry.updateGlyphs(set.glyphBounds, set.glyphAtlasIndices, set.blockBounds, null, null);
      t.dispatchEvent({ type: "synccomplete" } as never);
      callback?.();
    });
  });
});

/** A frame as it is drawn: the letters there, those of the layout the bonds are drawn from, where the N of them stands, and how strong the faintest is. */
type Seen = { letters: string; laid: string; bonds: string; at: number; least: number };

async function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const frames: Seen[] = [];
  const drawn: { now: ReturnType<typeof useDrawnLayout> | null } = { now: null };
  function Now() {
    const now = useDrawnLayout();
    useLayoutEffect(() => void (drawn.now = now));
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const state = () => (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  const seen = (): Seen => {
    // (as the renderer begins a frame)
    state().scene.updateMatrixWorld();
    const there: { c: string; x: number; level: number }[] = [];
    state().scene.traverse((o) => {
      const members = (o as BatchedText)._members;
      if (!members?.size) return;
      const by = new Map([...members].map(([t, p]) => [p.index, t]));
      const g = (o as BatchedText).geometry;
      const of = [...((g.getAttribute("aTroikaTextBatchMemberIndex")?.array ?? []) as Uint16Array)];
      const glyphs = (g.getAttribute("aTroikaGlyphIndex")?.array ?? []) as Float32Array;
      of.forEach((m, i) => by.get(m)!.fillOpacity > 0 && there.push({ c: String.fromCharCode(glyphs[i]), x: by.get(m)!.position.x, level: by.get(m)!.fillOpacity }));
    });
    const { layout } = drawn.now!;
    return {
      letters: there.map((l) => l.c).sort().join(""),
      laid: [...layout.texts.map((t) => t.text).join("")].filter((c) => c !== "+").sort().join(""),
      bonds: layout.lines.map((l) => [l.x1, l.y1, l.x2, l.y2].map((v) => v.toFixed(3)).join()).join(" "),
      at: there.find((l) => l.c === "N")?.x ?? NaN,
      least: Math.min(1, ...there.map((l) => l.level)),
    };
  };
  await act(async () => {
    await root.configure({ gl: nothingDrawn(() => void (drawn.now && frames.push(seen()))) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 60, position: [0, 0, 100] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Labels2D />
          <Now />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  let t = 0;
  /** `n` frames, the letters asked for set after the first `slow` of them. */
  const run = async (n: number, slow = 0) => {
    for (let i = 0; i < n; i++) {
      clock += 1000 / 60;
      t += 1 / 60;
      await act(async () => {
        const due = timers.filter((x) => x.at <= clock);
        timers = timers.filter((x) => x.at > clock);
        for (const x of due) x.f();
      });
      await act(async () => state().advance(t, true));
      if (i >= slow) await act(async () => pending.splice(0).forEach((f) => f()));
    }
  };
  /** The frames after `edit`: the first is the one the edit is drawn in. */
  const after = async (edit: () => void, n: number, slow = 0) => {
    const from = frames.length;
    await act(async () => edit());
    await run(n, slow);
    return frames.slice(from);
  };
  // (diethylamine, NH in its middle)
  await after(() => st().pasteModel({ atoms: [0, 1, 2, 3, 4].map((i) => ({ id: i + 1, x: 1.3 * i, y: i % 2 ? 0.75 : 0, r: 0.9, el: i === 2 ? "N" : "C" })), bonds: [1, 2, 3, 4].map((i) => ({ id: i, a: i, b: i + 1, order: 1 })), arrows: [], pluses: [] } as unknown as Drawn), 60);
  const n = st().model.atoms.find((a) => a.el === "N")!.id;
  return { doc, st, after, n };
}

const last = <T,>(of: readonly T[]): T => of[of.length - 1];

describe("a label that changes", () => {
  it("is of letters set before in the very next frame, the bonds with it: no frame without them, none with the old", async () => {
    const { doc, st, after, n } = await page();
    await after(() => st().stepCharge(n, 1), 20);
    for (const edit of [() => doc.undo(), () => doc.redo(), () => doc.undo()]) {
      const frames = await after(edit, 4, 9);
      expect(frames.map((f) => f.letters)).toEqual(frames.map(() => last(frames).laid));
      expect(new Set(frames.map((f) => f.bonds)).size).toBe(1);
      expect(last(frames).letters).toContain("N");
    }
  }, measured(400));

  it("become one of letters never set is as it was, bonds and all, till they are set, and then the new one whole", async () => {
    const { st, after, n } = await page();
    const [before] = await after(() => {}, 1);
    const frames = await after(() => st().writeLabel([n], "Se"), 6, 1);
    expect(st().model.atoms.find((a) => a.id === n)!.el).toBe("Se");
    // (asked for as it is drawn, set after the second frame)
    expect(frames.slice(0, 2)).toEqual([before, before]);
    for (const f of frames.slice(2)) expect([f.letters, f.laid]).toEqual([last(frames).laid, last(frames).laid]);
    expect(last(frames).letters).toBe([..."HSe"].filter((c) => last(frames).laid.includes(c)).sort().join(""));
    expect(last(frames).bonds).not.toBe(before.bonds);
  }, measured(400));

  it("whose letters do not come is drawn all the same soon after, what was there standing where it stood till they do", async () => {
    const { st, after, n } = await page();
    const [before] = await after(() => {}, 1);
    const most = Math.ceil(LETTERS_MOST_MS / (1000 / 60)) + 1;
    const frames = await after(() => st().writeLabel([n], "Se"), most + 6, most + 3);
    expect(frames[most].bonds).not.toBe(before.bonds);
    for (const f of frames.slice(0, most + 3)) expect([f.letters, f.at]).toEqual([before.letters, before.at]);
    expect(last(frames).letters).toBe(last(frames).laid);
  }, measured(400));

  it("waits for nothing while the pointer has hold of anything, nor where an atom went with it", async () => {
    for (const how of ["held", "gone"]) {
      const { st, after, n } = await page();
      const [before] = await after(() => {}, 1);
      const [first] = await after(() => {
        if (how === "held") st().beginPanHold(1);
        else st().deleteAtom(last(st().model.atoms).id);
        st().writeLabel([n], "Se");
      }, 1, 9);
      expect(first.bonds).not.toBe(before.bonds);
      expect(first.laid).toContain("S");
      // (none of them set, for the next page)
      pending = [];
      forgetLetters();
    }
  }, measured(400));

  it("stays while another typeface's file is read and its letters are set", async () => {
    const { st, after, n } = await page();
    const seen: Seen[] = [];
    face.url = null;
    seen.push(...(await after(() => st().toggleRadical(n), 3, 9)));
    face.url = "typeface-b.woff";
    seen.push(...(await after(() => st().toggleRadical(n), 8, 2)));
    for (const f of seen) expect([f.letters.includes("N"), f.least]).toEqual([true, 1]);
    expect(last(seen).letters).toBe("HN");
  }, measured(400));
});
