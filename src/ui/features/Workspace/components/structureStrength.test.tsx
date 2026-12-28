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
import { FAINT_INK_REF, circleAtoms, partStrengths } from "./structureStrength";
import { widenedMaterial } from "./instances";
import { strengthAt } from "../utils/appear";

// A structure's lines, shapes and filled circles - its bond, a charge's sign, a wedge, a piece of the charge's circle, a cap, a
// radical's dot - through the real Bonds2D, Wedges2D and JoinCaps2D, as it comes into view and leaves: every one as strong as the
// structure (utils/appear `strengthOf`), told apart from another structure's by where its part of the lists ends (layout `parts`),
// the other whole all the while; none while it is held for its letters; and the drawing's ink painted once while any is fainter.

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
/**
 * Two structures: the first (atoms 10 and 11) a bond's line and a charge's sign, a wedge and a piece of the charge's circle, a cap and a
 * radical's dot; the second (atom 12) a line, a shape and a cap of its own.
 */
const drawnAt = (growing?: Map<number, number>, held?: Set<number>, whole?: boolean): DrawnLayout =>
  ({
    atoms: [
      { id: 10, x: 0, y: 0, el: "C" },
      { id: 11, x: 1, y: 0, el: "N" },
      { id: 12, x: 5, y: 0, el: "C" },
    ],
    bonds: [],
    opts,
    laidAt: 1,
    layout: {
      zoom: 1,
      texts: [],
      lines: [
        { x1: 0, y1: 0, x2: 1, y2: 0, widthPx: 2 },
        { x1: 1.2, y1: 0.3, x2: 1.4, y2: 0.3, widthPx: 1 },
        { x1: 5, y1: 0, x2: 6, y2: 0, widthPx: 2 },
      ],
      polys: [
        { points: [{ x: 0, y: 0 }, { x: 1, y: 0.1 }, { x: 1, y: -0.1 }] },
        { points: [{ x: 1.2, y: 0.2 }, { x: 1.3, y: 0.2 }, { x: 1.3, y: 0.25 }] },
        { points: [{ x: 5, y: 0 }, { x: 6, y: 0.1 }, { x: 6, y: -0.1 }] },
      ],
      fills: [
        { c: { x: 0, y: 0 }, r: 0.05 },
        { c: { x: 1.3, y: -0.3 }, r: 0.03 },
        { c: { x: 5, y: 0 }, r: 0.05 },
      ],
      ...(whole
        ? {}
        : {
            parts: [
              { atom: 0, lines: 2, polys: 2, fills: 2, under: 0, circles: 0, texts: 0 },
              { atom: 2, lines: 3, polys: 3, fills: 3, under: 0, circles: 0, texts: 0 },
            ],
          }),
    },
    ...(growing ? { growing } : {}),
    ...(held ? { held } : {}),
  }) as unknown as DrawnLayout;

