/**
 * The light round words being written, as they are kept or let go (docs/LOOK.md, *Motion*): it goes on out evenly once their caption's
 * own words are drawn in their place, and with them written away; written on meanwhile, they have it from where it is.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { DURATION } from "../../../theme/motion";
import type { TextItem } from "../../../../lib/chem/layout2d";
import { WordsEditor } from "../utils/wordsEditor";
import CaptionTyping2D from "./CaptionTyping2D";

vi.mock("./Labels2D", async () => {
  const { createElement } = await import("react");
  return { WholeTexts2D: ({ texts }: { texts: readonly TextItem[] }) => createElement("group", { userData: { texts } }) };
});
// (the field the keys go to: the page's own, not wanted here)
vi.mock("./pageField", async (actual) => ({ ...(await actual<typeof import("./pageField")>()), pageField: () => ({ field: { sync: () => undefined, focus: () => undefined }, dispose: () => undefined }) }));
vi.mock("./writing", async (actual) => ({ ...(await actual<typeof import("./writing")>()), useWriting: () => ({ current: null }), usePressAmong: () => undefined, useRoomToWrite: () => ({ back: () => undefined }) }));

extend(THREE as never);
const acts = (on: boolean) => void ((globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = on);
const gone: (() => Promise<void>)[] = [];
afterEach(async () => {
  acts(true);
  for (const f of gone.splice(0)) await f();
  vi.unstubAllGlobals();
});

const LIT = 0.16;
/** The most of a light a frame may take: its time's own share, evenly. */
const SHARE = 1 / (60 * DURATION.quick) + 1e-6;

async function page() {
  const none = () => undefined;
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout: () => 0, clearTimeout: none, setInterval: () => 0, clearInterval: none }));
  const handler: ProxyHandler<object> = { get: (target, key) => (key === "then" || typeof key === "symbol" ? undefined : key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler)), apply: () => undefined };
  const el = { style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: el, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const root = createRoot(el);
  acts(true);
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <CaptionTyping2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(el)!.store.getState();
  let t = 0;
  const frame = () => act(async () => three.advance((t += 1 / 60), true));
  /** Every light on the page, each as strong as it is, and its room. */
  const lights = () => {
    const out: { s: number; w: number; x: number }[] = [];
    three.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.renderOrder === 5) out.push({ s: (o.material as THREE.MeshBasicMaterial).opacity / LIT, w: (o.geometry as THREE.PlaneGeometry).parameters.width, x: o.position.x });
    });
    return out;
  };
  const strength = () => lights().reduce((a, l) => a + l.s, 0);
  /** `n` frames, the strength of all the light there is in each. */
  const frames = async (n: number) => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) {
      await frame();
      out.push(strength());
    }
    return out;
  };
  const words = () => {
    let n = 0;
    three.scene.traverse((o) => void (n += o.userData.texts ? 1 : 0));
    return n;
  };
  /** Another page shown in its place, nothing being written on it. */
  const another = () => store.setState({ pageKey: "another", captionEdit: null, captionLeft: null });
  return { st, another, frames, lights, strength, words, does: (f: () => void) => act(async () => f()) };
}

/** Words on the page, opened to be written on, and lit whole. */
async function written() {
  const w = await page();
  await w.does(() => w.st().addCaption("reflux, 12 h", 0, 0));
  const [c] = w.st().captions;
  await w.does(() => w.st().setCaptionEdit({ id: c.id, at: c }));
  await w.frames(40);
  expect(w.strength()).toBeCloseTo(1, 6);
  return { ...w, c, n: w.st().captionEdit!.n! };
}
/** The most any frame changed, from `first` on. */
const largest = (first: number, all: readonly number[]) => Math.max(...all.map((s, i) => Math.abs(s - (i ? all[i - 1] : first))));

describe("the light round words written", () => {
  it("goes out evenly once their caption's own words are drawn, the ones written gone at once", async () => {
    const w = await written();
    const [room] = w.lights();
    await w.does(() => w.st().leaveCaptionEdit(w.n, w.c.id));
    const [first] = await w.frames(1);
    await w.does(() => w.st().captionShown(w.c.id));
    expect(w.words()).toBe(0);
    // (as strong as it was drawn last, where it was)
    expect(w.strength()).toBeCloseTo(first, 6);
    expect(w.lights()[0]).toMatchObject({ w: room.w, x: room.x });
    const all = [first, ...(await w.frames(9))];
    expect(largest(1, all)).toBeLessThanOrEqual(SHARE);
    expect(w.lights()).toEqual([]);
  });

  it("goes so with new words let go, which leave nothing on the page", async () => {
    const w = await page();
    await w.does(() => w.st().setCaptionEdit({ id: null, at: { x: 2, y: 1 } }));
    await w.frames(40);
    await w.does(() => w.st().leaveCaptionEdit(w.st().captionEdit!.n!, null));
    expect(largest(1, await w.frames(9))).toBeLessThanOrEqual(SHARE);
    expect(w.lights()).toEqual([]);
  });

  it("does not go over to another page", async () => {
    const w = await written();
    await w.does(() => (w.st().leaveCaptionEdit(w.n, w.c.id), w.another()));
    expect(w.lights()).toEqual([]);
  });

  it("is theirs from where it is, one light, as they are written on or opened again meanwhile", async () => {
    const w = await written();
    // (saved with the keys in them: left and written on in the same moment)
    await w.does(() => {
      w.st().leaveCaptionEdit(w.n, w.c.id);
      w.st().setCaptionEdit({ id: w.c.id, at: w.c, words: new WordsEditor(w.c.text) });
    });
    expect(w.strength()).toBeCloseTo(1, 6);
    expect(await w.frames(3)).toEqual([1, 1, 1].map((s) => expect.closeTo(s, 6)));
    await w.does(() => w.st().captionShown(w.c.id));
    expect(await w.frames(3)).toEqual([1, 1, 1].map((s) => expect.closeTo(s, 6)));
    // (kept, their light half gone, and opened again: up from there, and out once more)
    const n = w.st().captionEdit!.n!;
    await w.does(() => (w.st().leaveCaptionEdit(n, w.c.id), w.st().captionShown(w.c.id)));
    const down = await w.frames(3);
    await w.does(() => w.st().setCaptionEdit({ id: w.c.id, at: w.c }));
    expect(w.strength()).toBeCloseTo(down[2], 6);
    expect(w.lights()).toHaveLength(1);
    const up = await w.frames(30);
    expect(up[0]).toBeGreaterThan(down[2]);
    expect(up[29]).toBeCloseTo(1, 6);
    const last = w.st().captionEdit!.n!;
    await w.does(() => (w.st().leaveCaptionEdit(last, w.c.id), w.st().captionShown(w.c.id)));
    expect(w.lights()).toHaveLength(1);
    expect(largest(1, await w.frames(9))).toBeLessThanOrEqual(SHARE);
    expect(w.lights()).toEqual([]);
  });
});
