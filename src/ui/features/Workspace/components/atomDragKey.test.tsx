import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { FREE_BLEND_S } from "../utils/angleSpring";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";
import MovePreview2D from "./MovePreview2D";

// The key that holds the guides off - Cmd on a Mac, Alt elsewhere - during the drag of an atom, and of a bond, by itself (docs/EDITOR-2D.md,
// *Guides*): held, it goes where the pointer is; let go, it is back at its snap, from the moment the key is pressed or let go, the pointer
// moving or not. Through the real layers, pressed by hand and drawn by frames run by hand.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

// (the system the press is on, whatever system the tests run on)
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
type Pt = { x: number; y: number };
type Handlers = { onPointerDown?: (e: unknown) => void; onPointerUp?: (e: unknown) => void };
const gone: (() => Promise<void>)[] = [];
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(async () => {
  for (const unmount of gone.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  platform.mac = true;
});

const L = NOMINAL_BOND_LENGTH;
const ZOOM = 40;
const NO_KEYS = { altKey: false, shiftKey: false, metaKey: false, ctrlKey: false };
/** The key that holds the guides off, on the system the press is on. */
const theKey = () => (platform.mac ? { ...NO_KEYS, metaKey: true } : { ...NO_KEYS, altKey: true });

/** A page with a - b - c: b one bond length to the right of a, c from b at 60 degrees up; the atoms' and the bonds' layers. */
async function page() {
  const listeners = new Map<string, Set<Listener>>();
  vi.stubGlobal("window", {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => undefined,
    devicePixelRatio: 1,
  });
  const fire = (type: string, e: object) => [...(listeners.get(type) ?? [])].forEach((f) => f(e));
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(L, 0, "C");
  const c = st().addAtom(1.5 * L, (Math.sqrt(3) / 2) * L, "C");
  st().addBond(a, b, 1);
  st().addBond(b, c, 1);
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
            <group name="atom">
              <Atoms2D />
            </group>
            <group name="bond">
              <BondsPick2D />
            </group>
            <MovePreview2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  three.camera.zoom = ZOOM;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  const onScreen = (p: Pt) => ({ clientX: 400 + p.x * ZOOM, clientY: 300 - p.y * ZOOM });
  const event = (p: Pt, buttons: number, keys: object) => ({ ...onScreen(p), button: 0, buttons, pointerId: 1, ...NO_KEYS, preventDefault: () => undefined, stopPropagation: () => undefined, ...keys });
  let layer: Handlers = {};
  let at: Pt = { x: 0, y: 0 };
  let clock = performance.now();
  return {
    doc, st, a, b, c,
    /** A press at `p` on the first atom, or the first bond. */
    press: async (on: "atom" | "bond", p: Pt, keys: object = {}) => {
      three.scene.getObjectByName(on)!.traverse((x) => {
        const h = (x as unknown as { __r3f?: { handlers?: Handlers } }).__r3f?.handlers;
        if (!layer.onPointerDown && h?.onPointerDown && (x as THREE.InstancedMesh).isInstancedMesh) layer = h;
      });
      at = p;
      await act(async () => layer.onPointerDown!({ instanceId: 0, point: p, pointerId: 1, stopPropagation: () => undefined, nativeEvent: event(p, 1, keys) }));
    },
    /** The pointer to `p`, in two steps. */
    move: async (p: Pt, keys: object = {}) => {
      for (const q of [{ x: (at.x + p.x) / 2, y: (at.y + p.y) / 2 }, p]) await act(async () => fire("pointermove", event(q, 1, keys)));
      at = p;
    },
    key: async (type: "keydown" | "keyup", keys: object) => act(async () => fire(type, { type, key: platform.mac ? "Meta" : "Alt", preventDefault: () => undefined, stopPropagation: () => undefined, ...NO_KEYS, ...keys })),
    letGo: async (keys: object = {}) => {
      await act(async () => fire("pointerup", event(at, 0, keys)));
      await act(async () => void vi.advanceTimersByTime(600));
    },
    /** Frames for `ms`, one every 10 ms: where the drag shows its atom at each. */
    frames: async (ms: number) => {
      const seen: Pt[] = [];
      for (let t = 0; t < ms; t += 10) {
        vi.advanceTimersByTime(10);
        clock += 10;
        await act(async () => void three.advance(clock / 1000));
        seen.push({ ...st().moveDrag.preview! });
      }
      return seen;
    },
    where: (id: number) => {
      const x = st().model.atoms.find((n) => n.id === id)!;
      return { x: x.x, y: x.y };
    },
  };
}

const near = (p: Pt, q: Pt, by = 1e-6) => expect(Math.hypot(p.x - q.x, p.y - q.y), `${JSON.stringify(p)} at ${JSON.stringify(q)}`).toBeLessThan(by);
const last = (seen: Pt[]) => seen[seen.length - 1];
const apart = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);

