import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { DrawnLayoutContext, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { Bonds2D } from "./Bonds2D";

// The drawing's lines are placed in the commit that brings the layout they come from, as its joins and wedges are (JoinCaps2D,
// Wedges2D): a frame the canvas draws right after that commit - before React's later effects - shows each layer of one layout. Placed
// after it, a structure growing or leaving showed this layout's round joins on the last one's lines: stray dots around it.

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
/** A layout of one line from the page's middle to `x`, 0: a structure at one size, then another. */
const lineTo = (x: number) => ({ atoms: [], bonds: [], opts, laidAt: 1, layout: { zoom: 1, texts: [], fills: [], lines: [{ x1: 0, y1: 0, x2: x, y2: 0, widthPx: 2 }] } }) as unknown as DrawnLayout;

describe("the drawing's lines", () => {
  it("are where the layout puts them in the commit that brings it, before any later effect", async () => {
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    let scene: THREE.Scene | null = null;
    // (the middle of the first line, as the commit left it)
    const committed: { x: number | null } = { x: null };
    function Committed() {
      useLayoutEffect(() => {
        let mesh: THREE.InstancedMesh | null = null;
        scene?.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && (mesh ??= o as THREE.InstancedMesh)));
        const m = new THREE.Matrix4();
        (mesh as THREE.InstancedMesh | null)?.getMatrixAt(0, m);
        committed.x = new THREE.Vector3().setFromMatrixPosition(m).x;
      });
      return null;
    }
    const drawn = (value: DrawnLayout) => (
      <DrawnLayoutContext.Provider value={value}>
        <Bonds2D />
        <Committed />
      </DrawnLayoutContext.Provider>
    );
    await act(async () => {
      await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
      root.render(drawn(lineTo(0.1)));
    });
    mounted.push(() => act(async () => void root.unmount()));
    expect(committed.x).toBeCloseTo(0.05, 6);
    // (the structure a step larger: its line placed as the new layout has it, in that commit)
    await act(async () => void root.render(drawn(lineTo(0.5))));
    expect(committed.x).toBeCloseTo(0.25, 6);
  });
});
