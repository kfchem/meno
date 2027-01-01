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
import { ALPHA, COLORS } from "../../../theme/colors";
import MovePreview2D from "./MovePreview2D";
import ExtendPreview2D from "./ExtendPreview2D";
import ClickBondPreview2D from "./ClickBondPreview2D";
import AtomsHoverRings2D from "./AtomsHoverRings2D";
import HoverOverlay2D from "./HoverOverlay2D";
import StrokeStart2D from "./StrokeStart2D";
import SnapArc2D from "./SnapArc2D";
import ChainGuide2D from "./ChainGuide2D";
import PushDraw2D from "./PushDraw2D";
import { BLUE_MARK, markDepth, markStrength } from "./blueMark";
import { SELECTION_DEPTH } from "./selectionShade";
import { DURATION } from "../../../theme/motion";
import { RING_IN, RING_OUT, easeOutBack, easeOutCubic } from "./ringTiming";
import { chairDrawing, seenPlaces } from "../projections/chair";
import { dropOutcome } from "../utils/dropOutcome";
import type { Atom, Model } from "../store/types";

// What a drag draws besides the drawing (components/dragLines): its thin lines and a dot at each of their ends - the atoms they run from,
// and the pointer's - coming in as the drag begins, as the ring behind an atom under the pointer does (components/ringTiming), and going
// out from where they were once it ends; the one blue of them all, whatever is moved or drawn out (components/blueMark). Drawn by the
// page's own frames, which are run here by hand.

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
    domElement: { style: {}, dataset: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }), addEventListener: none, removeEventListener: none },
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

/** A page with a chain of three atoms (a - b - c, b in the middle) and the layers of what is moved, drawn out and pointed at; frames run by hand. */
async function page() {
  const listening = new Map<string, Set<(e: unknown) => void>>();
  vi.stubGlobal("window", {
    addEventListener: (type: string, f: (e: unknown) => void) => void (listening.get(type) ?? listening.set(type, new Set()).get(type)!).add(f),
    removeEventListener: (type: string, f: (e: unknown) => void) => void listening.get(type)?.delete(f),
    setTimeout,
    clearTimeout,
    devicePixelRatio: 1,
  });
  const fire = (type: string, e: object) => [...(listening.get(type) ?? [])].forEach((f) => f(e));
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
  const layout = {
    // (read as it is drawn: the store has its atoms once the page is up)
    get atoms() {
      return st().model.atoms;
    },
    bonds: [],
    opts,
    layout: { texts: [], lines: [] },
    laidAt: 1,
  } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <group name="move">
              <MovePreview2D />
            </group>
            <group name="extend">
              <ExtendPreview2D />
            </group>
            <group name="click">
              <ClickBondPreview2D />
            </group>
            <group name="chain">
              <ChainGuide2D />
            </group>
            <group name="hover">
              <AtomsHoverRings2D />
              <HoverOverlay2D />
              <StrokeStart2D />
            </group>
            <group name="arc">
              <SnapArc2D />
            </group>
            <group name="push">
              <PushDraw2D />
            </group>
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
      await act(async () => three.advance(clock / 1000));
    }
  };
  /** The meshes of a layer that are drawn: visible, and all they hang from. */
  const drawnIn = (layer: string) => {
    const out: THREE.Mesh[] = [];
    three.scene.getObjectByName(layer)!.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) out.push(o as THREE.Mesh);
    });
    return out;
  };
  const named = (layer: string, name: string) => drawnIn(layer).find((o) => o.name === name) as THREE.InstancedMesh | undefined;
  const places = (m: THREE.InstancedMesh | undefined) =>
    Array.from({ length: m?.count ?? 0 }, (_, i) => {
      const mat = new THREE.Matrix4();
      m!.getMatrixAt(i, mat);
      const e = mat.elements;
      return { x: e[12], y: e[13], size: Math.hypot(e[0], e[1]), wide: Math.hypot(e[4], e[5]) };
    });
  /** What a layer's drag draws now: its dots, and its lines. */
  const rings = (layer = "move") => {
    const [dots, lines] = [named(layer, "drag dots"), named(layer, "drag lines")];
    const [mat, lineMat] = [dots?.material, lines?.material] as (THREE.MeshBasicMaterial | undefined)[];
    return { shown: !!dots && !!lines, at: places(dots), lines: places(lines), opacity: mat?.opacity ?? 0, colour: mat?.color.getHex(), line: lineMat?.opacity ?? 0, lineColour: lineMat?.color.getHex() };
  };
  // (a first frame starts the clock)
  await frames(1);
  return { doc, st, a, b, c, frames, rings, drawnIn, fire, three };
}

