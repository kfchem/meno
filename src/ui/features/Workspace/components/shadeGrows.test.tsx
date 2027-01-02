import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { DURATION, TAU } from "../../../theme/motion";
import SelectionShade2D from "./SelectionShade2D";
import { spreadAlongBonds } from "./holdSpread";
import { SELECTION_SHADE } from "./selectionShade";
import type { Model } from "../store/types";

// The shade under what is selected of a structure coming into view, or leaving, through the real SelectionShade2D: each disc as small
// as its atom is drawn, written in the commit that brings the drawing - so that the first frame drawn after it shows no shade at the
// structure's whole size around it, nor where it last was - and a part let go fading as any does, but for one of a structure that
// has left the page, gone with it.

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

const two = (k: number): Model =>
  ({
    atoms: [
      { id: 1, x: 0, y: 0, el: "C" },
      { id: 2, x: 1.3 * k, y: 0.75 * k, el: "C" },
    ],
    bonds: [{ id: 3, a: 1, b: 2, order: 1 }],
  }) as unknown as Model;

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
});

type Props = Parameters<typeof SelectionShade2D>[0];

/** The shade drawn of `props`; the discs' sizes, as a share of their whole one, by where they stand; a frame of the canvas. */
async function shade(props: Props) {
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  // (the discs as the commit that brought `props` left them - before any effect run after it: what a frame drawn then would show)
  const committed: { discs: { x: number; k: number }[] } = { discs: [] };
  function Committed() {
    useLayoutEffect(() => void (committed.discs = discs()));
    return null;
  }
  const drawn = (p: Props) => (
    <>
      <SelectionShade2D {...p} />
      <Committed />
    </>
  );
  let scene: THREE.Scene | null = null;
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    scene = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
    root.render(drawn(props));
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState();
  function discs() {
    const meshes: THREE.InstancedMesh[] = [];
    scene?.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && meshes.push(o as THREE.InstancedMesh)));
    // (the discs' mesh: made of a circle)
    const mesh = meshes.find((m) => m.geometry.type === "CircleGeometry");
    const out: { x: number; k: number }[] = [];
    if (!mesh) return out;
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const size = new THREE.Vector3();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      m.decompose(at, new THREE.Quaternion(), size);
      out.push({ x: Math.round(at.x * 1000) / 1000, k: Math.round(size.x * 1000) / 1000 });
    }
    return out;
  }
  /** Each disc's colour, as red, green and blue. */
  function tints() {
    const meshes: THREE.InstancedMesh[] = [];
    scene?.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && meshes.push(o as THREE.InstancedMesh)));
    const mesh = meshes.find((m) => m.geometry.type === "CircleGeometry");
    const out: [number, number, number][] = [];
    const c = new THREE.Color();
    for (let i = 0; mesh && i < mesh.count; i++) {
      mesh.getColorAt(i, c);
      out.push([c.r, c.g, c.b]);
    }
    return out;
  }
  let t = 0;
  const frame = async (dt = 1 / 60) => {
    t += dt;
    await act(async () => void advance(t, true, state as never));
  };
  const again = async (next: Props) => act(async () => void root.render(drawn(next)));
  return { discs, tints, committed, frame, again };
}

describe("the shade of what is selected where it stands", () => {
  it("is one step on in its first frame, in and out, however late that comes: each part by its own way", async () => {
    const full = new THREE.Color(SELECTION_SHADE);
    const none = { shown: two(1), atoms: new Set<number>(), bonds: new Set<number>() };
    const w = await shade(none);
    const levels = () => w.tints().map((c) => (1 - c[0]) / (1 - full.r));
    /** A step of 1/60 s, of what is left of a way. */
    const STEP = 1 - Math.exp(-1 / 60 / TAU.quick);
    for (let i = 0; i < 5; i++) await w.frame();
    await w.again({ ...none, atoms: new Set([1]) });
    // (a frame that took 40 ms, the most of it before anything was selected)
    await w.frame(0.04);
    expect(levels()[0]).toBeCloseTo(STEP, 4);
    // (the next as long as it is: a way lasts as long on a slow machine)
    await w.frame(0.04);
    const on = 1 - (1 - STEP) * Math.exp(-0.04 / TAU.quick);
    expect(levels()[0]).toBeCloseTo(on, 4);
    // (another selected with it: its first step, the first one's next)
    await w.again({ ...none, atoms: new Set([1, 2]) });
    await w.frame(0.04);
    expect(levels()[1]).toBeCloseTo(STEP, 4);
    expect(levels()[0]).toBeGreaterThan(on);
    for (let i = 0; i < 60; i++) await w.frame();
    expect(levels()).toEqual([1, 1].map((v) => expect.closeTo(v, 6)));
    // (and let go: evenly, by the same share in each frame)
    await w.again(none);
    await w.frame(0.04);
    expect(levels()).toEqual([1, 1].map((v) => expect.closeTo(v - 1 / 60 / DURATION.quick, 4)));
  });
});

