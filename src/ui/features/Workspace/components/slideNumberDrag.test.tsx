/**
 * A slide's number dragged onto another slide (Slides2D) puts it there in
 * the talk's order; Escape before it is let go leaves the order as it was,
 * its release and its click nothing, and the next drag is one like any
 * other. Through the real Slides2D, drawn into a scene without WebGL.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import Slides2D from "./Slides2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);
// (the letters of the number itself, which a font is read for: not drawn)
vi.mock("@react-three/drei", () => ({ Text: () => null }));

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
});

/** A renderer that draws nothing, on `dom`. */
function nothingDrawn(dom: Part): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const xr = { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement: dom, xr }, handler);
}

/** Three slides beside each other, 20 px of the screen to a unit: the first, second and third at 160, 400 and 640 px across, their numbers at 80, 320 and 560, 255 down. */
async function talk() {
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const was = g.window;
  g.window = win;
  gone.push(() => void (g.window = was));
  const canvas = win.part(win.part());
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  gone.push(connectStoreToDocument(store, doc) as unknown as () => void);
  const ids = [-12, 0, 12].map((x) => store.getState().addSlide({ x, y: 0, w: 8, h: 4.5 }));
  store.getState().clearSel();
  const box = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(box);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Slides2D />
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const presses: ((e: unknown) => void)[] = [];
  _roots.get(box)!.store.getState().scene.traverse((x) => {
    const h = (x as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
    if (h) presses.push(h);
  });
  // (each slide's four edges, then its number)
  const number = (k: number) => presses[(presses.length / ids.length) * (k + 1) - 1];
  const press = (k: number) =>
    act(() => number(k)({ button: 0, stopPropagation: () => undefined, nativeEvent: pageEvent("pointerdown", { button: 0, buttons: 1, pointerId: 1, clientX: 100, clientY: 250, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }) }));
  const send = (type: string, x: number, y = 255) => act(() => void win.pointer(type, canvas, x, y));
  const escape = () => {
    const e = pageEvent("keydown", { key: "Escape" });
    act(() => void canvas.dispatchEvent(e));
    return e.defaultPrevented;
  };
  return { doc, ids, press, send, escape, order: () => store.getState().slides.map((s) => s.id), st: () => store.getState() };
}

describe("a slide's number dragged onto another slide's", () => {
  it("puts it there in the talk's order, in one step", async () => {
    const t = await talk();
    const depth = t.doc.history().undoDepth;
    t.press(0);
    t.send("pointermove", 560);
    t.send("pointerup", 560);
    expect(t.order()).toEqual([t.ids[1], t.ids[2], t.ids[0]]);
    expect(t.doc.history().undoDepth).toBe(depth + 1);
  });

  it("goes back by Escape: the order as it was, no step, and the next drag like any other", async () => {
    const t = await talk();
    const depth = t.doc.history().undoDepth;
    t.press(0);
    t.send("pointermove", 560);
    expect(t.escape()).toBe(true);
    t.send("pointermove", 320);
    t.send("pointerup", 320);
    expect(t.order()).toEqual(t.ids);
    expect(t.doc.history().undoDepth).toBe(depth);
    expect(t.st().selSlides.size).toBe(0);
    // (nothing held: Escape is the page's own again)
    expect(t.escape()).toBe(false);
    t.press(0);
    t.send("pointermove", 320);
    t.send("pointerup", 320);
    expect(t.order()).toEqual([t.ids[1], t.ids[0], t.ids[2]]);
  });

  it("leaves the order as it was, and no step, let go anywhere else on a slide - and takes the place from a little way off the number", async () => {
    const t = await talk();
    const depth = t.doc.history().undoDepth;
    // (the third slide's middle, its lower right corner, and 20 px in from its number)
    for (const [x, y] of [[640, 300], [718, 343], [574, 269]]) {
      t.press(0);
      t.send("pointermove", x, y);
      t.send("pointerup", x, y);
      expect(t.order()).toEqual(t.ids);
    }
    expect(t.doc.history().undoDepth).toBe(depth);
    t.press(0);
    t.send("pointermove", 570, 265);
    t.send("pointerup", 570, 265);
    expect(t.order()).toEqual([t.ids[1], t.ids[2], t.ids[0]]);
  });
});
