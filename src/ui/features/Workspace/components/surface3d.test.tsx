/**
 * A molecule's surface (Surface3D) from one value, grid or colouring to another, on a scene drawn into no WebGL and frames counted by hand:
 * what is asked of its worker, what is a step and what a hand's, and that no frame waits for its shader. (Its way: ../utils/surfaceShape.)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, extend, type RootState } from "@react-three/fiber";
import type { Grid } from "../../../../lib/calc/results";
import { COLOURED_OPACITY, SURFACE_OPACITY } from "../utils/surfaceMesh";
import { between, isWay, type Drawn, type Seen, type Shape } from "../utils/surfaceWay";
import Surface3D from "./Surface3D";

/** A grid as the worker is asked for it. */
type Of = { of: Grid };
type Asked = { seen: Seen<Of>; give: () => Promise<void> };
const worker = vi.hoisted(() => ({ asked: [] as unknown[], byHand: false }));
vi.mock("../utils/surfaces", () => ({
  placedGrid: (of: Grid) => ((of as { placed?: Of }).placed ??= { of }),
  // (each surface a triangle at the height of its value; one between two grids', at how far it is gone)
  surfaceSeen: (seen: Seen<Of>) =>
    new Promise<Drawn>((done) => {
      const value = (s: Seen<Of>): number => (!s ? 1 : !isWay(s) ? s.iso : between(value(s.was), s.is?.iso ?? 1, s.e));
      const [z, one] = [value(seen), !isWay(seen) || !seen.is || !seen.was || (!isWay(seen.was) && seen.was.grid === seen.is.grid)];
      const drawn: Drawn = { positions: Float32Array.of(0, 0, z, 1, 0, z, 0, 1, z), normals: new Float32Array(9), colours: new Float32Array(9), index: Uint32Array.of(0, 1, 2), split: 3, drawsIn: 1, ...(one ? { iso: z } : {}) };
      worker.asked.push({ seen, give: () => act(async () => done(drawn)) });
      if (!worker.byHand) done(drawn);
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
beforeEach(() => {
  asked.length = 0;
  worker.byHand = false;
});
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
    /** What is drawn: its value and how strong it is; none, nothing. */
    drawn: () => {
      const m = mesh();
      if (!m?.visible) return null;
      return [+m.geometry.getAttribute("position").array[2].toFixed(4), (m.material as THREE.Material).opacity];
    },
    mesh,
  };
}
/** A page whose surface stands at 0.05. */
async function standing() {
  const p = await page();
  await p.show(GRID, 0.05);
  await p.frames(2);
  await p.ready();
  await p.frames(16);
  expect(p.drawn()).toEqual([0.05, SURFACE_OPACITY]);
  asked.length = 0;
  return p;
}
const last = () => asked[asked.length - 1].seen;

describe("a molecule's surface on the page", () => {
  it("is not drawn before its shader is there, which is asked for with it, and then grows to its value", async () => {
    const p = await page();
    await p.show(GRID, 0.05);
    // (its first frame has the choosing itself to do)
    await p.frames();
    expect(p.compileAsync).not.toHaveBeenCalled();
    await p.frames(20);
    expect(p.compileAsync).toHaveBeenCalledTimes(1);
    expect(p.drawn()).toBeNull();
    await p.ready();
    await p.frames();
    expect(p.drawn()![0]).toBeGreaterThan(0.9);
    await p.frames(11);
    expect(p.drawn()![0]).toBeGreaterThan(0.05);
    await p.frames(2);
    expect(p.drawn()).toEqual([0.05, SURFACE_OPACITY]);
  });

  it("stays as it was till a shape of its way is worked out, then goes there by its shape, as strong as it is", async () => {
    const p = await standing();
    worker.byHand = true;
    await p.show(GRID, 0.02);
    await p.frames(5);
    expect(p.drawn()).toEqual([0.05, SURFACE_OPACITY]);
    worker.byHand = false;
    await asked[0].give();
    const way = [];
    for (let k = 0; k < 14; k++) {
      await p.frames();
      way.push(p.drawn()!);
    }
    expect(way[0][0]).toBeLessThan(0.05);
    expect(way[0][0]).toBeGreaterThan(0.045);
    for (let k = 1; k < 13; k++) expect(way[k][0]).toBeLessThanOrEqual(way[k - 1][0]);
    expect(way[way.length - 1]).toEqual([0.02, SURFACE_OPACITY]);
    expect(new Set(way.map((w) => w[1]))).toEqual(new Set([SURFACE_OPACITY]));
  });

  it("follows a hand on its slider at once, and goes there again for a step after it", async () => {
    const p = await standing();
    await p.show(GRID, 0.02, { held: (iso: number) => iso === 0.02 });
    await p.frames();
    expect(p.drawn()![0]).toBe(0.02);
    await p.show(GRID, 0.03);
    await p.frames();
    expect(p.drawn()![0]).toBeLessThan(0.021);
  });

  it("goes over to another grid's, and to another colouring, though a hand had dragged the slider to the value it has", async () => {
    const p = await standing();
    await p.show(GRID, 0.02, { held: (iso: number) => iso === 0.02 });
    await p.frames(2);
    const other = { ...GRID, placed: undefined };
    await p.show(other, 0.02);
    await p.frames();
    expect(isWay(last())).toBe(true);
    await p.frames(14);
    expect(last()).toMatchObject({ grid: { of: other }, iso: 0.02 });
    await p.show(other, 0.02, { colour: { grid: GRID, from: -1, to: 1 } });
    await p.frames(7);
    expect(p.drawn()![1]).toBeGreaterThan(SURFACE_OPACITY);
    expect(p.drawn()![1]).toBeLessThan(COLOURED_OPACITY);
    await p.frames(8);
    expect(p.drawn()![1]).toBe(COLOURED_OPACITY);
    expect((last() as Shape<Of>).colour).toMatchObject({ grid: { of: GRID }, from: -1, to: 1 });
  });

  it("asks for both phases of a two-signed grid, and for one where another grid colours it", async () => {
    const p = await page();
    const signed = { ...GRID, signed: true as const, placed: undefined };
    await p.show(signed, 0.05, { atOnce: true });
    expect(last()).toMatchObject({ iso: 0.05, signed: true });
    await p.frames();
    await p.show(signed, 0.05, { colour: { grid: GRID, from: -1, to: 1 } });
    expect(last()).toMatchObject({ iso: 0.05, signed: false });
  });

  it("draws in from the next frame where its grid is gone, though its worker has given nothing, and is then no more", async () => {
    const p = await standing();
    worker.byHand = true;
    const shader = { uniforms: {} as { drawnIn: { value: number } }, vertexShader: "", fragmentShader: "" };
    (p.mesh()!.material as THREE.Material).onBeforeCompile(shader as never, null as never);
    await p.show(null, 0.05);
    await p.frames();
    expect(p.drawn()).toEqual([0.05, SURFACE_OPACITY]);
    expect(shader.uniforms.drawnIn.value).toBeGreaterThan(0.005);
    worker.byHand = false;
    await asked[0].give();
    await p.frames(16);
    expect(p.mesh()).toBeUndefined();
  });

  it("is there whole in a talk, and where the system is asked for less motion, and changes and goes whole", async () => {
    for (const talk of [true, false]) {
      if (!talk) vi.stubGlobal("window", { matchMedia: (q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" }) });
      const p = await page();
      await p.show(GRID, 0.05, { atOnce: talk });
      await p.frames(2);
      await p.ready();
      await p.frames();
      expect(p.drawn()).toEqual([0.05, SURFACE_OPACITY]);
      await p.show(GRID, 0.02);
      await p.frames();
      expect(p.drawn()).toEqual([0.02, SURFACE_OPACITY]);
      await p.show(null, 0.02);
      await p.frames();
      expect(p.drawn()).toBeNull();
    }
    vi.unstubAllGlobals();
  });
});
