import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { pageEvents } from "../utils/pageEvents";
import type { WordsEditor } from "../utils/wordsEditor";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import { letViewGoalGo, viewGoalOf } from "./viewGoal";
import LabelTyping2D from "./LabelTyping2D";
import CaptionTyping2D from "./CaptionTyping2D";

// A label, or words, typed on past the canvas's edge (docs/EDITOR-2D.md, *Labels typed in place*): the view eases along so that the
// caret is seen, the pointer that has not moved keeps nothing, and let go of the view goes back. Through the components, what is
// typed given to their own editor as the field gives it.

/** The editor and the ends of what is being written, as the field was given them. */
const field = vi.hoisted(() => ({ ed: null as unknown, o: null as unknown }));
vi.mock("./pageField", async (original) => ({
  ...(await original<typeof import("./pageField")>()),
  // (the browser's own field, which this page has none of: only what it is given)
  pageField: (_: unknown, ed: unknown, o: unknown) => {
    field.ed = ed;
    field.o = o;
    return { field: new Proxy({}, { get: () => () => undefined }), dispose: () => undefined };
  },
}));
// (the letters as they are drawn: not what is tried)
vi.mock("./Labels2D", () => ({ WholeTexts2D: () => null }));
const ed = () => field.ed as WordsEditor;
const ends = () => field.o as { keep: (byEnter?: boolean) => void; letGo: () => void };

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
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement: dom, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const ZOOM = 40;
/** The atom 40 px from the right edge of a canvas 800 px wide, in its middle's height. */
const AT = { x: 9, y: 0 };
const ATOMS = [
  { id: 1, x: AT.x - 1, y: 0, el: "C" },
  { id: 2, ...AT, el: "C" },
];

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
  Object.assign(win, { setTimeout: () => 0, clearTimeout: () => undefined, setInterval: () => 0, clearInterval: () => undefined });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  st().pasteModel({ atoms: ATOMS, bonds: [{ id: 3, a: 1, b: 2, order: 1 }] } as unknown as never);
  st().clearSel();
  const canvas = win.part(win.part(win.part()));
  const root3 = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(root3);
  const layout = { atoms: ATOMS, bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: ZOOM, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(ZOOM)}>
            <LabelTyping2D />
            <CaptionTyping2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { camera: THREE.OrthographicCamera; advance: (t: number) => void } } }>).get(root3)!.store.getState();
  const cam = three.camera;
  let clock = 0;
  /** The view gone where it is sent, as PanZoom2D takes it there, and a few frames drawn. */
  const settle = async () => {
    const goal = viewGoalOf(cam);
    if (goal) {
      cam.position.x = goal.x;
      cam.position.y = goal.y;
      letViewGoalGo(cam);
    }
    cam.updateMatrixWorld();
    for (let i = 0; i < 3; i++) await act(async () => three.advance((clock += 16)));
  };
  const move = (x: number, y: number) => act(async () => void win.dispatchEvent(pageEvent("pointermove", { clientX: x, clientY: y, buttons: 0 })));
  /** Letters typed one by one, the view let go where it is sent after each: how far the caret is from the canvas's left, in px, after each. */
  const type = async (letters: string) => {
    const at: number[] = [];
    for (const ch of letters) {
      await act(async () => ed().replaceSelection(ch));
      await settle();
      at.push(ed().boxAt(ed().sel.head).x);
    }
    return at;
  };
  /** A label begun by `ch` typed over the atom, the pointer on it. */
  const begin = async (ch: string) => {
    await act(async () => st().beginLabelEdit(2, ch));
    await move(760, 300);
    await settle();
  };
  return { doc, st, cam, settle, move, type, begin };
}

