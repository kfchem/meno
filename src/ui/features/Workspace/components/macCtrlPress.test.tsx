import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactElement } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { DOUBLE_CLICK_MS } from "../constants";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";
import { MarkHold } from "./MarkHold2D";

// On a Mac a Ctrl-press is the system's right-click (lib/doc/shortcuts `asksForMenu`): on an atom or a bond it is the right press's -
// its menu, or dragged an electron-pushing arrow from it (utils/rightDrag) - and so it presses, selects and drags nothing of the atom's
// or the bond's own, through the real Atoms2D and BondsPick2D; off a Mac, Ctrl and a press is the main press it always was.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

// (the system the press is on, whatever system the tests run on: every reading of it that a press goes through)
const platform = vi.hoisted(() => ({ mac: true }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  return {
    ...real,
    get IS_MAC() {
      return platform.mac;
    },
    asksForMenu: (e: Parameters<typeof real.asksForMenu>[0], mac = platform.mac) => real.asksForMenu(e, mac),
    addsToSelection: (e: Parameters<typeof real.addsToSelection>[0], mac = platform.mac) => real.addsToSelection(e, mac),
    copiesOnDrag: (e: Parameters<typeof real.copiesOnDrag>[0], mac = platform.mac) => real.copiesOnDrag(e, mac),
  };
});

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

type Listener = (e: object) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, e: object) => {
  for (const f of [...(listeners.get(type) ?? [])]) f(e);
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
  vi.useRealTimers();
  platform.mac = true;
});

type Handlers = { onPointerDown?: (e: unknown) => void; onPointerUp?: (e: unknown) => void };

/** A page with C-C-O; one of the page's layers on it (made knowing the atoms), and a Ctrl-press and drag on its atom, bond or mark. */
async function page(layerOf: ReactElement | ((ids: { a: number; b: number; o: number }) => ReactElement)) {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: () => undefined,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(1.5, 0, "C");
  const o = st().addAtom(2.25, 1.3, "O");
  st().addBond(a, b, 1);
  st().addBond(b, o, 1);
  const layer = typeof layerOf === "function" ? layerOf({ a, b, o }) : layerOf;
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>{layer}</DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const mark = typeof layerOf === "function";
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; camera: THREE.OrthographicCamera } } }>).get(canvas)!.store.getState();
  three.camera.zoom = 40;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  let handlers: Handlers | null = null;
  three.scene.traverse((x) => {
    const h = (x as unknown as { __r3f?: { handlers?: Handlers } }).__r3f?.handlers;
    if (!handlers && h?.onPointerDown && ((x as THREE.InstancedMesh).isInstancedMesh || mark)) handlers = h;
  });
  const at = { x: 400, y: 300 };
  const pointer = (x: number, buttons: number) => ({ clientX: x, clientY: at.y, button: 0, buttons, pointerId: 1, altKey: false, shiftKey: false, metaKey: false, ctrlKey: true });
  /** A Ctrl-press on the thing of index `index` in its layer, at `point` on the page, dragged 60 px across and let go. */
  let stopped = false;
  const ctrlDrag = async (index: number, point: { x: number; y: number }) => {
    await act(async () => fire("pointerdown", pointer(at.x, 1)));
    await act(async () => handlers!.onPointerDown!({ instanceId: index, point, pointerId: 1, stopPropagation: () => void (stopped = true), nativeEvent: pointer(at.x, 1) }));
    for (let i = 1; i <= 6; i++) await act(async () => fire("pointermove", pointer(at.x + 10 * i, 1)));
    await act(async () => fire("pointerup", pointer(at.x + 60, 0)));
    await act(async () => handlers!.onPointerUp?.({ instanceId: index, pointerId: 1, stopPropagation: () => undefined, nativeEvent: pointer(at.x + 60, 0) }));
    await act(async () => void vi.advanceTimersByTime(DOUBLE_CLICK_MS + 400));
  };
  /** A Ctrl-click, no move, on the thing of index `index` in its layer, at `point` on the page. */
  const ctrlClick = async (index: number, point: { x: number; y: number }) => {
    await act(async () => fire("pointerdown", pointer(at.x, 1)));
    await act(async () => handlers!.onPointerDown!({ instanceId: index, point, pointerId: 1, stopPropagation: () => undefined, nativeEvent: pointer(at.x, 1) }));
    await act(async () => fire("pointerup", pointer(at.x, 0)));
    await act(async () => handlers!.onPointerUp?.({ instanceId: index, pointerId: 1, stopPropagation: () => undefined, nativeEvent: pointer(at.x, 0) }));
    await act(async () => void vi.advanceTimersByTime(DOUBLE_CLICK_MS + 400));
  };
  const placed = () => st().model.atoms.map((x) => [x.x, x.y]);
  return { doc, st, a, b, o, ctrlDrag, ctrlClick, placed, found: handlers != null, stopped: () => stopped };
}

