/**
 * A drag on the page whose button comes up where the page never hears it -
 * outside the window - ends as if let go where it was last seen held, once
 * the pointer is found with no button down: a box selects what it held
 * then, a pan and a selection dragged stay where they were taken, and the
 * view never moves after it (store/gesture `watchReleases`). The window
 * left, a drag is let go by its own Escape first (`letLostGesturesGo`): a
 * box selects nothing, as Escape in the middle of it lets it go. The page's
 * own pan and box - PanZoom2D and Selection2D, with all their listeners -
 * on a window and a canvas as a browser sends pointers to them
 * (test/pointerPage).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, events as pointerEvents, extend } from "@react-three/fiber";
import { EditorProvider, storeOf, type EditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import type { Drawn } from "../store/types";
import { letLostGesturesGo, watchReleases, type ReleaseInit } from "../store/gesture";
import { dragSelection } from "../utils/dragSelection";
import { sendEscape } from "../columnEscape";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import { PanZoom2D } from "./PanZoom2D";
import { PageUseGiven, type PageUse } from "../pageParts";
import Selection2D from "./Selection2D";
import { macWindow } from "../../../../test/macCtrl";

// (the system the press is on, whatever system the tests run on - on a Mac a Ctrl-press is the system's right-click)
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

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  platform.mac = null;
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

/** The window, as Meno has it: its releases watched first of all (releasesFirst), and a gesture let go as it is left (Workspace). */
function windowOf(st: () => ReturnType<EditorStore["getState"]>) {
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const before = { window: g.window, HTMLElement: g.HTMLElement, PointerEvent: g.PointerEvent };
  g.window = win;
  g.HTMLElement = Part;
  // (the page's events, made as it makes them)
  g.PointerEvent = function PointerEvent(type: string, init: Record<string, unknown>) {
    return pageEvent(type, init);
  };
  const stop = watchReleases(win as unknown as EventTarget, (init: ReleaseInit) => pageEvent("pointerup", { ...init }) as unknown as Event);
  // (let go as its own Escape lets it go: Meno's Escape, sent to the window)
  const lost = letLostGesturesGo(win as unknown as EventTarget, st, () => sendEscape(win as unknown as EventTarget, () => pageEvent("keydown", { key: "Escape", code: "Escape" }) as unknown as Event));
  gone.push(() => {
    lost();
    stop();
    Object.assign(g, before);
  });
  return win;
}

/** A ring of six carbons about the page's middle, put down and let go of: its atoms' ids. */
function ring(store: EditorStore): number[] {
  const atoms = Array.from({ length: 6 }, (_, k) => ({ id: k + 1, x: 1.5 * Math.cos((k * Math.PI) / 3), y: 1.5 * Math.sin((k * Math.PI) / 3), el: "C" }));
  const bonds = atoms.map((a, k) => ({ id: 10 + k, a: a.id, b: atoms[(k + 1) % 6].id, order: 1 as const }));
  store.getState().pasteModel({ atoms, bonds } as Drawn);
  store.getState().clearSel();
  return store.getState().model.atoms.map((a) => a.id);
}

// (20 px of the screen to a unit of the page, its middle at the canvas's: 800 x 600)
const toWorld = (cx: number, cy: number) => ({ x: (cx - 400) / 20, y: -(cy - 300) / 20 });

/** A document holding the ring, made elsewhere. */
function given() {
  const doc = createWorkspaceDocument();
  ring(storeOf(doc));
  return doc.getState();
}

/**
 * The page: the view's pan and the box, on a canvas within the box its
 * events are heard on, within the app, beside the column - and a ring of
 * six drawn in its middle.
 */
