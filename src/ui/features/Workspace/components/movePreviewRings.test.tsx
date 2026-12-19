import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { DRAG_DOT_RADIUS_RATIO } from "../utils/dragDots";
import { COLORS } from "../../../theme/colors";
import MovePreview2D from "./MovePreview2D";
import { RING_IN, RING_OUT, easeOutBack, easeOutCubic } from "./ringTiming";

// The rings a drag shows (components/MovePreview2D): at each end of the thin lines it draws - the atoms they run from, and the pointer's -
// coming in as the drag begins, as the ring behind an atom under the pointer does (components/ringTiming), and going out from where they
// were once it ends. Drawn by the page's own frames, which are run here by hand.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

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
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const L = NOMINAL_BOND_LENGTH;
const R = DRAG_DOT_RADIUS_RATIO * L;
const FRAME = 1000 / 60;

/** A page with a chain of three atoms (a - b - c, b in the middle) and the drag's layer; frames run by hand. */
async function page() {
  vi.stubGlobal("window", { addEventListener: () => undefined, removeEventListener: () => undefined, setTimeout, clearTimeout, devicePixelRatio: 1 });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(L, 0, "C");
  const c = st().addAtom(2 * L, 0, "C");
  st().addBond(a, b, 1);
  st().addBond(b, c, 1);
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <MovePreview2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const camera = three.camera as THREE.OrthographicCamera;
  camera.zoom = 40;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) {
      clock += FRAME;
      three.advance(clock);
      await act(async () => undefined);
    }
  };
  const rings = () => {
    let m: THREE.InstancedMesh | undefined;
    three.scene.traverse((o) => {
      if (o.name === "drag rings") m = o as THREE.InstancedMesh;
    });
    const at: { x: number; y: number; size: number }[] = [];
    for (let i = 0; i < (m?.count ?? 0); i++) {
      const mat = new THREE.Matrix4();
      m!.getMatrixAt(i, mat);
      const e = mat.elements;
      at.push({ x: e[12], y: e[13], size: e[0] });
    }
    let lines: THREE.InstancedMesh | undefined;
    three.scene.traverse((o) => {
      if (o.name === "drag lines") lines = o as THREE.InstancedMesh;
    });
    const mat = (m!.material as THREE.MeshBasicMaterial);
    const lineMat = lines!.material as THREE.MeshBasicMaterial;
    return { shown: !!m?.visible, at, opacity: mat.opacity, colour: mat.color.getHex(), line: lineMat.opacity, lineColour: lineMat.color.getHex() };
  };
  return { st, a, b, c, frames, rings, three };
}

