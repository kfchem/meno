import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { longPressMs } from "../longPress";
import Arrows2D from "./Arrows2D";

// A long press on a reaction arrow through the real component (Arrows2D's own press, the pointer's moves on the window): held still, the
// arrow is taken with the words over and under it - three things - or, all of that selected already, the selection kept; a drag from there
// moves all of it as one step. Taken, the words are selected themselves: the arrow selected alone afterwards and deleted leaves them. No
// hold with a key held. (docs/EDITOR-2D.md, *A long press*)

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

type Keys = { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };
type Listener = (e: { clientX: number; clientY: number; pointerId: number; button: number; buttons: number }) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, x: number, y: number) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ clientX: x, clientY: y, pointerId: 1, button: 0, buttons: type === "pointerup" ? 0 : 1 });
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
  vi.useRealTimers();
});

/** A page with an arrow at the origin, words over it and under it, and a "+" well away; Arrows2D drawn, the screen's middle on the arrow. */
async function page() {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: () => undefined,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const arrow = st().addArrow(0, 0);
  const over = st().addCaption("Pd(PPh3)4", 0, 1, arrow);
  const under = st().addCaption("THF, 60 C", 0, -1, arrow);
  const plus = st().addPlus(10, 10);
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
  let down: ((e: unknown) => void) | null = null;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
    if (h && !down && o.type === "Group" && o.children.length >= 2) down = h;
  });
  /** Pressed in the screen's middle, on the arrow, with `keys` held. */
  const press = async (keys: Keys = {}) =>
    act(async () => down!({ stopPropagation: () => undefined, nativeEvent: { clientX: 400, clientY: 300, button: 0, buttons: 1, pointerId: 1, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...keys } }));
  const wait = async (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
  const move = async (dx: number) => act(async () => fire("pointermove", 400 + dx, 300));
  const up = async (dx = 0) => act(async () => fire("pointerup", 400 + dx, 300));
  return { doc, st, arrow, over, under, plus, press, wait, move, up, found: down != null };
}

const sorted = (s: Set<number>) => [...s].sort((a, b) => a - b);

describe("a long press on a reaction arrow", () => {
  it("held still: the arrow and both its words selected - three things - and nothing else; a drag from there moves all three as one step", async () => {
    const { doc, st, arrow, over, under, plus, press, wait, move, up, found } = await page();
    expect(found).toBe(true);
    st().selectPluses([plus]);
    const depth = doc.history().undoDepth;
    await press();
    // (lit as it is held: the arrow and its words)
    expect(st().pressHold?.group?.of.arrows).toEqual([arrow]);
    expect(st().pressHold?.group?.of.captions).toEqual([over, under].sort((a, b) => a - b));
    await wait(longPressMs() - 10);
    expect(sorted(st().selPluses)).toEqual([plus]);
    await wait(20);
    expect(sorted(st().selArrows)).toEqual([arrow]);
    expect(sorted(st().selCaptions)).toEqual([over, under].sort((a, b) => a - b));
    expect(st().selPluses.size).toBe(0);
    expect(doc.history().undoDepth).toBe(depth);
    const xs = () => [st().arrows[0].x, ...st().captions.map((c) => c.x)];
    const before = xs();
    // (80 px: 2 units across)
    await move(40);
    await move(80);
    await up(80);
    xs().forEach((x, i) => expect(x - before[i]).toBeCloseTo(2, 5));
    expect(st().captions.every((c) => c.arrow === arrow)).toBe(true);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("taken, then the arrow alone selected and deleted: both its words stay", async () => {
    const { st, arrow, over, under, press, wait, up } = await page();
    await press();
    await wait(longPressMs() + 10);
    await up();
    expect(st().selCaptions.size).toBe(2);
    await act(async () => {
      st().clearSel();
      st().selectArrows([arrow]);
      st().deleteSelection();
    });
    expect(st().arrows.length).toBe(0);
    expect(st().captions.map((c) => c.id).sort((a, b) => a - b)).toEqual([over, under].sort((a, b) => a - b));
  });

  it("selected with more, all of it in the selection: kept; its words not in it: the selection becomes the arrow with its words", async () => {
    const { st, arrow, over, under, plus, press, wait, up } = await page();
    await act(async () => {
      st().selectArrows([arrow]);
      st().selectCaptions([over, under], true);
      st().selectPluses([plus], true);
    });
    await press();
    await wait(longPressMs() + 10);
    await up();
    expect(sorted(st().selPluses)).toEqual([plus]);
    expect(sorted(st().selCaptions)).toEqual([over, under].sort((a, b) => a - b));
    await act(async () => {
      st().clearSel();
      st().selectArrows([arrow]);
      st().selectPluses([plus], true);
    });
    await press();
    await wait(longPressMs() + 10);
    await up();
    expect(st().selPluses.size).toBe(0);
    expect(sorted(st().selArrows)).toEqual([arrow]);
    expect(sorted(st().selCaptions)).toEqual([over, under].sort((a, b) => a - b));
  });

  for (const key of ["shiftKey", "ctrlKey", "metaKey", "altKey"] as const) {
    it(`with ${key.replace("Key", "")} held: no hold - its words not taken`, async () => {
      const { st, press, wait, up } = await page();
      await press({ [key]: true });
      expect(st().pressHold).toBeNull();
      await wait(longPressMs() + 10);
      expect(st().selCaptions.size).toBe(0);
      await up();
      expect(st().selCaptions.size).toBe(0);
    });
  }

  it("moved first: no hold - it goes alone, its words where they stand", async () => {
    const { st, press, wait, move, up } = await page();
    const words = st().captions.map((c) => c.x);
    await press();
    await move(40);
    await wait(longPressMs() + 10);
    expect(st().selCaptions.size).toBe(0);
    await up(40);
    expect(st().arrows[0].x).toBeCloseTo(1, 5);
    expect(st().captions.map((c) => c.x)).toEqual(words);
  });
});
