/**
 * A forming bond taken off a molecule in 3D (Molecule3DView): its dashes gone, the sticks of the bonds are fewer and made anew, and
 * stand at their atoms at once, with nothing else touched. Drawn into a scene without WebGL; what is drawn read off the scene itself.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecule3d, createWorkspaceDocument, setForming3d } from "../document";
import type { Molecule3D } from "../store/types";
import { DEFAULT_STYLE_3D_CHOICE, style3dOf } from "../../../../lib/chem/style3d";
import { WORLD_PER_ANGSTROM } from "../utils/molecule3d";
import Molecules3D from "./Molecules3D";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing, on a screen of `ratio` device pixels to the pixel. */
function nothingDrawn(ratio: number): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = { render: none, getPixelRatio: () => ratio, shadowMap: {}, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

// (two CH2 beside each other, not bonded; written for this test)
const pair: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "H", x: -0.6, y: 0.9, z: 0 },
    { el: "H", x: -0.6, y: -0.9, z: 0 },
    { el: "C", x: 2.2, y: 0, z: 0 },
    { el: "H", x: 2.8, y: 0.9, z: 0 },
    { el: "H", x: 2.8, y: -0.9, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
    { a1: 3, a2: 4, order: 1 },
    { a1: 3, a2: 5, order: 1 },
  ],
  at: { x: 0, y: 0 },
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a forming bond taken off", () => {
  it("leaves every bond's stick at its two atoms", async () => {
    vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 2 });
    vi.stubGlobal("requestAnimationFrame", () => 0);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    const style = style3dOf(DEFAULT_STYLE_3D_CHOICE);
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    doc.edit("add", (d) => addMolecule3d(d, pair));
    const id = store.getState().molecules3d[0].id;
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    await act(async () => {
      await root.configure({ gl: nothingDrawn(2) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40 } });
      root.render(
        <EditorProvider tabId="t" document={doc}>
          <Molecules3D style={style} />
        </EditorProvider>,
      );
    });
    mounted.push(() => act(async () => void root.unmount()));
    const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
    let clock = performance.now();
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    const frames = async (count: number) => {
      for (let k = 0; k < count; k++) {
        clock += 1000 / 30;
        state.advance(clock);
        await act(async () => undefined);
      }
    };
    /** Each stick drawn: how far it is from the middle of the bond it is nearest to, and its radius. */
    const sticks = () => {
      const meshes: THREE.InstancedMesh[] = [];
      state.scene.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && meshes.push(o as THREE.InstancedMesh)));
      const mesh = meshes.find((o) => o.material instanceof THREE.MeshStandardMaterial && o.geometry instanceof THREE.CylinderGeometry && !o.geometry.getAttribute("stickBend"))!;
      const centre = [0, 1, 2].map((j) => pair.atoms.reduce((t, a) => t + [a.x, a.y, a.z][j], 0) / pair.atoms.length);
      const place = (i: number) => new THREE.Vector3(...[pair.atoms[i].x, pair.atoms[i].y, pair.atoms[i].z].map((v, j) => (v - centre[j]) * WORLD_PER_ANGSTROM));
      const m = new THREE.Matrix4();
      return Array.from({ length: mesh.count }, (_, k) => {
        mesh.getMatrixAt(k, m);
        const at = new THREE.Vector3().setFromMatrixPosition(m);
        return { off: Math.min(...pair.bonds.map((b) => at.distanceTo(place(b.a1).add(place(b.a2)).multiplyScalar(0.5)))), r: new THREE.Vector3().setFromMatrixColumn(m, 0).length() };
      });
    };
    const r = style.primary.bondRadius * WORLD_PER_ANGSTROM;
    const atTheirAtoms = () => {
      const drawn = sticks();
      expect(drawn).toHaveLength(4);
      for (const s of drawn) {
        expect(s.off).toBeLessThan(1e-4);
        expect(s.r).toBeCloseTo(r, 4);
      }
    };
    await frames(120);
    atTheirAtoms();
    await act(async () => doc.edit("forming bond", (d) => setForming3d(d, id, [0, 3], true)));
    await frames(60);
    expect(sticks().length, "the dashes there").toBeGreaterThan(4);
    await act(async () => doc.edit("remove forming bond", (d) => setForming3d(d, id, [0, 3], false)));
    await frames(60);
    // (the dashes kept while they go, then let go of: FORMING_GOES_MS)
    await act(async () => new Promise((done) => setTimeout(done, 1500)));
    await frames(1);
    atTheirAtoms();
  }, measured(1_750));
});
