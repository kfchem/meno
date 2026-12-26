import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { atLevel, levelOfObject } from "../pageGl/levels";
import { Bonds2D, Fills2D, JoinCaps2D, Wedges2D } from ".";
import { DrawnLayoutContext, type DrawnLayout } from "./drawnLayoutContext";

// The parts of the drawing the page mounts - its bonds, wedges, caps and fills - each lying on the level of the page its structures are on.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get: (target, key) => (key === "then" || typeof key === "symbol" ? undefined : key in target ? (target as Record<string, unknown>)[key] : new Proxy(none, handler)),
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

const triangle = (x: number) => ({ points: [{ x, y: 0 }, { x: x + 1, y: 0.1 }, { x: x + 1, y: -0.1 }] });
/** A structure's bond, wedge, cap and fill, from `x` on. */
const layoutAt = (...xs: number[]) => ({
  zoom: 1,
  texts: [],
  circles: [],
  lines: xs.map((x) => ({ x1: x, y1: 0, x2: x + 1, y2: 0, widthPx: 2 })),
  polys: xs.map(triangle),
  fills: xs.map((x) => ({ c: { x, y: 0 }, r: 0.05 })),
  under: xs.map((x) => ({ ...triangle(x), color: "#ffe08a" })),
});
const drawnOf = (layout: object, levels?: DrawnLayout["levels"]) =>
  ({ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), laidAt: 1, layout, ...(levels ? { levels } : {}) }) as unknown as DrawnLayout;

/** The meshes drawn, by the level each lies on: how many of each kind of part. */
async function levelsOf(value: DrawnLayout): Promise<Record<string, number>> {
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <DrawnLayoutContext.Provider value={value}>
        <group userData={atLevel(7)}>
          <Fills2D />
          <Bonds2D />
          <JoinCaps2D />
          <Wedges2D />
        </group>
      </DrawnLayoutContext.Provider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const { scene } = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState();
  const out: Record<string, number> = {};
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out[String(levelOfObject(o))] = (out[String(levelOfObject(o))] ?? 0) + 1;
  });
  return out;
}

describe("the parts of the drawing", () => {
  it("each lie on the levels their structures are on: bonds, wedges, caps and fills alike", async () => {
    const levels = [
      { level: 0, drawn: drawnOf(layoutAt(0)) },
      { level: 2, drawn: drawnOf(layoutAt(5)) },
    ];
    expect(await levelsOf(drawnOf(layoutAt(0, 5), levels))).toEqual({ 0: 4, 2: 4 });
  });

  it("lie where what they are in does, drawn where no levels are said", async () => {
    expect(await levelsOf(drawnOf(layoutAt(0, 5)))).toEqual({ 7: 4 });
  });
});
