import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { DOUBLE_CLICK_MS, FREE_MS, MOV_PX } from "../constants";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { bondMoveSnap } from "../utils/moveSnap";
import { selectionIsBond } from "../store/slices/selectionSlice";
import type { Model } from "../store/types";
import BondsPick2D from "./BondsPick2D";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout } from "./drawnLayoutContext";

// A bond dragged without being selected (docs/EDITOR-2D.md, *A bond dragged*), through the real BondsPick2D - its own press, the
// pointer's moves, keys and release on the window: its two atoms moved by the same amount to where the bond snaps (utils/moveSnap
// `bondMoveSnap`, whose known answers are in utils/moveSnapBond.test), nothing moved until it is let go, one undo step, no click; Shift
// and the key that holds the guides off counted mid-drag; Escape letting it go; a selected bond's drag the selection's.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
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
  const own = {
    render: none,
    getPixelRatio: () => 1,
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

type Keys = { shiftKey?: boolean; metaKey?: boolean; altKey?: boolean; ctrlKey?: boolean };
type Listener = (e: object) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, e: object) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ type, pointerId: 1, button: 0, preventDefault: () => undefined, stopPropagation: () => undefined, ...e });
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
  vi.useRealTimers();
});

/** The key that holds the guides off, held: ⌘ on a Mac, Alt elsewhere (utils/guiding `holdsGuidesOff`). */
const guidesOff: Keys = IS_MAC ? { metaKey: true } : { altKey: true };
const L = NOMINAL_BOND_LENGTH;
const ZOOM = 40;

/** A page with one structure - a ring of six, the drawing's bond length apart, and a chain of two out of it - and the bonds' layer. */
async function page() {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    // (a frame never comes: what a copy's drag eases, it eases no further)
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => undefined,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const ring: number[] = [];
  for (let i = 0; i < 6; i++) ring.push(st().addAtom(L * Math.cos((Math.PI / 3) * i), L * Math.sin((Math.PI / 3) * i), "C"));
  for (let i = 0; i < 6; i++) st().addBond(ring[i], ring[(i + 1) % 6], i % 2 === 0 ? 2 : 1);
  // (the chain out of the ring's first atom, at the drawing's angles: 1 - c1 straight right, c1 - c2 up at 60 degrees from it)
  const c1 = st().addAtom(2 * L, 0, "C");
  const c2 = st().addAtom(2.5 * L, (Math.sqrt(3) / 2) * L, "C");
  st().addBond(ring[0], c1, 1);
  st().addBond(c1, c2, 1);
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <BondsPick2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; camera: THREE.OrthographicCamera } } }>).get(canvas)!.store.getState();
  three.camera.zoom = ZOOM;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  type Handlers = { onPointerDown?: (e: unknown) => void; onPointerUp?: (e: unknown) => void };
  let handlers: Handlers | null = null;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: Handlers } }).__r3f?.handlers;
    if (!handlers && h?.onPointerDown && (o as THREE.InstancedMesh).isInstancedMesh) handlers = h;
  });
  const at = { x: 400, y: 300 };
  /** The bond `id`'s index, and the middle of it on the page. */
  const bondAt = (id: number) => {
    const index = st().model.bonds.findIndex((b) => b.id === id);
    const b = st().model.bonds[index];
    const [p, q] = [b.a, b.b].map((x) => st().model.atoms.find((a) => a.id === x)!);
    return { index, point: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } };
  };
  /** A press on the bond `id`, at its middle, with `keys` held. */
  const press = async (id: number, keys: Keys = {}) => {
    const { index, point } = bondAt(id);
    const nativeEvent = { clientX: at.x, clientY: at.y, button: 0, buttons: 1, pointerId: 1, altKey: false, shiftKey: false, metaKey: false, ctrlKey: false, ...keys };
    await act(async () => handlers!.onPointerDown!({ instanceId: index, point, pointerId: 1, stopPropagation: () => undefined, nativeEvent }));
  };
  /** The pointer moved to `dx`, `dy` pixels from the press, `keys` held. */
  const move = async (dx: number, dy: number, keys: Keys = {}) => act(async () => fire("pointermove", { clientX: at.x + dx, clientY: at.y + dy, buttons: 1, ...keys }));
  /** A key pressed (`down`) or let go, `keys` the modifiers held after it. */
  const key = async (k: string, down: boolean, keys: Keys = {}) => act(async () => fire(down ? "keydown" : "keyup", { key: k, ...keys }));
  /** The button let go at `dx`, `dy` pixels from the press: the window's capturing listeners first, then the layer's own. */
  const release = async (id: number, dx: number, dy: number, keys: Keys = {}) => {
    await act(async () => fire("pointerup", { clientX: at.x + dx, clientY: at.y + dy, buttons: 0, ...keys }));
    const nativeEvent = { clientX: at.x + dx, clientY: at.y + dy, button: 0, buttons: 0, pointerId: 1 };
    await act(async () => handlers!.onPointerUp?.({ instanceId: bondAt(id).index, pointerId: 1, stopPropagation: () => undefined, nativeEvent }));
  };
  const wait = async (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
  /** The bond from `a` to `b`. */
  const bondOf = (a: number, b: number) => st().model.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!.id;
  return { doc, store, st, ring, c1, c2, press, move, key, release, wait, bondOf };
}

