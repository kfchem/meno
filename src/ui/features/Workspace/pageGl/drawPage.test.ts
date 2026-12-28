import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DURATION } from "../../../theme/motion";
import type { EditorStore } from "../store";
import { drawPage, strengthAt, watchOrder } from "./drawPage";

const FADE = DURATION.base * 1000;
const mesh = (name: string) => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), { name });

/** A page of two shapes on a canvas that draws nothing, telling what it was asked to draw, in turn: the page, a copy, and what was kept, by how strong. */
function canvas() {
  type S = { model: { atoms: []; bonds: [] }; shapes: { id: number; level?: number }[]; hover?: number };
  let state: S = { model: { atoms: [], bonds: [] }, shapes: [{ id: 1 }, { id: 2 }] };
  const heard = new Set<(now: S, was: S) => void>();
  const store = {
    getState: () => state,
    subscribe: (f: (now: S, was: S) => void) => (heard.add(f), () => heard.delete(f)),
  } as unknown as EditorStore;
  const set = (part: Partial<S>) => {
    const was = state;
    state = { ...state, ...part };
    for (const f of heard) f(state, was);
  };
  const page = new THREE.Scene();
  page.add(mesh("page"));
  const camera = new THREE.OrthographicCamera();
  const size = { x: 200, y: 100 };
  const did: (string | number)[] = [];
  const gl = {
    autoClear: true,
    shadowMap: { enabled: false, needsUpdate: false },
    setScissorTest: () => {},
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(size.x, size.y),
    copyFramebufferToTexture: () => void did.push("kept"),
    render(scene: THREE.Scene) {
      const m = (scene.children[0] as THREE.Mesh).material as THREE.ShaderMaterial;
      did.push(scene === page ? "page" : m.uniforms.strength.value);
    },
  };
  const at = { gl: gl as unknown as THREE.WebGLRenderer, scene: page, camera, invalidate: vi.fn(), frameloop: "demand" };
  const frame = () => {
    did.length = 0;
    const going = drawPage(store, at.gl, page, camera);
    return { going, did: [...did] };
  };
  return { store, set, at, size, did, frame, camera };
}

describe("a change of what lies over what", () => {
  let now = 0;
  beforeEach(() => {
    now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => vi.restoreAllMocks());

  it("is eased: the page as it was goes from over the page as it is", () => {
    const { store, set, at, did, frame } = canvas();
    const stop = watchOrder(store, () => at);
    set({ shapes: [{ id: 2 }, { id: 1 }] });
    // (the page as it was, drawn once more and kept, before anything is drawn of the new)
    expect(did).toEqual(["page", "kept"]);
    expect(at.invalidate).toHaveBeenCalledOnce();
    // (from the first frame on, however late it comes)
    now += 900;
    expect(frame()).toEqual({ going: true, did: ["page", 1] });
    // (a frame slow to come takes it no further than one on time)
    now += 900;
    expect(frame().did[1]).toBeCloseTo(strengthAt(1000 / 60), 9);
    const seen = [];
    for (let i = 0; i < 20; i++) {
      now += 8;
      seen.push(frame());
    }
    expect(seen.map((f) => f.did[1] ?? 0)).toEqual([...seen.map((f) => f.did[1] ?? 0)].sort((a, b) => Number(b) - Number(a)));
    expect(seen.filter((f) => f.going).length).toBe(Math.ceil((FADE - 1000 / 60) / 8) - 1);
    expect(frame()).toEqual({ going: false, did: ["page"] });
    stop();
    set({ shapes: [{ id: 1 }, { id: 2 }] });
    expect(frame().did).toEqual(["page"]);
    expect(strengthAt(0)).toBe(1);
    expect(strengthAt(2 * FADE)).toBe(0);
  });

  it("goes on from what is seen where another comes meanwhile", () => {
    const { store, set, at, did, frame } = canvas();
    watchOrder(store, () => at);
    set({ shapes: [{ id: 2 }, { id: 1 }] });
    for (let i = 0; i <= 10; i++) {
      frame();
      now += FADE / 20;
    }
    did.length = 0;
    set({ shapes: [{ id: 1 }, { id: 2 }] });
    expect(did).toEqual(["page", expect.closeTo(strengthAt((11 * FADE) / 20), 9), "kept"]);
    expect(frame().did).toEqual(["page", 1]);
  });

  it("is not kept over a page seen from elsewhere, or a canvas of another size", () => {
    const { store, set, at, size, frame, camera } = canvas();
    watchOrder(store, () => at);
    set({ shapes: [{ id: 2 }, { id: 1 }] });
    camera.position.x = 3;
    camera.updateMatrixWorld();
    expect(frame()).toEqual({ going: false, did: ["page"] });
    set({ shapes: [{ id: 1 }, { id: 2 }] });
    size.x = 300;
    expect(frame()).toEqual({ going: false, did: ["page"] });
  });

  it("draws nothing for any other change, or in a tab not shown", () => {
    const { store, set, at, did } = canvas();
    watchOrder(store, () => at);
    set({ hover: 4 });
    set({ shapes: [{ id: 1 }, { id: 2 }, { id: 3 }] });
    at.frameloop = "never";
    set({ shapes: [{ id: 3 }, { id: 2 }, { id: 1 }] });
    expect(did).toEqual([]);
  });
});
