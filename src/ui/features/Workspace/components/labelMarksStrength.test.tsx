import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { DrawnLayoutContext, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { Bonds2D } from "./Bonds2D";
import JoinCaps2D from "./JoinCaps2D";
import Wedges2D from "./Wedges2D";

// A label's marks - a charge's sign (a line) and circle (shapes), a radical's dot (a filled circle) - through the real Bonds2D,
// Wedges2D and JoinCaps2D, as a structure comes into view and leaves: each as strong as its atom's letters (utils/appear
// `lettersOf`) - none under half the size on the way in, gone by three quarters on the way out - and the bond's line, the wedge
// and the cap beside them whole all the while.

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

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
});

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** A bond's line and a charge's sign of the second atom (id 11); a wedge and a piece of its circle; a cap and a radical's dot. */
const drawnAt = (growing?: Map<number, number>, leaving?: Set<number>): DrawnLayout =>
  ({
    atoms: [
      { id: 10, x: 0, y: 0, el: "C" },
      { id: 11, x: 1, y: 0, el: "N" },
    ],
    bonds: [],
    opts,
    laidAt: 1,
    layout: {
      zoom: 1,
      texts: [],
      lines: [
        { x1: 0, y1: 0, x2: 1, y2: 0, widthPx: 2 },
        { x1: 1.2, y1: 0.3, x2: 1.4, y2: 0.3, widthPx: 1, label: 1 },
      ],
      polys: [
        { points: [{ x: 0, y: 0 }, { x: 1, y: 0.1 }, { x: 1, y: -0.1 }] },
        { points: [{ x: 1.2, y: 0.2 }, { x: 1.3, y: 0.2 }, { x: 1.3, y: 0.25 }], label: 1 },
      ],
      fills: [
        { c: { x: 0, y: 0 }, r: 0.05 },
        { c: { x: 1.3, y: -0.3 }, r: 0.03, label: 1 },
      ],
    },
    ...(growing ? { growing } : {}),
    ...(leaving ? { leaving } : {}),
  }) as unknown as DrawnLayout;

describe("a label's marks", () => {
  it("are as strong as its letters as the structure comes in and goes, the rest of the drawing whole", async () => {
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    let scene: THREE.Scene | null = null;
    /** Each layer's strengths, by its items in order: the lines', the shapes' (their first corner's), the filled circles'. */
    const strengths = () => {
      const out = { lines: [] as number[], polys: [] as number[], fills: [] as number[] };
      scene?.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const g = mesh.geometry;
        const own = g.getAttribute("instanceStrength");
        const n = (mesh as THREE.InstancedMesh).count;
        if (own && g.type === "PlaneGeometry") out.lines = [...(own.array as Float32Array).slice(0, n)];
        if (own && g.type === "CircleGeometry") out.fills = [...(own.array as Float32Array).slice(0, n)];
        const color = g.getAttribute("color");
        if (color && !own) for (let v = 0; v < color.count; v += 3) out.polys.push(Number(color.getW(v).toFixed(4)));
      });
      return out;
    };
    const drawn = (value: DrawnLayout) => (
      <DrawnLayoutContext.Provider value={value}>
        <Bonds2D />
        <Wedges2D />
        <JoinCaps2D />
      </DrawnLayoutContext.Provider>
    );
    const both = (k: number) => new Map([[10, k], [11, k]]);
    await act(async () => {
      await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
      root.render(drawn(drawnAt(both(0.25))));
    });
    mounted.push(() => act(async () => void root.unmount()));
    // (on its way in at a quarter of its size: its letters not yet shown)
    expect(strengths()).toEqual({ lines: [1, 0], polys: [1, 0], fills: [1, 0] });
    // (three quarters: half way from half its size to its whole)
    await act(async () => void root.render(drawn(drawnAt(both(0.75)))));
    expect(strengths()).toEqual({ lines: [1, 0.5], polys: [1, 0.5], fills: [1, 0.5] });
    // (at its size)
    await act(async () => void root.render(drawn(drawnAt())));
    expect(strengths()).toEqual({ lines: [1, 1], polys: [1, 1], fills: [1, 1] });
    // (on its way out, at seven eighths of its size: half way from whole to gone, at three quarters)
    await act(async () => void root.render(drawn(drawnAt(both(0.875), new Set([10, 11])))));
    expect(strengths()).toEqual({ lines: [1, 0.5], polys: [1, 0.5], fills: [1, 0.5] });
    await act(async () => void root.render(drawn(drawnAt(both(0.7), new Set([10, 11])))));
    expect(strengths()).toEqual({ lines: [1, 0], polys: [1, 0], fills: [1, 0] });
  });
});