/** Where each atom is. */
const places = (m: Model) => new Map(m.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
/** The page's way for `dx`, `dy` pixels on the screen (y up on the page). */
const pageWay = (dx: number, dy: number) => ({ x: dx / ZOOM, y: -dy / ZOOM });

/** Every atom of `after` where it was in `before`, but the bond `id`'s two, both moved by `shift`. */
function movedBy(before: Model, after: Model, id: number, shift: { x: number; y: number }) {
  const b = before.bonds.find((x) => x.id === id)!;
  const was = places(before);
  for (const a of after.atoms) {
    const p = was.get(a.id)!;
    const s = a.id === b.a || a.id === b.b ? shift : { x: 0, y: 0 };
    expect(a.x - p.x, `atom ${a.id} across`).toBeCloseTo(s.x, 9);
    expect(a.y - p.y, `atom ${a.id} up`).toBeCloseTo(s.y, 9);
  }
}

describe("a bond dragged without being selected", () => {
  for (const which of ["chain", "ring"] as const) {
    it(`of the ${which}: moves its two atoms by the same amount, to where it snaps, when let go - one undo step, no click`, async () => {
      const w = await page();
      const id = which === "chain" ? w.bondOf(w.c1, w.c2) : w.bondOf(w.ring[0], w.ring[1]);
      const before = w.st().model;
      const order = before.bonds.find((b) => b.id === id)!.order;
      const depth = w.doc.history().undoDepth;
      // (a way that takes it to another place: a third of a bond length across and two thirds up, and on, measured from the press)
      const [dx, dy] = which === "chain" ? [30, -50] : [-25, 60];
      const expected = bondMoveSnap(before, id, pageWay(dx, dy), { free: false, shift: false });
      expect(Math.hypot(expected.shift.x, expected.shift.y)).toBeGreaterThan(0.1 * L);
      await w.press(id);
      await w.move(MOV_PX + 1, 0);
      expect(w.st().moveDrag.bond?.id).toBe(id);
      await w.move(dx, dy);
      // (nothing moved while it is dragged: the drawing lays its atoms out where the preview has them)
      expect(w.st().model).toBe(before);
      await w.release(id, dx, dy);
      expect(w.st().moveDrag.active).toBe(false);
      movedBy(before, w.st().model, id, expected.shift);
      // (the bond as it was: its click held off by the drag, then and after a click's wait)
      await w.wait(DOUBLE_CLICK_MS + 400);
      expect(w.st().model.bonds.find((b) => b.id === id)!.order).toBe(order);
      expect(w.doc.history().undoDepth).toBe(depth + 1);
      w.doc.undo();
      expect(places(w.st().model)).toEqual(places(before));
    });
  }

  it("let go of by Escape: nothing moved, no undo step", async () => {
    const w = await page();
    const id = w.bondOf(w.c1, w.c2);
    const before = w.st().model;
    const depth = w.doc.history().undoDepth;
    await w.press(id);
    await w.move(30, -50);
    expect(w.st().moveDrag.active).toBe(true);
    await w.key("Escape", true);
    expect(w.st().moveDrag.active).toBe(false);
    await w.move(40, -60);
    await w.release(id, 40, -60);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(w.st().model.atoms).toEqual(before.atoms);
    expect(w.st().model.bonds).toEqual(before.bonds);
    expect(w.doc.history().undoDepth).toBe(depth);
  });

  it("Shift pressed mid-drag: kept across, the way it has gone most", async () => {
    const w = await page();
    const id = w.bondOf(w.c1, w.c2);
    const before = w.st().model;
    await w.press(id);
    await w.move(30, -10);
    await w.key("Shift", true, { shiftKey: true });
    expect(w.st().moveDrag.bond?.shift).toBe(true);
    await w.move(50, -20, { shiftKey: true });
    await w.release(id, 50, -20, { shiftKey: true });
    const expected = bondMoveSnap(before, id, pageWay(50, -20), { free: false, shift: true });
    expect(expected.shift.y).toBe(0);
    expect(expected.shift.x).toBeGreaterThan(0);
    movedBy(before, w.st().model, id, expected.shift);
  });

  it("the key that holds the guides off pressed mid-drag: it goes as the pointer goes", async () => {
    const w = await page();
    const id = w.bondOf(w.ring[0], w.ring[1]);
    const before = w.st().model;
    await w.press(id);
    await w.move(-20, -30);
    await w.key(IS_MAC ? "Meta" : "Alt", true, guidesOff);
    expect(w.st().moveDrag.bond?.free).toBe(true);
    await w.move(-17, -43, guidesOff);
    await w.release(id, -17, -43, guidesOff);
    const way = pageWay(-17, -43);
    expect(bondMoveSnap(before, id, way, { free: false, shift: false }).shift).not.toEqual(way);
    movedBy(before, w.st().model, id, way);
  });

  it("let go of the key that holds the guides off: back to where it snaps", async () => {
    const w = await page();
    const id = w.bondOf(w.ring[0], w.ring[1]);
    const before = w.st().model;
    await w.press(id);
    await w.move(-20, -30, guidesOff);
    expect(w.st().moveDrag.bond?.free).toBe(true);
    await w.key(IS_MAC ? "Meta" : "Alt", false);
    expect(w.st().moveDrag.bond?.free).toBe(false);
    await w.release(id, -17, -43);
    movedBy(before, w.st().model, id, bondMoveSnap(before, id, pageWay(-17, -43), { free: false, shift: false }).shift);
  });

  it("held still mid-drag for a while: freed for good, as an atom", async () => {
    const w = await page();
    const id = w.bondOf(w.ring[0], w.ring[1]);
    const before = w.st().model;
    await w.press(id);
    await w.move(-17, -43);
    await w.wait(FREE_MS + 10);
    expect(w.st().moveDrag.mode).toBe("free");
    await w.move(-19, -41);
    await w.release(id, -19, -41);
    movedBy(before, w.st().model, id, pageWay(-19, -41));
  });

  it("led back to where it was pressed and let go there: no click of the bond's, nothing moved, no step", async () => {
    const w = await page();
    const id = w.bondOf(w.c1, w.c2);
    const before = w.st().model;
    const depth = w.doc.history().undoDepth;
    await w.press(id);
    await w.move(30, -50);
    expect(w.st().moveDrag.active).toBe(true);
    await w.move(1, 0);
    await w.release(id, 1, 0);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(w.st().model.atoms).toEqual(before.atoms);
    expect(w.st().model.bonds).toEqual(before.bonds);
    expect(w.doc.history().undoDepth).toBe(depth);
  });

  it("moved less far than a drag begins: the bond's click, the bond selected alone, turned by none and nothing moved", async () => {
    const w = await page();
    const id = w.bondOf(w.c1, w.c2);
    const before = w.st().model;
    await w.press(id);
    await w.move(MOV_PX - 2, 0);
    expect(w.st().moveDrag.active).toBe(false);
    await w.release(id, MOV_PX - 2, 0);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(places(w.st().model)).toEqual(places(before));
    expect(w.st().model.bonds.find((b) => b.id === id)).toEqual(before.bonds.find((b) => b.id === id));
    expect(selectionIsBond(w.st(), id)).toBe(true);
  });

  it("moved less far than a drag begins on the bond selected alone: its click again, the bond turned and nothing moved", async () => {
    const w = await page();
    const id = w.bondOf(w.c1, w.c2);
    w.st().toggleBondSel(id);
    const before = w.st().model;
    await w.press(id);
    await w.move(MOV_PX - 2, 0);
    expect(w.st().moveDrag.active).toBe(false);
    await w.release(id, MOV_PX - 2, 0);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(places(w.st().model)).toEqual(places(before));
    expect(w.st().model.bonds.find((b) => b.id === id)).not.toEqual(before.bonds.find((b) => b.id === id));
  });
});

describe("a bond dragged that is selected", () => {
  it("moves the selection, its two atoms with it, as the pointer goes", async () => {
    const w = await page();
    const id = w.bondOf(w.c1, w.c2);
    w.st().toggleBondSel(id);
    const before = w.st().model;
    const depth = w.doc.history().undoDepth;
    await w.press(id);
    await w.move(20, 0);
    expect(w.st().moveDrag.active).toBe(false);
    await w.move(40, -20);
    await w.release(id, 40, -20);
    movedBy(before, w.st().model, id, pageWay(40, -20));
    expect(w.doc.history().undoDepth).toBe(depth + 1);
  });
});

describe("a bond pressed with the copy key", () => {
  it("dragged: a copy of its structure, the bond's own drag never begun", async () => {
    const w = await page();
    const id = w.bondOf(w.c1, w.c2);
    const before = w.st().model;
    await w.press(id, IS_MAC ? { altKey: true } : { ctrlKey: true });
    await w.move(20, 0, IS_MAC ? { altKey: true } : { ctrlKey: true });
    expect(w.st().moveDrag.active).toBe(false);
    await w.move(80, 0, IS_MAC ? { altKey: true } : { ctrlKey: true });
    await w.release(id, 80, 0, IS_MAC ? { altKey: true } : { ctrlKey: true });
    expect(w.st().model.atoms.length).toBe(2 * before.atoms.length);
    for (const a of before.atoms) expect(w.st().model.atoms.find((x) => x.id === a.id)).toEqual(a);
  });
});

describe("a bond dragged, as the drawing lays it out", () => {
  it("both its atoms where the preview has the one: the other as far from it as it is, the rest where they are", async () => {
    (globalThis as { window?: unknown }).window = {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
      clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => undefined,
    };
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    const st = () => store.getState();
    const a = st().addAtom(0, 0, "C");
    const b = st().addAtom(L, 0, "C");
    const c = st().addAtom(1.5 * L, (Math.sqrt(3) / 2) * L, "C");
    st().addBond(a, b, 1);
    st().addBond(b, c, 1);
    const ab = doc.getState().model.bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))!;
    const id = ab.id;
    // (the one previewed is the bond's first atom: `moveDrag.atomId`)
    const [first, other] = [ab.a, ab.b];
    const was = new Map(doc.getState().model.atoms.map((x) => [x.id, { x: x.x, y: x.y }]));
    let seen: Map<number, { x: number; y: number }> = new Map();
    function Probe() {
      seen = new Map(useDrawnLayout().atoms.map((x) => [x.id, { x: x.x, y: x.y }]));
      return null;
    }
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    await act(async () => {
      await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      root.render(
        <EditorProvider tabId="t" document={doc}>
          <DrawnLayoutProvider>
            <Probe />
          </DrawnLayoutProvider>
        </EditorProvider>,
      );
    });
    mounted.push(() => act(async () => void root.unmount()));
    await act(async () => {
      st().beginBondDrag(id, { x: 0.5 * L, y: 0 });
      st().setMoveDragPreview(0.3, 0.7);
    });
    expect(st().moveDrag.atomId).toBe(first);
    expect(seen.get(first)).toEqual({ x: 0.3, y: 0.7 });
    const shift = { x: 0.3 - was.get(first)!.x, y: 0.7 - was.get(first)!.y };
    expect(seen.get(other)!.x).toBeCloseTo(was.get(other)!.x + shift.x, 9);
    expect(seen.get(other)!.y).toBeCloseTo(was.get(other)!.y + shift.y, 9);
    expect(seen.get(c)).toEqual(was.get(c));
    // (nothing moved in the drawing itself)
    for (const x of st().model.atoms) expect({ x: x.x, y: x.y }).toEqual(was.get(x.id));
  });
});

