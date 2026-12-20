import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { pageEvents } from "../utils/pageEvents";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import LabelTyping2D from "./LabelTyping2D";

// (the label's own text field is a box in the browser's document, which this page has none of: left out - the typing is not what is tried)
vi.mock("./pageField", async (original) => ({
  ...(await original<typeof import("./pageField")>()),
  pageField: () => ({ field: new Proxy({}, { get: () => () => undefined }), dispose: () => undefined }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const B = NOMINAL_BOND_LENGTH;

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
  const own = {
    render: none,
    getPixelRatio: () => 1,
    domElement: dom,
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

/**
 * A letter typed with a bond selected never goes to the bond's two atoms (docs/EDITOR-2D.md, *Labels typed in place*): the atoms
 * selected take it, and with bonds alone selected the atom under the pointer does, as with nothing selected - with the pointer on
 * none, nothing happens. Through a label typed in place (LabelTyping2D), the key sent to the window as a browser sends it.
 */

/** Two ethanes, far apart: atoms 1-2 (bond 5) and 3-4 (bond 6). */
async function page() {
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const before = { window: g.window, HTMLElement: g.HTMLElement, PointerEvent: g.PointerEvent };
  g.window = win;
  g.HTMLElement = Part;
  g.PointerEvent = function PointerEvent(type: string, init: Record<string, unknown>) {
    return pageEvent(type, init);
  };
  gone.push(() => void Object.assign(g, before));
  // (the window's timers, none run: a label's caret blinks and its settling are not what is tried here)
  Object.assign(win, { setTimeout: () => 0, clearTimeout: () => undefined, setInterval: () => 0, clearInterval: () => undefined });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const canvas = win.part(win.part(win.part()));
  const root3 = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(root3);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <LabelTyping2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  await act(async () => {
    const atoms = [
      { id: 1, x: -B / 2, y: 0, el: "C" },
      { id: 2, x: B / 2, y: 0, el: "C" },
      { id: 3, x: -B / 2, y: 5, el: "C" },
      { id: 4, x: B / 2, y: 5, el: "C" },
    ];
    st().pasteModel({ atoms, bonds: [{ id: 5, a: 1, b: 2, order: 1 }, { id: 6, a: 3, b: 4, order: 1 }] } as unknown as never);
    st().clearSel();
  });
  /** A key as the window hears it - its effect on the store read at once, before the page draws the field (which, with no atoms laid out here, would end it). */
  const key = (k: string) => win.dispatchEvent(pageEvent("keydown", { key: k, code: `Key${k.toUpperCase()}`, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false }));
  /** The pointer over atom `id`, or over none. */
  const over = (id: number | null) => act(() => (id == null ? st().clearHovered() : st().setHoveredFromId(id)));
  /** What a letter typed does: the atoms' elements before and after it kept as it would be, and the undo steps it made. */
  const type = async (k: string) => {
    const depth = doc.history().undoDepth;
    const before = st().model;
    key(k);
    const begun = st().labelEdit.active;
    const on = st().labelEdit.atomId;
    const also = st().labelEdit.atoms;
    if (begun) st().commitLabelEdit(k, true);
    return { begun, on, also, els: st().model.atoms.map((a) => a.el), untouched: st().model === before, steps: doc.history().undoDepth - depth };
  };
  return { st, over, type };
}

const SAME = ["C", "C", "C", "C"];

describe("a letter typed with a bond selected", () => {
  it("with the pointer on no atom: no label begun, nothing changed, no undo step", async () => {
    const w = await page();
    w.st().toggleBondSel(5);
    await w.over(null);
    expect(await w.type("W")).toEqual({ begun: false, on: null, also: undefined, els: SAME, untouched: true, steps: 0 });
    expect(w.st().labelEdit.active).toBe(false);
  });

  it("with the pointer on one end of it: that atom alone becomes W", async () => {
    const w = await page();
    w.st().toggleBondSel(5);
    await w.over(1);
    expect(await w.type("W")).toMatchObject({ begun: true, on: 1, also: undefined, els: ["W", "C", "C", "C"], steps: 1 });
  });

  it("with the pointer on an atom of another bond: that atom alone becomes W", async () => {
    const w = await page();
    w.st().toggleBondSel(5);
    await w.over(4);
    expect(await w.type("W")).toMatchObject({ begun: true, on: 4, also: undefined, els: ["C", "C", "C", "W"], steps: 1 });
  });

  it("with an atom selected with it: the atom selected alone takes it, not the bond's ends", async () => {
    const w = await page();
    w.st().setSel({ atoms: new Set([4]), bonds: new Set([5]) });
    await w.over(null);
    expect(await w.type("W")).toMatchObject({ begun: true, on: 4, also: undefined, els: ["C", "C", "C", "W"], steps: 1 });
  });

  it("with atoms and a bond selected: the atoms selected take it together, the bond's ends not among them", async () => {
    const w = await page();
    w.st().setSel({ atoms: new Set([3, 4]), bonds: new Set([5]) });
    await w.over(null);
    const r = await w.type("W");
    expect([r.begun, [...(r.also ?? [])].sort(), r.els, r.steps]).toEqual([true, [3, 4], ["C", "C", "W", "W"], 1]);
  });
});
