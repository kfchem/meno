/**
 * An electron-pushing arrow's handles on the page (PushArrows2D), drawn into
 * a scene without WebGL: its middle and its ends take the pointer whether it
 * is lit or not - so that, where its middle lies near an atom, the two share
 * the place (utils/pushHandle; its ends beside atoms, pushEnds.test). The
 * pointer is heard as the page hears it, nearest first, beside a stand-in
 * for an atom that takes it as an atom does.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, advance, createRoot, events as pointerEvents, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ATOM_PICK_RADIUS_RATIO } from "../constants";
import PushArrows2D from "./PushArrows2D";
import { atLevel, hitsOnTop } from "../pageGl/levels";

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
  const own = { render: none, getPixelRatio: () => 1, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
});

type Root = { store: { getState(): { scene: THREE.Scene; events: { handlers?: Record<string, (e: unknown) => void> } } } };

type At = { id: number; x: number; y: number; el: string };

/**
 * A drawing of a C=O and an arrow from the O's lone pair to the bond, on a
 * page `px` pixels to a unit - and, where `beside` is given, one more atom
 * drawn where it says from the arrow's middle, with what it gives under it.
 */
async function drawn(px: number, beside?: (middle: { x: number; y: number }) => { at: { x: number; y: number }; under: (atom: At) => React.ReactNode }) {
  const B = NOMINAL_BOND_LENGTH;
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "O");
  const b = st().addAtom(B, 0, "C");
  st().addBond(a, b, 2);
  const id = st().addPush({ atom: a }, { bond: doc.getState().model.bonds[0].id }, false);
  // (bent by hand: where it goes, whatever is drawn beside it)
  if (beside) st().updatePush(id, { bend: { along: 0.5, out: 0.4 } });
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const model = doc.getState().model;
  const atoms = model.atoms.map((x) => ({ id: x.id, x: x.x, y: x.y, el: x.el }));
  const bonds = model.bonds.map((x) => ({ a: atoms.findIndex((y) => y.id === x.a), b: atoms.findIndex((y) => y.id === x.b), order: x.order }));
  const laid = (these: readonly At[]) => ({ atoms: these, bonds, opts, layout: { texts: [], lines: [{ x1: 0, y1: 0, x2: B, y2: 0 }] }, laidAt: 1 }) as unknown as DrawnLayout;
  const zoom = drawnZoomOf(px);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const render = (these: readonly At[] = atoms, extra?: React.ReactNode) =>
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={laid(these)}>
          <DrawnZoomContext.Provider value={zoom}>
            <PushArrows2D />
            {extra}
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, events: pointerEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: px, position: [0, 0, 5] } });
    render();
  });
  mounted.push(() => act(async () => void root.unmount()));
  const state = (_roots as unknown as Map<HTMLCanvasElement, Root>).get(canvas)!.store.getState();
  const grab = (end: string) => state.scene.getObjectByName(`push-${id}-${end}`) as THREE.Mesh | undefined;
  let near: At | null = null;
  if (beside) {
    const { at, under } = beside(grab("middle")!.position.clone());
    const atom: At = { id: 0, ...at, el: "C" };
    await act(async () => {
      atom.id = st().addAtom(at.x, at.y, "C");
    });
    near = atom;
    await act(async () => render([...atoms, atom], under(atom)));
  }
  // (a pointer at a page point, as the page hears it - where everything is placed as a frame drawn would place it)
  const pointer = (kind: "onPointerMove" | "onPointerDown", x: number, y: number) =>
    act(async () => {
      state.scene.updateMatrixWorld(true);
      const e = { offsetX: 400 + x * px, offsetY: 300 - y * px, clientX: 400 + x * px, clientY: 300 - y * px, pointerId: 1, button: 0, type: kind === "onPointerMove" ? "pointermove" : "pointerdown", target: { setPointerCapture: () => undefined } };
      state.events.handlers![kind](e);
    });
  return { st, id, grab, zoom, pointer, near };
}

describe("an arrow's handles on the page", () => {
  it("are its three grabs while it is unlit, never drawn, as large as a lit handle's at any zoom, and all three once it is lit", async () => {
    const { st, id, grab, zoom } = await drawn(2);
    // (unlit: its three grabs, not drawn, 6 pixels to a unit at the zoom)
    for (const end of ["from", "middle", "to"]) {
      expect(grab(end)).toBeDefined();
      expect((grab(end)!.material as THREE.Material).visible).toBe(false);
      expect(grab(end)!.scale.x).toBeCloseTo(6 / 2);
    }
    // (a zoom: the grabs as large on the screen)
    await act(async () => zoom.set(3));
    for (const end of ["from", "middle", "to"]) expect(grab(end)!.scale.x).toBeCloseTo(6 / 3);

    // (lit: all three)
    await act(async () => st().setHoveredPush(id));
    for (let t = 1; t <= 3; t++) await act(async () => advance(t * 16));
    expect(grab("middle")).toBeDefined();
    expect(grab("from")).toBeDefined();
    expect(grab("to")).toBeDefined();
  });
});

