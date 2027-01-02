import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, type ReactElement } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { longPressMs } from "../longPress";
import { ATOM_PICK_RADIUS_RATIO, DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { atomLitAt } from "../utils/labelHits";
import { selectionMoving } from "../utils/dragSelection";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";

// A long press - a press held still for as long as Settings says - selects the whole structure, on a bond as on an atom, through the real
// components (Atoms2D's and BondsPick2D's own press, the pointer's moves and release on the window): the selection spreading from what is
// held as it is held (pressHold), the structure alone selected once it has been held long enough, the click its release makes held off,
// and nothing put in the undo history. A press let go before then is the bond's own click - selecting it, a click again turning it - and a
// drag before then the bond's own drag.
// (docs/EDITOR-2D.md, *A long press*)

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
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
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

type Ev = { clientX: number; clientY: number; pointerId: number; button: number; buttons: number };
type Listener = (e: Ev) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, x: number, y: number, buttons = 1) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ clientX: x, clientY: y, pointerId: 1, button: 0, buttons });
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
  vi.useRealTimers();
});

type Handlers = { onPointerDown?: (e: unknown) => void; onPointerUp?: (e: unknown) => void };

/** A page with one structure on it - a ring of six with a chain of two, its bonds `L` long - and one of the 2D page's layers (`layer`), its meshes' handlers. */
async function page(layer: ReactElement, L = 1.5) {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: () => undefined,
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  // (a ring of six, one atom 1.5 apart from the next, and a chain of two out of it; and one atom alone, another structure)
  const ring: number[] = [];
  const k = L / 1.5;
  for (let i = 0; i < 6; i++) ring.push(st().addAtom(L * Math.cos((Math.PI / 3) * i), L * Math.sin((Math.PI / 3) * i), "C"));
  for (let i = 0; i < 6; i++) st().addBond(ring[i], ring[(i + 1) % 6], i % 2 === 0 ? 2 : 1);
  const c1 = st().addAtom(3 * k, 0, "C");
  const c2 = st().addAtom(4.3 * k, 0.75 * k, "O");
  st().addBond(ring[0], c1, 1);
  st().addBond(c1, c2, 1);
  const alone = st().addAtom(10, 10, "N");
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>{layer}</DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; camera: THREE.OrthographicCamera } } }>).get(canvas)!.store.getState();
  three.camera.zoom = 40;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  // (the layer's first instanced mesh with a press of its own)
  let handlers: Handlers | null = null;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: Handlers } }).__r3f?.handlers;
    if (!handlers && h?.onPointerDown && (o as THREE.InstancedMesh).isInstancedMesh) handlers = h;
  });
  const at = { x: 400, y: 300 };
  /** A press on the thing of index `index` in its layer, at `point` on the page. */
  const press = async (index: number, point: { x: number; y: number }) => {
    const nativeEvent = { clientX: at.x, clientY: at.y, button: 0, buttons: 1, pointerId: 1, altKey: false, shiftKey: false, metaKey: false, ctrlKey: false };
    await act(async () => handlers!.onPointerDown!({ instanceId: index, point, pointerId: 1, stopPropagation: () => undefined, nativeEvent }));
  };
  /** The button let go where it was pressed, after `dx` pixels across: the window's capturing listeners first, then the layer's own. */
  const release = async (index: number, dx = 0) => {
    await act(async () => fire("pointerup", at.x + dx, at.y, 0));
    const nativeEvent = { clientX: at.x + dx, clientY: at.y, button: 0, buttons: 0, pointerId: 1 };
    await act(async () => handlers!.onPointerUp?.({ instanceId: index, pointerId: 1, stopPropagation: () => undefined, nativeEvent }));
  };
  const wait = async (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
  const move = async (dx: number) => act(async () => fire("pointermove", at.x + dx, at.y));
  const structure = new Set([...ring, c1, c2]);
  return { doc, store, st, ring, c1, c2, alone, structure, press, release, wait, move, found: handlers != null };
}

/** The ids selected, as a set. */
const ids = (s: Set<number>) => new Set(s);

