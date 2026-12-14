import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import Arrows2D from "./Arrows2D";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { PUT_BACK_MS } from "../utils/dragSelection";

// A reaction arrow dragged by itself through the real component (Arrows2D's own press, the pointer's moves on the window): it goes alone,
// its words staying where they stand - over it again where it is put within their reach, else words of their own; with both selected,
// both go. Each drag one undo step. (docs/EDITOR-2D.md, words over and under arrows)

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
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
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

type Listener = (e: { clientX: number; clientY: number; pointerId: number; button: number }) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, x: number, y: number) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ clientX: x, clientY: y, pointerId: 1, button: 0 });
};
const fireKey = (type: string, keys: { key: string; shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }) => {
  const e = { shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...keys, preventDefault: () => undefined, stopPropagation: () => undefined };
  for (const f of [...(listeners.get(type) ?? [])]) (f as unknown as (k: typeof e) => void)(e);
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
});

async function page() {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: () => undefined,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const arrow = st().addArrow(0, 0);
  const word = st().addCaption("Pd(PPh3)4", 0, 1, arrow);
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <Arrows2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; camera: THREE.OrthographicCamera } } }>).get(canvas)!.store.getState();
  // (1 unit is 40 px on the screen)
  three.camera.zoom = 40;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  // (the arrow's own press: its group's handler)
  let down: ((e: unknown) => void) | null = null;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
    if (h && !down && o.type === "Group" && o.children.length >= 2) down = h;
  });
  /** A drag from the screen's middle by `dx`, `dy` pixels, in two moves. */
  const drag = async (dx: number, dy: number) => {
    await act(async () => down!({ stopPropagation: () => undefined, nativeEvent: { clientX: 400, clientY: 300, button: 0, pointerId: 1 } }));
    await act(async () => fire("pointermove", 400 + dx / 2, 300 + dy / 2));
    await act(async () => fire("pointerup", 400 + dx, 300 + dy));
  };
  /** Pressed in the screen's middle and moved by `dx`, `dy` pixels, held. */
  const hold = async (dx: number, dy: number) => {
    await act(async () => down!({ stopPropagation: () => undefined, nativeEvent: { clientX: 400, clientY: 300, button: 0, pointerId: 1 } }));
    await act(async () => fire("pointermove", 400 + dx, 300 + dy));
  };
  return { doc, st, arrow, word, drag, hold, found: down != null };
}

describe("a reaction arrow dragged by itself", () => {
  it("goes alone, its words where they stand; put near them they are over it again, put far they are words of their own; one undo step each", async () => {
    const { doc, st, arrow, drag, found } = await page();
    expect(found).toBe(true);
    const wordAt = () => ({ x: st().captions[0].x, y: st().captions[0].y });
    const before = wordAt();
    const depth = doc.history().undoDepth;
    // (2 units along: within the words' reach)
    await drag(80, 0);
    expect(st().arrows[0].x).toBeCloseTo(2, 5);
    expect(wordAt()).toEqual(before);
    expect(st().captions[0].arrow).toBe(arrow);
    expect(doc.history().undoDepth).toBe(depth + 1);
    // (5 units up from there: out of their reach)
    await drag(0, -200);
    expect(wordAt()).toEqual(before);
    expect(st().captions[0].arrow).toBeUndefined();
    expect(doc.history().undoDepth).toBe(depth + 2);
    // (undo: the arrow back by it, and the words over it again)
    await act(async () => doc.undo());
    expect(st().captions[0].arrow).toBe(arrow);
  });

  it("takes its words along where both are selected", async () => {
    const { st, arrow, word, drag } = await page();
    await act(async () => {
      st().clearSel();
      st().selectArrows([arrow]);
      st().selectCaptions([word], true);
    });
    const x0 = st().captions[0].x;
    await drag(80, 0);
    expect(st().arrows[0].x).toBeCloseTo(2, 5);
    expect(st().captions[0].x).toBeCloseTo(x0 + 2, 5);
    expect(st().captions[0].arrow).toBe(arrow);
  });
});

