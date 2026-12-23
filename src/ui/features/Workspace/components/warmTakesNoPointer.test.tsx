/**
 * What is kept unseen for its shaders takes no pointer (WarmShaders3D,
 * WarmShaders2D): the page as it is once they are made ready, drawn into a
 * scene without WebGL, the unseen molecule the real one, and the pointer
 * moved over the page's middle and round it - found by the page's own rays,
 * nothing of the answer given.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, events, extend, type RootState } from "@react-three/fiber";
import { EditorProvider } from "../store";
import { createWorkspaceDocument } from "../document";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { DrawnLayoutContext, type DrawnLayout } from "./drawnLayoutContext";
import WarmShaders2D from "./WarmShaders2D";
import WarmShaders3D from "./WarmShaders3D";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing. */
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
  const own = { render: none, compileAsync: () => Promise.resolve(), getPixelRatio: () => 1, shadowMap: {}, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
});

const stereoFont = { size: 1, units: "world" as const, family: "Arial", parentheses: false, gap: 0.35 };

/** The page's own flat thing, eight units each way about its middle, and what is made ready unseen: how often the pointer was on the first. */
async function page() {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout });
  vi.stubGlobal("requestIdleCallback", (f: () => void) => (f(), 1));
  vi.stubGlobal("cancelIdleCallback", () => undefined);
  vi.stubGlobal("requestAnimationFrame", (f: () => void) => (f(), 1));
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const over = vi.fn();
  let three!: ReturnType<typeof root.render>;
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, events, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { position: [0, 0, 1000], zoom: 24 } });
    three = root.render(
      <EditorProvider tabId="t" document={createWorkspaceDocument()}>
        <mesh onPointerMove={over}>
          <planeGeometry args={[8, 8]} />
        </mesh>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)) } as unknown as DrawnLayout}>
          <WarmShaders2D />
        </DrawnLayoutContext.Provider>
        <WarmShaders3D style={STYLE_3D} stereoFont={stereoFont} />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  return { state: () => three.getState() as RootState, over };
}

describe("what is kept unseen for its shaders", () => {
  it("takes no pointer: what lies at the page's middle, and round it, is what the pointer is on", async () => {
    const { state, over } = await page();
    // (both stand, unseen: the molecule's own hit test, and its meshes, are there to be met)
    const [flat, ...unseen] = state().scene.children;
    expect([flat, ...unseen].map((o) => o.visible)).toEqual([true, false, false]);
    expect(state().internal.interaction.length).toBe(2);
    // (each where it stands, as a frame drawn has them)
    state().scene.updateMatrixWorld();
    let moves = 0;
    for (let x = -3; x <= 3; x += 0.5)
      for (let y = -3; y <= 3; y += 0.5) {
        const [offsetX, offsetY] = [400 + 24 * x, 300 - 24 * y];
        act(() => state().events.handlers!.onPointerMove({ type: "pointermove", offsetX, offsetY, clientX: offsetX, clientY: offsetY, pointerId: 1, buttons: 0 } as never));
        expect(over, `the pointer at ${x}, ${y}`).toHaveBeenCalledTimes(++moves);
        // (and every ray through the scene, not only through what listens)
        const { raycaster, camera, scene } = state();
        raycaster.setFromCamera(new THREE.Vector2(offsetX / 400 - 1, 1 - offsetY / 300), camera);
        expect(new Set(raycaster.intersectObjects(scene.children, true).map((h) => h.object))).toEqual(new Set([flat]));
      }
    expect(moves).toBe(169);
  });
});
