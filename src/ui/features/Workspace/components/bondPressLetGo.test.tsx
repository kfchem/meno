/**
 * A press on a bond holds the view still - no pan begins under it - for as
 * long as it is the bond's: until it is let go, or, let go as a click,
 * until that click has turned the bond (BondsPick2D). However it is let go -
 * on the bond or off it, before the page has seen it move as far as a drag
 * begins, as the second press of a double-click - the hold ends with it:
 * else every undo after would be taken for a gesture still under way, and
 * the view could not be moved. And an Escape Meno sends the window itself,
 * as an undo lets a gesture go (columnEscape `sendEscape`), is heard by
 * every listener on the page without one of them failing on it: the window
 * is no element, and has no `dataset`.
 *
 * Through the bonds' own press (BondsPick2D), the view's pan (PanZoom2D)
 * and a label typed in place (LabelTyping2D), on a window and a canvas as a
 * browser sends pointers and keys to them (test/pointerPage), with the
 * canvas's pointer events found by React Three Fiber's own ray, as the page
 * finds them (utils/pageEvents): a release off the bond is never the
 * bond's.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf, type EditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Drawn } from "../store/types";
import { gestureUnderWay, letLostGesturesGo, watchReleases, type ReleaseInit } from "../store/gesture";
import { sendEscape } from "../columnEscape";
import { selectionIsBond } from "../store/slices/selectionSlice";
import { pageEvents } from "../utils/pageEvents";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import { PanZoom2D } from "./PanZoom2D";
import BondsPick2D from "./BondsPick2D";
import LabelTyping2D from "./LabelTyping2D";
import Pluses2D from "./Pluses2D";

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

/** Two carbons, one bond, across the page's middle - its middle there - let go of: the bond's id. */
function ethane(store: EditorStore): number {
  const atoms = [
    { id: 1, x: -B / 2, y: 0, el: "C" },
    { id: 2, x: B / 2, y: 0, el: "C" },
  ];
  store.getState().pasteModel({ atoms, bonds: [{ id: 1, a: 1, b: 2, order: 1 }] } as unknown as Drawn);
  store.getState().clearSel();
  return store.getState().model.bonds[0].id;
}

/**
 * The page: the view's pan, the bonds' presses and a label typed in place,
 * on a canvas within the box the canvas's pointer events are heard on - 20
 * px of the screen to a unit of the page, its middle at the canvas's (800 x
 * 600) - and one bond across its middle, 36 px long.
 */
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
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  // (as the app has the window: its releases watched first of all, and a gesture let go by its own Escape as the window is left)
  const stop = watchReleases(win as unknown as EventTarget, (init: ReleaseInit) => pageEvent("pointerup", { ...init }) as unknown as Event);
  const lost = letLostGesturesGo(win as unknown as EventTarget, st, () => sendEscape(win as unknown as EventTarget, () => pageEvent("keydown", { key: "Escape", code: "Escape" }) as unknown as Event));
  gone.push(() => {
    lost();
    stop();
  });
  const app = win.part();
  const host = win.part(app);
  const canvas = win.part(host);
  const root3 = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(root3);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <PanZoom2D />
            <BondsPick2D />
            <LabelTyping2D />
            <Pluses2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const id = await act(async () => ethane(store));
  // (a "+" 5 units below the bond: at (400, 400) on the screen)
  await act(async () => void st().addPlus(0, -5));
  const three = _roots.get(root3)!.store;
  // (each thing where it is put, as a frame drawn puts it: no frame is drawn here)
  await act(async () => three.getState().scene.updateMatrixWorld(true));
  // (the canvas's pointer events heard on the box it is in, as the page's are)
  await act(async () => three.getState().events.connect?.(host));
  // (the window's timers, each with how long it was set for: run when the clock would run them)
  const waiting = new Map<number, { f: () => void; ms: number }>();
  let nextTimer = 1;
  Object.assign(win, {
    setTimeout: (f: () => void, ms = 0) => {
      waiting.set(nextTimer, { f, ms });
      return nextTimer++;
    },
    clearTimeout: (n: number) => void waiting.delete(n),
  });
  /** The timers set for no longer than `ms`, run - not those they set. */
  const soon = (ms = 0) =>
    act(() => {
      for (const [n, due] of [...waiting]) {
        if (due.ms > ms || !waiting.has(n)) continue;
        waiting.delete(n);
        due.f();
      }
    });
  /** Every timer waiting now, run - not those they set. */
  const timers = () => soon(Infinity);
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
  /** A pointer event on the canvas at (x, y) - the main button held, unless told, but by a release. */
  const send = (type: string, x: number, y: number, fields: Record<string, unknown> = {}) => act(() => void win.pointer(type, canvas, x, y, fields));
  /** The pointer brought to (x, y), no button down. */
  const over = (x: number, y: number) => send("pointermove", x, y, { buttons: 0 });
  /** A drag on empty space, well below the bond, 100 px right, let go still: where the view is after it. */
  const panTry = async () => {
    // (long after the last press: no double press of the view's - PanZoom2D)
    win.wait(1000);
    await over(200, 500);
    await send("pointerdown", 200, 500);
    await send("pointermove", 240, 500);
    await send("pointermove", 300, 500);
    // (held still there first: no glide after it - PanZoom2D)
    win.wait(200);
    await send("pointerup", 300, 500);
    return view();
  };
  /** A key as the window hears it, sent to `to` (the window itself, if none). */
  const key = (k: string, to: Part | null = null) =>
    act(() => {
      const e = pageEvent("keydown", { key: k, code: `Digit${k}`, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false });
      if (to) to.dispatchEvent(e);
      else win.dispatchEvent(e);
    });
  /** The undo's Escape, as Meno sends it to the window (Workspace: an undo while a gesture is under way). */
  const undoEscape = () => act(() => sendEscape(win as unknown as EventTarget, () => pageEvent("keydown", { key: "Escape", code: "Escape" }) as unknown as Event));
  const bond = () => st().model.bonds.find((b) => b.id === id)!;
  return { win, canvas, st, send, over, soon, timers, view, panTry, key, undoEscape, bond };
}

