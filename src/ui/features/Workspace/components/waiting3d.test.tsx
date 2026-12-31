/**
 * A molecule in 3D a conversation made or changed, its changes waiting to be kept or discarded (docs/CONVERSATIONS.md, *Keep and
 * Discard*), drawn as 2D draws a change that waits: the molecule at full strength, the change shown by the light under it - the
 * selection's (docs/LOOK.md, *Highlights*) - eased in, and out once kept. Faint is only for what a change deletes, and a conversation
 * deletes no molecule in 3D: those are the person's to delete. Drawn into a scene without WebGL; what is drawn read off the scene itself.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { EditorState, Molecule3D } from "../store/types";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import Molecules3D from "./Molecules3D";
import { OVER_PAGE } from "./Molecule3DView";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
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
  const own = { render: none, getPixelRatio: () => 1, shadowMap: {}, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

/** 2-Chloroethanol, its heavy atoms in a plane: nine atoms, eight bonds. */
const chloroethanol: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "Cl", x: 0, y: 0, z: 0 },
    { el: "C", x: 1.458, y: 1.022, z: 0 },
    { el: "C", x: 2.703, y: 0.15, z: 0 },
    { el: "O", x: 3.866, y: 0.965, z: 0 },
    { el: "H", x: 1.458, y: 1.651, z: 0.89 },
    { el: "H", x: 1.458, y: 1.651, z: -0.89 },
    { el: "H", x: 2.703, y: -0.479, z: 0.89 },
    { el: "H", x: 2.703, y: -0.479, z: -0.89 },
    { el: "H", x: 4.652, y: 0.414, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 2, a2: 3, order: 1 },
    { a1: 1, a2: 4, order: 1 },
    { a1: 1, a2: 5, order: 1 },
    { a1: 2, a2: 6, order: 1 },
    { a1: 2, a2: 7, order: 1 },
    { a1: 3, a2: 8, order: 1 },
  ],
  at: { x: 0, y: 0 },
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** What the scene shows of the molecule: its balls (atoms' mesh) and the light round them (the atoms' hull, drawn under them). */
function partsOf(scene: THREE.Object3D) {
  const meshes: THREE.InstancedMesh[] = [];
  scene.traverse((o) => void ((o as THREE.InstancedMesh).isInstancedMesh && meshes.push(o as THREE.InstancedMesh)));
  const balls = meshes.find((m) => m.renderOrder === OVER_PAGE && m.material instanceof THREE.MeshStandardMaterial && m.count === chloroethanol.atoms.length)!;
  const sticks = meshes.find((m) => m.renderOrder === OVER_PAGE && m.material instanceof THREE.MeshStandardMaterial && m !== balls)!;
  // (the first drawn under the molecule: its atoms' hull - the ribbon's comes first only where a chain is drawn as one)
  const hull = meshes.find((m) => m.renderOrder === OVER_PAGE - 1)!;
  return { balls, sticks, hull };
}

const last = <T,>(xs: readonly T[]): T => xs[xs.length - 1];

const scaleAt = (mesh: THREE.InstancedMesh, i: number) => {
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixScale(m).x;
};

/** How the molecule is drawn now: how much of it is seen (its balls' and sticks' opacity); and its light - shown or not, how wide round the Cl ball, its colour. */
function drawn(scene: THREE.Object3D) {
  const { balls, sticks, hull } = partsOf(scene);
  const seen = (balls.material as THREE.Material).opacity;
  const sticksSeen = (sticks.material as THREE.Material).opacity;
  const colour = (hull.material as THREE.MeshBasicMaterial).color.getHexString();
  return { seen, sticksSeen, lit: hull.visible, wide: hull.visible ? scaleAt(hull, 0) - scaleAt(balls, 0) : 0, colour };
}

