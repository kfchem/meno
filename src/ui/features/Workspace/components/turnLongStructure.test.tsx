/**
 * A long structure turned by its selection's handle, through the real handle (Selection2D), the real shared layout (DrawnLayoutProvider)
 * and the real marks (DrawingMarks2D), drawn into a scene without WebGL: at every move of the pointer it is drawn where the pointer has
 * it - never on its way there, behind it - and drawn there as it would be drawn at rest, its labels upright on the side they go; the
 * reading of its stereochemistry, by far the most of such a frame once, is done as it is let go and at no move; and the turn is one step
 * of undo. (docs/EDITOR-2D.md, *Pointer and keys, in 2D and 3D*)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { layoutMolecule } from "../../../../lib/chem/layout2d";
import { peptide } from "../../../../testing/peptide";
import { selectionMoving } from "../utils/dragSelection";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import DrawingMarks2D from "./DrawingMarks2D";
import Selection2D from "./Selection2D";
import { heardOnMac } from "../../../../test/macCtrl";

// (how often the stereochemistry is read from the drawing: counted, and read as it is)
const reading = vi.hoisted(() => ({ times: 0 }));
vi.mock("../../../../lib/layout/drawn", async (actual) => {
  const real = await actual<typeof import("../../../../lib/layout/drawn")>();
  return { ...real, unsureStereo: (...a: Parameters<typeof real.unsureStereo>) => (reading.times++, real.unsureStereo(...a)) };
});
// (the system the press is on, whatever system the tests run on - on a Mac a Ctrl-press is the system's right-click)
const platform = vi.hoisted(() => ({ mac: null as boolean | null }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  return { ...real, asksForMenu: (e: Parameters<typeof real.asksForMenu>[0], mac: boolean) => real.asksForMenu(e, platform.mac ?? mac) };
});
// (the cursor, and what is drawn of the marks and of the button, are not asked about here)
vi.mock("../../../theme/cursors", async (actual) => ({ ...(await actual<object>()), holdCursor: () => () => undefined }));
vi.mock("./ChemMarks2D", () => ({ default: () => null }));
vi.mock("./Make3dButton2D", () => ({ default: () => null, onMake3dButton: () => false }));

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
  const host = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  const own = {
    render: none,
    getPixelRatio: () => 1,
    domElement: { ...host, parentElement: host },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

type Listener = (e: object) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, x: number, y: number, buttons: number) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ type, clientX: x, clientY: y, pointerId: 1, button: 0, buttons, preventDefault: () => undefined, stopPropagation: () => undefined });
};
// (the browser's frames, each asked for run once at the test's word, by the test's clock)
let asked: ((t: number) => void)[] = [];
let clock = 0;
const mounted: (() => Promise<void>)[] = [];
beforeEach(() => {
  const w = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    requestAnimationFrame: (f: (t: number) => void) => asked.push(f),
    cancelAnimationFrame: () => void (asked = []),
    devicePixelRatio: 1,
  };
  vi.stubGlobal("window", w);
  vi.stubGlobal("KeyboardEvent", class {});
  vi.stubGlobal("requestAnimationFrame", w.requestAnimationFrame);
  vi.stubGlobal("cancelAnimationFrame", w.cancelAnimationFrame);
  clock = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  reading.times = 0;
});
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  asked = [];
  selectionMoving.active = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Handlers = { onPointerDown?: (e: unknown) => void };
/** A press as the page hears it, on the system it is on. */
const pressed = (e: Record<string, unknown>) => (platform.mac ? heardOnMac()("pointerdown", e)! : e);

