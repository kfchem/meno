/**
 * What is black about a slide is on the screen in every frame of a talk (docs/PRESENTING.md, *Steps*): laid over the page by the veil
 * (./Presenter), or the page drawn with it as a slide comes by a fade (./TalkPage) - and in the frame the one is taken off, the other
 * is there. Both parts of the canvas run here, frame by frame, as the canvas and the window would run them.
 */
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Black } from "./stage";
import { stageOf } from "./stage";
import Presenter from "./Presenter";
import TalkPage from "./TalkPage";
import "../../../../testing/slidesThere";

type Frame = (state: unknown, dt: number) => void;
const at = vi.hoisted(() => ({ store: null as unknown, state: null as unknown, effects: [] as (() => void)[], frames: [] as { f: Frame; order: number }[], drawn: null as Black | null }));

// (each drawn once, its effects then run: all that the two ask of React)
vi.mock("react", async (real) => ({
  ...(await real<typeof import("react")>()),
  useRef: (v: unknown) => ({ current: v }),
  useMemo: (f: () => unknown) => f(),
  useCallback: (f: unknown) => f,
  useEffect: (f: () => void) => void at.effects.push(f),
  useLayoutEffect: () => {},
  useSyncExternalStore: (_: unknown, now: () => unknown) => now(),
}));
vi.mock("@react-three/fiber", () => ({
  useThree: (of?: (s: unknown) => unknown) => (of ? of(at.state) : at.state),
  useFrame: (f: Frame, order = 0) => void at.frames.push({ f, order }),
}));
vi.mock("../store", async (real) => ({ ...(await real<typeof import("../store")>()), useEditorStore: () => at.store }));
vi.mock("../../../presenting", async (real) => ({ ...(await real<typeof import("../../../presenting")>()), windowFullScreen: async () => ({ made: false, top: 0, presenter: false }), setPresentingWindow: () => {}, screensSwapped: async () => null }));
vi.mock("./presenterPictures", () => ({ TalkImages: class { open() {} close() {} } }));
vi.mock("../components/pictureTextures", () => ({ playFilm: () => {}, restartFilm: () => {}, filmPlaying: () => null }));
vi.mock("../components/useCoasting", () => ({ useCoasting: () => {} }));
vi.mock("./TalkMorphs", () => ({ TalkMorphs: () => null }));
vi.mock("./pageMix", () => ({
  PageMix: class {
    draw(...[, , , , , black]: [unknown, unknown, unknown, unknown, unknown, Black | null]) {
      at.drawn = black;
    }
    keep(_: unknown, draw: () => void) {
      draw();
    }
    dispose() {}
  },
}));

const [W, H, TICK] = [1600, 1000, 16];
let now = 0;
let asked: (() => void)[] = [];
let frames = 0;
let inFrame = false;
beforeEach(() => {
  [now, asked, frames, at.effects, at.frames, at.drawn] = [1000, [], 0, [], [], null];
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("window", { addEventListener: () => {}, removeEventListener: () => {}, setTimeout: () => 1, clearTimeout: () => {} });
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => asked.push(f));
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterAll(() => vi.unstubAllGlobals());

/** A talk of slides 32 by 18 on a screen 16 to 10, each but the first by a fade: the two parts of the canvas on it, and a frame of the window - the canvas's own (`first`, before the page's between them, or after). */
function talk(first: boolean) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("slides", (d) => ({ ...d, slides: [0, 1, 2].map((i) => ({ id: i + 1, x: i * 50, y: 0, w: 32, h: 18, ...(i ? { change: { fade: 0.4 } } : {}) })), nextSlideId: 4 }) as never);
  const internal = { get frames() { return frames; } };
  const camera = { position: { x: 0, y: 0, z: 10 }, zoom: 40, updateProjectionMatrix: () => {} };
  const state = { camera, gl: { domElement: {} }, scene: {}, size: { width: W, height: H }, internal, invalidate: () => void (frames = inFrame ? 2 : Math.max(1, frames)), get: () => state };
  [at.store, at.state] = [store, state];
  const stage = stageOf(store);
  const box = () => ({ style: {} as Record<string, string> }) as never;
  Object.assign(stage, { veil: box(), bands: [box(), box(), box(), box()] });
  const draw = (element: unknown) => {
    const { type, props } = element as { type: (p: unknown) => unknown; props: unknown };
    return type(props);
  };
  draw({ type: Presenter, props: {} });
  store.getState().present(0);
  // (drawn while a talk with fades is given: ./TalkPage)
  draw(draw({ type: TalkPage, props: {} }));
  at.frames.sort((a, b) => a.order - b.order);
  for (const f of at.effects) f();
  const canvas = () => {
    if (!frames) return;
    inFrame = true;
    for (const { f } of at.frames) f(state, TICK / 1000);
    inFrame = false;
    frames--;
  };
  /** The next frame of the window: how black it is about the slide, by the veil and by what is drawn. */
  const next = (): [number, number] => {
    now += TICK;
    const mine = asked;
    asked = [];
    if (first) canvas();
    for (const f of mine) f();
    if (!first) canvas();
    return [Number((stage.veil as unknown as { style: { opacity: string } }).style.opacity), at.drawn?.dark ?? 0];
  };
  return { store, next };
}

it.each([true, false])("in every frame, by the veil or as the page is drawn, never by neither: as a slide comes by a fade, is there, and is gone back from (the canvas's own frame first: %s)", (first) => {
  const { store, next } = talk(first);
  // (the first slide come, the black about it with it)
  for (let i = 0; i < 200; i++) next();
  expect(next()).toEqual([1, 0]);
  const by = { veil: 0, page: 0 };
  const wrong: string[] = [];
  const go = (what: string, act: () => void, frames: number) => {
    act();
    for (let i = 0; i < frames; i++) {
      const [veil, page] = next();
      if (veil + page !== 1) wrong.push(`${what}, frame ${i}: veil ${veil}, page ${page}`);
      by[veil ? "veil" : "page"]++;
    }
  };
  const { presentOn, presentBack } = store.getState();
  go("on", presentOn, 60);
  go("on again", presentOn, 60);
  go("back", presentBack, 60);
  // (on, and on again in the middle of the fade; and gone back in the middle of one)
  go("on, in haste", presentOn, 9);
  go("back in the middle", presentBack, 60);
  expect(wrong).toEqual([]);
  // (and each had it, in its time: a fade of 0.4 s is 25 frames)
  expect([by.veil > 100, by.page > 50]).toEqual([true, true]);
});
