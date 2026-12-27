/**
 * Superposed structures on the page (Molecules3D, Molecule3DView): each
 * tells the chip they share how low it is drawn - one geometry with
 * nothing of its own to say, too - and the light round one drawn paler
 * stands back, behind it. Drawn into a scene without WebGL.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import type { SuperposedGlide } from "../utils/superposedGlide";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { molecule, moved } from "../../../../lib/chem/superpose.fixtures";
import Molecules3D from "./Molecules3D";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
// (the chip they share: what it is given)
const chip = vi.hoisted(() => ({ given: null as null | { laid: readonly { id: number }[]; glide: unknown } }));
vi.mock("./SuperposedChip3D", () => ({
  default: (p: { laid: readonly { id: number }[]; glide: unknown }) => {
    chip.given = p;
    return null;
  },
}));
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
  const element = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, shadowMap: {}, domElement: element, xr: { enabled: false, addEventListener: none, removeEventListener: none } }, handler);
}

/** 2-Aminoethanol's heavy atoms, one geometry, unnamed. */
const bent = molecule([["O", [1.4, 0.2, -0.4]], ["C", [0, 0, 0]], ["C", [-0.5, 0.3, 1.42]], ["N", [-0.1, -0.8, 2.3]]], [[0, 1, 1], [1, 2, 1], [2, 3, 1]]);

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  chip.given = null;
});

/** The page with two of them on it, not superposed yet. */
async function page() {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => addMolecules3d(d, [bent, moved(bent)].map((s, i) => ({ atoms: s.atoms, bonds: s.bonds, at: { x: 12 * i, y: 0 } }) as Omit<Molecule3D, "id">)));
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Molecules3D style={STYLE_3D} />
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let clock = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const frames = async (n: number) => {
    for (let k = 0; k < n; k++) {
      clock += 1000 / 60;
      await act(async () => state.advance(clock));
    }
  };
  /** Whether the light round a molecule stands back, for each that has one: read off its shader. */
  const back = () => {
    const found = new Set<number>();
    state.scene.traverse((o) => {
      const material = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!material || Array.isArray(material)) return;
      const shader = { vertexShader: THREE.ShaderLib.basic.vertexShader, fragmentShader: THREE.ShaderLib.basic.fragmentShader, uniforms: {} as Record<string, { value: number }> };
      if (material instanceof THREE.MeshBasicMaterial) material.onBeforeCompile(shader as never, undefined as never);
      if (shader.uniforms.stoodBack) found.add(shader.uniforms.stoodBack.value);
    });
    return [...found].sort();
  };
  /** How large each ball is drawn, of each molecule on the page: read off its atoms' mesh. */
  const balls = () => {
    const found: number[][] = [];
    const m = new THREE.Matrix4();
    state.scene.traverse((o) => {
      if (!(o instanceof THREE.InstancedMesh) || !(o.geometry instanceof THREE.SphereGeometry) || o.count !== bent.atoms.length || o.userData.counted === undefined) return;
      found.push(Array.from({ length: o.count }, (_, i) => (o.getMatrixAt(i, m), m.elements[0])));
    });
    return found;
  };
  return { store, frames, back, balls };
}
const lows = () => (chip.given!.glide as SuperposedGlide).lows;

describe("superposed structures, on the page", () => {
  it("show one ball where two lie on each other, the second's gone as it is laid there, eased, and back as they are taken apart", async () => {
    const { store, frames, balls } = await page();
    await frames(5);
    const [one, two] = balls();
    expect(Math.min(...one, ...two)).toBeGreaterThan(0.1);
    await act(async () => void (await store.getState().superpose3d(1, [2])));
    const seen: number[] = [];
    for (let i = 0; i < 90; i++) {
      await frames(1);
      seen.push(balls()[1][0] / two[0]);
    }
    expect(balls()[0]).toEqual(one);
    expect(Math.max(...balls()[1])).toBeLessThan(1e-3);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...seen.map((v, i) => Math.abs(v - (seen[i - 1] ?? 1))))).toBeLessThan(0.5);
    await act(async () => store.getState().separate3d(store.getState().molecules3d[0].superposed!.id));
    await frames(90);
    balls()[1].forEach((r, i) => expect(r).toBeCloseTo(two[i], 3));
  });

  it("tell the chip they share how low each is drawn, though neither has a chip of its own - and again as they are moved", async () => {
    const { store, frames } = await page();
    await frames(3);
    expect(chip.given).toBeNull();
    await act(async () => void (await store.getState().superpose3d(1, [2])));
    await frames(90);
    expect(chip.given!.laid.map((m) => m.id)).toEqual([1, 2]);
    expect([...lows().keys()].sort()).toEqual([1, 2]);
    const before = lows().get(1)!;
    expect(lows().get(2)!.y).toBeCloseTo(before.y, 3);
    const { at } = store.getState().molecules3d[0];
    await act(async () => store.getState().moveMolecules3d([{ id: 1, at: { x: at.x, y: at.y - 10 } }]));
    await frames(120);
    expect(lows().get(1)!.y).toBeCloseTo(before.y - 10, 2);
    expect(lows().get(2)!.y).toBeCloseTo(before.y - 10, 2);
  });

  it("the light round one drawn paler stands back, and round none told apart by colour", async () => {
    const { store, frames, back } = await page();
    await act(async () => void (await store.getState().superpose3d(1, [2])));
    await frames(60);
    expect(back()).toEqual([0]);
    await act(async () => store.getState().tellApart3d(1, true));
    await frames(60);
    // (the first as strong as ever, the other paler)
    expect(back()).toEqual([0, 1]);
    await act(async () => store.getState().tellApart3d(1, false));
    await frames(120);
    expect(back()).toEqual([0]);
  });
});