async function page(use: PageUse = "edited") {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  if (use === "looked at") doc.reset(given());
  const win = windowOf(st);
  const app = win.part();
  const host = win.part(app);
  const canvas = win.part(host);
  const column = win.part(app);
  if (platform.mac) gone.push(macWindow(win, host));
  const root3 = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(root3);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pointerEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <PageUseGiven.Provider value={use}>
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <PanZoom2D />
            <Selection2D make3d={() => undefined} />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>
      </PageUseGiven.Provider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  // (drawn once the page is the document's; on one looked at it was given, before)
  if (use === "edited") await act(async () => ring(store));
  const ids = st().model.atoms.map((a) => a.id);
  const three = _roots.get(root3)!.store;
  let t = 0;
  /** A second of frames: the view where they take it. */
  const frames = () =>
    act(() => {
      for (let i = 0; i < 60; i++) {
        win.wait(16);
        advance((t += 1 / 60), true, three.getState());
      }
    });
  /** Where the view is, a second on. */
  const view = async () => {
    await frames();
    const { x, y } = three.getState().camera.position;
    return { x: +x.toFixed(6), y: +y.toFixed(6) };
  };
  /** A pointer event as the page hears it - with the main button held, unless told. */
  const send = (type: string, on: Part | null, x: number, y: number, fields: Record<string, unknown> = {}) =>
    act(() => void win.pointer(type, on, x, y, fields));
  /** A press held still till a box begins under it, and led to (x, y), holding the ring. */
  const boxTo = async (x: number, y: number) => {
    await send("pointerdown", canvas, 600, 450);
    await act(() => win.runTimers());
    await send("pointermove", canvas, 500, 380);
    await send("pointermove", canvas, x, y);
  };
  const selected = () => [...st().sel.atoms].sort((a, b) => a - b);
  return { doc, win, app, canvas, column, st, ids, send, boxTo, view, selected };
}

describe("a drag on a page looked at", () => {
  it("moves the view from an atom, selected or not, and changes neither what was given nor the selection", async () => {
    const { doc, canvas, st, ids, send, view, selected } = await page("looked at");
    const was = doc.getState();
    expect(ids).toHaveLength(6);
    for (const sel of [[], ids]) {
      const from = await view();
      await act(async () => {
        st().setSel({ atoms: new Set(sel), bonds: new Set() });
        st().setHoveredFromId(ids[0]);
      });
      await send("pointerdown", canvas, 430, 300);
      await send("pointermove", canvas, 427, 300);
      await send("pointermove", canvas, 390, 280);
      await send("pointermove", canvas, 330, 250);
      expect(st().moveDrag.active).toBe(false);
      expect(st().guides).toBeNull();
      // (100 px left and 50 up, at 20 px a unit)
      expect(await view()).toEqual({ x: from.x + 5, y: from.y - 2.5 });
      await send("pointerup", canvas, 330, 250);
      expect(selected()).toEqual(sel);
      expect(st().panHold.active).toBe(false);
    }
    expect(doc.getState()).toBe(was);
    expect(doc.history().undoDepth).toBe(0);
  });

  it("is a box still after a long press on nothing", async () => {
    const { canvas, ids, send, boxTo, view, selected } = await page("looked at");
    await boxTo(340, 240);
    await send("pointerup", canvas, 340, 240);
    expect(selected()).toEqual(ids);
    expect(await view()).toEqual({ x: 0, y: 0 });
  });

  it("is the atom's on a page edited: the view stays", async () => {
    const { canvas, st, ids, send, view } = await page();
    await act(async () => st().setHoveredFromId(ids[0]));
    await send("pointerdown", canvas, 430, 300);
    await send("pointermove", canvas, 390, 280);
    await send("pointermove", canvas, 330, 250);
    expect(await view()).toEqual({ x: 0, y: 0 });
  });
});

