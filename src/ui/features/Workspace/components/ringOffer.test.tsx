import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import AromaticCircles2D from "./AromaticCircles2D";

// The offer of a ring's circle: a grey ring that opens out in the middle of an aromatic ring the pointer rests in. The canvas draws only
// when a frame is asked for, so here too: a frame runs because it was asked for, and not otherwise.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Heard = (e: object) => void;

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** A page with benzene in its middle, 40 px to a unit of the page. */
async function page() {
  const asked = new Map<number, (t: number) => void>();
  let last = 0;
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => (asked.set(++last, f), last));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => void asked.delete(id));
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const heard = new Map<string, Set<Heard>>();
  const canvas = {
    style: {},
    dataset: {},
    width: 800,
    height: 600,
    clientWidth: 800,
    clientHeight: 600,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    addEventListener: (type: string, f: Heard) => void (heard.get(type) ?? heard.set(type, new Set()).get(type)!).add(f),
    removeEventListener: (type: string, f: Heard) => void heard.get(type)?.delete(f),
  };
  const none = () => undefined;
  const gl: object = new Proxy({ render: none, getPixelRatio: () => 1, domElement: canvas, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (own, key) => (key in own ? (own as Record<string | symbol, unknown>)[key] : key === "then" ? undefined : none),
  });
  const layout = (ring: boolean) =>
    ({
      atoms: ring ? [0, 1, 2, 3, 4, 5].map((k) => ({ id: k + 1, el: "C", x: L * Math.cos((k * Math.PI) / 3), y: L * Math.sin((k * Math.PI) / 3) })) : [],
      bonds: ring ? [0, 1, 2, 3, 4, 5].map((k) => ({ a1: k, a2: (k + 1) % 6, order: k % 2 ? 1 : 2 })) : [],
      opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)),
      layout: { texts: [], lines: [], circles: [] },
      laidAt: 1,
    }) as unknown as DrawnLayout;
  const doc = createWorkspaceDocument();
  const zoom = drawnZoomOf(40);
  const root = createRoot(canvas as unknown as HTMLCanvasElement);
  const draw = (ring: boolean) =>
    act(async () => {
      root.render(
        <EditorProvider tabId="t" document={doc}>
          <DrawnLayoutContext.Provider value={layout(ring)}>
            <DrawnZoomContext.Provider value={zoom}>
              <AromaticCircles2D />
            </DrawnZoomContext.Provider>
          </DrawnLayoutContext.Provider>
        </EditorProvider>,
      );
    });
  await act(async () => void (await root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "demand", orthographic: true })));
  await draw(true);
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<unknown, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  const camera = three.camera as THREE.OrthographicCamera;
  camera.zoom = 40;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  /** `ms` go by: a frame at each sixtieth of a second for which one was asked. */
  const wait = async (ms: number) => {
    for (const end = clock + ms; clock < end; ) {
      clock += 1000 / 60;
      const now = [...asked.values()];
      asked.clear();
      await act(async () => now.forEach((f) => f(clock)));
    }
  };
  await wait(500);
  return {
    draw,
    wait,
    /** The page's own frames have come to rest. */
    still: () => asked.size === 0,
    pointer: (type: string, x = 0, y = 0) => act(async () => heard.get(type)?.forEach((f) => f({ clientX: x, clientY: y }))),
    /** How strong the offer is drawn; 0 where it is not. */
    offer: () => {
      let strength = 0;
      three.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.geometry.type === "RingGeometry") strength = (m.material as THREE.MeshBasicMaterial).opacity;
      });
      return strength;
    },
  };
}

it("shows under a pointer that comes into the ring in one move and rests there", async () => {
  const p = await page();
  expect(p.still()).toBe(true);
  await p.pointer("pointermove", 401, 300);
  await p.wait(400);
  expect(p.offer()).toBe(0);
  await p.wait(1000);
  expect(p.offer()).toBeCloseTo(0.85, 6);
  expect(p.still()).toBe(true);
});

it("goes as the pointer leaves the canvas, moves off the ring, or the ring is taken away under it", async () => {
  for (const goes of ["leaves", "moves off", "taken away"]) {
    const p = await page();
    await p.pointer("pointermove", 401, 300);
    await p.wait(1400);
    expect(p.offer(), goes).toBeGreaterThan(0.8);
    if (goes === "leaves") await p.pointer("pointerleave");
    else if (goes === "moves off") await p.pointer("pointermove", 650, 500);
    else await p.draw(false);
    await p.wait(100);
    // (eased out, not at once)
    expect(p.offer(), goes).toBeGreaterThan(0);
    await p.wait(1000);
    expect(p.offer(), goes).toBe(0);
    expect(p.still(), goes).toBe(true);
    await mounted.pop()!();
  }
});