describe("a ring's bond dragged straight out of its ring", () => {
  /** The ring's top bond, across - nothing else on its two atoms, the ring below it - and a pull up seven tenths of a bond length on the page, and a hair across. */
  const pull = (w: Awaited<ReturnType<typeof page>>) => ({ id: w.bondOf(w.ring[1], w.ring[2]), dx: 3, dy: -Math.round(0.7 * L * ZOOM) });

  it("put one bond length out, the bond as it was - one undo step", async () => {
    const w = await page();
    const { id, dx, dy } = pull(w);
    const before = w.st().model;
    const depth = w.doc.history().undoDepth;
    await w.press(id);
    await w.move(MOV_PX + 1, 0);
    await w.move(dx, dy);
    await w.release(id, dx, dy);
    movedBy(before, w.st().model, id, { x: 0, y: L });
    expect(w.doc.history().undoDepth).toBe(depth + 1);
    w.doc.undo();
    expect(places(w.st().model)).toEqual(places(before));
  });

  it("held still a while: freed by the same pause as any bond, to where the pointer is", async () => {
    const w = await page();
    const { id, dx, dy } = pull(w);
    const before = w.st().model;
    await w.press(id);
    await w.move(dx, dy);
    await w.wait(FREE_MS + 10);
    expect(w.st().moveDrag.mode).toBe("free");
    await w.move(dx + 1, dy - 2);
    await w.release(id, dx + 1, dy - 2);
    movedBy(before, w.st().model, id, pageWay(dx + 1, dy - 2));
  });
});
