import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import Pluses2D from "./Pluses2D";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { heardOnMac } from "../../../../test/macCtrl";

// A "+" dragged by itself through the real component (Pluses2D's own press, the pointer's moves on the window): it lines up with what
// is beside it as the selection does - the middle of the boxes either side, the guide shown - goes as the pointer does while the
// guides-off key is held, and lines up again as it is let go; the guide gone as the button comes up. (docs/PRESENTING.md, *Guides*)

// (the system the press is on, whatever system the tests run on - every reading of it that a press and its drag go through: on a Mac a
//  Ctrl-press is the system's right-click, elsewhere Ctrl is the copy key; none given, the one they run on)
const platform = vi.hoisted(() => ({ mac: null as boolean | null }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  const mac = () => platform.mac ?? real.IS_MAC;
  return {
    ...real,
    get IS_MAC() {
      return mac();
    },
    asksForMenu: (e: Parameters<typeof real.asksForMenu>[0], m = mac()) => real.asksForMenu(e, m),
    addsToSelection: (e: Parameters<typeof real.addsToSelection>[0], m = mac()) => real.addsToSelection(e, m),
    copiesOnDrag: (e: Parameters<typeof real.copiesOnDrag>[0], m = mac()) => real.copiesOnDrag(e, m),
  };
});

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

type Keys = { shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean };
type Listener = (e: { clientX: number; clientY: number; pointerId: number; button: number } & Keys) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, x: number, y: number, keys: Keys = {}) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ clientX: x, clientY: y, pointerId: 1, button: 0, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...keys });
};
/** A press as the page hears it, on the system it is on. */
const pressed = (e: Record<string, unknown>) => (platform.mac ? heardOnMac()("pointerdown", e)! : e);
/** The frames asked for: each comes after what asked for it is done, as the window's do. */
const frames = new Map<number, (t: number) => void>();
let asked = 0;
/** The next `k` frames, 16 ms apart. */
const pass = (k = 1) =>
  act(async () => {
    for (let i = 0; i < k; i++) {
      vi.advanceTimersByTime(16);
      const due = [...frames.values()];
      frames.clear();
      for (const f of due) f(performance.now());
    }
  });
const fireKey = (type: string, keys: { key: string } & Keys) => {
  const e = { type, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, ...keys, preventDefault: () => undefined, stopPropagation: () => undefined };
  for (const f of [...(listeners.get(type) ?? [])]) (f as unknown as (k: typeof e) => void)(e);
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.useRealTimers();
  platform.mac = null;
  listeners.clear();
  frames.clear();
  (globalThis as { window?: unknown }).window = was;
});

/** A "+" in the screen's middle, a box either side of it, their middles 0.05 above it (2 pixels). */
async function page() {
  // (the clock a glide goes by, led on by the frames alone)
  vi.useFakeTimers({ toFake: ["performance"] });
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    requestAnimationFrame: (f: (t: number) => void) => (frames.set(++asked, f), asked),
    cancelAnimationFrame: (n: number) => void frames.delete(n),
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  st().addShape({ kind: "rect", x0: -4, y0: -1, x1: -2, y1: 1.1 });
  st().addShape({ kind: "rect", x0: 2, y0: -1, x1: 4, y1: 1.1 });
  st().addPlus(0, 0);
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
            <Pluses2D />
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
  // (the "+"'s own press: its group's handler)
  let down: ((e: unknown) => void) | null = null;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
    if (h && !down) down = h;
  });
  /** Pressed in the screen's middle with `keys` and moved by `dx`, `dy` pixels with `on` held, a frame later still held. */
  const hold = async (dx: number, dy: number, keys: Keys = {}, on: Keys = keys) => {
    await act(async () => down!({ stopPropagation: () => undefined, nativeEvent: pressed({ clientX: 400, clientY: 300, button: 0, buttons: 1, pointerId: 1, ...keys }) }));
    await act(async () => fire("pointermove", 400 + dx, 300 + dy, on));
    await pass();
  };
  return { doc, st, hold, found: down != null };
}