// (the bond's middle on the screen, a point well off it below, and the plus)
const ON = { x: 400, y: 300 };
const OFF = { x: 400, y: 360 };
const PLUS = { x: 400, y: 400 };

describe("a press on a bond: its hold on the view", () => {
  it("let go off the bond before the page saw it move - a quick flick: the hold ends with it, no gesture left under way, the view moved again", async () => {
    const w = await page();
    await w.over(ON.x, ON.y);
    expect(w.st().hovered.bondId).toBe(w.bond().id);
    await w.send("pointerdown", ON.x, ON.y);
    expect(w.st().panHold.active).toBe(true);
    // (the button up 60 px below, with no move seen between)
    await w.send("pointerup", OFF.x, OFF.y);
    await w.soon();
    expect(w.st().panHold.active).toBe(false);
    expect(gestureUnderWay(w.st())).toBe(false);
    await w.timers();
    expect(w.st().panHold.active).toBe(false);
    expect(w.st().sel.bonds.size).toBe(0);
    // (100 px right: the view's middle 5 units left)
    expect(await w.panTry()).toEqual({ x: -5, y: 0 });
  });

  it("led off the bond less far than a drag begins and let go there: the hold ends with it, and no click selects or turns the bond", async () => {
    const w = await page();
    const was = w.bond();
    // (a press at the hit area's lower edge, 5 px below the middle: let go 4 px further down, off it)
    await w.over(ON.x, ON.y + 5);
    await w.send("pointerdown", ON.x, ON.y + 5);
    expect(w.st().panHold.active).toBe(true);
    await w.send("pointermove", ON.x, ON.y + 9);
    await w.send("pointerup", ON.x, ON.y + 9);
    await w.soon();
    expect(w.st().panHold.active).toBe(false);
    await w.timers();
    expect(w.st().panHold.active).toBe(false);
    expect(w.bond()).toBe(was);
    expect(w.st().sel.bonds.has(was.id)).toBe(false);
  });

  for (const slow of [false, true])
    it(`the second press of a ${slow ? "slow " : ""}double-click, led off the bond and let go there: the hold ends with it`, async () => {
      const w = await page();
      await w.over(ON.x, ON.y);
      await w.send("pointerdown", ON.x, ON.y);
      await w.send("pointerup", ON.x, ON.y);
      // (slow: the first click's turn made before the second press comes - still within a double-click's time)
      if (slow) await w.timers();
      await w.send("pointerdown", ON.x, ON.y);
      expect(w.st().panHold.active).toBe(true);
      await w.send("pointermove", OFF.x, OFF.y);
      await w.send("pointerup", OFF.x, OFF.y);
      await w.soon();
      expect(w.st().panHold.active).toBe(false);
      await w.timers();
      expect(w.st().panHold.active).toBe(false);
      expect(gestureUnderWay(w.st())).toBe(false);
      expect(await w.panTry()).toEqual({ x: -5, y: 0 });
    });

  it("a press soon after one let go off the bond keeps its own hold: the first's ended as the second comes, not after it", async () => {
    const w = await page();
    await w.over(ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.send("pointerup", OFF.x, OFF.y);
    await w.over(ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.soon();
    expect(w.st().panHold.active).toBe(true);
    await w.send("pointerup", ON.x, ON.y);
    await w.timers();
    expect(w.st().panHold.active).toBe(false);
  });

  it("let go off the bond, then something carried over it and let go there: no click of the bond's", async () => {
    const w = await page();
    const was = w.bond();
    await w.over(ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.send("pointerup", OFF.x, OFF.y);
    await w.timers();
    // (the plus carried up onto the bond's middle and let go there)
    await w.over(PLUS.x, PLUS.y);
    await w.send("pointerdown", PLUS.x, PLUS.y);
    await w.send("pointermove", PLUS.x, PLUS.y - 50);
    await w.send("pointermove", ON.x, ON.y);
    await w.send("pointerup", ON.x, ON.y);
    await w.timers();
    expect(w.bond()).toBe(was);
    expect(w.st().sel.bonds.has(was.id)).toBe(false);
    expect(w.st().panHold.active).toBe(false);
  });

  it("dragged off the bond and let go there: the drag's own end lets it go, as before", async () => {
    const w = await page();
    await w.over(ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.send("pointermove", ON.x, ON.y + 20);
    expect(w.st().moveDrag.active).toBe(true);
    await w.send("pointermove", OFF.x, OFF.y);
    await w.send("pointerup", OFF.x, OFF.y);
    expect(w.st().panHold.active).toBe(false);
    expect(gestureUnderWay(w.st())).toBe(false);
  });

  it("a click on the bond: the hold kept while the click waits, as before - let go after it, the bond selected alone and not turned", async () => {
    const w = await page();
    const was = w.bond();
    await w.over(ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.send("pointerup", ON.x, ON.y);
    await w.soon();
    expect(w.st().panHold.active).toBe(true);
    await w.timers();
    expect(w.st().panHold.active).toBe(false);
    expect(w.bond()).toBe(was);
    expect(selectionIsBond(w.st(), was.id)).toBe(true);
  });

  it("a click again on the bond selected alone: the hold kept while the click waits, as before - let go as it turns the bond", async () => {
    const w = await page();
    const was = w.bond();
    w.st().clickSelectBond(was.id);
    await w.over(ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.send("pointerup", ON.x, ON.y);
    await w.soon();
    expect(w.st().panHold.active).toBe(true);
    expect(w.bond()).toBe(was);
    await w.timers();
    expect(w.st().panHold.active).toBe(false);
    expect(w.bond()).not.toEqual(was);
  });

  it("a double-click on the bond: the hold kept through its wait for a third click, as before - let go after it, the bond double", async () => {
    const w = await page();
    await w.over(ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.send("pointerup", ON.x, ON.y);
    await w.send("pointerdown", ON.x, ON.y);
    await w.send("pointerup", ON.x, ON.y);
    await w.soon();
    expect(w.st().panHold.active).toBe(true);
    await w.timers();
    expect(w.st().panHold.active).toBe(false);
    expect(w.bond().order).toBe(2);
  });
});

describe("an Escape Meno sends the window itself, as an undo lets a gesture go", () => {
  it("is heard by every listener on the page without one failing on it: the window has no dataset", async () => {
    const w = await page();
    expect((w.win as unknown as { dataset?: unknown }).dataset).toBeUndefined();
    await w.over(ON.x, ON.y);
    await w.undoEscape();
  });

  it("a bond key sent to the window, the pointer on a bond, goes on the bond: the window is no field", async () => {
    const w = await page();
    await w.over(ON.x, ON.y);
    await w.key("2");
    expect(w.bond().order).toBe(2);
  });

  it("a bond key typed into a field Meno draws on the page is the field's, as before", async () => {
    const w = await page();
    await w.over(ON.x, ON.y);
    const field = w.win.part(w.canvas);
    field.dataset.textField = "";
    await w.key("2", field);
    expect(w.bond().order).toBe(1);
  });
});

describe("a plus dragged (its press ends on any release of its own: no hold left)", () => {
  it("an undo's Escape in the middle of the drag: the hold kept until the button comes up, and let go then", async () => {
    const w = await page();
    await w.over(PLUS.x, PLUS.y);
    await w.send("pointerdown", PLUS.x, PLUS.y);
    expect(w.st().panHold.active).toBe(true);
    await w.send("pointermove", PLUS.x + 20, PLUS.y);
    await w.undoEscape();
    await w.send("pointermove", PLUS.x + 40, PLUS.y);
    await w.send("pointerup", PLUS.x + 40, PLUS.y);
    expect(w.st().panHold.active).toBe(false);
    expect(gestureUnderWay(w.st())).toBe(false);
  });

  it("the window left in the middle of the drag: the hold let go at once, and the plus no longer follows", async () => {
    const w = await page();
    await w.over(PLUS.x, PLUS.y);
    await w.send("pointerdown", PLUS.x, PLUS.y);
    await w.send("pointermove", PLUS.x + 20, PLUS.y);
    await act(() => void w.win.dispatchEvent(pageEvent("blur", { bubbles: false })));
    expect(w.st().panHold.active).toBe(false);
    const at = { x: w.st().pluses[0].x, y: w.st().pluses[0].y };
    await w.send("pointermove", PLUS.x + 80, PLUS.y, { buttons: 0 });
    expect({ x: w.st().pluses[0].x, y: w.st().pluses[0].y }).toEqual(at);
    expect(gestureUnderWay(w.st())).toBe(false);
  });
});
