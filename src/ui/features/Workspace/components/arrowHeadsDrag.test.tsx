import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { arrowLines } from "../../../../lib/chem/arrowBranches";
import { samePage } from "../utils/samePage";
import Arrows2D from "./Arrows2D";

// An arrow with two heads through the real component (Arrows2D's handles, the pointer's moves on the window): each of its handles
// pressed and dragged, what it is of goes and all else of the arrow stays; one undo step each. (docs/EDITOR-2D.md, *Several heads*)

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

type Listener = (e: { clientX: number; clientY: number; pointerId: number; button: number }) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, x: number, y: number) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ clientX: x, clientY: y, pointerId: 1, button: 0 });
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
});

async function page(heads = 2) {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: () => undefined,
    setTimeout: () => 0,
    clearTimeout: () => undefined,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const id = st().addArrowBetween({ x: -6, y: 3 }, { x: 6, y: 3 });
  const word = st().addCaption("NaBH4", 2, 4, id);
  if (heads > 1) st().addArrowHead(id);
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
            <Arrows2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  type Three = { scene: THREE.Scene; camera: THREE.OrthographicCamera; advance: (t: number) => void };
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): Three } }>).get(canvas)!.store.getState();
  // (1 unit is 40 px on the screen)
  three.camera.zoom = 40;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  let clock = 0;
  /** Drawn on until nothing moves any more. */
  const settle = async () => {
    for (let i = 0; i < 120; i++) await act(async () => three.advance((clock += 1 / 60)));
  };
  // (its handles there, as with the pointer over it)
  await act(async () => st().setHoveredArrow(id));
  await settle();
  const screen = (p: { x: number; y: number }) => ({ x: 400 + p.x * 40, y: 300 - p.y * 40 });
  type Pressed = (e: unknown) => void;
  const handles = () => {
    const out: { x: number; y: number; press: Pressed }[] = [];
    three.scene.traverse((o) => {
      const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: Pressed } } }).__r3f?.handlers?.onPointerDown;
      if (h && o.userData.level != null) out.push({ x: o.position.x, y: o.position.y, press: h });
    });
    return out;
  };
  /** The handle at `p` dragged to `to`, in two moves; `frames` drawn after it, or all until nothing moves. */
  const drag = async (p: { x: number; y: number }, to: { x: number; y: number }, frames?: number) => {
    const handle = handles().find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 1e-3);
    if (!handle) throw new Error(`no handle at ${p.x}, ${p.y}: ${handles().map((h) => `${h.x.toFixed(2)}, ${h.y.toFixed(2)}`).join("; ")}`);
    const [a, b] = [screen(p), screen(to)];
    await act(async () => handle.press({ stopPropagation: () => undefined, nativeEvent: { clientX: a.x, clientY: a.y, button: 0, pointerId: 1 } }));
    await act(async () => fire("pointermove", (a.x + b.x) / 2, (a.y + b.y) / 2));
    await act(async () => fire("pointermove", b.x, b.y));
    await act(async () => fire("pointerup", b.x, b.y));
    if (frames == null) await settle();
    else for (let i = 0; i < frames; i++) await act(async () => three.advance((clock += 1 / 60)));
  };
  /** The handle at `p` pressed `beside` its point, in pixels, dragged out by 50 px and brought back to where it was pressed. */
  const outAndBack = async (p: { x: number; y: number }, beside: { x: number; y: number }) => {
    const handle = handles().find((h) => Math.hypot(h.x - p.x, h.y - p.y) < 1e-3)!;
    const [x, y] = [screen(p).x + beside.x, screen(p).y + beside.y];
    await act(async () => handle.press({ stopPropagation: () => undefined, nativeEvent: { clientX: x, clientY: y, button: 0, pointerId: 1 } }));
    for (const by of [25, 50, 25, 0]) await act(async () => fire("pointermove", x + by, y));
    await act(async () => fire("pointerup", x, y));
    await settle();
  };
  const lines = () => arrowLines(st().arrows[0]);
  return { doc, st, id, word, handles, drag, outAndBack, lines, settle };
}

const near = (points: readonly { x: number; y: number }[], to: [number, number][]) => {
  expect(points.map((p) => [Math.round(p.x * 1e3) / 1e3 + 0, Math.round(p.y * 1e3) / 1e3 + 0])).toEqual(to);
};