/** A page with the drawing `m`, its atoms `taken` selected - all of it, unless said - and the handle that turns them; `with3d`, a molecule in 3D there too, on the middle of those atoms, turned with them. */
async function pageOf(m: Model, taken: readonly number[] = m.atoms.map((a) => a.id), with3d = false) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("add", (d) => ({ ...d, model: m, nextId: 1 + Math.max(...m.bonds.map((b) => b.id)) }));
  if (with3d) doc.edit("add", (d) => addMolecule3d(d, { atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [], at: { x: 0, y: 0 } }));
  const seen: { drawn: DrawnLayout | null } = { drawn: null };
  function Seen() {
    seen.drawn = useDrawnLayout();
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <DrawingMarks2D active />
          <Selection2D make3d={() => undefined} />
          <Seen />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(canvas)!.store.getState();
  /** One frame: what the page asked the browser for, then what the canvas draws. */
  const frame = async () => {
    clock += 1000 / 60;
    await act(async () => {
      for (const f of asked.splice(0)) f(clock);
      three.advance(clock);
    });
  };
  const on = new Set(taken);
  await act(async () => {
    store.getState().setSel({ atoms: on, bonds: new Set(m.bonds.filter((b) => on.has(b.a) && on.has(b.b)).map((b) => b.id)) });
    if (with3d) store.getState().selectMolecules3d(store.getState().molecules3d.map((x) => x.id), true);
  });
  for (let k = 0; k < 40; k++) await frame();
  // (the handle: the one thing here that takes a press)
  let press: Handlers["onPointerDown"];
  let handle: THREE.Object3D | undefined;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: Handlers } }).__r3f?.handlers;
    if (h?.onPointerDown) [press, handle] = [h.onPointerDown, o];
  });
  const screen = (p: { x: number; y: number }) => {
    const v = new THREE.Vector3(p.x, p.y, 0).project(three.camera);
    return { x: ((v.x + 1) / 2) * 800, y: ((1 - v.y) / 2) * 600 };
  };
  const xs = m.atoms.filter((a) => on.has(a.id)).map((a) => a.x);
  const ys = m.atoms.filter((a) => on.has(a.id)).map((a) => a.y);
  const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const from = { x: handle!.position.x, y: handle!.position.y };
  /** Where the pointer is on the screen with the handle carried `degrees` round the middle. */
  const at = (degrees: number) => {
    const t = (degrees * Math.PI) / 180;
    const [dx, dy] = [from.x - mid.x, from.y - mid.y];
    return screen({ x: mid.x + dx * Math.cos(t) - dy * Math.sin(t), y: mid.y + dx * Math.sin(t) + dy * Math.cos(t) });
  };
  const nativeEvent = (p: { x: number; y: number }) => ({ clientX: p.x, clientY: p.y, button: 0, buttons: 1, pointerId: 1, shiftKey: false });
  return {
    doc,
    store,
    m,
    seen,
    frame,
    hold: (keys: { ctrlKey?: boolean } = {}) => act(async () => press!({ nativeEvent: pressed({ ...nativeEvent(at(0)), ...keys }), stopPropagation: () => undefined })),
    turnTo: (degrees: number) => act(async () => fire("pointermove", at(degrees).x, at(degrees).y, 1)),
    letGo: (degrees: number) => act(async () => fire("pointerup", at(degrees).x, at(degrees).y, 0)),
  };
}

/** A page with a peptide of `n` residues, all of it selected. */
const page = (n: number) => pageOf(peptide(n));

/** Each atom, where it is. */
const places = (atoms: readonly { id: number; x: number; y: number }[]) => atoms.map((a) => [a.id, a.x, a.y]);
/** Each label as it is set - which atom's, its letters, in how many lines - and where, to a millionth of a unit. */
const labels = (l: DrawnLayout["layout"]) => l.texts.map((t) => [t.atom, t.text, t.stack ?? "", Math.round(t.x * 1e6) / 1e6 + 0, Math.round(t.y * 1e6) / 1e6 + 0].join(" "));

