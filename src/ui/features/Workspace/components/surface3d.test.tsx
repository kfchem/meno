/**
 * A molecule's surface (Surface3D) from one value, grid or colouring to another, on a scene drawn into no WebGL and frames counted by hand:
 * what stands while the next is worked out, what is a step and what a hand's, and that no frame waits for its shader.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, extend, type RootState } from "@react-three/fiber";
import type { Grid } from "../../../../lib/calc/results";
import type { Mesh } from "../utils/isosurface";
import { SURFACE_OPACITY } from "../utils/surfaceMesh";
import Surface3D from "./Surface3D";

type Asked = { grid: Grid; iso: number; give: () => Promise<void> };
const worker = vi.hoisted(() => ({ asked: [] as unknown[] }));
vi.mock("../utils/surfaces", () => ({
  // (each surface a triangle at the height of its value)
  surfaceOf: (grid: Grid, _centre: unknown, iso: number) =>
    new Promise<{ plus: Mesh; minus: null }>((done) => {
      const mesh = { positions: Float32Array.of(0, 0, iso, 1, 0, iso, 0, 1, iso), normals: new Float32Array(9) };
      worker.asked.push({ grid, iso, give: () => act(async () => done({ plus: mesh, minus: null })) });
    }),
}));
const asked = worker.asked as Asked[];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

function nothingDrawn(compileAsync: () => Promise<unknown>): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy({ compileAsync, render: none, getPixelRatio: () => 1, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const GRID = { origin: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], counts: [2, 2, 2], values: "" } as Grid;
const gone: (() => Promise<void>)[] = [];
beforeEach(() => void (asked.length = 0));
afterEach(async () => {
  for (const f of gone.splice(0)) await f();
});

async function page() {
  let compiled!: () => void;
  const compileAsync = vi.fn(() => new Promise<void>((done) => (compiled = done)));
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const how: Partial<Parameters<typeof Surface3D>[0]> = {};
  const show = (grid: Grid | null, iso: number, more: typeof how = {}) =>
    act(async () => void root.render(<Surface3D grid={grid} centre={[0, 0, 0]} iso={iso} plus="#ff0000" minus="#0000ff" renderOrder={7} {...Object.assign(how, more)} />));
  await act(async () => void (await root.configure({ gl: nothingDrawn(compileAsync) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true })));
  gone.push(() => act(async () => void root.unmount()));
  const state = () => (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let now = 0;
  const mesh = () => state().scene.children.find((c): c is THREE.Mesh => c instanceof THREE.Mesh);
  return {
    show,
    compileAsync,
    ready: () => act(async () => compiled()),
    frames: async (n = 1) => {
      for (let i = 0; i < n; i++) await act(async () => advance((now += 1 / 60), true, state()));
    },
    /** What is drawn: each surface's value and how strong it is, farthest first. */
    drawn: () => {
      const m = mesh();
      if (!m?.visible) return [];
      const g = m.geometry;
      const z = g.getAttribute("position").array;
      // (as its shader reads them: by point)
      const u = {} as { layerFrom: { value: number[] }; layerStrength: { value: number[] } };
      const shader = { uniforms: u, vertexShader: "", fragmentShader: "" } as unknown as THREE.WebGLProgramParametersWithUniforms;
      (m.material as THREE.Material).onBeforeCompile(shader, null as never);
      const { layerFrom, layerStrength } = u;
      return Array.from(g.getIndex()!.array.slice(0, g.drawRange.count))
        .filter((_, i) => i % 3 === 0)
        .map((v) => [+z[3 * v + 2].toFixed(3), layerStrength.value[v < layerFrom.value[0] ? 0 : v < layerFrom.value[1] ? 1 : 2]]);
    },
  };
}
/** A page whose surface stands at 0.05, whole. */
async function standing() {
  const p = await page();
  await p.show(GRID, 0.05);
  await asked[0].give();
  await p.frames();
  await p.ready();
  await p.frames(12);
  expect(p.drawn()).toEqual([[0.05, SURFACE_OPACITY]]);
  return p;
}

