import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutProvider } from "./DrawnLayout";
import AromaticCircles2D from "./AromaticCircles2D";
import type { Drawn } from "../store/types";

// The grey circle offered in a ring the pointer rests on: it eases out as the pointer goes - onto an atom, off the ring, and off the
// canvas altogether (onto a panel, out of the window), where no move of it is heard any more. Through the real component.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Listener = (e: object) => void;
let clock = 0;
const mounted: (() => Promise<void>)[] = [];
beforeEach(() => {
  clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
});

async function page() {
  const none = () => undefined;
  const heard = new Map<string, Set<Listener>>();
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const gl = new Proxy(
    {
      render: none,
      getPixelRatio: () => 1,
      domElement: {
        style: {},
        dataset: {},
        clientWidth: 800,
        clientHeight: 600,
        addEventListener: (t: string, f: Listener) => void (heard.get(t) ?? heard.set(t, new Set()).get(t)!).add(f),
        removeEventListener: (t: string, f: Listener) => void heard.get(t)?.delete(f),
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
      },
      xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
    },
    handler,
  );
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40, position: [0, 0, 100] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <AromaticCircles2D />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let t = 0;
  const run = async (n: number) => {
    for (let i = 0; i < n; i++) {
      clock += 1000 / 60;
      t += 1 / 60;
      await act(async () => three.advance(t, true));
    }
  };
  const fire = (type: string, x = 0, y = 0) => act(async () => heard.get(type)?.forEach((f) => f({ type, clientX: x, clientY: y, pointerId: 1 })));
  /** How strong the grey circle is, 0 where none is drawn. */
  const offer = () => {
    let out = 0;
    three.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry?.type === "RingGeometry") out = (m.material as THREE.MeshBasicMaterial).opacity;
    });
    return out;
  };
  // (benzene's six atoms round the middle of the page)
  const atoms = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, x: 1.5 * Math.cos((i * Math.PI) / 3), y: 1.5 * Math.sin((i * Math.PI) / 3), r: 0.9, el: "C" }));
  const bonds = atoms.map((a, i) => ({ id: i + 1, a: a.id, b: ((i + 1) % 6) + 1, order: i % 2 ? 1 : 2 }));
  await act(async () => void store.getState().pasteModel({ atoms, bonds, arrows: [], pluses: [] } as unknown as Drawn));
  await run(20);
  return { run, fire, offer };
}

describe("the circle offered in the ring under a resting pointer", () => {
  it("comes in after its wait, and eases out as the pointer leaves the canvas: it does not stay behind", async () => {
    const { run, fire, offer } = await page();
    await fire("pointermove", 400, 300);
    await run(60);
    expect(offer()).toBeCloseTo(0.85, 2);
    await fire("pointerleave");
    await run(1);
    // (eased, not cut off)
    expect(offer()).toBeGreaterThan(0.2);
    expect(offer()).toBeLessThan(0.85);
    await run(60);
    expect(offer()).toBe(0);
  });

  it("is offered again as the pointer comes back and rests, after its wait", async () => {
    const { run, fire, offer } = await page();
    await fire("pointermove", 400, 300);
    await run(60);
    await fire("pointerleave");
    await run(60);
    await fire("pointermove", 400, 300);
    await run(20);
    expect(offer()).toBe(0);
    await run(40);
    expect(offer()).toBeCloseTo(0.85, 2);
  });
});