describe("a \"+\" dragged by itself", () => {
  const off = IS_MAC ? { key: "Meta", metaKey: true } : { key: "Alt", altKey: true };
  const offLetGo = IS_MAC ? { key: "Meta" } : { key: "Alt" };

  it("lines up with the middle of the boxes beside it, the guide shown; the guides-off key held, it goes as the pointer does; one undo step", async () => {
    const { doc, st, hold, found } = await page();
    expect(found).toBe(true);
    const depth = doc.history().undoDepth;
    // (half a unit along: its middle 2 pixels under theirs - put on it)
    await hold(20, 0);
    expect(st().pluses[0].x).toBeCloseTo(0.5, 5);
    expect(st().pluses[0].y).toBeCloseTo(0.05, 5);
    expect(st().guides).not.toBeNull();
    // (the guides held off, the pointer still: where the pointer is)
    await act(async () => fireKey("keydown", off));
    expect(st().pluses[0].y).toBeCloseTo(0, 5);
    expect(st().guides).toBeNull();
    // (let go: lined up again)
    await act(async () => fireKey("keyup", offLetGo));
    expect(st().pluses[0].y).toBeCloseTo(0.05, 5);
    await act(async () => fire("pointerup", 420, 300));
    expect(st().guides).toBeNull();
    expect(st().pluses[0].y).toBeCloseTo(0.05, 5);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("is kept on its own line with Shift, as the selection is: along only, not drawn up to the boxes' middle", async () => {
    const { st, hold } = await page();
    // (moved more along than down, Shift pressed, the pointer still)
    await hold(40, 12);
    await act(async () => fireKey("keydown", { key: "Shift", shiftKey: true }));
    expect(st().pluses[0].x).toBeCloseTo(1, 5);
    expect(st().pluses[0].y).toBeCloseTo(0, 5);
    await act(async () => fire("pointerup", 440, 312));
  });

  it("let go by Escape - which an undo sends - it is back where it was, no step left; the pointer led on moves nothing, and the button coming up is no click", async () => {
    const { doc, st, hold } = await page();
    const was = { ...st().pluses[0] };
    const depth = doc.history().undoDepth;
    await hold(100, 60);
    // (lined up on its way with a box beside it: about 2.5 across)
    expect(Math.abs(st().pluses[0].x - was.x - 2.5)).toBeLessThan(0.3);
    expect(doc.history().undoDepth).toBe(depth + 1);
    await act(async () => fireKey("keydown", { key: "Escape" }));
    expect(st().pluses[0]).toEqual(was);
    expect(doc.history().undoDepth).toBe(depth);
    await act(async () => fire("pointermove", 550, 300));
    await act(async () => fireKey("keydown", { key: "Shift", shiftKey: true }));
    await act(async () => fire("pointerup", 550, 300));
    expect(st().pluses[0]).toEqual(was);
    expect(doc.history().undoDepth).toBe(depth);
    expect(st().selPluses.size).toBe(0);
    expect(st().panHold.active).toBe(false);
    expect(st().guides).toBeNull();
  });

  it("Ctrl held all along on a Mac, the system's right-click: it stays where it is, no step", async () => {
    platform.mac = true;
    const { doc, st, hold } = await page();
    const was = { ...st().pluses[0] };
    const depth = doc.history().undoDepth;
    await hold(100, 60, { ctrlKey: true });
    await act(async () => fire("pointerup", 500, 360, { ctrlKey: true }));
    expect(st().pluses).toEqual([was]);
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("Ctrl held all along off a Mac, the copy key: it is back where it was, a second one under the pointer; one undo step", async () => {
    platform.mac = false;
    const { doc, st, hold } = await page();
    const was = { ...st().pluses[0] };
    const depth = doc.history().undoDepth;
    await hold(100, 60, { ctrlKey: true });
    await pass(40);
    await act(async () => fire("pointermove", 500, 420, { ctrlKey: true }));
    await pass(40);
    await act(async () => fire("pointerup", 500, 420, { ctrlKey: true }));
    expect(st().pluses).toHaveLength(2);
    expect(st().pluses.find((p) => p.id === was.id)).toEqual(was);
    // (100 and 120 pixels, 40 to a unit)
    const copy = st().pluses.find((p) => p.id !== was.id)!;
    expect(Math.abs(copy.x - 2.5)).toBeLessThan(0.3);
    expect(Math.abs(copy.y + 3)).toBeLessThan(0.3);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(frames.size).toBe(0);
  });

  it("Ctrl held at the press off a Mac and let go as it is dragged: one \"+\", moved; one undo step", async () => {
    platform.mac = false;
    const { doc, st, hold } = await page();
    const was = { ...st().pluses[0] };
    const depth = doc.history().undoDepth;
    await hold(100, 60, { ctrlKey: true }, {});
    await pass(40);
    await act(async () => fire("pointerup", 500, 360));
    expect(st().pluses).toHaveLength(1);
    expect(Math.abs(st().pluses[0].x - was.x - 2.5)).toBeLessThan(0.3);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(frames.size).toBe(0);
  });
});
