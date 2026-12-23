/**
 * *Show all conformers* on the page (Molecules3D, Molecule3DView): the
 * molecule's other conformers come with it from the store's own switch, the
 * one it stands in left out of them - and none left out while it is on its
 * way to another - and go again. Drawn into a scene without WebGL; what is
 * drawn read off the scene.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { ALIKE, LARGEST_SHARE, strengthsOf } from "../utils/together3d";
import Molecules3D from "./Molecules3D";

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
  const element = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: none, getPixelRatio: () => 1, shadowMap: {}, domElement: element, xr: { enabled: false, addEventListener: none, removeEventListener: none } }, handler);
}

/** Water, its second hydrogen swung further in each of three frames. */
const water: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "O", x: 0, y: 0, z: 0 },
    { el: "H", x: 0.96, y: 0, z: 0 },
    { el: "H", x: -0.24, y: 0.93, z: 0 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 0, a2: 2, order: 1 },
  ],
  at: { x: 0, y: 0 },
  frames: [
    [0, 0, 0, 0.96, 0, 0, -0.48, 0.83, 0],
    [0, 0, 0, 0.96, 0, 0, -0.68, 0.68, 0],
  ],
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The page with this one molecule on it: its store, its id, frames going by, and how strong each frame's balls are drawn - none, nothing of theirs there. */
async function page(molecule: Omit<Molecule3D, "id">) {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => addMolecule3d(d, molecule));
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
  const frames = async (n: number) => {
    for (let k = 0; k < n; k++) {
      clock += 1000 / 60;
      await act(async () => state.advance(clock));
    }
  };
  const strengths = () => {
    let found: number[] = [];
    state.scene.traverseVisible((o) => {
      const m = o as THREE.InstancedMesh;
      const at = m.isInstancedMesh && m.count && m.instanceColor ? m.geometry.getAttribute("paleStrength") : null;
      if (at) found = Array.from({ length: m.count / 3 }, (_, j) => +(at.array[3 * j] as number).toFixed(3));
    });
    return found;
  };
  return { store, id, frames, strengths };
}

describe("a molecule's conformers together, on the page", () => {
  it("come as they are asked for, all but the one shown; stepping, the one it leaves and the one it goes to are both there until it stands in that; and go", async () => {
    const { store, id, frames, strengths } = await page(water);
    await frames(5);
    expect(strengths()).toEqual([]);
    await act(async () => store.getState().setOverlay3d(id, true));
    await frames(40);
    expect(strengths()).toEqual([0, ALIKE, ALIKE]);
    await act(async () => store.getState().setFrame3d(id, 2));
    await frames(2);
    expect(strengths()).toEqual([ALIKE, ALIKE, ALIKE]);
    await frames(120);
    expect(strengths()).toEqual([ALIKE, ALIKE, 0]);
    await act(async () => store.getState().setOverlay3d(id, false));
    await frames(60);
    expect(strengths()).toEqual([]);
  });

  it("each as strong as the share its chip says, asked so of this molecule; as is usual again, asked no more", async () => {
    const shares = [0.5, 0.25, 0.25];
    const { store, id, frames, strengths } = await page({ ...water, conformerSet: true, shares });
    await act(async () => store.getState().setOverlay3d(id, true));
    await frames(40);
    const usual = [0, ...Array.from(strengthsOf(3, shares)).slice(1)].map((v) => +v.toFixed(3));
    expect(strengths()).toEqual(usual);
    await act(async () => store.getState().setOverlayByShare3d(id, true));
    await frames(40);
    expect(strengths()).toEqual([0, LARGEST_SHARE / 2, LARGEST_SHARE / 2]);
    await act(async () => store.getState().setOverlayByShare3d(id, false));
    await frames(40);
    expect(strengths()).toEqual(usual);
  });
});
