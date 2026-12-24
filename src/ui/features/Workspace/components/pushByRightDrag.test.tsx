/**
 * An electron-pushing arrow drawn by a right drag from an atom or a bond
 * (docs/EDITOR-2D.md, *Electron-pushing arrows*), in a scene without WebGL:
 * the right press held as the page holds it (utils/rightDrag), the arrow
 * then drawn by PushDraw2D - following the pointer with the button held,
 * put down as it comes up over an atom, a bond or the gap between two atoms,
 * one step; let go on nothing, or by Escape. A fishhook from an atom with an
 * unpaired electron; a full head from any other atom, or from a bond.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { rightPressDown, rightPressMoved, rightPressUp } from "../utils/rightDrag";
import PushDraw2D from "./PushDraw2D";
import { heardOnMac } from "../../../../test/macCtrl";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** The canvas the pointer is over: 800 by 600 px, the page's origin in its middle, a px a unit of the page. */
const canvasEl = { style: {} as Record<string, string>, dataset: {}, addEventListener: () => undefined, removeEventListener: () => undefined, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
/** Where a point of the page is on the screen. */
const screenOf = (x: number, y: number) => ({ clientX: 400 + x, clientY: 300 - y });
/** Where a point of the screen is on the page, as the page finds it (Workspace `clientToWorld`). */
const toWorld = (cx: number, cy: number) => ({ x: cx - 400, y: 300 - cy });

/** A renderer that draws nothing. */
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
  const own = { render: none, getPixelRatio: () => 1, domElement: canvasEl, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

// (the window's listeners, by type: the pointer's moves, presses and releases, and the keys, handed to them as the window would)
const listening = new Map<string, Set<(e: unknown) => void>>();
const send = (type: string, e: object) => {
  for (const f of [...(listening.get(type) ?? [])]) f({ target: canvasEl, preventDefault: () => undefined, stopPropagation: () => undefined, ...e });
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listening.clear();
  vi.unstubAllGlobals();
});

const B = NOMINAL_BOND_LENGTH;

/**
 * Ethanal's C=O with hydroxide beside it, and two methyl radicals' C's apart with nothing between them (a gap where a bond would form);
 * PushDraw2D drawn over them.
 */
async function scene() {
  vi.stubGlobal("window", {
    addEventListener: (type: string, f: (e: unknown) => void) => void (listening.get(type) ?? listening.set(type, new Set()).get(type)!).add(f),
    removeEventListener: (type: string, f: (e: unknown) => void) => void listening.get(type)?.delete(f),
    setTimeout,
    clearTimeout,
    devicePixelRatio: 1,
  });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const c = st().addAtom(0, 0, "C");
  const o = st().addAtom(0, B, "O");
  const co = st().addBond(c, o, 2);
  const oh = st().addAtom(-100, 0, "O");
  st().stepCharge(oh, -1);
  const m1 = st().addAtom(100, 0, "C");
  const m2 = st().addAtom(100 + 1.7 * B, 0, "C");
  st().setRadicals([m1, m2], true);
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const model = doc.getState().model;
  const atoms = model.atoms.map((x) => ({ id: x.id, x: x.x, y: x.y, el: x.el, ...(x.charge ? { charge: x.charge } : {}), ...(x.radical ? { radical: x.radical } : {}) }));
  const bonds = model.bonds.map((x) => ({ a: atoms.findIndex((y) => y.id === x.a), b: atoms.findIndex((y) => y.id === x.b), order: x.order }));
  const laid = { atoms, bonds, opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 1, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={laid}>
          <PushDraw2D />
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  /** The pointer onto a point of the page, with what lies there lit (as the page lights it as the pointer goes). */
  const lit = (atomId: number | null, bondId: number | null = null) => store.setState({ hovered: { atomId, bondId } });
  /** A right press at a point of the page, moved `by` px to the right: the press held, and the arrow begun if it draws one. */
  const rightDrag = async (at: { x: number; y: number }, by = 10, press: object = { button: 2, buttons: 2 }) => {
    const down = { button: 2, ...press, pointerType: "mouse", ...screenOf(at.x, at.y) };
    const r = rightPressDown<string>(down, st(), true, false);
    r!.pending = () => "menu";
    await act(async () => rightPressMoved(r, screenOf(at.x + by, at.y), store, toWorld));
    return r;
  };
  /** The pointer moved to a point of the page, the button held. */
  const move = async (at: { x: number; y: number }) => act(async () => send("pointermove", { button: -1, buttons: 2, ...screenOf(at.x, at.y) }));
  /**
   * The button let go at a point of the page: heard by the drawing first - the arrows there then noted (`drawn`) - then by the page
   * (Workspace `onRightUp`); the menu opened then, if any.
   */
  let drawn = -1;
  const up = async (r: ReturnType<typeof rightPressDown<string>>, at: { x: number; y: number }, button = 2) => {
    let menu: string | null = null;
    await act(async () => {
      send("pointerup", { button, buttons: 0, ...screenOf(at.x, at.y) });
      drawn = st().pushDraw == null ? st().relations.length : -1;
      menu = rightPressUp(r, { button }, store)?.() ?? null;
    });
    return menu;
  };
  /** The arrows there as the drawing heard the button come up: -1 had it not let the drawing go. */
  const drawnByDrawing = () => drawn;
  return { doc, store, st, c, o, co, oh, m1, m2, lit, rightDrag, move, up, drawnByDrawing };
}

describe("an electron-pushing arrow drawn by a right drag", () => {
  it("hydroxide adding to a carbonyl by two right drags: O's pair to C, then the C=O bond to O - each one step, no menu after either", async () => {
    const { doc, st, c, o, co, oh, lit, rightDrag, move, up, drawnByDrawing } = await scene();
    // (the first: from hydroxide's O, onto the carbonyl C)
    lit(oh);
    const r1 = await rightDrag({ x: -100, y: 0 });
    expect(st().pushDraw).toMatchObject({ from: { atom: oh }, half: false, to: null, held: 2 });
    expect(listening.get("pointerup")?.size).toBe(1);
    lit(c);
    await move({ x: 0, y: 0 });
    expect(st().pushDraw).toMatchObject({ from: { atom: oh }, to: { atom: c } });
    expect(await up(r1, { x: 0, y: 0 })).toBeNull();
    // (put down by the drawing itself as the button came up)
    expect(drawnByDrawing()).toBe(1);
    expect(st().pushDraw).toBeNull();
    expect(st().relations).toEqual([{ id: 1, kind: "electrons", ends: [{ atom: oh }, { atom: c }] }]);
    // (the second: from the C=O bond, onto O)
    lit(null, co);
    const r2 = await rightDrag({ x: 0, y: B / 2 }, 6);
    expect(st().pushDraw).toMatchObject({ from: { bond: co }, half: false, held: 2 });
    lit(o);
    await move({ x: 0, y: B });
    expect(await up(r2, { x: 0, y: B })).toBeNull();
    expect(st().pushDraw).toBeNull();
    expect(st().relations.map((r) => r.ends)).toEqual([[{ atom: oh }, { atom: c }], [{ bond: co }, { atom: o }]]);
    expect(st().relations.every((r) => !r.shape?.half)).toBe(true);
    // (each its own step: one undo takes the second away, another the first)
    await act(async () => void doc.undo());
    expect(st().relations.map((r) => r.ends)).toEqual([[{ atom: oh }, { atom: c }]]);
    await act(async () => void doc.undo());
    expect(st().relations).toHaveLength(0);
  });

  it("from hydroxide's charge, its mark lit and not the O: from the O, as from the O itself - one step, no menu, the charge where it was", async () => {
    const { store, st, c, oh, lit, rightDrag, move, up } = await scene();
    lit(null);
    store.setState({ hoveredMark: { atom: oh, kind: "charge" } });
    const r = await rightDrag({ x: -100, y: -10 });
    expect(st().pushDraw).toMatchObject({ from: { atom: oh }, half: false, to: null, held: 2 });
    store.setState({ hoveredMark: null });
    lit(c);
    await move({ x: 0, y: 0 });
    expect(await up(r, { x: 0, y: 0 })).toBeNull();
    expect(st().relations).toEqual([{ id: 1, kind: "electrons", ends: [{ atom: oh }, { atom: c }] }]);
    expect(st().model.atoms.find((x) => x.id === oh)?.chargeAt).toBeUndefined();
  });

  it("from an R or S: none drawn - the view's drag", async () => {
    const { store, st, c, lit, rightDrag } = await scene();
    lit(c);
    store.setState({ hoveredMark: { atom: c, kind: "stereo" } });
    const r = await rightDrag({ x: 0, y: 0 });
    expect(r?.push ?? null).toBeNull();
    expect(st().pushDraw).toBeNull();
  });

  it("from a radical's C: a fishhook, put down on the gap to another C where a bond forms", async () => {
    const { st, m1, m2, lit, rightDrag, move, up } = await scene();
    lit(m1);
    const r = await rightDrag({ x: 100, y: 0 }, 0.5 * B + 5);
    expect(st().pushDraw).toMatchObject({ from: { atom: m1 }, half: true });
    // (between the two, nothing lit: the gap where a bond would form)
    lit(null);
    const mid = { x: 100 + 0.85 * B, y: 0 };
    await move(mid);
    expect(st().pushDraw?.to).toEqual({ gap: [m1, m2] });
    await up(r, mid);
    expect(st().relations).toEqual([{ id: 1, kind: "electrons", ends: [{ atom: m1 }, { gap: [m1, m2] }], shape: { half: true } }]);
  });

  it("let go on nothing: nothing put down, and no menu", async () => {
    const { st, oh, lit, rightDrag, move, up, drawnByDrawing } = await scene();
    lit(oh);
    const r = await rightDrag({ x: -100, y: 0 });
    lit(null);
    await move({ x: -200, y: -150 });
    expect(st().pushDraw).toMatchObject({ to: null });
    expect(await up(r, { x: -200, y: -150 })).toBeNull();
    // (let go by the drawing itself as the button came up)
    expect(drawnByDrawing()).toBe(0);
    expect(st().pushDraw).toBeNull();
    expect(st().relations).toHaveLength(0);
  });

  it("Escape during the drag lets it go: nothing put down as the button comes up over an atom", async () => {
    const { st, c, oh, lit, rightDrag, move, up } = await scene();
    lit(oh);
    const r = await rightDrag({ x: -100, y: 0 });
    lit(c);
    await move({ x: 0, y: 0 });
    await act(async () => send("keydown", { key: "Escape" }));
    expect(st().pushDraw).toBeNull();
    expect(await up(r, { x: 0, y: 0 })).toBeNull();
    expect(st().relations).toHaveLength(0);
  });

  it("let go where it came down, never moved past the threshold: the menu, and no arrow", async () => {
    const { st, oh, lit, rightDrag, up } = await scene();
    lit(oh);
    const r = await rightDrag({ x: -100, y: 0 }, 3);
    expect(st().pushDraw).toBeNull();
    expect(await up(r, { x: -97, y: 0 })).toBe("menu");
    expect(st().relations).toHaveLength(0);
  });

  it("on a Mac, a Ctrl-press and drag from an atom, heard as a right press, draws one as the right drag does", async () => {
    const { st, c, oh, lit, rightDrag, move, up } = await scene();
    lit(oh);
    const told = heardOnMac();
    const down = told("pointerdown", { button: 0, buttons: 1, ctrlKey: true, ...screenOf(-100, 0) })!;
    const r = await rightDrag({ x: -100, y: 0 }, 10, down);
    expect(st().pushDraw).toMatchObject({ from: { atom: oh }, held: 2 });
    lit(c);
    await move({ x: 0, y: 0 });
    const released = told("pointerup", { button: 0, buttons: 0, ctrlKey: true, ...screenOf(0, 0) })!;
    expect(await up(r, { x: 0, y: 0 }, released.button as number)).toBeNull();
    expect(st().relations).toEqual([{ id: 1, kind: "electrons", ends: [{ atom: oh }, { atom: c }] }]);
  });
});
