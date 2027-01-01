/**
 * What is kept only for its shaders (OffPage: WarmShaders3D, WarmShaders2D)
 * is no part of the page: the pointer finds what lies under its place as if
 * it were not there, and it is in no scene that is drawn. Every one of them
 * is put on a page here, over a sheet that covers the page, and the pointer
 * led across it through the renderer's own picking and events; and one that
 * is not here, or is kept another way, fails.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactNode } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { pageEvents } from "../utils/pageEvents";
import OffPage from "./OffPage";
import WarmShaders2D from "./WarmShaders2D";
import WarmShaders3D from "./WarmShaders3D";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
vi.mock("../../../fonts/typefaces", async (actual) => ({ ...(await actual<object>()), useLabelFontUrl: () => "typeface.woff" }));
// (none set ahead: what is kept is asked here, not what is made ready while the page is idle)
vi.mock("./lettersAhead", () => ({ setAhead: () => () => undefined }));
// (the letters set at once, as a square a ray would meet)
vi.mock("./textBatch", async () => {
  const three = await import("three");
  class TextBatch {
    readonly root = new three.Group().add(new three.Mesh(new three.PlaneGeometry(4, 4)));
    set() {}
    setting = () => false;
    onSynced = () => () => undefined;
    dispose() {}
  }
  return { TextBatch };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** All that is kept for its shaders, each with the file it is in: what the page puts in it as it starts. */
const KEPT: Record<string, ReactNode> = {
  "WarmShaders2D.tsx": <WarmShaders2D />,
  "WarmShaders3D.tsx": <WarmShaders3D style={STYLE_3D} stereoFont={{ size: 1, units: "world", family: "Arial", parentheses: false, gap: 0.35 }} />,
};

const box = { left: 0, top: 0, width: 800, height: 600 };

/** A renderer that draws nothing, and is asked to compile. */
function nothingDrawn(compileAsync: (o: THREE.Object3D) => Promise<unknown>): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const domElement = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => box };
  return new Proxy({ compileAsync, render: none, getPixelRatio: () => 1, shadowMap: {}, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
});

/** A page with a sheet over all of it and `kept` kept for its shaders, idle and some frames on; what was compiled. */
async function page(kept: ReactNode) {
  const now = (f: () => void) => (f(), 0);
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestIdleCallback", now);
  vi.stubGlobal("cancelIdleCallback", () => undefined);
  vi.stubGlobal("requestAnimationFrame", now);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const compiled: THREE.Object3D[] = [];
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const layout = { atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [], fills: [], zoom: 1 }, laidAt: 1 } as unknown as DrawnLayout;
  const heard: THREE.Vector3[] = [];
  const pressed: THREE.Vector3[] = [];
  await act(async () => {
    await root.configure({
      gl: nothingDrawn(async (o) => void compiled.push(o)) as never,
      size: { ...box },
      frameloop: "never",
      orthographic: true,
      camera: { position: [0, 0, 100], zoom: 60 },
      events: pageEvents,
    });
    root.render(
      <EditorProvider tabId="t" document={createWorkspaceDocument()}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <mesh onPointerMove={(e) => void heard.push(e.point)} onPointerDown={(e) => void pressed.push(e.point)}>
              <planeGeometry args={[100, 100]} />
            </mesh>
            {kept}
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store;
  let clock = 0;
  const frames = async (k: number) => {
    for (let i = 0; i < k; i++) await act(async () => three.getState().advance((clock += 1 / 60)));
  };
  await frames(10);
  /** How many of the points round the page's origin - every quarter of a unit, three each way - the sheet is found at, by a move and by a press. */
  const across = async () => {
    heard.length = pressed.length = 0;
    let asked = 0;
    three.getState().scene.updateMatrixWorld(true);
    for (let x = -3; x <= 3; x += 0.25)
      for (let y = -3; y <= 3; y += 0.25) {
        const at = { clientX: 400 + x * 60, clientY: 300 - y * 60 };
        const e = { ...at, offsetX: at.clientX, offsetY: at.clientY, pointerId: 1, button: 0, buttons: 0, target: { setPointerCapture: () => undefined, releasePointerCapture: () => undefined }, stopPropagation: () => undefined };
        await act(async () => {
          three.getState().events.handlers!.onPointerMove({ ...e, type: "pointermove" } as never);
          three.getState().events.handlers!.onPointerDown({ ...e, type: "pointerdown", buttons: 1 } as never);
        });
        asked++;
      }
    return { asked, heard: heard.length, pressed: pressed.length };
  };
  return { scene: three.getState().scene, compiled, across };
}

describe("what is kept only for its shaders", () => {
  it.each(Object.entries(KEPT))("%s: compiled, in no part of the page's scene, and the pointer finds what is under its place", async (_, kept) => {
    const p = await page(kept);
    expect(p.compiled.length).toBeGreaterThan(0);
    // (something of it there, its shaders made; none of it in the scene that is drawn)
    let meshes = 0;
    p.compiled[0].traverse((o) => void ((o as THREE.Mesh).isMesh && meshes++));
    expect(meshes).toBeGreaterThan(0);
    let on = 0;
    p.scene.traverse(() => void on++);
    // (the scene, and the sheet)
    expect(on).toBe(2);
    expect(await p.across()).toEqual({ asked: 625, heard: 625, pressed: 625 });
  });

  it("is asked nothing by the pointer, even where it would take every ray cast and stop what comes to it", async () => {
    const raycast = vi.fn((_: THREE.Raycaster, hits: THREE.Intersection[]) => void hits.push({ distance: 0, point: new THREE.Vector3(), object: greedy.current! }));
    const greedy: { current: THREE.Mesh | null } = { current: null };
    const took = vi.fn((e: { stopPropagation(): void }) => e.stopPropagation());
    const thing = <mesh ref={greedy} raycast={raycast} onPointerMove={took} onPointerOver={took} onPointerDown={took} />;
    // (on the page itself it takes them all: the trap is one)
    const onPage = await page(thing);
    expect(await onPage.across()).toEqual({ asked: 625, heard: 0, pressed: 0 });
    raycast.mockClear();
    took.mockClear();
    const off = await page(
      <OffPage ready again={0}>
        {thing}
      </OffPage>,
    );
    expect(await off.across()).toEqual({ asked: 625, heard: 625, pressed: 625 });
    expect(raycast).not.toHaveBeenCalled();
    expect(took).not.toHaveBeenCalled();
  });

  it("is all here, and is kept no other way: what the page compiles beside it is the layer of other conformers and a molecule's surface, which are drawn", () => {
    const files = import.meta.glob<string>(["./*.ts", "./*.tsx", "../pageGl/*.ts", "../pageGl/*.tsx", "../Workspace.tsx", "!./*.test.tsx", "!./*.test.ts"], { eager: true, query: "?raw", import: "default" });
    const holding = (what: RegExp) => Object.entries(files).flatMap(([path, text]) => (what.test(text) ? [path.slice(path.lastIndexOf("/") + 1)] : [])).sort();
    expect(Object.keys(files).length).toBeGreaterThan(100);
    expect(holding(/<OffPage\b/)).toEqual(Object.keys(KEPT).sort());
    expect(holding(/\.compile(Async)?\(/)).toEqual(["OffPage.tsx", "Overlay3D.tsx", "Surface3D.tsx"]);
  });
});