describe("a long structure turned by its handle", () => {
  it("is drawn at every move where the pointer has it, its labels as they go there, and its stereochemistry read once, as it is let go", async () => {
    const { doc, store, m, seen, frame, hold, turnTo, letGo } = await page(30);
    const drawn = () => seen.drawn!;
    const written = () => drawn().layout.texts.map((t) => t.text).join();
    const atRest = written();
    const before = store.getState().model;
    await hold();
    expect(selectionMoving.active).toBe(true);
    reading.times = 0;
    let moved = 0;
    let otherwise = 0;
    for (let degrees = 9; degrees <= 198; degrees += 9) {
      const was = store.getState().model;
      await turnTo(degrees);
      await frame();
      const now = store.getState().model;
      if (now !== was) moved++;
      // (an end of it goes many bonds' lengths in such a frame: drawn there, not eased towards it)
      expect(places(drawn().atoms), `${degrees}`).toEqual(places(now.atoms));
      const { atoms, bonds, opts, laidAt } = drawn();
      expect(labels(drawn().layout), `${degrees}`).toEqual(labels(layoutMolecule(atoms, bonds, opts, laidAt, true)));
      if (written() !== atRest) otherwise++;
    }
    expect(moved).toBeGreaterThan(15);
    // (NH become HN on the way round: set at each place, not carried as they were)
    expect(otherwise).toBeGreaterThan(3);
    expect(reading.times).toBe(0);
    await letGo(198);
    for (let k = 0; k < 60; k++) await frame();
    expect(selectionMoving.active).toBe(false);
    expect(reading.times).toBe(1);
    // (let go: drawn as a drawing opened with it there)
    const { atoms, bonds, opts, laidAt, layout } = drawn();
    expect(places(atoms)).toEqual(places(store.getState().model.atoms));
    expect(layout.texts).toEqual(layoutMolecule(atoms, bonds, opts, laidAt).texts);
    // (it was turned, every atom as far from the middle as it was, and one step back puts it where it stood)
    const far = (q: { atoms: readonly { x: number; y: number }[] }) => Math.hypot(q.atoms[0].x - q.atoms[m.atoms.length - 1].x, q.atoms[0].y - q.atoms[m.atoms.length - 1].y);
    expect(far(store.getState().model)).toBeCloseTo(far(before), 9);
    expect(places(store.getState().model.atoms)).not.toEqual(places(before.atoms));
    await act(async () => void doc.undo());
    expect(places(store.getState().model.atoms)).toEqual(places(before.atoms));
  });
});

describe("a Ctrl-press on the turn handle", () => {
  for (const mac of [true, false]) {
    it(mac ? "on a Mac is the system's right-click: nothing turns, and no undo step is left" : "off a Mac is the main press it was: the structure turns", async () => {
      platform.mac = mac;
      try {
        const { doc, store, frame, hold, turnTo, letGo } = await page(2);
        const before = places(store.getState().model.atoms);
        const depth = doc.history().undoDepth;
        await hold({ ctrlKey: true });
        expect(selectionMoving.active).toBe(!mac);
        await turnTo(90);
        await frame();
        await letGo(90);
        await frame();
        if (mac) expect(places(store.getState().model.atoms)).toEqual(before);
        else expect(places(store.getState().model.atoms)).not.toEqual(before);
        expect(doc.history().undoDepth).toBe(depth + (mac ? 0 : 1));
      } finally {
        platform.mac = null;
      }
    });
  }
});

describe("part of a drawing turned by the handle", () => {
  // (four atoms, A-C crossing B-D at the middle, A-C said to be behind; C and D turned half round their middle, each where the other was:
  //  the two bonds no longer cross - drawn by hand)
  const crossed: Model = {
    atoms: [[1, -2, -2], [2, 2, -2], [3, 2, 2], [4, -2, 2]].map(([id, x, y]) => ({ id, x, y, el: "C", r: 0 })),
    bonds: [{ id: 11, a: 1, b: 3, order: 1, behind: [12] }, { id: 12, a: 2, b: 4, order: 1 }],
  };

  it.each([["alone", false], ["together with a molecule in 3D", true]])("%s: a mark between bonds it leaves apart is kept while it turns, and gone as it is let go, in the turn's one step", async (_how, with3d) => {
    const { doc, store, frame, hold, turnTo, letGo } = await pageOf(crossed, [3, 4], with3d);
    const mark = () => store.getState().model.bonds.find((b) => b.id === 11)!.behind;
    const at = (id: number) => store.getState().model.atoms.find((a) => a.id === id)!;
    const before = doc.getState();
    await hold();
    for (const degrees of [60, 120, 180]) {
      await turnTo(degrees);
      for (let k = 0; k < 30; k++) await frame();
    }
    expect([at(3).x, at(4).x].map((x) => Math.round(x * 100) / 100)).toEqual([-2, 2]);
    expect(mark()).toEqual([12]);
    await letGo(180);
    expect(mark()).toBeUndefined();
    expect(Object.keys(store.getState().turns3d)).toHaveLength(with3d ? 1 : 0);
    doc.undo();
    expect(mark()).toEqual([12]);
    expect(doc.getState().model).toEqual(before.model);
    expect(Object.values(store.getState().turns3d).filter(Boolean)).toEqual([]);
  });
});