/** The layers mounted in a scene drawn by nothing; what reads each layer's strengths, and draws the layers again. */
async function mount(first: DrawnLayout) {
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  let scene: THREE.Scene | null = null;
  const drawn = (value: DrawnLayout) => (
    <DrawnLayoutContext.Provider value={value}>
      <Bonds2D />
      <Wedges2D />
      <JoinCaps2D />
    </DrawnLayoutContext.Provider>
  );
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
    root.render(drawn(first));
  });
  mounted.push(() => act(async () => void root.unmount()));
  /** Each layer's strengths, by its items in order: the lines', the shapes' (their first corner's), the filled circles'. */
  const strengths = () => {
    const out = { lines: [] as number[], polys: [] as number[], fills: [] as number[] };
    scene?.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry;
      const own = g.getAttribute("instanceStrength");
      const n = (mesh as THREE.InstancedMesh).count;
      if (own && g.type === "PlaneGeometry") out.lines = [...(own.array as Float32Array).slice(0, n)].map((v) => Number(v.toFixed(4)));
      if (own && g.type === "CircleGeometry") out.fills = [...(own.array as Float32Array).slice(0, n)].map((v) => Number(v.toFixed(4)));
      const color = g.getAttribute("color");
      if (color && !own) for (let v = 0; v < color.count; v += 3) out.polys.push(Number(color.getW(v).toFixed(4)));
    });
    return out;
  };
  /** Each layer's material's stencil, after a frame: whether it is painted once, and by what value. */
  const stencils = async () => {
    const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { advance(t: number): void } } }>).get(canvas)!.store.getState();
    await act(async () => state.advance(1));
    const out: { write: boolean; ref: number; func: number; pass: number }[] = [];
    scene?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if ((o as THREE.Mesh).isMesh && m) out.push({ write: m.stencilWrite, ref: m.stencilRef, func: m.stencilFunc, pass: m.stencilZPass });
    });
    return out;
  };
  /** The shapes' material's alpha test: what is not drawn of them. */
  const wedgeAlphaTest = () => {
    let out = 0;
    scene?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if ((o as THREE.Mesh).isMesh && m && !(o as THREE.InstancedMesh).isInstancedMesh) out = m.alphaTest;
    });
    return out;
  };
  return { strengths, stencils, wedgeAlphaTest, render: (value: DrawnLayout) => act(async () => void root.render(drawn(value))) };
}

describe("a structure coming into view and leaving", () => {
  const first = (k: number) => new Map([[10, k], [11, k]]);
  const r = (v: number) => Number(v.toFixed(4));
  it("is drawn as strong as its size gives it, every line, shape and filled circle of it alike - the other structure whole", async () => {
    const { strengths, render } = await mount(drawnAt(first(0.05)));
    const at = (k: number) => r(strengthAt(k));
    expect(strengths()).toEqual({ lines: [at(0.05), at(0.05), 1], polys: [at(0.05), at(0.05), 1], fills: [at(0.05), at(0.05), 1] });
    // (a quarter of its size: half as strong - its bond, its charge's sign, its wedge, its circle, its cap and its dot)
    await render(drawnAt(first(0.25)));
    expect(strengths()).toEqual({ lines: [0.5, 0.5, 1], polys: [0.5, 0.5, 1], fills: [0.5, 0.5, 1] });
    await render(drawnAt(first(0.81)));
    expect(strengths()).toEqual({ lines: [0.9, 0.9, 1], polys: [0.9, 0.9, 1], fills: [0.9, 0.9, 1] });
    // (at its size)
    await render(drawnAt());
    expect(strengths()).toEqual({ lines: [1, 1, 1], polys: [1, 1, 1], fills: [1, 1, 1] });
    // (leaving, at a quarter of its size: as strong as coming in there)
    await render(drawnAt(first(0.25)));
    expect(strengths()).toEqual({ lines: [0.5, 0.5, 1], polys: [0.5, 0.5, 1], fills: [0.5, 0.5, 1] });
  });
  it("is drawn at no strength while held for its letters, the whole of it, and as strong as its size once let go", async () => {
    const { strengths, render } = await mount(drawnAt(first(0.05), new Set([10, 11])));
    expect(strengths()).toEqual({ lines: [0, 0, 1], polys: [0, 0, 1], fills: [0, 0, 1] });
    await render(drawnAt(first(0.05)));
    expect(strengths().lines).toEqual([r(strengthAt(0.05)), r(strengthAt(0.05)), 1]);
  });
  it("laid out whole - telling no parts - is drawn whole", async () => {
    const { strengths } = await mount(drawnAt(first(0.25), undefined, true));
    expect(strengths()).toEqual({ lines: [1, 1, 1], polys: [1, 1, 1], fills: [1, 1, 1] });
  });
  it("has the drawing's ink painted once while any of it is fainter - each pixel by the first of it there, by a stencil of its own - and as it was at its size", async () => {
    const { stencils, wedgeAlphaTest, render } = await mount(drawnAt(first(0.25)));
    const faint = await stencils();
    expect(faint.length).toBe(3);
    for (const m of faint) expect(m).toEqual({ write: true, ref: FAINT_INK_REF, func: THREE.NotEqualStencilFunc, pass: THREE.ReplaceStencilOp });
    expect(FAINT_INK_REF).not.toBe(1);
    // (the shapes: one at no strength not drawn - its pixels left to the rest)
    const alphaTest = wedgeAlphaTest();
    expect(alphaTest).toBeGreaterThan(0);
    expect(alphaTest).toBeLessThan(0.01);
    await render(drawnAt());
    for (const m of await stencils()) expect(m.write).toBe(false);
    await render(drawnAt(first(0.05), new Set([10, 11])));
    for (const m of await stencils()) expect(m.write).toBe(true);
  });
});

