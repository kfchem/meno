import { beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";

/*
 * The page's pan under a mouse's right and middle drags - PanZoom2D, with
 * all its listeners - beside a right drag from an atom or a bond, which
 * draws an electron-pushing arrow (utils/rightDrag) and so moves no view:
 * neither as it goes nor where it is let go on nothing. Begun anywhere else -
 * empty space, a reaction arrow, a molecule in 3D - a right drag moves the
 * view as before; a middle drag moves it from anywhere. As in
 * PanZoom2D.touch.test, its hooks are run at once and what it is given by
 * the canvas and the store is made by hand.
 */

/** An element, as much of one as a press needs. */
class Part extends EventTarget {
  readonly nodeType = 1;
  readonly style = { touchAction: "" };
  readonly captured = new Set<number>();
  constructor(readonly parentElement: Part | null = null) {
    super();
  }
  setAttribute() {}
  removeAttribute() {}
  contains(n: unknown): boolean {
    for (let p = n as Part | null; p; p = p.parentElement) if (p === this) return true;
    return false;
  }
  closest(): Part | null {
    return null;
  }
  setPointerCapture(id: number) {
    this.captured.add(id);
  }
  releasePointerCapture(id: number) {
    this.captured.delete(id);
  }
  hasPointerCapture(id: number) {
    return this.captured.has(id);
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0 };
  }
}

const app = new Part();
const box = new Part(app);
const canvas = new Part(box);
const camera = new THREE.OrthographicCamera(-400, 400, 300, -300, 0.1, 100);
camera.position.set(0, 0, 10);
let frame: ((s: { size: { width: number; height: number } }, dt: number) => void) | null = null;

/** A C-C bond and an O radical, and what the pointer is over. */
const state = {
  extend: { active: false },
  fitNonce: 0,
  moveDrag: { active: false },
  hovered: { atomId: null as number | null, bondId: null as number | null },
  hovered3d: null as { id: number } | null,
  hoveredMeasure3d: null,
  hoveredMark: null as { atom: number; kind: "charge" | "stereo" } | { bond: number } | null,
  hoveredArrow: null as number | null,
  presenting: null,
  model: { atoms: [{ id: 1, el: "C" }, { id: 2, el: "C" }, { id: 3, el: "O", radical: "doublet" }], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] },
  panHold: { active: false },
  inkMode: false,
  shapeDraft: null,
  arrowDraft: null,
  inkDraft: null,
  pushDraw: null,
  boxSelect: { active: false },
  wireDrag: null,
  notePress: () => {},
  takeBackPress: () => false,
  endGestures: () => {},
};
const store = { getState: () => state, subscribe: () => () => {} };
const platform = vi.hoisted(() => ({ mac: false }));

vi.mock("react", async (actual) => ({
  ...(await actual<typeof import("react")>()),
  useEffect: (f: () => void) => void f(),
  useRef: <T,>(v: T) => ({ current: v }),
  useContext: () => null,
}));
vi.mock("@react-three/fiber", () => ({
  useThree: () => ({ camera, gl: { domElement: canvas }, invalidate: () => {}, events: { connected: box } }),
  useFrame: (f: typeof frame) => void (frame = f),
}));
vi.mock("../store", () => ({
  useEditor: (pick?: (s: typeof state) => unknown) => (pick ? pick(state) : state),
  useEditorStore: () => store,
}));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  return {
    ...real,
    get IS_MAC() {
      return platform.mac;
    },
  };
});