describe("the rings of a drag", () => {
  it("come in at the neighbours' atoms and the pointer as an atom is dragged, as the hover ring does", async () => {
    const w = await page();
    await w.frames(2);
    expect(w.rings().shown).toBe(false);
    // the end atom a dragged: its one neighbour b, and the pointer
    await act(async () => {
      w.st().beginMoveDrag(w.a, { x: 0, y: 0 });
      w.st().updateMovePointer(-0.3, 0.4);
    });
    await w.frames(1);
    const first = w.rings();
    expect(first.shown).toBe(true);
    expect(first.at.map((p) => [Math.round(p.x * 1e6) / 1e6, Math.round(p.y * 1e6) / 1e6])).toEqual([
      [L, 0],
      [-0.3, 0.4],
    ]);
    // (the dot's own size, one place along its way in: the hover ring's curve; found by bisection)
    let [lo, hi] = [0, 0.5];
    for (let i = 0; i < 50; i++) {
      const mid = (lo + hi) / 2;
      if (R * easeOutBack(mid) < first.at[0].size) lo = mid;
      else hi = mid;
    }
    const u = (lo + hi) / 2;
    expect(u).toBeGreaterThan(0);
    expect(u).toBeLessThan(0.45);
    await w.frames(Math.ceil(RING_IN * 60) + 2);
    const rest = w.rings();
    expect(rest.at[0].size).toBeCloseTo(R, 6);
    // (the line's own blue, at the line's own strength: where a dot meets its line they read as one)
    expect(rest.colour).toBe(rest.lineColour);
    expect(rest.colour).toBe(new THREE.Color(COLORS.highlight).getHex());
    expect(rest.opacity).toBeCloseTo(rest.line, 6);
    // (and on its way in, that strength as the hover ring's strength comes in)
    expect(first.opacity).toBeCloseTo(rest.line * easeOutCubic(u), 6);
    expect(rest.line).toBeGreaterThan(0);
  });

  it("follow the pointer at every frame, and a ring at each of the middle atom's two neighbours", async () => {
    const w = await page();
    await act(async () => {
      w.st().beginMoveDrag(w.b, { x: L, y: 0 });
      w.st().updateMovePointer(L, 0.5);
    });
    await w.frames(10);
    const one = w.rings().at.map((p) => p.x.toFixed(4) + "," + p.y.toFixed(4));
    expect(one).toEqual(["0.0000,0.0000", (2 * L).toFixed(4) + ",0.0000", L.toFixed(4) + ",0.5000"]);
    await act(async () => w.st().updateMovePointer(L + 0.2, 0.7));
    await w.frames(1);
    expect(w.rings().at[2]).toMatchObject({ x: expect.closeTo(L + 0.2, 5), y: expect.closeTo(0.7, 5) });
  });

  it("come at a bond dragged: at where the pointer holds its two atoms, and at the neighbour it keeps", async () => {
    const w = await page();
    await act(async () => {
      w.st().beginBondDrag(w.st().model.bonds[0].id, { x: L / 2, y: 0 });
      w.st().updateMovePointer(L / 2, 0.5);
    });
    await w.frames(10);
    const at = w.rings().at.map((p) => [Number(p.x.toFixed(4)), Number(p.y.toFixed(4))]);
    expect(at).toEqual([
      [0, 0.5],
      [Number(L.toFixed(4)), 0.5],
      [Number((2 * L).toFixed(4)), 0],
    ]);
  });

  it("blend with their lines once: every shape of the preview writes and tests one stencil, so an overlap is no darker", async () => {
    const w = await page();
    await act(async () => {
      w.st().beginMoveDrag(w.b, { x: L, y: 0 });
      w.st().updateMovePointer(L, 0.5);
    });
    await w.frames(10);
    const mats: THREE.MeshBasicMaterial[] = [];
    w.three.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m?.isMeshBasicMaterial) mats.push(m);
    });
    // the lines, the dots at their ends, and the dot at the pointer and its outline
    expect(mats).toHaveLength(4);
    for (const m of mats) {
      expect(m.stencilWrite).toBe(true);
      expect(m.stencilFunc).toBe(THREE.NotEqualStencilFunc);
      expect(m.stencilZPass).toBe(THREE.ReplaceStencilOp);
      expect(m.stencilRef).toBe(mats[0].stencilRef);
      expect(m.transparent).toBe(true);
    }
  });

  it("go out from where they were once the drag ends, and are then gone", async () => {
    const w = await page();
    await act(async () => {
      w.st().beginMoveDrag(w.a, { x: 0, y: 0 });
      w.st().updateMovePointer(-0.3, 0.4);
    });
    await w.frames(20);
    expect(w.rings().at).toHaveLength(2);
    const strength = w.rings().line;
    await act(async () => w.st().endMoveDrag());
    await w.frames(2);
    const going = w.rings();
    expect(going.shown).toBe(true);
    expect(going.at.map((p) => p.x)).toEqual([expect.closeTo(L, 5), expect.closeTo(-0.3, 5)]);
    expect(going.opacity).toBeLessThan(strength);
    expect(going.opacity).toBeGreaterThan(0);
    await w.frames(Math.ceil(RING_OUT * 60) + 2);
    const gone = w.rings();
    expect(gone.shown).toBe(false);
    expect(gone.at).toHaveLength(0);
  });
});