describe("the keys during a drag of an arrow by itself (docs/EDITOR-2D.md, *Selecting*)", () => {
  // (the frames and the clock the glides are timed by, moved on by hand)
  let t = 0;
  let frames: ((t: number) => void)[] = [];
  const later = async (ms: number) => {
    t += ms;
    await act(async () => {
      const now = frames.splice(0);
      for (const f of now) f(t);
    });
  };
  async function held() {
    const p = await page();
    t = 1000;
    frames = [];
    vi.spyOn(performance, "now").mockImplementation(() => t);
    const w = (globalThis as unknown as { window: Record<string, unknown> }).window;
    w.requestAnimationFrame = (f: (t: number) => void) => frames.push(f);
    return p;
  }
  afterEach(() => vi.restoreAllMocks());
  const copyKey = IS_MAC ? { key: "Alt", altKey: true } : { key: "Control", ctrlKey: true };
  const copyLetGo = IS_MAC ? { key: "Alt" } : { key: "Control" };

  it("the copy key pressed: a copy of it under the pointer, it gliding back where it began, its words where they stand; one undo step", async () => {
    const { doc, st, arrow, hold } = await held();
    const wordAt = { x: st().captions[0].x, y: st().captions[0].y };
    const depth = doc.history().undoDepth;
    await hold(80, 0);
    expect(st().arrows[0].x).toBeCloseTo(2, 5);
    await act(async () => fireKey("keydown", copyKey));
    expect(st().arrows.length).toBe(2);
    const copy = st().arrows.find((a) => a.id !== arrow)!;
    expect(copy.x).toBeCloseTo(2, 5);
    expect([...st().selArrows]).toEqual([copy.id]);
    // (no jump: where it was, then on its way, then where it began)
    const own = () => st().arrows.find((a) => a.id === arrow)!.x;
    expect(own()).toBeCloseTo(2, 5);
    await later(PUT_BACK_MS / 2);
    expect(own()).toBeGreaterThan(0);
    expect(own()).toBeLessThan(2);
    await later(PUT_BACK_MS);
    expect(own()).toBeCloseTo(0, 5);
    expect({ x: st().captions[0].x, y: st().captions[0].y }).toEqual(wordAt);
    await act(async () => fire("pointerup", 480, 300));
    expect(st().arrows.length).toBe(2);
    expect(doc.history().undoDepth).toBe(depth + 1);
    await act(async () => doc.undo());
    expect(st().arrows.length).toBe(1);
    expect(st().arrows[0].x).toBeCloseTo(0, 5);
  });

  it("the copy key let go again: no copy, it under the pointer - a move, one undo step", async () => {
    const { doc, st, arrow, hold } = await held();
    const depth = doc.history().undoDepth;
    await hold(80, 0);
    await act(async () => fireKey("keydown", copyKey));
    await later(PUT_BACK_MS * 2);
    await act(async () => fireKey("keyup", copyLetGo));
    await later(PUT_BACK_MS * 2);
    expect(st().arrows.length).toBe(1);
    expect(st().arrows[0].id).toBe(arrow);
    expect(st().arrows[0].x).toBeCloseTo(2, 5);
    await act(async () => fire("pointerup", 480, 300));
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("Shift pressed and let go, the pointer still: kept across at once, and back at once", async () => {
    const { st, hold } = await held();
    await hold(80, -40);
    expect(st().arrows[0].x).toBeCloseTo(2, 5);
    expect(st().arrows[0].y).toBeCloseTo(1, 5);
    await act(async () => fireKey("keydown", { key: "Shift", shiftKey: true }));
    expect(st().arrows[0].x).toBeCloseTo(2, 5);
    expect(st().arrows[0].y).toBeCloseTo(0, 5);
    await act(async () => fireKey("keyup", { key: "Shift" }));
    expect(st().arrows[0].y).toBeCloseTo(1, 5);
    await act(async () => fire("pointerup", 480, 260));
  });
});
