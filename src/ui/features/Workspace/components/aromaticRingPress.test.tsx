import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import AromaticCircles2D from "./AromaticCircles2D";
import { macWindow } from "../../../../test/macCtrl";
import { PointerPage, type PressedAs } from "../../../../test/pointerPage";

// The pointer rested in a ring, a click turns its circle on and off, and the press is the ring's alone. The right button's press there is not:
// it goes on to the page, to open the menu or move the view, and turns no circle; and so is a Mac's Ctrl-press (utils/ctrlPress).

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
function nothingDrawn(domElement: object): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

let unmount: (() => Promise<void>) | null = null;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(async () => {
  await unmount?.();
  unmount = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A page with a six-membered ring about its middle, the pointer rested in it. */
async function restedInRing() {
  const win = new PointerPage();
  const wrap = win.part();
  const canvas = win.part(wrap);
  const off = macWindow(win, wrap);
  vi.stubGlobal("window", win);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const ring = [0, 1, 2, 3, 4, 5].map((i) => st().addAtom(1.5 * Math.sin((i * Math.PI) / 3), 1.5 * Math.cos((i * Math.PI) / 3), "C"));
  ring.forEach((a, i) => st().addBond(a, ring[(i + 1) % 6], i % 2 ? 1 : 2));
  // (a drawing laid out names a bond's atoms by their place in it)
  const { atoms, bonds: drawn } = doc.getState().model;
  const bonds = drawn.map((b) => ({ ...b, a1: ring.indexOf(b.a), a2: ring.indexOf(b.b) }));
  const layout = { atoms, bonds, opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const root = createRoot(canvas as unknown as HTMLCanvasElement);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 10] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(40)}>
            <AromaticCircles2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  unmount = async () => {
    await act(async () => void root.unmount());
    off();
  };
  const heard: number[] = [];
  wrap.addEventListener("pointerdown", (e: { button: number }) => void heard.push(e.button));
  await act(async () => void win.pointer("pointermove", canvas, 400, 300, { buttons: 0 }));
  await act(async () => void vi.advanceTimersByTime(600));
  const rings = () => JSON.stringify([st().aromaticRings, st().aromaticEnabled]);
  /** The button down in the ring, the pointer taken along `by` px of the screen and back `back` of them, and let go there: the click a browser makes of it with it. */
  const drag = (by: number, back = 0) =>
    act(async () => {
      win.pointer("pointerdown", canvas, 400, 300, { button: 0, buttons: 1 });
      win.pointer("pointermove", canvas, 400 + by, 300, { buttons: 1 });
      if (back) win.pointer("pointermove", canvas, 400 + by - back, 300, { buttons: 1 });
      win.pointer("pointerup", canvas, 400 + by - back, 300, { button: 0, buttons: 0 });
      win.pointer("click", canvas, 400 + by - back, 300, { button: 0, buttons: 0 });
    });
  return { win, canvas, heard, rings, drag, press: (as: PressedAs) => act(async () => void win.press(canvas, 400, 300, as)) };
}

it("a click in a ring rested in turns its circle on, and its press is heard by nothing else", async () => {
  const p = await restedInRing();
  const was = p.rings();
  await p.press("main");
  expect(p.rings()).not.toBe(was);
  expect(p.heard).toEqual([]);
});

for (const as of ["right", "ctrl"] as const)
  it(`${as === "right" ? "the right button" : "a Mac's Ctrl-press"} there goes on to the page as the right button's, and turns no circle`, async () => {
    const p = await restedInRing();
    const was = p.rings();
    await p.press(as);
    expect(p.heard).toEqual([2]);
    expect(p.rings()).toBe(was);
  });

it("a drag of the view begun in a ring rested in turns no circle, let go in the ring or back where it began - and a hand that shook is a click", async () => {
  const p = await restedInRing();
  const was = p.rings();
  await p.drag(20);
  expect(p.rings()).toBe(was);
  await p.drag(30, 30);
  expect(p.rings()).toBe(was);
  // (nor does the drag leave a turn behind for the next click, wherever in a ring it comes)
  await act(async () => void vi.advanceTimersByTime(600));
  await p.drag(3);
  expect(p.rings()).not.toBe(was);
});