describe.each([["on a Mac", true], ["on Windows", false]] as const)("the key that holds the guides off, %s", (_, mac) => {
  // (the atom a taken to the left of b, 20 degrees above level and 1.4 bond lengths off: free, there; snapped, on the drawing's 30-degree
  //  steps one bond length from b - of 150 and 180 degrees, 160 is nearer 150)
  const deg = (d: number, r: number): Pt => ({ x: L + r * Math.cos((d * Math.PI) / 180), y: r * Math.sin((d * Math.PI) / 180) });
  const FREE = deg(160, 1.4 * L);
  const SNAPPED = deg(150, L);
  beforeEach(() => void (platform.mac = mac));

  it("an atom dragged with no key held goes to its snap: one bond length off, on the drawing's steps", async () => {
    const p = await page();
    await p.press("atom", { x: 0, y: 0 });
    await p.move(FREE);
    await p.letGo();
    near(p.where(p.a), SNAPPED);
  });

  it("held as it is let go, the atom is put where the pointer is, one step, and all else is where it was", async () => {
    const p = await page();
    const depth = p.doc.history().undoDepth;
    await p.press("atom", { x: 0, y: 0 });
    await p.move(FREE, theKey());
    expect(p.st().moveDrag).toMatchObject({ active: true, atomId: p.a, keyFree: true });
    await p.letGo(theKey());
    near(p.where(p.a), FREE);
    near(p.where(p.b), { x: L, y: 0 });
    expect(p.doc.history().undoDepth).toBe(depth + 1);
    await act(async () => void p.doc.undo());
    near(p.where(p.a), { x: 0, y: 0 });
  });

  it("pressed and let go with the pointer still, the atom goes over to the pointer and back to its snap, in no jump", async () => {
    const p = await page();
    await p.press("atom", { x: 0, y: 0 });
    await p.move(FREE);
    // (all of it short of the pause that frees an atom for good)
    near(last(await p.frames(260)), SNAPPED, 1e-2);
    await p.key("keydown", theKey());
    const over = await p.frames(FREE_BLEND_S * 1000 + 40);
    near(last(over), FREE, 1e-3);
    await p.key("keyup", {});
    const back = await p.frames(FREE_BLEND_S * 1000 + 20);
    near(last(back), SNAPPED, 1e-2);
    // (each way it is 0.52 bond lengths: a frame of 10 ms goes a part of it, never the whole)
    const way = apart(FREE, SNAPPED);
    for (const seen of [[SNAPPED, ...over], [FREE, ...back]]) for (let i = 1; i < seen.length; i++) expect(apart(seen[i], seen[i - 1])).toBeLessThan(0.6 * way);
    await p.letGo();
    near(p.where(p.a), SNAPPED);
  });

  it("a bond by itself does the same: held, both its atoms go as far as the pointer went", async () => {
    const p = await page();
    const by = { x: -0.37 * L, y: 0.21 * L };
    const from = { x: L / 2, y: 0 };
    await p.press("bond", from);
    await p.move({ x: from.x + by.x, y: from.y + by.y }, theKey());
    await p.letGo(theKey());
    near(p.where(p.a), by);
    near(p.where(p.b), { x: L + by.x, y: by.y });
  });
});