describe("a box let go outside the window", () => {
  it("selects what it held where it was last seen, as the pointer comes back with no button down - and the view stays", async () => {
    const { canvas, st, ids, send, boxTo, view, selected } = await page();
    await boxTo(340, 240);
    expect(st().boxSelect.active).toBe(true);
    expect(selected()).toEqual([]);
    // (out of the window, let go there - not heard - and back in, no button down)
    await send("pointermove", canvas, 700, 100, { buttons: 0 });
    expect(st().boxSelect.active).toBe(false);
    expect(st().panHold.active).toBe(false);
    expect(selected()).toEqual(ids);
    expect(await view()).toEqual({ x: 0, y: 0 });
    await send("pointermove", canvas, 100, 500, { buttons: 0 });
    expect(await view()).toEqual({ x: 0, y: 0 });
    expect(selected()).toEqual(ids);
  });

  it("selects nothing it did not hold then: the box ends where it was, not where the pointer comes back", async () => {
    const { canvas, st, send, boxTo, selected } = await page();
    // (held to the ring's right, short of it; back in over its left)
    await boxTo(460, 320);
    await send("pointermove", canvas, 300, 200, { buttons: 0 });
    expect(st().boxSelect.active).toBe(false);
    expect(selected()).toEqual([]);
  });

  it("moves no view as the pointer comes back over the canvas, its release heard by the page but not by the canvas", async () => {
    const { app, canvas, ids, send, boxTo, view, selected } = await page();
    await boxTo(340, 240);
    // (let go outside the window: the page hears it, the canvas does not)
    await send("pointerup", app, -20, 240);
    expect(selected()).toEqual(ids);
    await send("pointermove", canvas, 700, 100, { buttons: 0 });
    await send("pointermove", canvas, 720, 120, { buttons: 0 });
    expect(await view()).toEqual({ x: 0, y: 0 });
  });
});

describe("a pan let go outside the window", () => {
  it("stays where it was taken - no glide, no jump - as the pointer comes back with no button down", async () => {
    const { canvas, send, view } = await page();
    await send("pointerdown", canvas, 600, 450);
    await send("pointermove", canvas, 560, 430);
    await send("pointermove", canvas, 500, 400);
    // (100 px left and 50 up: the view's middle 5 units right and 2.5 down)
    expect(await view()).toEqual({ x: 5, y: -2.5 });
    await send("pointermove", canvas, 100, 100, { buttons: 0 });
    expect(await view()).toEqual({ x: 5, y: -2.5 });
    await send("pointermove", canvas, 300, 500, { buttons: 0 });
    expect(await view()).toEqual({ x: 5, y: -2.5 });
  });

  it("is a pan still while the button is held, wherever the pointer goes", async () => {
    const { canvas, send, view } = await page();
    await send("pointerdown", canvas, 600, 450);
    await send("pointermove", canvas, 560, 430);
    await send("pointermove", canvas, 500, 400);
    await send("pointermove", canvas, 400, 400);
    expect(await view()).toEqual({ x: 10, y: -2.5 });
    await send("pointerup", canvas, 400, 400);
    expect(await view()).toEqual({ x: 10, y: -2.5 });
  });
});