describe("an arrow with two heads, dragged by its handles", () => {
  it("shows a handle at its tail, at each head, at the branch's corner and at where the branch leaves", async () => {
    const { handles, lines } = await page();
    near(lines().line, [[-6, 3], [6, 3]]);
    near(lines().branches[0], [[-2, 3], [-2, -4.2], [6, -4.2]]);
    const at = handles().map((h) => [Math.round(h.x * 1e3) / 1e3, Math.round(h.y * 1e3) / 1e3]);
    for (const p of [[-6, 3], [6, 3], [6, -4.2], [-2, -4.2], [-2, 3]]) expect(at).toContainEqual(p);
  });

  it("each head goes alone, its line with it, the words by the other head's line staying; the arrow's own along its line, as an arrow's end does", async () => {
    const { doc, st, drag, lines } = await page();
    const word = { ...st().captions[0] };
    const depth = doc.history().undoDepth;
    await drag({ x: 6, y: -4.2 }, { x: 8, y: -5 });
    near(lines().line, [[-6, 3], [6, 3]]);
    near(lines().branches[0], [[-2, 3], [-2, -5], [8, -5]]);
    expect(st().captions[0]).toEqual(word);
    expect(doc.history().undoDepth).toBe(depth + 1);
    await drag({ x: 6, y: 3 }, { x: 8.2, y: 3.1 });
    // (as far on as the other head, and level, both near: those)
    near(lines().line, [[-6, 3], [8, 3]]);
    near(lines().branches[0], [[-2, 3], [-2, -5], [8, -5]]);
    expect(doc.history().undoDepth).toBe(depth + 2);
    await act(async () => void doc.undo());
    await act(async () => void doc.undo());
    near(lines().branches[0], [[-2, 3], [-2, -4.2], [6, -4.2]]);
  });

  it("the tail, where a branch leaves, and its corner: each goes, every head staying", async () => {
    const { drag, lines } = await page();
    await drag({ x: -6, y: 3 }, { x: -8, y: 3 });
    near(lines().line, [[-8, 3], [6, 3]]);
    near(lines().branches[0], [[-2, 3], [-2, -4.2], [6, -4.2]]);
    await drag({ x: -2, y: 3 }, { x: 0, y: 3.4 });
    near(lines().branches[0], [[0, 3], [0, -4.2], [6, -4.2]]);
    await drag({ x: 0, y: -4.2 }, { x: 1.5, y: -3 });
    near(lines().line, [[-8, 3], [6, 3]]);
    expect(lines().branches[0][0]).toMatchObject({ x: expect.closeTo(0, 3), y: expect.closeTo(3, 3) });
    expect(lines().branches[0][2]).toMatchObject({ x: expect.closeTo(6, 3), y: expect.closeTo(-4.2, 3) });
  });

  it("a head taken away is drawn back, and the arrow is then one with one head, its handles as they were", async () => {
    const { st, id, handles, settle } = await page();
    await act(async () => st().removeArrowHead(id, 1));
    await settle();
    expect(st().arrows[0].branches).toBeUndefined();
    const at = handles().map((h) => [Math.round(h.x * 1e3) / 1e3, Math.round(h.y * 1e3) / 1e3]).sort((p, q) => p[0] - q[0]);
    expect(at).toEqual([[-6, 3], [0, 3], [6, 3]]);
  });
});

describe("a handle dragged out and brought back to where it was pressed", () => {
  for (const heads of [1, 2])
    for (const beside of [{ x: 0, y: 0 }, { x: 0.02, y: 0 }, { x: 3, y: -2 }])
      it(`leaves the page as it was, so no step: ${heads === 1 ? "one head" : "two heads"}, pressed ${beside.x}, ${beside.y} px beside its point`, async () => {
        const { doc, st, outAndBack } = await page(heads);
        const was = doc.getState();
        await outAndBack({ x: 6, y: 3 }, beside);
        const [a, b] = [was.arrows[0], st().arrows[0]];
        expect([b.x, b.y, b.angle, b.length].map((v) => v.toFixed(6))).toEqual([a.x, a.y, a.angle, a.length].map((v) => v.toFixed(6)));
        // (what the press's step is dropped by: store/pressStep)
        expect(samePage(was, doc.getState())).toBe(true);
      });

  it("so too where it is taken hold of while the arrow is still drawn going over to where it was put", async () => {
    const { doc, st, drag, outAndBack, handles } = await page(1);
    await drag({ x: 6, y: 3 }, { x: 8, y: 5 }, 2);
    const was = doc.getState();
    const { angle, length, x, y } = st().arrows[0];
    const put = { x: x + (Math.cos(angle) * length) / 2, y: y + (Math.sin(angle) * length) / 2 };
    // (the head's handle, as it is drawn: some way off yet)
    const head = handles().reduce((a, b) => (b.x > a.x ? b : a));
    expect(Math.hypot(head.x - put.x, head.y - put.y)).toBeGreaterThan(0.02);
    await outAndBack(head, { x: 0, y: 0 });
    expect(st().arrows[0].length).toBeCloseTo(length, 6);
    expect(samePage(was, doc.getState())).toBe(true);
  });
});
