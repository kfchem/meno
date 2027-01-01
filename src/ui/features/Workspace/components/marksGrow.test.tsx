import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import type { Model } from "../store/types";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import ChemMarks2D from "./ChemMarks2D";
import type { ChemMarks } from "../chem/marks";

// A valence problem's ring round a carbon with five bonds, and an R asked for on a centre, through the real ChemMarks2D, as the
// structure is pasted: none while it grows into view - they are set at the page's size, and the ring stood round the speck of the
// structure's first frames - and each once the structure is at its size.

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
/** The carbon with five bonds (id 1) and its five neighbours, drawn at `k` of their size about the first. */
const drawnAt = (k: number, growing?: Map<number, number>): DrawnLayout =>
  ({
    atoms: [
      { id: 1, x: 0, y: 0, el: "C" },
      ...[0, 1, 2, 3, 4].map((i) => ({ id: 2 + i, x: 1.3 * k * Math.cos((Math.PI / 2) + (2 * Math.PI * i) / 5), y: 1.3 * k * Math.sin((Math.PI / 2) + (2 * Math.PI * i) / 5), el: "C" })),
    ],
    bonds: [],
    opts,
    layout: { zoom: 1, texts: [], lines: [], fills: [] },
    laidAt: 1,
    ...(growing ? { growing } : {}),
  }) as unknown as DrawnLayout;
const marks: ChemMarks = { valence: new Map([[1, { valence: 5 }]]), centres: new Map(), doubleBonds: new Map() } as unknown as ChemMarks;

describe("a mark on a structure pasted", () => {
  it("of a valence problem, its ring, is not drawn while the structure grows into view, and is once it is at its size", async () => {
    const doc = createWorkspaceDocument();
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    let scene: THREE.Scene | null = null;
    // (the rings' outlines in the scene: MarkBoxes2D's band, its material at full strength once faded in)
    const rings = () => {
      let n = 0;
      scene?.traverse((o) => void ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).userData?.most === 1 && n++));
      return n;
    };
    const drawn = (value: DrawnLayout) => (
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={value}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <ChemMarks2D marks={marks} />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>
    );
    const grown = (k: number) => new Map([1, 2, 3, 4, 5, 6].map((id) => [id, k]));
    await act(async () => {
      await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
      root.render(drawn(drawnAt(0.05, grown(0.05))));
    });
    mounted.push(() => act(async () => void root.unmount()));
    // (its first frame, a twentieth of its size; half; all but its last step)
    expect(rings()).toBe(0);
    await act(async () => void root.render(drawn(drawnAt(0.5, grown(0.5)))));
    expect(rings()).toBe(0);
    await act(async () => void root.render(drawn(drawnAt(0.98, grown(0.98)))));
    expect(rings()).toBe(0);
    // (at its size: nothing grows)
    await act(async () => void root.render(drawn(drawnAt(1))));
    expect(rings()).toBe(1);
    // (and it comes in evenly from the first frame, however long the page was at rest before it: a step of a sixtieth of a second, not all the time that went by)
    const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): object } }>).get(canvas)!.store.getState();
    const strength = () => {
      let of = 0;
      scene?.traverse((o) => void ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).userData?.most === 1 && (of = ((o as THREE.Mesh).material as THREE.Material).opacity)));
      return of;
    };
    let t = 5;
    const seen: number[] = [];
    for (let i = 0; i < 12; i++) {
      await act(async () => void advance(t, true, state as never));
      seen.push(strength());
      t += 1 / 60;
    }
    expect(seen[0]).toBeGreaterThan(0);
    const whole = seen[11];
    expect(Math.max(...seen.map((v, i) => v - (seen[i - 1] ?? 0)))).toBeLessThan(0.2 * whole);
    // (there in eight, as `quick` is)
    expect(seen.findIndex((v) => v === whole)).toBe(7);
  });

  it("of a valence problem is drawn on a structure already at its size while another grows into view", async () => {
    const doc = createWorkspaceDocument();
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    let scene: THREE.Scene | null = null;
    const rings = () => {
      let n = 0;
      scene?.traverse((o) => void ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).material as THREE.Material).userData?.most === 1 && n++));
      return n;
    };
    await act(async () => {
      await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
      root.render(
        <EditorProvider tabId="t" document={doc}>
          <DrawnLayoutContext.Provider value={drawnAt(1, new Map([[99, 0.05]]))}>
            <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
              <ChemMarks2D marks={marks} />
            </DrawnZoomContext.Provider>
          </DrawnLayoutContext.Provider>
        </EditorProvider>,
      );
    });
    mounted.push(() => act(async () => void root.unmount()));
    expect(rings()).toBe(1);
  });

  it("of R or S is not drawn while the structure grows into view, and is once it is at its size", async () => {
    const doc = createWorkspaceDocument();
    // (the structure as the store holds it: its centre, 1, asked for)
    const model = { atoms: drawnAt(1).atoms.map((a) => ({ ...a })), bonds: [2, 3, 4, 5, 6].map((b) => ({ id: 10 + b, a: 1, b, order: 1 })) } as unknown as Model;
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    let scene: THREE.Scene | null = null;
    // (the R's in the scene: each, where it is drawn, taken hold of on its letters - MarkHold's mesh)
    const rs = () => {
      let n = 0;
      scene?.traverse((o) => void ((o as THREE.Mesh).isMesh && n++));
      return n;
    };
    const centre = { valence: new Map(), centres: new Map([[1, "R"]]), doubleBonds: new Map() } as unknown as ChemMarks;
    const drawn = (value: DrawnLayout) => (
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={value}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <ChemMarks2D marks={centre} />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>
    );
    const grown = (k: number) => new Map([1, 2, 3, 4, 5, 6].map((id) => [id, k]));
    await act(async () => {
      await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
      root.render(drawn(drawnAt(0.05, grown(0.05))));
    });
    mounted.push(() => act(async () => void root.unmount()));
    // (put in the store once it is up: the workspace's own, empty, is read into it as it comes up)
    await act(async () => void storeOf(doc).setState({ model }));
    await act(async () => void root.render(drawn(drawnAt(0.05, grown(0.05)))));
    expect(rs()).toBe(0);
    await act(async () => void root.render(drawn(drawnAt(0.98, grown(0.98)))));
    expect(rs()).toBe(0);
    await act(async () => void root.render(drawn(drawnAt(1))));
    expect(rs()).toBe(1);
  });
});