describe("a box let go by Escape in the middle of it", () => {
  it("selects nothing as the button comes up, and what was selected before stays selected", async () => {
    const { win, canvas, st, ids, send, boxTo, view, selected } = await page();
    // (one atom of the ring selected before; the box held over all six)
    await act(() => st().setSel({ atoms: new Set([ids[0]]), bonds: new Set() }, ids[0]));
    await boxTo(340, 240);
    expect(st().boxSelect.active).toBe(true);
    await act(() => void win.dispatchEvent(pageEvent("keydown", { key: "Escape", code: "Escape" })));
    // (gone from view at once, the button still down)
    expect(st().boxSelect.active).toBe(false);
    expect(selected()).toEqual([ids[0]]);
    // (the button still down, the pointer led on: no box again, and no view moved - the drag is still the box's)
    await send("pointermove", canvas, 200, 150);
    await send("pointermove", canvas, 150, 100);
    expect(st().boxSelect.active).toBe(false);
    expect(await view()).toEqual({ x: 0, y: 0 });
    await send("pointerup", canvas, 150, 100, { buttons: 0 });
    expect(st().panHold.active).toBe(false);
    expect(selected()).toEqual([ids[0]]);
    expect(await view()).toEqual({ x: 0, y: 0 });
  });

  it("keeps the Escape its own: the page does not hear it, which would let the selection go - and, the box ended, hears the next", async () => {
    const { app, canvas, st, ids, send, boxTo, selected } = await page();
    await act(() => st().setSel({ atoms: new Set([ids[0]]), bonds: new Set() }, ids[0]));
    let heard = 0;
    app.addEventListener("keydown", () => heard++);
    await boxTo(340, 240);
    const esc = pageEvent("keydown", { key: "Escape", code: "Escape" });
    await act(() => void app.dispatchEvent(esc));
    expect(esc.defaultPrevented).toBe(true);
    expect(heard).toBe(0);
    expect(selected()).toEqual([ids[0]]);
    await send("pointerup", canvas, 340, 240, { buttons: 0 });
    await act(() => void app.dispatchEvent(pageEvent("keydown", { key: "Escape", code: "Escape" })));
    expect(heard).toBe(1);
  });

  it("adds nothing, begun with Ctrl or Cmd to add to the selection; a lasso likewise", async () => {
    const { win, canvas, st, ids, send, selected } = await page();
    await act(() => st().setSel({ atoms: new Set([ids[0]]), bonds: new Set() }, ids[0]));
    // (Cmd on a Mac, where a Ctrl-press is the right press; Ctrl elsewhere)
    const cases = [
      { mac: true, fields: { metaKey: true } },
      { mac: true, fields: { metaKey: true, altKey: true } },
      { mac: false, fields: { ctrlKey: true } },
      { mac: false, fields: { ctrlKey: true, altKey: true } },
    ];
    for (const { mac, fields } of cases) {
      platform.mac = mac;
      await send("pointerdown", canvas, 600, 450, fields);
      await send("pointermove", canvas, 500, 380, fields);
      await send("pointermove", canvas, 340, 240, fields);
      await send("pointermove", canvas, 200, 400, fields);
      expect(st().boxSelect.active).toBe(true);
      await act(() => void win.dispatchEvent(pageEvent("keydown", { key: "Escape", code: "Escape" })));
      await send("pointerup", canvas, 200, 400, { ...fields, buttons: 0 });
      expect(st().boxSelect.active).toBe(false);
      expect(selected()).toEqual([ids[0]]);
    }
  });

  it("is not let go by any other key", async () => {
    const { win, canvas, st, ids, send, boxTo, selected } = await page();
    await boxTo(340, 240);
    await act(() => void win.dispatchEvent(pageEvent("keydown", { key: "Shift", code: "ShiftLeft" })));
    expect(st().boxSelect.active).toBe(true);
    await send("pointerup", canvas, 340, 240, { buttons: 0 });
    expect(selected()).toEqual(ids);
  });
});

describe("a drag let go as the window is left", () => {
  it("lets a box go there, as its own Escape does: nothing selected, what was selected before kept; the button still down, nothing follows the pointer after it", async () => {
    const { win, canvas, st, ids, send, boxTo, view, selected } = await page();
    await act(() => st().setSel({ atoms: new Set([ids[0]]), bonds: new Set() }, ids[0]));
    await boxTo(340, 240);
    await act(() => void win.dispatchEvent(pageEvent("blur", { bubbles: false })));
    expect(st().boxSelect.active).toBe(false);
    expect(st().panHold.active).toBe(false);
    expect(selected()).toEqual([ids[0]]);
    await send("pointermove", canvas, 700, 100);
    await send("pointermove", canvas, 720, 120);
    expect(st().boxSelect.active).toBe(false);
    expect(selected()).toEqual([ids[0]]);
    expect(await view()).toEqual({ x: 0, y: 0 });
  });

  it("ends a pan there: the view where it was taken, the button still down", async () => {
    const { win, canvas, send, view } = await page();
    await send("pointerdown", canvas, 600, 450);
    await send("pointermove", canvas, 560, 430);
    await send("pointermove", canvas, 500, 400);
    await act(() => void win.dispatchEvent(pageEvent("blur", { bubbles: false })));
    await send("pointermove", canvas, 100, 100);
    expect(await view()).toEqual({ x: 5, y: -2.5 });
  });
});