describe("a Ctrl-press on a Mac, on an atom or a bond: the right press's, nothing of the atom's or the bond's own", () => {
  for (const on of ["atom", "bond"] as const) {
    it(`on a Mac, on ${on === "atom" ? "an atom" : "a bond"}: pressed, dragged and let go - nothing selected, nothing moved, no step`, async () => {
      const w = await page(on === "atom" ? <Atoms2D /> : <BondsPick2D />);
      expect(w.found).toBe(true);
      const before = w.placed();
      const depth = w.doc.history().undoDepth;
      await w.ctrlDrag(0, on === "atom" ? { x: 0, y: 0 } : { x: 0.75, y: 0 });
      expect(w.st().moveDrag.active).toBe(false);
      expect(w.st().sel.atoms.size + w.st().sel.bonds.size).toBe(0);
      expect(w.placed()).toEqual(before);
      expect(w.doc.history().undoDepth).toBe(depth);
    });

    it(`on a Mac, on ${on === "atom" ? "an atom" : "a bond"}: a Ctrl-click selects nothing of its own - its menu does that`, async () => {
      const w = await page(on === "atom" ? <Atoms2D /> : <BondsPick2D />);
      await w.ctrlClick(0, on === "atom" ? { x: 0, y: 0 } : { x: 0.75, y: 0 });
      expect(w.st().sel.atoms.size + w.st().sel.bonds.size).toBe(0);
    });

    it(`off a Mac, on ${on === "atom" ? "an atom" : "a bond"}: Ctrl and a click, the main press it was - it is added to the selection`, async () => {
      platform.mac = false;
      const w = await page(on === "atom" ? <Atoms2D /> : <BondsPick2D />);
      await w.ctrlClick(0, on === "atom" ? { x: 0, y: 0 } : { x: 0.75, y: 0 });
      if (on === "atom") expect([...w.st().sel.atoms]).toEqual([w.a]);
      else expect(w.st().sel.bonds.size).toBe(1);
    });
  }
});

describe("a Ctrl-press on a Mac, on an atom's charge: the right press's - it draws from the atom - and the charge stays where it is", () => {
  const charged = (mac: boolean) =>
    page(({ o }) => <MarkHold of={{ atom: o, kind: "charge" }} at={{ x: 2.6, y: 1.6 }} halfW={0.2} halfH={0.2} from={{ x: 2.25, y: 1.3 }} em={0.4} own={() => null} />).then((w) => {
      platform.mac = mac;
      w.st().stepCharge(w.o, -1);
      // (the pointer on it, as its own pointer-over says)
      w.st().setHoveredMark({ atom: w.o, kind: "charge" });
      return w;
    });

  it("on a Mac: pressed, dragged and let go - the charge not moved, the press left to the page's right press", async () => {
    const w = await charged(true);
    expect(w.found).toBe(true);
    await w.ctrlDrag(0, { x: 2.6, y: 1.6 });
    expect(w.st().model.atoms.find((x) => x.id === w.o)?.chargeAt).toBeUndefined();
    expect(w.stopped()).toBe(false);
  });

  it("off a Mac: Ctrl and a drag, the main press it was - the charge goes where it is dragged", async () => {
    const w = await charged(false);
    await w.ctrlDrag(0, { x: 2.6, y: 1.6 });
    expect(w.st().model.atoms.find((x) => x.id === w.o)?.chargeAt).toBeDefined();
    expect(w.stopped()).toBe(true);
  });
});