describe("a long press selects the whole structure", () => {
  it("on an atom: nothing shows as it is held, the structure alone is selected once held long enough, nothing more on release, no undo step", async () => {
    const { doc, st, ring, alone, structure, press, release, wait, found } = await page(<Atoms2D />);
    expect(found).toBe(true);
    st().selectStructure(alone);
    const depth = doc.history().undoDepth;
    await press(ring.indexOf(ring[3]), { x: -1.5, y: 0 });
    expect(st().pressHold?.atomId).toBe(ring[3]);
    await wait(longPressMs() - 10);
    // (nothing of it shown yet)
    expect(st().longPress).toBeNull();
    expect(ids(st().sel.atoms)).toEqual(new Set([alone]));
    await wait(20);
    expect(ids(st().sel.atoms)).toEqual(structure);
    expect(st().sel.bonds.size).toBe(8);
    expect(st().pressHold).toBeNull();
    expect(st().longPress?.atomId).toBe(ring[3]);
    await release(3);
    expect(ids(st().sel.atoms)).toEqual(structure);
    expect(st().suppressDblClickUntil).toBeGreaterThan(performance.now());
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("let go before it is one, whatever its length: no light of it, then or later", async () => {
    const { st, ring, press, release, wait } = await page(<Atoms2D />);
    await press(ring.indexOf(ring[3]), { x: -1.5, y: 0 });
    await wait(250);
    await release(3);
    await wait(500);
    expect(st().pressHold).toBeNull();
    expect(st().longPress).toBeNull();
  });

  it("on a bond of the ring, a double bond, as on an atom", async () => {
    const { doc, st, ring, alone, structure, press, release, wait } = await page(<BondsPick2D />);
    st().selectStructure(alone);
    const bonds = st().model.bonds;
    const double = bonds.findIndex((b) => b.order === 2 && b.a === ring[0]);
    const before = bonds[double];
    const depth = doc.history().undoDepth;
    // (the middle of the bond from the ring's first atom to its second)
    await press(double, { x: 0.75 * (1 + Math.cos(Math.PI / 3)), y: 0.75 * Math.sin(Math.PI / 3) });
    expect(st().pressHold?.atomId).toBe(before.a);
    await wait(longPressMs() - 10);
    expect(ids(st().sel.atoms)).toEqual(new Set([alone]));
    await wait(20);
    expect(ids(st().sel.atoms)).toEqual(structure);
    expect(st().sel.bonds.size).toBe(8);
    expect(st().pressHold).toBeNull();
    await release(double);
    // (selected, and that is all: the bond as it was, its click held off, no step)
    await wait(DOUBLE_CLICK_MS + 400);
    expect(ids(st().sel.atoms)).toEqual(structure);
    expect(st().model.bonds[double]).toEqual(before);
    expect(st().suppressDblClickUntil).toBeGreaterThan(performance.now() - DOUBLE_CLICK_MS - 400);
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("on a bond of a chain, as on an atom", async () => {
    const { doc, st, c1, c2, structure, press, release, wait } = await page(<BondsPick2D />);
    const chain = st().model.bonds.findIndex((b) => b.a === c1 && b.b === c2);
    const depth = doc.history().undoDepth;
    await press(chain, { x: 3.65, y: 0.375 });
    await wait(longPressMs() + 10);
    expect(ids(st().sel.atoms)).toEqual(structure);
    await release(chain);
    await wait(DOUBLE_CLICK_MS + 400);
    expect(ids(st().sel.atoms)).toEqual(structure);
    expect(doc.history().undoDepth).toBe(depth);
  });
});

describe("held long enough, then", () => {
  // (a hand held all but still: the pointer goes less far than a drag begins)
  const tremor = MOV_PX - 3;
  for (const on of ["atom", "bond"] as const) {
    it(`on ${on === "atom" ? "an atom" : "a bond"}: the selection is not being dragged while held, and a tremor moves nothing and leaves no undo step`, async () => {
      const w = await page(on === "atom" ? <Atoms2D /> : <BondsPick2D />);
      const index = on === "atom" ? 3 : w.st().model.bonds.findIndex((b) => b.a === w.c1 && b.b === w.c2);
      const point = on === "atom" ? { x: -1.5, y: 0 } : { x: 3.65, y: 0.375 };
      const depth = w.doc.history().undoDepth;
      const atomsBefore = w.st().model.atoms;
      await w.press(index, point);
      await w.wait(longPressMs() + 10);
      expect(ids(w.st().sel.atoms)).toEqual(w.structure);
      // (the selection's turn handle and 3D button are shown at once: they go only while it is dragged)
      expect(selectionMoving.active).toBe(false);
      await w.move(tremor);
      await w.release(index, tremor);
      expect(w.st().model.atoms).toEqual(atomsBefore);
      expect(ids(w.st().sel.atoms)).toEqual(w.structure);
      expect(w.doc.history().undoDepth).toBe(depth);
    });

    it(`on ${on === "atom" ? "an atom" : "a bond"}: a drag moves the whole structure, as one undo step`, async () => {
      const w = await page(on === "atom" ? <Atoms2D /> : <BondsPick2D />);
      const index = on === "atom" ? 3 : w.st().model.bonds.findIndex((b) => b.a === w.c1 && b.b === w.c2);
      const point = on === "atom" ? { x: -1.5, y: 0 } : { x: 3.65, y: 0.375 };
      const depth = w.doc.history().undoDepth;
      const x0 = new Map(w.st().model.atoms.map((a) => [a.id, a.x]));
      await w.press(index, point);
      await w.wait(longPressMs() + 10);
      // (40 px: one unit across, the camera's zoom being 40)
      await w.move(20);
      await w.move(40);
      await w.release(index, 40);
      for (const a of w.st().model.atoms) expect(a.x - x0.get(a.id)!).toBeCloseTo(w.structure.has(a.id) ? 1 : 0, 5);
      expect(w.doc.history().undoDepth).toBe(depth + 1);
    });
  }
});

describe("a press on a bond not held long enough", () => {
  it("is the bond's click: the bond selected alone, and turned by a click again - the structure not selected", async () => {
    const { st, c1, c2, press, release, wait } = await page(<BondsPick2D />);
    const chain = st().model.bonds.findIndex((b) => b.a === c1 && b.b === c2);
    const before = st().model.bonds[chain];
    await press(chain, { x: 3.65, y: 0.375 });
    await wait(longPressMs() / 2);
    await release(chain);
    await wait(DOUBLE_CLICK_MS + 400);
    expect(st().model.bonds[chain]).toEqual(before);
    expect(ids(st().sel.bonds)).toEqual(new Set([before.id]));
    expect(st().sel.atoms.size).toBe(0);
    await press(chain, { x: 3.65, y: 0.375 });
    await wait(longPressMs() / 2);
    await release(chain);
    await wait(DOUBLE_CLICK_MS + 400);
    expect(st().model.bonds[chain]).not.toEqual(before);
    expect(st().sel.atoms.size).toBe(0);
  });

  it("is the bond's drag where it moves first: no long press after", async () => {
    const { st, ring, c1, c2, press, release, wait, move } = await page(<BondsPick2D />);
    const chain = st().model.bonds.findIndex((b) => b.a === c1 && b.b === c2);
    await press(chain, { x: 3.65, y: 0.375 });
    await move(20);
    await wait(longPressMs() + 10);
    expect(st().sel.atoms.has(ring[3])).toBe(false);
    await release(chain, 20);
  });
});

describe("a press along a bond takes what the hover lights there", () => {
  it("at every tenth of a bond and close to each end: where no atom is lit the bond's - a long press selecting its structure - and where one is, none of the bond's, the point within that atom's own disc", async () => {
    const along = [0, 0.1, 0.2, 0.25, 0.27, 0.28, 0.3, 0.4, 0.5, 0.6, 0.7, 0.72, 0.73, 0.75, 0.8, 0.9, 1];
    const lit: number[] = [];
    for (const t of along) {
      const w = await page(<BondsPick2D />, NOMINAL_BOND_LENGTH);
      const index = w.st().model.bonds.findIndex((b) => b.a === w.c1 && b.b === w.c2);
      const [a, b] = [w.c1, w.c2].map((id) => w.st().model.atoms.find((x) => x.id === id)!);
      const p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      // (what the hover lights there: an atom, as the canvas's own move finds it - else the bond, its hit area being under the pointer)
      const atom = atomLitAt(w.store, p);
      await w.press(index, p);
      await w.wait(longPressMs() + 10);
      if (atom == null) expect(ids(w.st().sel.atoms), `${t} of the bond`).toEqual(w.structure);
      else {
        lit.push(t);
        expect(w.st().sel.atoms.size, `${t} of the bond`).toBe(0);
        const at = w.st().model.atoms.find((x) => x.id === atom)!;
        expect(Math.hypot(p.x - at.x, p.y - at.y), `${t} of the bond`).toBeLessThanOrEqual(ATOM_PICK_RADIUS_RATIO * NOMINAL_BOND_LENGTH);
      }
      await w.release(index);
    }
    // (the ends' rings light a quarter of a bond and a little more at each end)
    expect(lit).toEqual([0, 0.1, 0.2, 0.25, 0.75, 0.8, 0.9, 1]);
  });
});

describe("a long press on a structure already selected with more (utils/smartSelect)", () => {
  it("on an atom of it: the selection kept - the structure and the rest - and a drag from there moves all of it, as one undo step", async () => {
    const w = await page(<Atoms2D />);
    const plus = w.st().addPlus(10, -10);
    w.st().selectStructure(w.ring[0]);
    w.st().selectPluses([plus], true);
    const depth = w.doc.history().undoDepth;
    await w.press(3, { x: -1.5, y: 0 });
    await w.wait(longPressMs() + 10);
    expect(ids(w.st().sel.atoms)).toEqual(w.structure);
    expect([...w.st().selPluses]).toEqual([plus]);
    await w.move(20);
    await w.move(40);
    await w.release(3, 40);
    expect(w.st().pluses[0].x).toBeCloseTo(11, 5);
    expect(w.st().model.atoms.find((a) => a.id === w.ring[3])!.x).toBeCloseTo(-0.5, 5);
    expect(w.doc.history().undoDepth).toBe(depth + 1);
  });

  it("on an atom of it, part of it selected only: the selection becomes the whole structure, the rest let go", async () => {
    const w = await page(<Atoms2D />);
    const plus = w.st().addPlus(10, -10);
    w.st().toggleAtomSel(w.ring[0]);
    w.st().selectPluses([plus], true);
    await w.press(3, { x: -1.5, y: 0 });
    await w.wait(longPressMs() + 10);
    expect(ids(w.st().sel.atoms)).toEqual(w.structure);
    expect(w.st().selPluses.size).toBe(0);
    await w.release(3);
  });
});
