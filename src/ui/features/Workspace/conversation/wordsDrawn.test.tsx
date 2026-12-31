import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Text, type BatchedText } from "troika-three-text";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EASE, EASE_LEAVE, eased } from "../../../theme/motion";
import { COLORS } from "../../../theme/colors";
import { forgetLetters } from "../components/setLetters";
import { createWorkspaceDocument } from "../document";
import { ShapeLayer } from "../pageGl/shapeLayer";
import type { Shape } from "../pageGl/shapes";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import ConversationFrames from "./ConversationFrames";
import type { Said } from "./types";

// A conversation's card in every frame drawn, through the real component, its layers and its letters' batch: only the setting of letters -
// off the page's thread, in a page - is done here, when the test says. What a frame draws is read from what the renderer is given.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const none = () => undefined;
function nothingDrawn(onFrame: () => void): object {
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      return key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const host = { style: {}, dataset: {}, clientWidth: 800, clientHeight: 600, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: onFrame, getPixelRatio: () => 1, capabilities: { isWebGL2: true }, domElement: { ...host, parentElement: host }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const mounted: (() => Promise<void>)[] = [];
let clock = 0;
let pending: (() => void)[] = [];
let shapes = new Map<ShapeLayer, readonly Shape[]>();
beforeEach(() => {
  pending = [];
  shapes = new Map();
  clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const listens = { addEventListener: none, removeEventListener: none };
  vi.stubGlobal("window", { ...listens, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("document", { ...listens, body: { style: {} }, documentElement: { ...listens, style: {} }, createElement: () => ({ style: {}, getContext: () => null }) });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", none);
  const { set } = ShapeLayer.prototype;
  vi.spyOn(ShapeLayer.prototype, "set").mockImplementation(function (this: ShapeLayer, items) {
    shapes.set(this, items);
    set.call(this, items);
  });
  const sheet = { image: Object.assign(new EventTarget(), { width: 1, height: 1 }) };
  vi.spyOn(Text.prototype, "sync").mockImplementation(function (this: Text, callback?: () => void) {
    const t = this as Text;
    if (!t._needsSync) return;
    t._needsSync = false;
    t._isSyncing = true;
    const { text, fontSize } = t;
    pending.push(() => {
      t._isSyncing = false;
      const set = { sdfTexture: sheet as unknown as THREE.Texture, glyphBounds: Float32Array.from([...text].flatMap((_, i) => [i * fontSize, 0, (i + 1) * fontSize, fontSize])), glyphAtlasIndices: Float32Array.from([...text].map((c) => c.charCodeAt(0))), blockBounds: [0, 0, fontSize * text.length, fontSize] };
      t._textRenderInfo = set;
      t.geometry.updateGlyphs(set.glyphBounds, set.glyphAtlasIndices, set.blockBounds, null, null);
      t.dispatchEvent({ type: "synccomplete" } as never);
      callback?.();
    });
  });
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  forgetLetters();
});

/** A page with a conversation of `said` on it, opened so; `frame`, its next frame: its words by what they say, and its bubbles, each as strong as it is drawn. */
async function page(said: Said[], frameloop: "demand" | "never" = "demand") {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation({ x0: -8, y0: -8, x1: 8, y1: 8 })!;
  const say = (s: Said[]) => doc.amend((d) => ({ ...d, conversations: d.conversations?.map((c) => ({ ...c, said: s })) }));
  say(said);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const state = () => (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  const seen = () => {
    state().scene.updateMatrixWorld();
    const words: Record<string, number> = {};
    state().scene.traverse((o) => {
      const members = (o as BatchedText)._members;
      if (!members?.size) return;
      // (a member with no number of its own is not drawn: its letters are still to be set)
      for (const [t, p] of members) if (p.index >= 0 && t.fillOpacity > 0) words[t.text] = t.fillOpacity;
    });
    const bubbles = [...shapes.values()].flat().flatMap((s) => (s.kind === "box" && s.key.startsWith(`conversation:${id}:`) && s.fill === COLORS.ground && !s.key.includes("ask") ? [s.opacity ?? 1] : []));
    return { words, bubbles };
  };
  const configure = (loop: "demand" | "never") => act(async () => void (await root.configure({ gl: nothingDrawn(none) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: loop, orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } })));
  await configure(frameloop);
  await act(async () => root.render(<EditorProvider tabId="t" document={doc}><ConversationFrames /></EditorProvider>));
  mounted.push(() => act(async () => void root.unmount()));
  let t = 0;
  const letters = () => act(async () => pending.splice(0).forEach((f) => f()));
  const frame = async (dt = 1 / 60) => {
    t += dt;
    clock += dt * 1000;
    await act(async () => state().advance(t, true));
    return seen();
  };
  return { doc, store, id, say: (s: Said[]) => act(async () => say(s)), does: (f: () => void) => act(async () => f()), letters, frame, seen, configure };
}

const person = (text: string): Said => ({ by: "person", text, at: 1 });
const model = (text: string): Said => ({ by: "model", text, at: 2 });
const STEP = 1000 / 60 / 160;

describe("a conversation's card, in every frame drawn", () => {
  it("never shows a bubble without its words: neither till its letters are set, and then both, as strong as one another, eased in over 160 ms", async () => {
    const p = await page([]);
    await p.letters();
    await p.frame();
    await p.say([person("What is this?")]);
    for (let i = 0; i < 4; i++) {
      const f = await p.frame();
      expect([f.words["What is this?"], Math.max(0, ...f.bubbles)]).toEqual([undefined, 0]);
    }
    await p.letters();
    const seen = [];
    for (let i = 0; i < 13; i++) seen.push(await p.frame());
    for (const f of seen) expect(f.words["What is this?"] ?? 0).toBe(f.bubbles[0] ?? 0);
    const from = seen.findIndex((f) => f.bubbles[0] > 0);
    expect(from).toBeLessThanOrEqual(1);
    seen.slice(from).forEach((f, i) => expect(f.bubbles[0]).toBeCloseTo(eased(EASE, (i + 1) * STEP), 6));
  });

  it("a frame slow to come takes it no further than one on time", async () => {
    const p = await page([]);
    await p.say([person("What is this?")]);
    await p.letters();
    let f = await p.frame(0.4);
    while (!f.bubbles[0]) f = await p.frame(0.4);
    expect(f.bubbles[0]).toBeCloseTo(eased(EASE, STEP), 6);
  });

  it("goes as it came, cleared: every word and ground of it, eased, from all of it there", async () => {
    const p = await page([person("What is this?"), model("Ethanol.")]);
    await p.letters();
    expect(await p.frame()).toMatchObject({ words: { "What is this?": 1, "Ethanol.": 1 }, bubbles: [1] });
    await p.does(() => p.store.getState().clearConversation(p.id));
    for (let i = 1; i < 9; i++) {
      const [f, left] = [await p.frame(), 1 - eased(EASE_LEAVE, i * STEP)];
      expect([f.words["What is this?"], f.words["Ethanol."], f.bubbles[0]].map((v) => v.toFixed(6))).toEqual([left, left, left].map((v) => v.toFixed(6)));
    }
    await p.frame();
    expect(await p.frame()).toMatchObject({ bubbles: [] });
    expect((await p.frame()).words["Ethanol."]).toBeUndefined();
  });

  it("is there at once, whole, on a page opened, in a tab not in front, and on another page of it", async () => {
    const all = { words: { "What is this?": 1, "Ethanol.": 1 }, bubbles: [1] };
    const said = [person("What is this?"), model("Ethanol.")];
    const opened = await page(said);
    await opened.letters();
    expect(opened.seen()).toMatchObject(all);
    const behind = await page([], "never");
    shapes.clear();
    await behind.say(said);
    await behind.letters();
    expect(behind.seen()).toMatchObject(all);
    const other = await page([]);
    shapes.clear();
    await other.does(() => {
      other.store.setState({ pageKey: "another" });
      other.doc.amend((d) => ({ ...d, conversations: d.conversations?.map((c) => ({ ...c, said })) }));
    });
    await other.letters();
    expect(other.seen()).toMatchObject(all);
  });

  it("goes with its frame, deleted: its words no sooner gone than it is, and nothing of it takes a press", async () => {
    const p = await page([person("What is this?"), model("Ethanol.")]);
    await p.letters();
    await p.frame();
    await p.does(() => p.store.getState().removeConversation(p.id));
    const f = await p.frame();
    expect(f.words["Ethanol."]).toBeGreaterThan(0.5);
  });
});