describe("the shade of a structure coming into view", () => {
  it("is as strong as the structure is drawn: at a quarter of its size, half way from the page's white to its shade", async () => {
    const { tints, frame } = await shade({ shown: two(0.25), atoms: new Set([1, 2]), bonds: new Set([3]), sizes: new Map([[1, 0.25], [2, 0.25]]) });
    for (let i = 0; i < 90; i++) await frame();
    const full = new THREE.Color(SELECTION_SHADE);
    expect(tints()).toHaveLength(2);
    for (const c of tints()) [full.r, full.g, full.b].forEach((f, j) => (f < 1 ? expect((1 - c[j]) / (1 - f)).toBeCloseTo(0.5, 4) : expect(c[j]).toBe(1)));
    // (held for its letters: none of it)
    const held = await shade({ shown: two(0.05), atoms: new Set([1, 2]), bonds: new Set([3]), sizes: new Map([[1, 0.05], [2, 0.05]]), held: new Set([1, 2]) });
    for (let i = 0; i < 90; i++) await held.frame();
    for (const c of held.tints()) expect(c).toEqual([1, 1, 1]);
  });
  it("is as small as its atoms are drawn, at once: no disc at its whole size around a structure a twentieth of it", async () => {
    const { committed } = await shade({ shown: two(0.05), atoms: new Set([1, 2]), bonds: new Set([3]), sizes: new Map([[1, 0.05], [2, 0.05]]) });
    // (in the commit that brings it, before any frame of the canvas: written as the drawing it stands by is)
    expect(committed.discs).toEqual([
      { x: 0, k: 0.05 },
      { x: 0.065, k: 0.05 },
    ]);
  });
  it("comes to its whole size with the structure", async () => {
    const { committed, again } = await shade({ shown: two(0.05), atoms: new Set([1, 2]), bonds: new Set([3]), sizes: new Map([[1, 0.05], [2, 0.05]]) });
    await again({ shown: two(1), atoms: new Set([1, 2]), bonds: new Set([3]) });
    expect(committed.discs).toEqual([
      { x: 0, k: 1 },
      { x: 1.3, k: 1 },
    ]);
  });
  it("fades when let go on the way, as any part does - only a part of a structure that has left the page goes at once", async () => {
    const growing = await shade({ shown: two(0.5), atoms: new Set([1, 2]), bonds: new Set([3]), sizes: new Map([[1, 0.5], [2, 0.5]]) });
    await growing.frame();
    await growing.again({ shown: two(0.5), atoms: new Set(), bonds: new Set(), sizes: new Map([[1, 0.5], [2, 0.5]]) });
    await growing.frame();
    expect(growing.discs()).toHaveLength(2);
    const leaving = await shade({ shown: two(0.5), atoms: new Set([1, 2]), bonds: new Set([3]), sizes: new Map([[1, 0.5], [2, 0.5]]), gone: new Set([1, 2]) });
    await leaving.frame();
    await leaving.again({ shown: two(0.5), atoms: new Set(), bonds: new Set(), sizes: new Map([[1, 0.5], [2, 0.5]]), gone: new Set([1, 2]) });
    await leaving.frame();
    expect(leaving.discs()).toHaveLength(0);
  });
  it("of atoms deleted while the drawing goes over goes as they do: with them into the atom that stays, as strong as there is way left, and in no time of its own", async () => {
    const { discs, tints, frame, again } = await shade({ shown: two(1), atoms: new Set([1, 2]), bonds: new Set([3]) });
    for (let i = 0; i < 90; i++) await frame();
    const full = new THREE.Color(SELECTION_SHADE);
    const strength = () => tints().map((c) => (1 - c[0]) / (1 - full.r));
    expect(strength()).toEqual([expect.closeTo(1, 4), expect.closeTo(1, 4)]);
    // (the second drawn back into the first, which is no longer selected: that one's shade goes as any let go)
    const left = { atoms: [two(1).atoms[0]], bonds: [] } as unknown as Model;
    for (const e of [0.2, 0.6]) {
      await again({ shown: left, atoms: new Set(), bonds: new Set(), goes: { e, at: new Map([[2, { x: 1.3 * (1 - e), y: 0.75 * (1 - e), into: 1 }]]) } });
      expect(discs()[1].x).toBeCloseTo(1.3 * (1 - e), 3);
      expect(strength()[1]).toBeCloseTo(1 - e, 4);
      const before = strength()[1];
      await frame(0.05);
      expect(strength()[strength().length - 1]).toBeCloseTo(before, 4);
    }
    await again({ shown: left, atoms: new Set(), bonds: new Set() });
    expect(discs().filter((d) => d.x > 0.1)).toEqual([]);
  });
  it("of a structure that has left the page goes in the commit that takes its last step off the drawing: not a frame on its own after its lines", async () => {
    const leaving = await shade({ shown: two(0.13), atoms: new Set([1, 2]), bonds: new Set([3]), sizes: new Map([[1, 0.13], [2, 0.13]]), gone: new Set([1, 2]) });
    await leaving.frame();
    expect(leaving.committed.discs).toHaveLength(2);
    // (its way out over: nothing of it in the model, nor in the drawing)
    await leaving.again({ shown: { atoms: [], bonds: [] } as unknown as Model, atoms: new Set(), bonds: new Set() });
    expect(leaving.committed.discs).toHaveLength(0);
  });
});

