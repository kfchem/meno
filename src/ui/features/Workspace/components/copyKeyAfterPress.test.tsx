import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactElement } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf, type EditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { longPressMs } from "../longPress";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";
import Captions2D from "./Captions2D";
import Pluses2D from "./Pluses2D";

// The copy key pressed once the button is down and before the pointer has moved (docs/EDITOR-2D.md, *Selecting*): the drag is a copy's,
// as from a press with the key - for a "+", words, an atom and a bond, dragged at once or held still first. Through each one's own
// press, the pointer's moves on the window.

// (the letters as they are drawn: not what is tried)
vi.mock("./Labels2D", () => ({ WholeTexts2D: () => null }));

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

type Listener = (e: unknown) => void;
const listeners = new Map<string, Set<Listener>>();
const COPY = IS_MAC ? { altKey: true } : { ctrlKey: true };
const NO_KEYS = { altKey: false, ctrlKey: false, shiftKey: false, metaKey: false };
const fire = (type: string, fields: object) => {
  const e = { ...NO_KEYS, pointerId: 1, button: 0, buttons: 1, preventDefault: () => undefined, stopPropagation: () => undefined, ...fields };
  for (const f of [...(listeners.get(type) ?? [])]) f(e);
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
  vi.useRealTimers();
});

type Kind = { layer: ReactElement; add: (st: ReturnType<EditorStore["getState"]>) => void; instance?: number; all: (st: ReturnType<EditorStore["getState"]>) => number[] };
/** Each kind: its layer, the one thing put in the middle of the page, and where all of its kind lie across. */
const kinds: Record<string, Kind> = {
  'a "+"': { layer: <Pluses2D />, add: (s) => void s.addPlus(0, 0), all: (s) => s.pluses.map((p) => p.x) },
  words: { layer: <Captions2D />, add: (s) => void s.addCaption("words", 0, 0), all: (s) => s.captions.map((c) => c.x) },
  "an atom": { layer: <Atoms2D />, add: (s) => void s.addAtom(0, 0, "N"), instance: 0, all: (s) => s.model.atoms.map((a) => a.x) },
  "a bond": {
    layer: <BondsPick2D />,
    add: (s) => {
      const a = s.addAtom(-0.75, 0, "C");
      s.addBond(a, s.addAtom(0.75, 0, "C"), 1);
    },
    instance: 0,
    all: (s) => s.model.atoms.map((a) => a.x),
  },
};

async function page(kind: Kind) {
  vi.useFakeTimers();
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16),
    cancelAnimationFrame: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const layout = { atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>{kind.layer}</DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  await act(async () => {
    kind.add(st());
    st().clearSel();
  });
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; camera: THREE.OrthographicCamera } } }>).get(canvas)!.store.getState();
  // (1 unit is 40 px on the screen)
  three.camera.zoom = 40;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  let down: ((e: unknown) => void) | null = null;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
    if (h && !down && (kind.instance == null || (o as THREE.InstancedMesh).isInstancedMesh)) down = h;
  });
  /** The button pressed on it with no key held, in the canvas's middle. */
  const press = () =>
    act(async () =>
      down!({ instanceId: kind.instance, point: { x: 0, y: 0 }, pointerId: 1, stopPropagation: () => undefined, nativeEvent: { ...NO_KEYS, clientX: 400, clientY: 300, button: 0, buttons: 1, pointerId: 1, preventDefault: () => undefined, stopPropagation: () => undefined } }),
    );
  const all = () => kind.all(st()).map((x) => +x.toFixed(3));
  return { doc, st, press, all };
}

const drag = async (keys: object) => {
  for (const dx of [20, 60, 80]) await act(async () => fire("pointermove", { clientX: 400 + dx, clientY: 300, ...keys }));
  await act(async () => void vi.advanceTimersByTime(1000));
};
const release = (keys: object) => act(async () => fire("pointerup", { clientX: 480, clientY: 300, buttons: 0, ...keys }));

describe.each(Object.keys(kinds))("the copy key pressed after the button on %s, before the pointer has moved", (name) => {
  for (const [how, held] of [["dragged at once", 0], ["held still first", longPressMs() + 50]] as const) {
    it(`drags a copy, what was pressed left where it was - ${how} - in one undo step`, async () => {
      const p = await page(kinds[name]);
      const before = p.all();
      const depth = p.doc.history().undoDepth;
      await p.press();
      await act(async () => void vi.advanceTimersByTime(held));
      await act(async () => fire("keydown", { key: IS_MAC ? "Alt" : "Control", ...COPY }));
      await drag(COPY);
      await release(COPY);
      await act(async () => void vi.advanceTimersByTime(1000));
      const after = p.all();
      expect(after.slice(0, before.length)).toEqual(before);
      expect(after.slice(before.length)).toEqual(before.map((x) => +(x + 2).toFixed(3)));
      expect(p.doc.history().undoDepth).toBe(depth + 1);
      expect(p.st().panHold.active).toBe(false);
      await act(async () => void p.doc.undo());
      expect(p.all()).toEqual(before);
    });
  }

  it("copies nothing, the key let go again before the pointer moves", async () => {
    const p = await page(kinds[name]);
    const before = p.all();
    await p.press();
    await act(async () => fire("keydown", { key: IS_MAC ? "Alt" : "Control", ...COPY }));
    await act(async () => fire("keyup", { key: IS_MAC ? "Alt" : "Control" }));
    await drag({});
    await release({});
    expect(p.all()).toHaveLength(before.length);
    expect(p.all()).not.toEqual(before);
  });
});