describe("a chair's group dragged", () => {
  it("is shown coming to rest at the place the drop puts it, though the pointer is on another atom beside that place", async () => {
    const w = await page();
    const d = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 100 });
    const [k, root] = [0, d.atoms[0]];
    const [from, to] = (["equatorial", "axial"] as const).map((kind) => seenPlaces(d, k).find((p) => p.free.kind === kind)!.place);
    const near = { x: to.x + 0.3 * L, y: to.y };
    const atom = (id: number, el: string, at: { x: number; y: number }) => ({ id, el, r: 0.9, x: at.x, y: at.y }) as Atom;
    // (an OH at the equatorial place, and a carbon of another structure 0.3 bonds from the axial one)
    const model: Model = { atoms: [...d.atoms, atom(50, "O", from), atom(60, "C", near)], bonds: [...d.bonds, { id: 150, a: root.id, b: 50, order: 1 }] };
    await act(async () => w.doc.reset({ ...w.doc.getState(), model, nextId: 1000 }));
    await act(async () => {
      w.st().beginMoveDrag(50, { x: from.x, y: from.y });
      w.st().updateMovePointer(near.x, near.y);
    });
    await w.frames(120);
    const shown = w.st().moveDrag.preview!;
    expect(Math.hypot(shown.x - to.x, shown.y - to.y)).toBeLessThan(0.02 * L);
    const drop = dropOutcome(model, 50, near, { x: 0, y: 0 }, false);
    expect("move" in drop && Math.hypot(drop.move.x - to.x, drop.move.y - to.y)).toBeLessThan(1e-9);
  });

  it("is shown at its own place where an atom stands on the other: the drop leaves it there", async () => {
    const w = await page();
    const d = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 100 });
    const [from, to] = (["equatorial", "axial"] as const).map((kind) => seenPlaces(d, 0).find((p) => p.free.kind === kind)!.place);
    const atom = (id: number, el: string, at: { x: number; y: number }) => ({ id, el, r: 0.9, x: at.x, y: at.y }) as Atom;
    const model: Model = { atoms: [...d.atoms, atom(50, "O", from), atom(60, "N", to)], bonds: [...d.bonds, { id: 150, a: d.atoms[0].id, b: 50, order: 1 }] };
    await act(async () => w.doc.reset({ ...w.doc.getState(), model, nextId: 1000 }));
    await act(async () => {
      w.st().beginMoveDrag(50, { x: from.x, y: from.y });
      w.st().updateMovePointer(to.x, to.y);
    });
    await w.frames(120);
    const shown = w.st().moveDrag.preview!;
    expect(Math.hypot(shown.x - from.x, shown.y - from.y)).toBeLessThan(0.02 * L);
    expect(dropOutcome(model, 50, to, { x: 0, y: 0 }, false)).toEqual({ stay: true });
  });
});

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
    expect(rest.line).toBeCloseTo(ALPHA.highlight, 6);
  });

  it("follow the pointer at every frame, and a ring at each of the middle atom's two neighbours", async () => {
    const w = await page();
    await act(async () => {
      w.st().beginMoveDrag(w.b, { x: L, y: 0 });
      w.st().updateMovePointer(L, 0.5);
    });
    await w.frames(10);
    const one = w.rings().at.map((p) => p.x.toFixed(4) + "," + p.y.toFixed(4));
    expect(one).toEqual(["0.0000,0.0000", L.toFixed(4) + ",0.5000", (2 * L).toFixed(4) + ",0.0000"]);
    await act(async () => w.st().updateMovePointer(L + 0.2, 0.7));
    await w.frames(1);
    expect(w.rings().at[1]).toMatchObject({ x: expect.closeTo(L + 0.2, 5), y: expect.closeTo(0.7, 5) });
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
    const mats = w.drawnIn("move").map((o) => o.material as THREE.MeshBasicMaterial);
    // the lines, and the dots at their ends
    expect(mats).toHaveLength(2);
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

/** Each thing moved or drawn out: how it is begun, how it is let go, its layer, and how many lines and dots it has. */
type Page = Awaited<ReturnType<typeof page>>;
const drags: [string, { layer: string; lines: number; dots: number; begin: (w: Page) => void; end: (w: Page) => void }][] = [
  ["an atom with one bond", { layer: "move", lines: 1, dots: 2, begin: (w) => (w.st().beginMoveDrag(w.a, { x: 0, y: 0 }), w.st().updateMovePointer(-0.3, 0.4)), end: (w) => w.st().endMoveDrag() }],
  ["an atom with two bonds", { layer: "move", lines: 2, dots: 3, begin: (w) => (w.st().beginMoveDrag(w.b, { x: L, y: 0 }), w.st().updateMovePointer(L, 0.5)), end: (w) => w.st().endMoveDrag() }],
  ["a bond", { layer: "move", lines: 2, dots: 3, begin: (w) => (w.st().beginBondDrag(w.st().model.bonds[0].id, { x: L / 2, y: 0 }), w.st().updateMovePointer(L / 2, 0.5)), end: (w) => w.st().endMoveDrag() }],
  ["a bond drawn out of an atom", { layer: "extend", lines: 1, dots: 2, begin: (w) => (w.st().startExtend(w.c, "bond"), w.st().updateExtend(3 * L, 0.6)), end: (w) => w.st().cancelExtend() }],
  [
    "a bond a click would draw",
    {
      layer: "click",
      lines: 1,
      dots: 2,
      begin: (w) => (w.st().setHoveredFromId(w.c), w.fire("pointermove", { altKey: true, buttons: 0, clientX: 700, clientY: 200 })),
      end: (w) => w.fire("keyup", { altKey: false }),
    },
  ],
];

describe("the one look of whatever is moved or drawn out", () => {
  it.each(drags)("%s: one blue, one strength, lines as wide as the drawing's, a dot at each end", async (_, d) => {
    const w = await page();
    await act(async () => void d.begin(w));
    const width: number[] = [];
    for (let i = 0; i < 12; i++) {
      await w.frames(1);
      const now = w.rings(d.layer);
      expect(now.shown).toBe(true);
      // (lines and dots one shade at every frame on their way in)
      expect(now.line).toBe(now.opacity);
      width.push(...now.lines.map((l) => l.wide));
    }
    const held = w.rings(d.layer);
    expect(held.lines).toHaveLength(d.lines);
    expect(held.at).toHaveLength(d.dots);
    expect(held.line).toBeCloseTo(ALPHA.highlight, 6);
    expect(held.lineColour).toBe(new THREE.Color(COLORS.highlight).getHex());
    expect(held.at[0].size).toBeCloseTo(R, 6);
    // (one width from the first frame to the last: the drawing's own line's)
    const own = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)).lineWidthPx;
    for (const x of width) expect(x).toBeCloseTo(own, 6);
  });

  it.each(drags)("%s: let go, its lines and dots go out together where they were, within the ring's time", async (_, d) => {
    const w = await page();
    await act(async () => void d.begin(w));
    await w.frames(20);
    const held = w.rings(d.layer);
    await act(async () => void d.end(w));
    let before = held.line;
    const out = Math.round(RING_OUT * 60);
    for (let i = 1; i < out; i++) {
      await w.frames(1);
      const now = w.rings(d.layer);
      expect(now.shown).toBe(true);
      expect(now.line).toBe(now.opacity);
      expect(now.line).toBeLessThan(before);
      expect(now.line).toBeCloseTo(markStrength(1 - i / (RING_OUT * 60)), 3);
      expect(now.lines.map((l) => l.x)).toEqual(held.lines.map((l) => l.x));
      expect(now.lines[0].wide).toBeCloseTo(held.lines[0].wide, 6);
      before = now.line;
    }
    await w.frames(2);
    expect(w.rings(d.layer).shown).toBe(false);
  });

  it("the trail of a chain: a line fainter than whatever is moved or drawn out, with no dot, and faded out once the chain is done", async () => {
    const w = await page();
    await act(async () => {
      w.st().startExtend(w.c, "chain", true);
      for (let i = 1; i <= 12; i++) w.st().updateExtend(2 * L + (i * L) / 4, 0.1 * (i % 2));
    });
    await w.frames(20);
    const trail = () => w.three.scene.getObjectByName("chain trail") as THREE.Line;
    expect(trail().visible).toBe(true);
    expect(trail().material).toMatchObject({ opacity: 0.35, transparent: true, depthWrite: false });
    expect((trail().material as THREE.LineBasicMaterial).color.getHexString()).toBe(new THREE.Color(COLORS.highlight).getHexString());
    expect(trail().geometry.drawRange.count).toBeGreaterThan(3);
    const held = w.rings("chain");
    expect([held.lines, held.at]).toEqual([[], []]);
    await act(async () => w.st().cancelExtend());
    await w.frames(2);
    expect(trail().visible).toBe(true);
    expect((trail().material as THREE.LineBasicMaterial).opacity).toBeLessThan(0.35);
    await w.frames(Math.ceil(DURATION.quick * 60));
    expect(trail().visible).toBe(false);
  });

  it("an electron-pushing arrow: that blue while it follows the pointer, eased in, and out where it was let go", async () => {
    const w = await page();
    const mat = () => w.drawnIn("push").map((o) => o.material as THREE.MeshBasicMaterial)[0];
    await act(async () => w.st().setPushDraw({ from: { atom: w.a }, half: false, pointer: { x: 0, y: 3 * L }, to: null } as never));
    await w.frames(1);
    expect(mat().opacity).toBeGreaterThan(0);
    expect(mat().opacity).toBeLessThan(ALPHA.highlight);
    await w.frames(20);
    expect(mat().opacity).toBeCloseTo(ALPHA.highlight, 6);
    expect(mat().color.getHex()).toBe(new THREE.Color(COLORS.highlight).getHex());
    await act(async () => w.st().setPushDraw(null));
    await w.frames(2);
    expect(mat().opacity).toBeGreaterThan(0);
    expect(mat().opacity).toBeLessThan(ALPHA.highlight);
    await w.frames(Math.ceil(RING_OUT * 60));
    expect(mat()).toBeUndefined();
  });

  it("where a mark the pointer is on meets a drag's line, each pixel is the one blue: one stencil for all, the stronger drawn first", async () => {
    const w = await page();
    await act(async () => {
      w.st().startExtend(w.c, "bond");
      // (at 120 degrees from the bond it has: its arc shown)
      w.st().updateExtend(2 * L + L * Math.cos(Math.PI / 3), L * Math.sin(Math.PI / 3));
      w.st().setHoveredFromId(w.c);
    });
    await w.frames(3);
    const arc = w.drawnIn("arc");
    expect(arc).toHaveLength(1);
    const marks = [...w.drawnIn("hover"), ...w.drawnIn("extend"), ...arc];
    expect(marks).toHaveLength(4);
    const z = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).z;
    for (const m of marks) {
      const mat = m.material as THREE.MeshBasicMaterial;
      for (const k of ["stencilWrite", "stencilRef", "stencilFunc", "stencilZPass", "depthWrite"] as const) expect(mat[k]).toBe(BLUE_MARK[k]);
      expect(mat.color.getHex()).toBe(new THREE.Color(COLORS.highlight).getHex());
      // (the arc is drawn after them all, over the drawing)
      if (m !== arc[0]) expect(z(m)).toBeCloseTo(markDepth(mat.opacity), 9);
    }
  });

  it.each<[string, (w: Page) => void]>([
    ["the band behind a bond", (w) => w.st().setHoveredFromId(w.st().model.bonds[0].id)],
    ["the mark where a stroke on empty space begins", (w) => w.st().startChainAt(9 * L, 9 * L, true)],
  ])("%s is of that blue too, blended with the rest once", async (_, begin) => {
    const w = await page();
    await act(async () => begin(w));
    await w.frames(20);
    const marks = w.drawnIn("hover");
    expect(marks).toHaveLength(1);
    const mat = marks[0].material as THREE.MeshBasicMaterial;
    for (const k of ["stencilWrite", "stencilRef", "stencilFunc", "stencilZPass", "depthWrite"] as const) expect(mat[k]).toBe(BLUE_MARK[k]);
    expect(mat.color.getHex()).toBe(new THREE.Color(COLORS.highlight).getHex());
    expect(mat.opacity).toBeCloseTo(ALPHA.highlight, 6);
    expect(marks[0].getWorldPosition(new THREE.Vector3()).z).toBeCloseTo(markDepth(ALPHA.highlight), 9);
  });

  it("the depths: the stronger the deeper, all behind the drawing and over the selection's shade", () => {
    expect(markDepth(0.6)).toBeLessThan(markDepth(0.2));
    expect(markDepth(0)).toBeLessThan(0);
    expect(markDepth(1)).toBeGreaterThan(Math.max(SELECTION_DEPTH.disc, SELECTION_DEPTH.band));
  });
});