/** How far each disc is coloured, 0 (the page) to 1 (the whole shade), by where it stands. */
function strengths(scene: THREE.Scene): Map<number, number> {
  const out = new Map<number, number>();
  const at = new THREE.Matrix4();
  const c = new THREE.Color();
  const white = new THREE.Color("#ffffff");
  const whole = new THREE.Color(SELECTION_SHADE);
  scene.traverse((o) => {
    const m = o as THREE.InstancedMesh;
    if (!m.isInstancedMesh || !(m.geometry instanceof THREE.CircleGeometry)) return;
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, at);
      m.getColorAt(i, c);
      out.set(at.elements[12], (white.r - c.r) / (white.r - whole.r));
    }
  });
  return out;
}

describe("the shade of a structure a long press took", () => {
  const four = (dx: number): Model =>
    ({
      atoms: [0, 1, 2, 3].map((id) => ({ id, x: id * 2 + dx, y: 0, el: "C" })),
      bonds: [0, 1, 2].map((id) => ({ id: 10 + id, a: id, b: id + 1, order: 1 })),
    }) as unknown as Model;
  const none = { atoms: new Set<number>(), bonds: new Set<number>() };
  const all = { atoms: new Set([0, 1, 2, 3]), bonds: new Set([10, 11, 12]) };

  it("spreads from the atom pressed on, the farthest last, going with a drag begun meanwhile", async () => {
    let now = 5000;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    try {
      const { scene, give, frame } = await held({ shown: four(0), ...none, spread: null });
      // (the long press done: the whole structure selected, and no part of its shade there yet)
      await give({ shown: four(0), ...all, spread: spreadAlongBonds(four(0), 0) });
      expect([...strengths(scene()).values()]).toEqual([0, 0, 0, 0]);
      const first = new Map<number, number>();
      for (let i = 0; i <= 12; i++) {
        // (dragged 1 to the right after the fourth frame)
        const dx = i > 4 ? 1 : 0;
        if (i === 5) await give({ shown: four(1), ...all, spread: last() });
        await frame();
        const s = strengths(scene());
        expect(s.size).toBe(4);
        for (const id of [0, 1, 2, 3]) if (!first.has(id) && s.get(id * 2 + dx)! > 0.99) first.set(id, i);
        if (i === 5) expect(s.get(7)).toBe(0);
        now += 16;
      }
      expect([...first.keys()]).toEqual([0, 1, 2, 3]);
      expect(first.get(0)).toBeLessThan(first.get(1)!);
      expect(first.get(2)).toBeLessThan(first.get(3)!);
      expect(first.get(3)).toBe(10);
    } finally {
      clock.mockRestore();
    }
  });

  let kept: Props["spread"];
  const last = () => kept;
  async function held(props: Props) {
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    const scene = () => (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState().scene;
    const give = async (p: Props) => {
      kept = p.spread;
      await act(async () => root.render(<SelectionShade2D {...p} />));
    };
    await act(async () => void (await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true })));
    await give(props);
    mounted.push(async () => act(async () => root.unmount()));
    let t = 1;
    return { scene, give, frame: async () => act(async () => advance((t += 0.016))) };
  }
});