/** The page with chloroethanol on it in 3D, drawn a frame at a time, each a sixtieth of a second after the last. */
async function page() {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => addMolecule3d(d, chloroethanol));
  const id = store.getState().molecules3d[0].id;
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
  /** `k` frames drawn; how it is drawn after each. */
  const frames = async (k: number) => {
    const out: ReturnType<typeof drawn>[] = [];
    for (let i = 0; i < k; i++) {
      clock += 1000 / 60;
      // (the frame's time in seconds, as the frame loop gives it: a sixtieth of a second since the last)
      state.advance(clock / 1000);
      out.push(drawn(state.scene));
      await act(async () => undefined);
    }
    return out;
  };
  /** A conversation's change waiting on it (its turn's `lit`), or none - kept or discarded. */
  const waits = async (on: boolean) =>
    act(async () => void store.setState({ talking: on ? { 7: { running: false, lit: { atoms: [], bonds: [], molecules3d: [id] } } } : {} } as unknown as Partial<EditorState>));
  const selects = async (on: boolean) => act(async () => void store.setState({ sel3d: new Set(on ? [id] : []) } as unknown as Partial<EditorState>));
  await frames(30);
  return { frames, waits, selects };
}

describe("a molecule in 3D a conversation's change waits on", () => {
  it("is drawn at full strength, every frame, the change waiting and once it is kept", async () => {
    const p = await page();
    const before = await p.frames(1);
    expect(before[0]).toMatchObject({ seen: 1, sticksSeen: 1, lit: false });
    await p.waits(true);
    const waiting = await p.frames(60);
    // (measured: 1 in each of the 60 frames - never faint, nor going faint)
    expect(waiting.map((f) => f.seen)).toEqual(Array(60).fill(1));
    expect(waiting.map((f) => f.sticksSeen)).toEqual(Array(60).fill(1));
    await p.waits(false);
    const kept = await p.frames(60);
    expect(kept.map((f) => f.seen)).toEqual(Array(60).fill(1));
    expect(kept.map((f) => f.sticksSeen)).toEqual(Array(60).fill(1));
  });

  it("is lit under it as a selected one is: the selection's light, as wide and of its colour", async () => {
    const p = await page();
    await p.waits(true);
    const waiting = last(await p.frames(60));
    await p.waits(false);
    await p.frames(60);
    await p.selects(true);
    const selected = last(await p.frames(60));
    expect(waiting.lit).toBe(true);
    expect(waiting.wide).toBeGreaterThan(0);
    expect(waiting.wide).toBeCloseTo(selected.wide, 9);
    expect(waiting.colour).toBe(selected.colour);
    // (measured: white blended 0.27 of the way to the highlight, #1e90ff)
    expect(waiting.colour).toBe("dee8ff");
  });

  it("is lit eased: in over frames as the change comes to wait, and out over frames once it is kept - never at a jump", async () => {
    const p = await page();
    await p.waits(true);
    const coming = await p.frames(40);
    const full = last(coming).wide;
    // (each frame a sixtieth of a second nearer, by a time constant of 0.07 s: a fifth of the way in the first - measured 0.2119 -
    //  and wider every frame till there)
    expect(coming[0].lit).toBe(true);
    expect(coming[0].wide / full).toBeCloseTo(1 - Math.exp(-1 / 60 / 0.07), 3);
    expect(coming[0].wide / full).toBeCloseTo(0.2119, 4);
    for (let k = 1; k < 10; k++) expect(coming[k].wide).toBeGreaterThan(coming[k - 1].wide);
    expect(coming[0].colour).not.toBe(last(coming).colour);
    await p.waits(false);
    const going = await p.frames(40);
    // (as much less each frame: four fifths of it left after the first - measured 0.7881 - and gone, not shown, at the end)
    expect(going[0].lit).toBe(true);
    // (out evenly: by the same share in each frame, over 0.168 s)
    expect(going[0].wide / full).toBeCloseTo(1 - 1 / 60 / 0.168, 3);
    expect(going[0].wide / full).toBeCloseTo(0.9008, 4);
    for (let k = 1; k < 10; k++) expect(going[k].wide).toBeLessThan(going[k - 1].wide);
    expect(last(going).lit).toBe(false);
  });
});
