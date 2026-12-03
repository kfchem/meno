/**
 * A molecule in Sticks - whose double bond to a lone atom curves in to it (utils/stickBend), its lines drawn apart - keeps those
 * lines where they are once its sticks are made rounder for their size on the screen (utils/largeDrawing `stickSegmentsFor`):
 * each as thick as a double bond's line, its ends at its two atoms, standing off them as far as the bond's lines stand apart.
 * Drawn into a scene without WebGL; what is drawn read off the scene itself.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { DEFAULT_STYLE_3D_CHOICE, style3dOf, withRole } from "../../../../lib/chem/style3d";
import { bondLines, WORLD_PER_ANGSTROM } from "../utils/molecule3d";
import Molecules3D from "./Molecules3D";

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

// (an acetamide: a methyl, a carbonyl - its oxygen a lone atom - and the nitrogen with its hydrogen; written for this test)
const acetamide: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "C", x: -1.5, y: 0, z: 0 },
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "O", x: 0.61, y: 1.06, z: 0 },
    { el: "N", x: 0.67, y: -1.16, z: 0 },
    { el: "H", x: 0.17, y: -2.04, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 2 },
    { a1: 1, a2: 3, order: 1 },
    { a1: 3, a2: 4, order: 1 },
  ],
  at: { x: 0, y: 0 },
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Each instance of `mesh`: where its stick's two ends are, and its radius. */
function sticksOf(mesh: THREE.InstancedMesh): { a: THREE.Vector3; b: THREE.Vector3; r: number }[] {
  const m = new THREE.Matrix4();
  return Array.from({ length: mesh.count }, (_, k) => {
    mesh.getMatrixAt(k, m);
    const along = new THREE.Vector3(0, 0.5, 0).applyMatrix4(m);
    const back = new THREE.Vector3(0, -0.5, 0).applyMatrix4(m);
    const r = new THREE.Vector3().setFromMatrixColumn(m, 0).length();
    return { a: back, b: along, r };
  });
}

describe("a double bond curving in to a lone atom, in Sticks", () => {
  it("keeps its lines at their atoms, as thick as a double bond's line, once its sticks are made rounder for the screen", async () => {
    vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 2 });
    vi.stubGlobal("requestAnimationFrame", () => 0);
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    // (Sticks its primary, space-filling its secondary - drawn in its primary)
    const style = style3dOf(withRole(DEFAULT_STYLE_3D_CHOICE, "primary", "licorice"));
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    doc.edit("add", (d) => addMolecule3d(d, acetamide));
    const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
    const root = createRoot(canvas);
    await act(async () => {
      // (close up, as a molecule is seen on the page: its sticks many pixels across, wanting more segments than they start with)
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
    // (frames, React drawing the page between them, as it is; the molecule standing still once placed)
    for (let k = 0; k < 120; k++) {
      clock += 1000 / 30;
      state.advance(clock);
      await act(async () => undefined);
    }
    const meshes: THREE.InstancedMesh[] = [];
    state.scene.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && meshes.push(o as THREE.InstancedMesh)));
    // (the sticks of the lines that curve, drawn apart; and the straight ones, made rounder too)
    const bent = meshes.find((o) => o.geometry.getAttribute("stickBend") && o.material instanceof THREE.MeshStandardMaterial);
    const straight = meshes.find((o) => o.count === 5 && o.material instanceof THREE.MeshStandardMaterial && o.geometry instanceof THREE.CylinderGeometry && !o.geometry.getAttribute("stickBend"));
    expect(bent, "the sticks that curve").toBeDefined();
    expect(straight, "the straight sticks").toBeDefined();
    expect((straight!.geometry as THREE.CylinderGeometry).parameters.radialSegments, "made rounder for the screen").toBeGreaterThan(8);
    expect((bent!.geometry as THREE.CylinderGeometry).parameters.radialSegments, "made rounder for the screen").toBeGreaterThan(8);

    // what they should be: the double bond's two lines - the molecule's places about its centre, in the page's units, as the view keeps them
    const places = Float32Array.from(acetamide.atoms.flatMap((a) => [a.x, a.y, a.z]));
    const centre = [0, 1, 2].map((j) => acetamide.atoms.reduce((s, a) => s + [a.x, a.y, a.z][j], 0) / acetamide.atoms.length);
    for (let i = 0; i < places.length; i++) places[i] = (places[i] - centre[i % 3]) * WORLD_PER_ANGSTROM;
    const r = style.primary.bondRadius * WORLD_PER_ANGSTROM;
    const ends = acetamide.atoms.map((_, i) => (i === 2 ? ("curve" as const) : null));
    const want = bondLines(acetamide as Molecule3D, places, r, ends).filter((l) => l.bend);
    expect(want).toHaveLength(2);

    const drawn = sticksOf(bent!);
    expect(drawn).toHaveLength(2);
    const atom = (i: number) => new THREE.Vector3(places[3 * i], places[3 * i + 1], places[3 * i + 2]);
    drawn.forEach((s, k) => {
      // (as thick as the bond's line, not the stick of a unit)
      expect(s.r, `line ${k}'s radius`).toBeCloseTo(want[k].r, 4);
      // (its ends where the line's are: at the carbonyl carbon and at the oxygen, off each by the line's offset)
      expect(s.a.distanceTo(want[k].a), `line ${k}'s end at the carbon`).toBeLessThan(1e-4);
      expect(s.b.distanceTo(want[k].b), `line ${k}'s end at the oxygen`).toBeLessThan(1e-4);
      expect(s.a.distanceTo(atom(1)), `line ${k} beside the carbon`).toBeCloseTo(want[k].bend!.by.length(), 4);
      expect(s.b.distanceTo(atom(2)), `line ${k} beside the oxygen`).toBeCloseTo(want[k].bend!.by.length(), 4);
    });
  });
});