describe("a label typed past the canvas's edge", () => {
  it("is typed to its end, its caret seen after every letter and the pointer still - and the view stays where it came to, kept", async () => {
    const { doc, st, cam, type, begin, settle } = await page();
    const depth = doc.history().undoDepth;
    await begin("O");
    const at = await type("CH2CH2OCH3");
    expect(st().labelEdit).toMatchObject({ active: true, value: "OCH2CH2OCH3" });
    expect(Math.max(...at)).toBeLessThanOrEqual(800 - 16 + 0.01);
    expect(cam.position.x).toBeGreaterThan(2);
    const x = cam.position.x;
    await act(async () => ends().keep(true));
    await settle();
    expect(st().model.atoms.find((a) => a.id === 2)?.el).toBe("OCH2CH2OCH3");
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(cam.position.x).toBe(x);
  });

  it("has the view go back where it stood as Escape lets it go - not where the view has been moved by hand since", async () => {
    const { doc, st, cam, type, begin, settle } = await page();
    const depth = doc.history().undoDepth;
    await begin("O");
    await type("CH2CH2OCH3");
    expect(cam.position.x).toBeGreaterThan(2);
    await act(async () => ends().letGo());
    await settle();
    expect(st().labelEdit.active).toBe(false);
    expect([cam.position.x, cam.position.y]).toEqual([0, 0]);
    expect(doc.history().undoDepth).toBe(depth);
    // (again, and the view panned meanwhile)
    await begin("O");
    await type("CH2CH2OCH3");
    cam.position.y = 1;
    const x = cam.position.x;
    await act(async () => ends().letGo());
    await settle();
    expect([cam.position.x, cam.position.y]).toEqual([x, 1]);
  });

  it("is not left by a hand that shook, the label eased away from under the pointer - and is by a pointer moved away", async () => {
    const { st, type, begin, settle, move } = await page();
    await begin("O");
    await type("CH2CH2OCH3");
    for (const d of [2, 4, 7, 3]) await move(760 + d, 300 + d);
    await settle();
    expect(st().labelEdit.active).toBe(true);
    // (over its letters, where they are now)
    await move(700, 300);
    expect(st().labelEdit.active).toBe(true);
    await move(600, 500);
    expect(st().labelEdit.active).toBe(false);
    expect(st().model.atoms.find((a) => a.id === 2)?.el).toBe("OCH2CH2OCH3");
  });

  it("is not left by a hand that shook, most of its letters deleted since the view eased along", async () => {
    const { st, cam, type, begin, settle, move } = await page();
    await begin("O");
    await type("CH2CH2OCH3");
    const x = cam.position.x;
    for (let i = 0; i < 9; i++) await act(async () => ed().edit({ from: ed().text.length - 1, to: ed().text.length, insert: "" }));
    await settle();
    // (the view stays, the label now far from the pointer)
    expect(cam.position.x).toBe(x);
    expect(ed().boxAt(ed().sel.head).x).toBeLessThan(600);
    for (const d of [2, 4, 7, 3]) await move(760 + d, 300 + d);
    expect(st().labelEdit).toMatchObject({ active: true, value: "OC" });
    await move(760, 200);
    expect(st().labelEdit.active).toBe(false);
  });

  it("leaves the view alone while its caret is seen, and as a press puts the caret", async () => {
    const { cam, type, begin, settle } = await page();
    cam.position.x = 5;
    await begin("O");
    await type("Me");
    expect(cam.position.x).toBe(5);
    // (the view so that the letters' end lies in the margin, and pressed there: nothing moves until a letter is typed)
    cam.position.x = -0.3;
    await settle();
    await act(async () => void ed().pressAt({ x: 9.9, y: 0 }, 1, false));
    await settle();
    expect(ed().boxAt(ed().sel.head).x).toBeGreaterThan(784);
    expect(cam.position.x).toBe(-0.3);
    await type("t");
    expect(cam.position.x).toBeGreaterThan(-0.3);
  });

  it("is let go of by the undo that takes back all that was typed, however slowly - nothing of it on the page, no step", async () => {
    const { doc, st, type, begin } = await page();
    const depth = doc.history().undoDepth;
    await begin("P");
    await type("h");
    await act(async () => ed().undo());
    expect(st().labelEdit.active).toBe(false);
    expect(st().model.atoms.map((a) => a.el)).toEqual(["C", "C"]);
    expect(doc.history().undoDepth).toBe(depth);
  });
});

describe("words written past the canvas's edge", () => {
  const open = async (p: Awaited<ReturnType<typeof page>>, at: { x: number; y: number }) => {
    await act(async () => p.st().setCaptionEdit({ id: null, at }));
    await p.settle();
  };

  it("have the view ease along with their caret, across and down, and back as they are let go of", async () => {
    const p = await page();
    await open(p, { x: 9, y: -6.9 });
    expect([p.cam.position.x, p.cam.position.y]).toEqual([0, 0]);
    const at = await p.type("heated for three hours");
    expect(Math.max(...at)).toBeLessThanOrEqual(800 - 16 + 0.01);
    const x = p.cam.position.x;
    expect(x).toBeGreaterThan(1);
    await p.type("\n\n");
    expect(p.cam.position.y).toBeLessThan(0);
    await act(async () => ends().letGo());
    await p.settle();
    expect(p.st().captions).toEqual([]);
    expect([p.cam.position.x, p.cam.position.y]).toEqual([0, 0]);
  });

  it("leave the view where it came to, kept", async () => {
    const p = await page();
    await open(p, { x: 9, y: 0 });
    await p.type("heated for three hours");
    const x = p.cam.position.x;
    await act(async () => ends().keep());
    await p.settle();
    expect(p.st().captions.map((c) => c.text)).toEqual(["heated for three hours"]);
    expect(p.cam.position.x).toBe(x);
  });
});
