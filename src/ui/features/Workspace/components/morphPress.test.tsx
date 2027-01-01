import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, events, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { ATOM_HOVER_RING_RADIUS_RATIO } from "../constants";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { boxOfThing } from "../presenting/stepThings";
import type { Thing } from "../store/types";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";
import StepPairs2D from "./StepPairs2D";
import "../../../../testing/slidesThere";

// A structure waits for the one it becomes (docs/PRESENTING.md, *One thing becoming another*): what is lit under the pointer is what a
// click takes, through the real Atoms2D and BondsPick2D, their hit areas met by the renderer's own picking and events.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

// (the line from the one that waits: where it ends, as it is last drawn)
const line = vi.hoisted(() => ({ to: null as { x: number; y: number } | null }));
vi.mock("./joinLine", () => ({ JOIN: 0.5, Join: ({ to }: { to: { x: number; y: number } }) => ((line.to = to), null) }));

const none = () => undefined;
type Listener = (e: object) => void;
const listeners = new Map<string, Set<Listener>>();
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  line.to = null;
  (globalThis as { window?: unknown }).window = was;
});

const ZOOM = 60;
type Pt = { x: number; y: number };
const the = (structure: number): Thing => ({ structure });

/** A slide with a chain of three carbons at its left, another at its right and a "+" between them; the left one waits for what it becomes. */
async function waiting() {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: () => 0,
    clearTimeout: none,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: none,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const canvas = { style: {}, dataset: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) } as unknown as HTMLCanvasElement;
  const drawsNothing: ProxyHandler<object> = {
    get: (own, key) => (key === "then" || typeof key === "symbol" ? undefined : key in own ? (own as Record<string, unknown>)[key] : new Proxy(none, drawsNothing)),
    apply: none,
  };
  const xr = { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none };
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: canvas, xr }, drawsNothing);
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, events });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <Atoms2D />
            <BondsPick2D />
            <StepPairs2D page={[]} opacity={() => 1} />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  type Three = { scene: THREE.Scene; camera: THREE.OrthographicCamera; events: { handlers: Record<"onPointerMove" | "onPointerDown", (e: object) => void> } };
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): Three } }>).get(canvas)!.store;
  const camera = three.getState().camera;
  camera.zoom = ZOOM;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const chain = (x: number) => {
    const a = [-1, 0, 1].map((i) => st().addAtom(x + i * L, 0, "C"));
    st().addBond(a[0], a[1], 1);
    st().addBond(a[1], a[2], 1);
    return a;
  };
  const [left, right] = await act(async () => {
    const two = [chain(-3 * L), chain(3 * L)];
    doc.edit("slide", (d) => ({ ...d, slides: [{ id: 1, x: 0, y: 0, w: 12, h: 8 }], nextSlideId: 2 }));
    st().showStepList(true);
    st().setSel({ atoms: new Set(two[0]), bonds: new Set() });
    st().morphSelected(null);
    return two;
  });
  /** One pointer event at `p`: the window's own listeners first, as they capture it, then the canvas's, unless it was kept from it. */
  const event = (type: "Move" | "Down", p: Pt) =>
    act(async () => {
      const x = 400 + p.x * ZOOM;
      const y = 300 - p.y * ZOOM;
      let kept = false;
      const e = { type: `pointer${type.toLowerCase()}`, offsetX: x, offsetY: y, clientX: x, clientY: y, button: 0, buttons: type === "Down" ? 1 : 0, pointerId: 1, pointerType: "mouse", altKey: false, shiftKey: false, metaKey: false, ctrlKey: false, target: canvas, stopPropagation: () => (kept = true), preventDefault: none };
      three.getState().scene.updateMatrixWorld(true);
      for (const f of [...(listeners.get(e.type) ?? [])]) f(e);
      if (!kept) three.getState().events.handlers[`onPointer${type}`](e);
    });
  return { st, left, right, event, steps: () => st().slides[0].steps ?? [] };
}

const RING = ATOM_HOVER_RING_RADIUS_RATIO * L;

describe("a structure waiting for the one it becomes", () => {
  // (each outside the box of the structure's atoms and labels, and lit)
  for (const [on, at] of [
    ["an outermost atom, beyond it", { x: 4 * L + 0.8 * RING, y: 0 }],
    ["an outermost atom, above it", { x: 4 * L, y: 0.8 * RING }],
    ["a bond along the edge, beside its line", { x: 3.5 * L, y: -0.1 * L }],
  ] as const) {
    it(`takes the other by a click on ${on}, where it is lit, the line on the other's edge`, async () => {
      const w = await waiting();
      expect(w.st().morphFrom).toEqual(the(w.left[0]));
      const box = boxOfThing(w.st(), the(w.right[0]))!;
      expect(at.x > box.x1 || at.y > box.y1 || at.y < box.y0).toBe(true);
      await w.event("Move", at);
      const lit = w.st().hovered;
      expect(lit.atomId ?? lit.bondId).not.toBeNull();
      expect(line.to!.x).toBeCloseTo(box.x0, 6);
      await w.event("Down", at);
      expect(w.steps().map((s) => [s.motion, s.things, s.into])).toEqual([["morph", [the(w.left[0])], the(w.right[0])]]);
      expect(w.st().morphFrom).toBeNull();
    });
  }

  it("is let go by a click on empty page, though an atom was lit just before", async () => {
    const w = await waiting();
    await w.event("Move", { x: 4 * L, y: 0 });
    const away = { x: 4 * L + 1.5 * RING, y: 0 };
    await w.event("Move", away);
    expect(line.to!.x).toBeCloseTo(away.x, 6);
    await w.event("Down", away);
    expect([w.st().morphFrom, w.steps()]).toEqual([null, []]);
  });
});