/** The window, heard first in the capture phase, then the canvas. */
const win = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
let at = 0;
function send(type: string, x: number, y: number, button: number, buttons: number, ctrlKey = false) {
  for (const target of [win, canvas]) {
    const e = new Event(type, { cancelable: true });
    const fields = { pointerId: 1, pointerType: "mouse", isPrimary: true, button, buttons, ctrlKey, clientX: x, clientY: y, target: canvas, timeStamp: (at += 500) };
    for (const [k, v] of Object.entries(fields)) Object.defineProperty(e, k, { value: v });
    target.dispatchEvent(e);
  }
}
/** Where the view is, a frame on. */
function viewAt() {
  frame?.({ size: { width: 800, height: 600 } }, 1 / 60);
  return { x: camera.position.x, y: camera.position.y };
}
/** Time for any glide to go, and the view held still where it is. */
function rest() {
  for (let i = 0; i < 400; i++) viewAt();
}
/** A drag of 100 px down and to the left with `button` (2 right, 1 middle; 0 with Ctrl, a Mac's right-click) - let go there; whether the view moved. */
function dragMoves(button: number, ctrlKey = false) {
  rest();
  const before = viewAt();
  const bit = button === 1 ? 4 : button === 2 ? 2 : 1;
  send("pointerdown", 400, 300, button, bit, ctrlKey);
  for (let i = 1; i <= 5; i++) send("pointermove", 400 - 20 * i, 300 + 20 * i, -1, bit, ctrlKey);
  const during = viewAt();
  send("pointerup", 300, 400, button, 0, ctrlKey);
  rest();
  const after = viewAt();
  const moved = (p: { x: number; y: number }) => Math.hypot(p.x - before.x, p.y - before.y) > 50;
  return moved(during) || moved(after);
}
function over(atomId: number | null, bondId: number | null = null) {
  state.hovered = { atomId, bondId };
}

beforeAll(async () => {
  Object.assign(globalThis, { window: win, PointerEvent: Event, KeyboardEvent: Event, HTMLElement: Part });
  const { PanZoom2D } = await import("./PanZoom2D");
  PanZoom2D();
});

describe("a right drag on the page: an arrow from an atom or a bond, the view moved from anywhere else", () => {
  it("moves the view from empty space", () => {
    over(null);
    expect(dragMoves(2)).toBe(true);
  });

  it("moves no view from an atom - a plain one or a radical - or from a bond: the drag draws an arrow there", () => {
    over(1);
    expect(dragMoves(2)).toBe(false);
    over(3);
    expect(dragMoves(2)).toBe(false);
    over(null, 1);
    expect(dragMoves(2)).toBe(false);
    over(null);
    expect(dragMoves(2)).toBe(true);
  });

  it("moves no view from an atom's charge - the atom's, its drag draws from the atom; moves it from an R or S, and from an E or Z", () => {
    over(null);
    state.hoveredMark = { atom: 3, kind: "charge" };
    expect(dragMoves(2)).toBe(false);
    state.hoveredMark = { atom: 1, kind: "stereo" };
    expect(dragMoves(2)).toBe(true);
    state.hoveredMark = { bond: 1 };
    expect(dragMoves(2)).toBe(true);
    state.hoveredMark = null;
  });

  it("moves the view from a reaction arrow, and from a molecule in 3D even with an atom of a drawing lit beneath it", () => {
    over(null);
    state.hoveredArrow = 1;
    expect(dragMoves(2)).toBe(true);
    state.hoveredArrow = null;
    over(1);
    state.hovered3d = { id: 1 };
    expect(dragMoves(2)).toBe(true);
    state.hovered3d = null;
    over(null);
  });

  it("a middle drag moves the view from anywhere - an atom or a bond too", () => {
    over(1);
    expect(dragMoves(1)).toBe(true);
    over(null, 1);
    expect(dragMoves(1)).toBe(true);
    over(null);
  });

  it("on a Mac, a Ctrl-press and drag from a bond moves no view - it draws as a right drag does; elsewhere a Ctrl-press is no right press", () => {
    over(null, 1);
    platform.mac = true;
    expect(dragMoves(0, true)).toBe(false);
    platform.mac = false;
    // (off a Mac it is a main press: kept from the view by the bond's own drag - not drawn here - never as a right drag)
    expect(dragMoves(0, true)).toBe(true);
    over(null);
  });
});