describe("a selection dragged and let go outside the window", () => {
  /** The ring selected and pressed at its middle, taken along as a press on it takes it: the view held from it (BondsPick2D, dragSelection). */
  async function dragged() {
    const { win, canvas, st, ids, send } = await page();
    st().setSel({ atoms: new Set(ids), bonds: new Set() }, null);
    const ended: boolean[] = [];
    await send("pointerdown", canvas, 400, 300);
    st().beginPanHold(1);
    dragSelection({ getState: st } as unknown as EditorStore, toWorld, { x: 400, y: 300 }, (e, moved) => {
      ended.push(moved);
      st().endPanHold(e.pointerId);
    });
    const xs = () => st().model.atoms.map((a) => +a.x.toFixed(6));
    const start = xs();
    const by = () => xs().map((x, k) => +(x - start[k]).toFixed(6));
    const frame = () => act(() => win.runFrames());
    return { win, canvas, st, send, by, frame, ended };
  }

  it("is put down where it was last seen held, as the pointer comes back with no button down", async () => {
    const { canvas, st, send, by, frame, ended } = await dragged();
    await send("pointermove", canvas, 440, 300);
    await frame();
    await send("pointermove", canvas, 480, 300);
    await frame();
    expect(by()).toEqual(Array(6).fill(4));
    await send("pointermove", canvas, 700, 500, { buttons: 0 });
    await frame();
    expect(ended).toEqual([true]);
    expect(st().panHold.active).toBe(false);
    expect(by()).toEqual(Array(6).fill(4));
    await send("pointermove", canvas, 100, 100, { buttons: 0 });
    await frame();
    expect(by()).toEqual(Array(6).fill(4));
  });

  it("is let go as its own Escape lets it go - back where it was - as the window is left, and ended there", async () => {
    const { win, canvas, st, send, by, frame, ended } = await dragged();
    await send("pointermove", canvas, 440, 300);
    await frame();
    expect(by()).toEqual(Array(6).fill(2));
    await act(() => void win.dispatchEvent(pageEvent("blur", { bubbles: false })));
    expect(ended).toHaveLength(1);
    expect(st().panHold.active).toBe(false);
    expect(by()).toEqual(Array(6).fill(0));
    await send("pointermove", canvas, 600, 300);
    await frame();
    expect(by()).toEqual(Array(6).fill(0));
  });
});

describe("a press on nothing with a key held", () => {
  for (const mac of [true, false]) {
    const key = mac ? { metaKey: true } : { ctrlKey: true };
    it(`${mac ? "Cmd" : "Ctrl"} held, words being written elsewhere: a box, as with none written - what it holds selected, the view still`, async () => {
      platform.mac = mac;
      const { canvas, st, ids, send, view, selected } = await page();
      await act(() => st().setCaptionEdit({ id: null, at: { x: -10, y: 8 } }));
      await send("pointerdown", canvas, 600, 450, key);
      await send("pointermove", canvas, 500, 380, key);
      await send("pointermove", canvas, 340, 240, key);
      expect(st().boxSelect.active).toBe(true);
      await send("pointerup", canvas, 340, 240, { buttons: 0, ...key });
      expect(selected()).toEqual(ids);
      expect(await view()).toEqual({ x: 0, y: 0 });
    });
  }

  it("none held, words being written elsewhere: the view moves, as ever, and no box begins", async () => {
    const { win, canvas, st, send, view, selected } = await page();
    await act(() => st().setCaptionEdit({ id: null, at: { x: -10, y: 8 } }));
    await send("pointerdown", canvas, 600, 450);
    await act(() => win.runTimers());
    await send("pointermove", canvas, 560, 430);
    await send("pointermove", canvas, 500, 400);
    expect(st().boxSelect.active).toBe(false);
    // (100 px left and 50 up; at rest before the button comes up: no glide after it)
    expect(await view()).toEqual({ x: 5, y: -2.5 });
    await send("pointerup", canvas, 500, 400, { buttons: 0 });
    expect(selected()).toEqual([]);
  });

  it("Ctrl held on a Mac, the system's right-click: held still and dragged, no box begins and nothing is selected", async () => {
    platform.mac = true;
    const { win, canvas, st, send, selected } = await page();
    await send("pointerdown", canvas, 600, 450, { ctrlKey: true });
    await act(() => win.runTimers());
    await send("pointermove", canvas, 500, 380, { ctrlKey: true });
    await send("pointermove", canvas, 340, 240, { ctrlKey: true });
    expect(st().boxSelect.active).toBe(false);
    await send("pointerup", canvas, 340, 240, { buttons: 0, ctrlKey: true });
    expect(selected()).toEqual([]);
  });
});
