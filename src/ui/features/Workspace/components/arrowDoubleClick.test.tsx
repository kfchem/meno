/**
 * Two clicks on an electron-pushing arrow, on its line or its middle: they are
 * the arrow's, as they are on any other mark, and open no Quick Add under the
 * pointer - which two clicks on empty page do (Selection2D).
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, events as pointerEvents, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import Selection2D from "./Selection2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Listener = (e: unknown) => void;
const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
});

/** A renderer that draws nothing, on a canvas whose own listeners can be called. */
function nothingDrawn(host: Map<string, Listener[]>): object {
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
    domElement: {
      style: {},
      dataset: {},
      addEventListener: (k: string, f: Listener) => host.set(k, [...(host.get(k) ?? []), f]),
      removeEventListener: (k: string, f: Listener) => host.set(k, (host.get(k) ?? []).filter((g) => g !== f)),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

async function page() {
  const win = globalThis as { window?: unknown };
  const onWindow = new Map<string, Listener[]>();
  win.window = {
    addEventListener: (k: string, f: Listener) => onWindow.set(k, [...(onWindow.get(k) ?? []), f]),
    removeEventListener: (k: string, f: Listener) => onWindow.set(k, (onWindow.get(k) ?? []).filter((g) => g !== f)),
    setTimeout: () => 0,
    clearTimeout: () => undefined,
  };
  const host = new Map<string, Listener[]>();
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const gl = nothingDrawn(host) as { domElement: unknown };
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: gl as never, events: pointerEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <Selection2D make3d={() => undefined} />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  void _roots;
  // (a press, then the button up, as the page hears them)
  let t = 1000;
  const click = (x: number, y: number) =>
    act(async () => {
      const e = { button: 0, target: gl.domElement, clientX: x, clientY: y, pointerId: 1, timeStamp: (t += 100), ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
      for (const f of host.get("pointerdown") ?? []) f(e);
      for (const f of onWindow.get("pointerup") ?? []) f(e);
    });
  return { st: () => store.getState(), click };
}

describe("two clicks on the page", () => {
  it("open Quick Add where nothing is drawn", async () => {
    const { st, click } = await page();
    await click(300, 300);
    await click(300, 300);
    expect(st().quickAdd).not.toBeNull();
  });

  it("open none on an electron-pushing arrow, lit under the pointer", async () => {
    const { st, click } = await page();
    st().setHoveredPush(1);
    await click(300, 300);
    await click(300, 300);
    expect(st().quickAdd).toBeNull();
  });
});