describe("a molecule's surface on the page", () => {
  it("is not drawn before its shader is there, and then comes from nothing, ten frames long", async () => {
    const p = await page();
    await p.show(GRID, 0.05);
    await asked[0].give();
    await p.frames(20);
    expect(p.compileAsync).toHaveBeenCalledTimes(1);
    expect(p.drawn()).toEqual([]);
    await p.ready();
    await p.frames();
    expect(p.drawn()[0][1]).toBeCloseTo(SURFACE_OPACITY * 0.02317, 4);
    await p.frames(8);
    expect(p.drawn()[0][1]).toBeLessThan(SURFACE_OPACITY);
    await p.frames();
    expect(p.drawn()).toEqual([[0.05, SURFACE_OPACITY]]);
  });

  it("stays as it was till another value's is worked out, then goes over to it", async () => {
    const p = await standing();
    await p.show(GRID, 0.02);
    await p.frames(20);
    expect(p.drawn()).toEqual([[0.05, SURFACE_OPACITY]]);
    await asked[1].give();
    await p.frames(5);
    expect(p.drawn().map((d) => d[0]).sort()).toEqual([0.02, 0.05]);
    for (const [, strength] of p.drawn()) {
      expect(strength).toBeGreaterThan(0.2);
      expect(strength).toBeLessThan(0.45);
    }
    await p.frames(5);
    expect(p.drawn()).toEqual([[0.02, SURFACE_OPACITY]]);
  });

  it("follows a hand on its slider at once, and goes over again for a step after it", async () => {
    const p = await standing();
    const dragged = vi.fn((iso: number) => iso === 0.02);
    await p.show(GRID, 0.02, { held: dragged });
    await asked[1].give();
    await p.frames();
    expect(p.drawn()).toEqual([[0.02, SURFACE_OPACITY]]);
    await p.show(GRID, 0.03);
    await asked[2].give();
    await p.frames();
    expect(p.drawn()).toHaveLength(2);
  });

  it("goes over to another grid's, and to another colouring, though a hand had dragged the slider to the value it has", async () => {
    const p = await standing();
    const dragged = (iso: number) => iso === 0.02;
    await p.show(GRID, 0.02, { held: dragged });
    await asked[1].give();
    await p.frames(2);
    await p.show({ ...GRID }, 0.02);
    await asked[2].give();
    await p.frames();
    expect(p.drawn()).toHaveLength(2);
    await p.frames(11);
    expect(p.drawn()).toHaveLength(1);
    await p.show(asked[2].grid, 0.02, { colour: { grid: GRID, from: -1, to: 1 } });
    await asked[3].give();
    await p.frames();
    expect(p.drawn()).toHaveLength(2);
  });

  it("goes over to another grid's, and fades out where there is none", async () => {
    const p = await standing();
    await p.show({ ...GRID }, 0.04);
    await asked[1].give();
    await p.frames(3);
    expect(p.drawn()).toHaveLength(2);
    await p.frames(9);
    expect(p.drawn()).toEqual([[0.04, SURFACE_OPACITY]]);
    await p.show(null, 0.04);
    await p.frames();
    expect(p.drawn()[0][1]).toBeCloseTo(SURFACE_OPACITY * (1 - 0.02317), 4);
    await p.frames(10);
    expect(p.drawn()).toEqual([]);
  });

  it("draws at most three at once: of those asked for meanwhile, the last comes as they are one", async () => {
    const p = await standing();
    for (const [k, iso] of [0.04, 0.03].entries()) {
      await p.show(GRID, iso);
      await asked[k + 1].give();
      await p.frames(3);
    }
    await p.show(GRID, 0.02);
    await p.show(GRID, 0.01);
    expect(asked).toHaveLength(3);
    await p.frames(8);
    expect(p.drawn()).toEqual([[0.03, SURFACE_OPACITY]]);
    expect(asked.map((a) => a.iso)).toEqual([0.05, 0.04, 0.03, 0.01]);
  });

  it("is there whole in a talk, and changes and goes whole", async () => {
    const p = await page();
    await p.show(GRID, 0.05, { atOnce: true });
    await asked[0].give();
    await p.frames();
    expect(p.drawn()).toEqual([[0.05, SURFACE_OPACITY]]);
    await p.show(GRID, 0.02);
    await asked[1].give();
    await p.frames();
    expect(p.drawn()).toEqual([[0.02, SURFACE_OPACITY]]);
    await p.show(null, 0.02);
    await p.frames();
    expect(p.drawn()).toEqual([]);
  });
});