describe("the light of a selected arrow", () => {
  it("lies over everything, and takes the pointer only where nothing covers the arrow", async () => {
    const { st, id, grab } = await drawn(2);
    await act(async () => st().selectPushes([id]));
    for (let t = 1; t <= 30; t++) await act(async () => advance(t * 16));
    const lit: THREE.Object3D[] = [];
    let top: THREE.Object3D = grab("middle")!;
    while (top.parent) top = top.parent;
    top.traverse((o) => void (o.userData.pageLevelOf && lit.push(o)));
    expect(lit).toHaveLength(1);
    expect(lit[0].userData.pageLevel).toBeNull();
    const box = new THREE.Mesh();
    box.userData = atLevel(1);
    const at = new THREE.Vector3();
    expect(hitsOnTop([{ object: lit[0], point: at }, { object: box, point: at }]).map((h) => h.object)).toEqual([box]);
    // (its handles over the box, as ever)
    expect(hitsOnTop([{ object: box, point: at }, { object: grab("middle")!, point: at }])[0].object).toBe(grab("middle"));
  });
});

describe("an arrow's middle beside an atom", () => {
  it("is the arrow's nearer the middle and the atom's nearer the atom, as the pointer goes and as it presses", async () => {
    const reach = ATOM_PICK_RADIUS_RATIO * NOMINAL_BOND_LENGTH;
    const pressed: string[] = [];
    (globalThis as { window?: unknown }).window ??= { addEventListener: () => undefined, removeEventListener: () => undefined };
    // (an atom a third of a bond from the arrow's middle, and under it a disc as an atom's, taking the pointer and a press as an atom does)
    const { st, id, pointer, grab, near } = await drawn(20, (m) => ({
      at: { x: m.x + NOMINAL_BOND_LENGTH / 3, y: m.y },
      under: (at) => (
        <mesh
          position={[at.x, at.y, 1e-3]}
          onPointerMove={(e) => {
            st().setHoveredFromId(at.id);
            e.stopPropagation();
          }}
          onPointerOut={() => st().clearAtomHover()}
          onPointerDown={(e) => {
            pressed.push("atom");
            e.stopPropagation();
          }}
        >
          <circleGeometry args={[reach, 32]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      ),
    }));
    const m = grab("middle")!.position;
    // (the arrow where it was before the atom was drawn beside it)
    expect(Math.hypot(near!.x - NOMINAL_BOND_LENGTH / 3 - m.x, near!.y - m.y)).toBeLessThan(1e-6);
    const x = near!;
    const d = Math.hypot(x.x - m.x, x.y - m.y);
    const r = 2 * (6 / 20);
    // (the middle's grab and the atom's disc overlap, either side of the line midway between them)
    const along = (t: number) => ({ x: m.x + ((x.x - m.x) * t) / d, y: m.y + ((x.y - m.y) * t) / d });
    const handleSide = [Math.max(0, d - reach), Math.min(r, d / 2)];
    const atomSide = [Math.max(d / 2, d - reach), Math.min(r, d)];
    expect(handleSide[1]).toBeGreaterThan(handleSide[0]);
    expect(atomSide[1]).toBeGreaterThan(atomSide[0]);
    const h = along((handleSide[0] + handleSide[1]) / 2);
    const a = along((atomSide[0] + atomSide[1]) / 2);

    await pointer("onPointerMove", 10, 10);
    expect(st().hoveredPush).toBeNull();
    // (onto the middle, on its side: the arrow lit, the atom not)
    await pointer("onPointerMove", h.x, h.y);
    expect(st().hoveredPush).toBe(id);
    expect(st().hovered.atomId).toBeNull();
    // (across to the atom's side: the atom lit, the arrow not)
    await pointer("onPointerMove", a.x, a.y);
    expect(st().hoveredPush).toBeNull();
    expect(st().hovered.atomId).toBe(x.id);
    // (and back)
    await pointer("onPointerMove", h.x, h.y);
    expect(st().hoveredPush).toBe(id);
    expect(st().hovered.atomId).toBeNull();
    // (a press on the middle's side bends the arrow - the atom hears nothing)
    await pointer("onPointerDown", h.x, h.y);
    expect(pressed).toEqual([]);
    expect(st().panHold.active).toBe(true);
    // (a press on the atom's side is the atom's)
    await pointer("onPointerMove", a.x, a.y);
    await pointer("onPointerDown", a.x, a.y);
    expect(pressed).toEqual(["atom"]);
    // (away: nothing lit)
    await pointer("onPointerMove", 10, 10);
    expect(st().hoveredPush).toBeNull();
    expect(st().hovered.atomId).toBeNull();
  });
});
