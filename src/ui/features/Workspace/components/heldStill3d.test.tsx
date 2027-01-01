/**
 * A molecule in 3D on the page holds still as its atoms and bonds change (Molecule3DView, utils/heldStill): what stays is drawn where it
 * was in every frame, what goes shrinks into what it hung on, and the sticks of a bond of another order part. Drawn into a scene without
 * WebGL; what is drawn read off the scene itself.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf, connectStoreToDocument } from "../store";
import { addMolecule3d, changeMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { DEFAULT_STYLE_3D_CHOICE, style3dOf, type Style3D } from "../../../../lib/chem/style3d";
import Molecules3D from "./Molecules3D";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
/** Whether a pointer's button is held down, as a slider is drawn along. */
const hand = vi.hoisted(() => ({ held: false }));
vi.mock("./buttonHeld", async (actual) => ({ ...(await actual<object>()), buttonHeld: () => hand.held }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing, on a screen of `ratio` device pixels to the pixel, and says as it is given a frame to draw (`drawn`). */
function nothingDrawn(ratio: number, drawn: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = { render: drawn, getPixelRatio: () => ratio, shadowMap: {}, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

// (five atoms in no line, made up for this test: the middle moves whichever goes)
const bent: Omit<Molecule3D, "id"> = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "O", x: 1.4, y: 0.3, z: 0.2 },
    { el: "H", x: -0.6, y: 0.9, z: 0 },
    { el: "H", x: -0.5, y: -0.9, z: 0.4 },
    { el: "H", x: 1.9, y: -0.6, z: 0.1 },
  ],
  bonds: [[0, 1], [0, 2], [0, 3], [1, 4]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
  at: { x: 2, y: 1 },
};

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  hand.held = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The molecule on a page of its own, at rest: its frames, and what is drawn in the last of them. */
async function page(body: Omit<Molecule3D, "id"> = bent, style = style3dOf(DEFAULT_STYLE_3D_CHOICE)) {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 2 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => addMolecule3d(d, body));
  const id = store.getState().molecules3d[0].id;
  const look = { now: () => undefined as void };
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const draw = (by: Style3D) =>
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Molecules3D style={by} />
      </EditorProvider>,
    );
  await act(async () => {
    await root.configure({ gl: nothingDrawn(2, () => look.now()) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 40 } });
    draw(style);
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let clock = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const frames = async (count: number) => {
    for (let k = 0; k < count; k++) {
      clock += 1000 / 60;
      await act(async () => state.advance(clock));
    }
  };
  type Seen = { x: number; y: number; r: number };
  const meshes = (of: "balls" | "sticks") => {
    const found: THREE.InstancedMesh[] = [];
    state.scene.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (mesh.isInstancedMesh && mesh.material instanceof THREE.MeshStandardMaterial && (of === "balls" ? mesh.geometry instanceof THREE.SphereGeometry : mesh.geometry instanceof THREE.CylinderGeometry)) found.push(mesh);
    });
    return found[0];
  };
  /** Each ball or stick as the last frame had it, by its index: read as it is given to be drawn. */
  const last: Record<"balls" | "sticks", Seen[]> = { balls: [], sticks: [] };
  look.now = () => {
    for (const of of ["balls", "sticks"] as const) {
      const mesh = meshes(of);
      if (!mesh) continue;
      mesh.updateWorldMatrix(true, false);
      const m = new THREE.Matrix4();
      last[of] = Array.from({ length: mesh.count }, (_, k) => {
        mesh.getMatrixAt(k, m);
        m.premultiply(mesh.matrixWorld);
        return { x: m.elements[12], y: m.elements[13], r: new THREE.Vector3().setFromMatrixColumn(m, 0).length() };
      });
    }
  };
  const seen = (of: "balls" | "sticks"): Seen[] => last[of];
  /** Where on its ball each atom's number is drawn. */
  const numbers = () => Array.from((meshes("balls").geometry.getAttribute("ballNumberPlace") as THREE.InstancedBufferAttribute).array, (v) => Math.round(v * 1e4) / 1e4);
  await frames(120);
  const styled = (by: Style3D) => act(async () => draw(by));
  return { styled, numbers, doc, store, id, frames, seen, edit: (change: () => void) => act(async () => change()) };
}
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("a molecule in 3D whose atoms change", () => {
  it("holds every atom that stays still in every frame, the one that goes shrinking into the one it hung on; and its undo", async () => {
    const { doc, store, id, frames, seen, edit } = await page();
    const were = seen("balls");
    await edit(() => store.getState().removeParts3d(id, { atoms: [2] }));
    let last = were[2];
    const [, stick] = seen("sticks");
    let thinnest = stick.r;
    for (let f = 0; f < 60; f++) {
      await frames(1);
      const now = seen("balls");
      [0, 1, 3, 4].forEach((k, i) => {
        expect(apart(now[i], were[k]), `atom ${k}, frame ${f}`).toBeLessThan(1e-4);
        expect(now[i].r).toBeCloseTo(were[k].r, 5);
      });
      // (drawn after its own atoms till it has gone - then the four alone)
      if (f === 0) expect(now[4].r).toBeGreaterThan(0.9 * were[2].r);
      if (now[4]) {
        expect(now[4].r).toBeLessThanOrEqual(last.r);
        expect(apart(now[4], were[0])).toBeLessThanOrEqual(apart(last, were[0]) + 1e-6);
        last = now[4];
        thinnest = Math.min(thinnest, ...seen("sticks").map((b) => b.r));
      }
    }
    // (into the atom it hung on, and its bond thinned away with it)
    expect(last.r).toBeLessThan(0.1 * were[2].r);
    expect(apart(last, were[0])).toBeLessThan(0.1 * apart(were[2], were[0]));
    expect(thinnest).toBeLessThan(0.1 * stick.r);
    expect(seen("balls")).toHaveLength(4);
    await edit(() => doc.undo());
    for (let f = 0; f < 60; f++) {
      await frames(1);
      const now = seen("balls");
      [0, 1, 3, 4].forEach((k) => expect(apart(now[k], were[k]), `atom ${k}, frame ${f} of the undo`).toBeLessThan(1e-4));
      if (f === 0) expect(now[2].r).toBeLessThan(0.6 * were[2].r);
    }
    expect(apart(seen("balls")[2], were[2])).toBeLessThan(1e-4);
    expect(seen("balls")[2].r).toBeCloseTo(were[2].r, 5);
  }, measured(1_000));

  it("parts the sticks of a bond of another order from the one there was, and is drawn with its own at rest", async () => {
    const { doc, id, frames, seen, edit } = await page();
    const [was] = seen("sticks");
    const order = (o: number) => edit(() => void doc.edit("order", (d) => changeMolecule3d(d, id, (m) => ({ ...m, bonds: m.bonds.map((b, i) => (i ? b : { ...b, order: o })) }))));
    await order(2);
    const gaps: number[] = [];
    for (let f = 0; f < 60; f++) {
      await frames(1);
      const [a, b] = seen("sticks");
      gaps.push(apart(a, b));
      expect(apart({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, was)).toBeLessThan(1e-4);
    }
    expect(gaps[0]).toBeLessThan(0.5 * gaps[59]);
    gaps.forEach((g, k) => k && expect(g).toBeGreaterThanOrEqual(gaps[k - 1] - 1e-6));
    await order(1);
    await frames(1);
    expect(seen("sticks")).toHaveLength(5);
    await frames(60);
    expect(seen("sticks")).toHaveLength(4);
    expect(apart(seen("sticks")[0], was)).toBeLessThan(1e-4);
    expect(seen("sticks")[0].r).toBeCloseTo(was.r, 5);
  }, measured(1_000));

  it("has each number at rest where a drawing made afresh has it, once atoms deleted are back", async () => {
    // (the numbers of the ball behind stand clear of the one in front of it, which goes and comes back)
    const numbered = { ...bent, atoms: bent.atoms.map((a, i) => (i === 3 ? { ...a, x: -0.15, y: -0.55, z: 0.9 } : a)), atomNumbers: { kind: "order" as const } };
    const { doc, store, id, frames, numbers, edit } = await page(numbered);
    const were = numbers();
    expect(were.some((v, i) => i % 4 < 2 && Math.abs(v) > 0.05), "one of them moved off its ball's middle").toBe(true);
    await edit(() => store.getState().removeParts3d(id, { atoms: [0, 2, 3] }));
    await frames(60);
    await edit(() => doc.undo());
    await frames(120);
    expect(numbers()).toEqual(were);
  }, measured(1_000));
});

/** A page's styles in 3D with `id` its primary, changed by `look`. */
const styleOf = (id: string, look: object = {}) => style3dOf({ ...DEFAULT_STYLE_3D_CHOICE, primary: id, secondary: id === "space" ? "balls" : "space", looks: { [id]: look } });

describe("a molecule in 3D whose style is chosen", () => {
  it("has its balls and its sticks go over to the style's together, none of it in one frame; and another chosen on the way, on from there", async () => {
    const { styled, frames, seen } = await page();
    const [balls, sticks] = [seen("balls"), seen("sticks")];
    await styled(styleOf("space"));
    const larger = [balls[0].r];
    const thinner = [sticks[0].r];
    for (let f = 0; f < 60; f++) {
      await frames(1);
      larger.push(seen("balls")[0].r);
      thinner.push(seen("sticks")[0]?.r ?? 0);
    }
    const whole = larger[60] - larger[0];
    expect(whole).toBeGreaterThan(2 * larger[0]);
    expect(thinner[60]).toBeLessThan(1e-6);
    for (let f = 1; f <= 60; f++) {
      expect(larger[f], `the ball in frame ${f}`).toBeGreaterThanOrEqual(larger[f - 1]);
      expect((larger[f] - larger[f - 1]) / whole, `the ball in frame ${f}`).toBeLessThan(0.25);
      expect(thinner[f], `the stick in frame ${f}`).toBeLessThanOrEqual(thinner[f - 1]);
      expect((thinner[f - 1] - thinner[f]) / thinner[0], `the stick in frame ${f}`).toBeLessThan(0.25);
    }
    // (at rest as a drawing made in that style has it)
    expect(seen("balls").map((b) => b.r / larger[60])).toEqual((await page(bent, styleOf("space"))).seen("balls").map((b) => expect.closeTo(b.r / larger[60], 5)));
    await styled(styleOf("licorice"));
    await frames(4);
    const midway = seen("balls")[0].r;
    expect(midway).toBeLessThan(larger[60]);
    await styled(styleOf("space"));
    await frames(1);
    expect(Math.abs(seen("balls")[0].r - midway) / whole).toBeLessThan(0.25);
  }, measured(1_500));

  it("follows the hand that holds a slider of the style, whole in the next frame", async () => {
    const { styled, frames, seen } = await page();
    const [ball, stick] = [seen("balls")[0].r, seen("sticks")[0].r];
    hand.held = true;
    const { ballScale, bondRadius } = styleOf("balls").primary;
    await styled(styleOf("balls", { ballScale: 1.5 * ballScale, bondRadius: 1.5 * bondRadius }));
    await frames(1);
    expect(seen("balls")[0].r / ball).toBeCloseTo(1.5, 5);
    expect(seen("sticks")[0].r / stick).toBeCloseTo(1.5, 5);
  });
});