describe("the drawing's lines and caps at no strength", () => {
  it("are not drawn at all - no pixel taken from the ink painted once - and each as strong as its own strength otherwise", () => {
    const { material } = widenedMaterial("y", {});
    const shader = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>", fragmentShader: "#include <common>\n#include <color_fragment>" };
    material.onBeforeCompile(shader as never, {} as never);
    expect(shader.fragmentShader).toContain("if (vStrength <= 0.0) discard;");
    expect(shader.fragmentShader).toContain("diffuseColor.a *= vStrength;");
    expect(shader.fragmentShader.indexOf("discard")).toBeGreaterThan(shader.fragmentShader.indexOf("#include <color_fragment>"));
    material.dispose();
  });
});

describe("partStrengths", () => {
  it("tells each item its structure's strength by where the parts end, and nothing where nothing comes or goes", () => {
    const atoms = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const layout = { parts: [{ atom: 0, lines: 1, polys: 0, fills: 0, under: 0, circles: 0, texts: 0 }, { atom: 2, lines: 4, polys: 0, fills: 0, under: 0, circles: 0, texts: 0 }] };
    expect([...partStrengths(layout, "lines", 4, atoms, new Map([[3, 0.25]]))!]).toEqual([1, 0.5, 0.5, 0.5]);
    expect([...partStrengths(layout, "lines", 4, atoms, new Map([[1, 0.25]]))!]).toEqual([0.5, 1, 1, 1]);
    expect(partStrengths(layout, "lines", 4, atoms, new Map())).toBeNull();
    expect([...partStrengths(layout, "lines", 4, atoms, undefined, new Set([1]))!]).toEqual([0, 1, 1, 1]);
    // (each kind of item by its own list's ends)
    const kinds = { parts: [{ atom: 0, lines: 3, polys: 1, fills: 2, under: 1, circles: 0, texts: 0 }, { atom: 2, lines: 4, polys: 3, fills: 3, under: 2, circles: 2, texts: 0 }] };
    const late = new Map([[3, 0.25]]);
    expect([...partStrengths(kinds, "lines", 4, atoms, late)!]).toEqual([1, 1, 1, 0.5]);
    expect([...partStrengths(kinds, "polys", 3, atoms, late)!]).toEqual([1, 0.5, 0.5]);
    expect([...partStrengths(kinds, "fills", 3, atoms, late)!]).toEqual([1, 1, 0.5]);
    expect([...partStrengths(kinds, "under", 2, atoms, late)!]).toEqual([1, 0.5]);
    expect([...partStrengths(kinds, "circles", 2, atoms, late)!]).toEqual([0.5, 0.5]);
  });
  it("tells whose structure each ring's circle is, by its first atom", () => {
    const parts = [{ atom: 0, lines: 0, polys: 0, fills: 0, under: 0, circles: 1, texts: 0 }, { atom: 1, lines: 0, polys: 0, fills: 0, under: 0, circles: 1, texts: 0 }, { atom: 2, lines: 0, polys: 0, fills: 0, under: 0, circles: 3, texts: 0 }];
    const c = { c: { x: 0, y: 0 }, r: 1 };
    expect(circleAtoms({ parts, circles: [c, c, c] }, [{ id: 10 }, { id: 11 }, { id: 12 }])).toEqual([10, 12, 12]);
    expect(circleAtoms({ circles: [c] } as never, [])).toEqual([NaN]);
  });
});
