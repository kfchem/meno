/**
 * What is lit under the pointer goes dark once the pointer is off it, though the drawing got or lost an atom meanwhile (docs/EDITOR-2D.md,
 * *Pointing and pressing*): the atoms' and the bonds' hit areas are made anew then, and what the pointer was over is forgotten with the old
 * ones (utils/pageEvents); that atom or bond alone. Through the real layers, the pointer's events found as the page's canvas finds them.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import type { Drawn } from "../store/types";
import { pageEvents } from "../utils/pageEvents";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
});

/** A renderer that draws nothing, on `dom`. */
function nothingDrawn(dom: Part): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get: (target, key) => (key === "then" || typeof key === "symbol" ? undefined : key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler)),
    apply: () => undefined,
  };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement: dom, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

/** Two carbons and their bond, its middle at (`x`, 0). */
const ethane = (x: number) => ({ atoms: [{ id: 1, x: x - B / 2, y: 0, el: "C" }, { id: 2, x: x + B / 2, y: 0, el: "C" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] }) as unknown as Drawn;

/** The page, 20 px of the screen to a unit, its middle at (400, 300): one bond of 36 px across it. */
async function page() {
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const before = { window: g.window, HTMLElement: g.HTMLElement, PointerEvent: g.PointerEvent };
  Object.assign(g, { window: win, HTMLElement: Part, PointerEvent: function PointerEvent(type: string, init: Record<string, unknown>) { return pageEvent(type, init); } });
  gone.push(() => void Object.assign(g, before));
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const host = win.part(win.part());
  const canvas = win.part(host);
  const root3 = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(root3);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <Atoms2D />
            <BondsPick2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = _roots.get(root3)!.store;
  const put = async (x: number) => {
    await act(async () => st().pasteModel(ethane(x)));
    st().clearSel();
    await act(async () => three.getState().scene.updateMatrixWorld(true));
  };
  await put(0);
  await put(60);
  await act(async () => three.getState().events.connect?.(host));
  return {
    st,
    /** The other structure taken off the page again, by Undo. */
    undo: async () => {
      await act(async () => doc.undo());
      await act(async () => three.getState().scene.updateMatrixWorld(true));
      expect(st().model.atoms).toHaveLength(2);
    },
    /** The pointer brought to (x, y), no button down. */
    to: (x: number, y: number) => act(() => void win.pointer("pointermove", canvas, x, y, { buttons: 0 })),
    /** The view gone (x, y) further while the pointer is held still at (`atX`, `atY`): found again by a move of no distance (./PanZoom2D). */
    view: (x: number, y: number, atX: number, atY: number) =>
      act(() => {
        const { camera } = three.getState();
        camera.position.set(x, y, 5);
        camera.updateMatrixWorld(true);
        win.pointer("pointermove", canvas, atX, atY, { buttons: 0 });
      }),
  };
}

describe("what is lit under the pointer, a structure elsewhere undone meanwhile", () => {
  it("an atom: dark once the view has gone from under the pointer held still", async () => {
    const p = await page();
    p.to(400 - 10 * B, 300);
    expect(p.st().hovered.atomId).toBe(p.st().model.atoms[0].id);
    await p.undo();
    expect(p.st().hovered.atomId).toBe(p.st().model.atoms[0].id);
    p.view(0, 8, 400 - 10 * B, 300);
    expect(p.st().hovered).toEqual({ atomId: null, bondId: null });
  });

  it("an atom: still lit where the pointer is on it yet", async () => {
    const p = await page();
    p.to(400 - 10 * B, 300);
    await p.undo();
    p.to(400 - 10 * B + 1, 300);
    expect(p.st().hovered.atomId).toBe(p.st().model.atoms[0].id);
  });

  it("an atom a key lit meanwhile, away from the pointer: still lit as the view goes on under it", async () => {
    const p = await page();
    p.to(400 - 10 * B, 300);
    await p.undo();
    const other = p.st().model.atoms[1].id;
    p.st().setHoveredFromId(other);
    p.view(0, 8, 400 - 10 * B, 300);
    expect(p.st().hovered.atomId).toBe(other);
  });

  it("a bond: dark as the pointer goes off it at one move", async () => {
    const p = await page();
    p.to(400, 300);
    expect(p.st().hovered.bondId).toBe(p.st().model.bonds[0].id);
    await p.undo();
    expect(p.st().hovered.bondId).toBe(p.st().model.bonds[0].id);
    p.to(400, 200);
    expect(p.st().hovered).toEqual({ atomId: null, bondId: null });
  });
});
