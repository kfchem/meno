import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, events, extend } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import type { Model } from "../store/types";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { layoutMolecule } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { insidePolygon } from "../../../../lib/layout/geometry";
import { longPressMs } from "../longPress";
import { partTaken } from "../utils/partTaken";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { labelReachOf } from "../utils/labelHits";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";

// What is lit under the pointer is what a press there takes hold of (docs/EDITOR-2D.md, *Selecting*): through the real Atoms2D and
// BondsPick2D, their hit areas met by the renderer's own picking and events, in its own order - a copy just pasted lying over what it is
// of, two bonds that cross, and the drags and the wobble that follow a press.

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

type Listener = (e: object) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, e: object) => {
  for (const f of [...(listeners.get(type) ?? [])]) f(e);
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
  vi.useRealTimers();
});

const ZOOM = 60;
type Pt = { x: number; y: number };
type Store = ReturnType<typeof storeOf>;

/** A page with what `draw` draws on it, its atoms and bonds under the renderer's own events - on `on`, a structure there already, laid out with its labels. */
async function page<T>(draw: (st: () => ReturnType<Store["getState"]>) => T, on?: Model) {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    // (a frame comes at once)
    requestAnimationFrame: (f: (t: number) => void) => (f(0), null),
    cancelAnimationFrame: () => undefined,
  };
  const doc = createWorkspaceDocument();
  if (on) doc.edit("drawn", (d) => ({ ...d, model: on }));
  const store = storeOf(doc);
  if (on) connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const laid = on && layoutMolecule(on.atoms, layoutBonds(on.bonds, new Map(on.atoms.map((a, i) => [a.id, i]))), opts, (styleOf(DEFAULT_STYLE_CHOICE).bondLengthPt * 96) / 72 / L);
  const layout = { atoms: on?.atoms ?? [], bonds: on?.bonds ?? [], opts, layout: laid ?? { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, events });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <Atoms2D />
            <BondsPick2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  type Three = { scene: THREE.Scene; camera: THREE.OrthographicCamera; events: { handlers: Record<"onPointerMove" | "onPointerDown" | "onPointerUp", (e: object) => void> } };
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): Three } }>).get(canvas)!.store;
  const camera = three.getState().camera;
  camera.zoom = ZOOM;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // (drawn once the page is there, as a person draws)
  let drew!: T;
  await act(async () => void (drew = draw(st)));
  const none = () => undefined;
  /** One pointer event at `p` on the page and `px` on the screen from there: the window's capturing listeners first for a release, else the canvas's. */
  const event = (type: "Move" | "Down" | "Up", p: Pt, px: Pt = { x: 0, y: 0 }, held = type !== "Up") =>
    act(async () => {
      const x = 400 + p.x * ZOOM + px.x;
      const y = 300 - p.y * ZOOM + px.y;
      const e = { type: `pointer${type.toLowerCase()}`, offsetX: x, offsetY: y, clientX: x, clientY: y, button: 0, buttons: held ? 1 : 0, pointerId: 1, altKey: false, shiftKey: false, metaKey: false, ctrlKey: false, target: { hasPointerCapture: () => false, setPointerCapture: none, releasePointerCapture: none } };
      three.getState().scene.updateMatrixWorld(true);
      if (type !== "Move") fire(e.type, e);
      three.getState().events.handlers[`onPointer${type}`](e);
      if (type === "Move") fire(e.type, e);
    });
  const hover = (p: Pt) => event("Move", p, undefined, false);
  const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
  const placed = () => new Map(st().model.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
  /** How far each atom has gone since `from`, those that have moved, in px on the screen. */
  const gone = (from: ReturnType<typeof placed>) =>
    Object.fromEntries(st().model.atoms.flatMap((a) => {
      const w = from.get(a.id)!;
      const d = [Math.round((a.x - w.x) * ZOOM), Math.round((w.y - a.y) * ZOOM)];
      return d[0] || d[1] ? [[a.id, d]] : [];
    }));
  return { doc, st, drew, event, hover, wait, placed, gone };
}

const chain = (st: () => ReturnType<Store["getState"]>) => {
  const a = [st().addAtom(-L, 0, "C"), st().addAtom(0, 0, "C"), st().addAtom(0.5 * L, (Math.sqrt(3) / 2) * L, "C")];
  st().addBond(a[0], a[1], 1);
  st().addBond(a[1], a[2], 1);
  return { atoms: a, bonds: st().model.bonds.map((x) => x.id) };
};
/** The chain, and a copy of it pasted where it lies, the copy selected - as Copy and Paste leave it. */
const pasted = (st: () => ReturnType<Store["getState"]>) => {
  const of = chain(st);
  st().selectStructure(of.atoms[0]);
  st().pasteModel(partTaken(st())!.part, undefined, "paste");
  const copy = { atoms: st().model.atoms.map((a) => a.id).filter((id) => !of.atoms.includes(id)), bonds: st().model.bonds.map((x) => x.id).filter((id) => !of.bonds.includes(id)) };
  return { of, copy };
};
const MIDDLE = { x: -0.5 * L, y: 0 };

describe("an atom of a complex", () => {
  it("is dragged wherever its letters are pressed, a ligand round its metal at the length its bond is drawn", async () => {
    // (cis-[Co(en)2Cl2]+: each Cl drawn 1.4 bond lengths from the Co, as Clean-up lays a ligand)
    const complex = drawnFromSmiles("[NH2]1CC[NH2][Co@OH1+]12(Cl)(Cl)[NH2]CC[NH2]2");
    const w = await page(() => undefined, complex);
    const co = complex.atoms.find((a) => a.el === "Co")!;
    const cls = complex.atoms.filter((a) => a.el === "Cl");
    // (Co, N, C, C, N: each chelate's atoms, one after another as the SMILES has them)
    const four = complex.atoms.filter((a) => a.el === "N" || a.el === "C");
    const chelates = [four.slice(0, 4), four.slice(4)].map((r) => [co, ...r]);
    expect(chelates.map((r) => r.map((a) => a.el).join(""))).toEqual(["CoNCCN", "CoNCCN"]);
    expect(cls).toHaveLength(2);
    /** The places of the drawing's 30-degree steps round the Co, as far off as the Cl is drawn. */
    const steps = Array.from({ length: 12 }, (_, k) => ({ x: co.x + 1.4 * L * Math.cos((k * Math.PI) / 6), y: co.y + 1.4 * L * Math.sin((k * Math.PI) / 6) }));
    const inRing = (q: Pt) => chelates.some((ring) => insidePolygon(q, ring));
    for (const cl of cls) {
      // (where it is led: the free place farthest from its own; and a place inside a chelate, where it is not left)
      const off = (q: Pt, from: Pt) => Math.hypot(q.x - from.x, q.y - from.y);
      const free = steps.filter((q) => !inRing(q) && complex.atoms.every((a) => a.id === cl.id || off(q, a) > 0.6 * L)).sort((q, r) => off(r, cl) - off(q, cl))[0];
      const inside = steps.find(inRing)!;
      const f = labelReachOf(storeOf(w.doc))!.get(cl.id)!;
      const middle = (f.y0 + f.y1) / 2;
      for (const p of [cl, { x: f.x0 + 0.05, y: middle }, { x: f.x1 - 0.05, y: middle }, { x: f.x1 - 0.05, y: f.y1 - 0.05 }]) {
        for (const led of [free, inside]) {
          const depth = w.doc.history().undoDepth;
          await w.hover(p);
          expect(w.st().hovered.atomId).toBe(cl.id);
          const at = { x: (led.x - p.x) * ZOOM, y: (p.y - led.y) * ZOOM };
          await w.event("Down", p);
          await w.event("Move", p, { x: at.x / 2, y: at.y / 2 });
          await w.event("Move", p, at);
          await w.event("Up", p, at);
          await w.wait(1000);
          const to = w.placed().get(cl.id)!;
          expect(off(to, co)).toBeCloseTo(1.4 * L);
          expect(inRing(to)).toBe(false);
          if (led === free) {
            expect(off(to, led)).toBeLessThan(1e-6);
            expect(off(to, cl)).toBeGreaterThan(L);
            expect(w.doc.history().undoDepth).toBe(depth + 1);
          }
          if (w.doc.history().undoDepth > depth) await act(async () => void w.doc.undo());
        }
      }
    }
  });
});

describe("a copy just pasted, lying over what it is of", () => {
  for (const [on, p] of [["a bond", MIDDLE], ["an atom", { x: -L, y: 0 }]] as const) {
    it(`dragged by ${on} there, it is the copy, selected, that goes - all of it, as far as the pointer - and nothing of the original; one undo step`, async () => {
      const w = await page(pasted);
      const { of, copy } = w.drew;
      expect([...w.st().sel.atoms].sort()).toEqual([...copy.atoms].sort());
      const from = w.placed();
      const bonds = JSON.stringify(w.st().model.bonds);
      const depth = w.doc.history().undoDepth;
      await w.hover(p);
      const lit = w.st().hovered;
      expect(on === "a bond" ? copy.bonds : copy.atoms).toContain(on === "a bond" ? lit.bondId : lit.atomId);
      await w.event("Down", p);
      await w.event("Move", p, { x: 30, y: -12 });
      await w.event("Move", p, { x: 90, y: -60 });
      await w.event("Up", p, { x: 90, y: -60 });
      await w.wait(1000);
      expect(w.gone(from)).toEqual(Object.fromEntries(copy.atoms.map((id) => [id, [90, -60]])));
      for (const id of of.atoms) expect(w.placed().get(id)).toEqual(from.get(id));
      // (no bond of either turned into a wedge or made double)
      expect(JSON.stringify(w.st().model.bonds)).toBe(bonds);
      expect(w.doc.history().undoDepth).toBe(depth + 1);
    });
  }

  it("the original chosen instead, a drag there takes the original", async () => {
    const w = await page(pasted);
    const { of } = w.drew;
    await act(async () => (w.st().clearSel(), w.st().selectStructure(of.atoms[0])));
    const from = w.placed();
    await w.hover(MIDDLE);
    await w.event("Down", MIDDLE);
    await w.event("Move", MIDDLE, { x: 60, y: 0 });
    await w.event("Up", MIDDLE, { x: 60, y: 0 });
    expect(w.gone(from)).toEqual(Object.fromEntries(of.atoms.map((id) => [id, [60, 0]])));
  });
});

describe("two bonds that cross", () => {
  const cross = (st: () => ReturnType<Store["getState"]>) => {
    const [a, b, c, d] = [st().addAtom(-L, 0, "C"), st().addAtom(L, 0, "C"), st().addAtom(0, -L, "C"), st().addAtom(0, L, "C")];
    st().addBond(a, b, 1);
    st().addBond(c, d, 1);
    const [across, up] = st().model.bonds.map((x) => x.id);
    return { across, up };
  };
  for (const [name, which, p] of [["nearer the one drawn first", "across", { x: 0.1 * L, y: 0.02 * L }], ["nearer the one drawn last", "up", { x: 0.02 * L, y: 0.1 * L }], ["at the crossing itself", "up", { x: 0, y: 0 }]] as const) {
    it(`${name}: the one lit is the one pressed; it stays lit through the press, and its click selects it`, async () => {
      const w = await page(cross);
      const id = w.drew[which];
      await w.hover(p);
      expect(w.st().hovered.bondId).toBe(id);
      await w.event("Down", p);
      // (lit still: the canvas takes a click with nothing lit for one on nothing, which lets the selection go)
      expect(w.st().hovered.bondId).toBe(id);
      await w.event("Up", p);
      expect([...w.st().sel.bonds]).toEqual([id]);
      expect(w.st().hovered.bondId).toBe(id);
    });
  }

  it("the pointer going from the crossing along one of them, the other left behind goes out and that one is lit; off both, none", async () => {
    const w = await page(cross);
    await w.hover({ x: 0, y: 0 });
    await w.hover({ x: 0.5 * L, y: 0 });
    expect(w.st().hovered.bondId).toBe(w.drew.across);
    await w.hover({ x: 0.5 * L, y: 0.6 * L });
    expect(w.st().hovered.bondId).toBeNull();
  });
});

describe("a structure chosen by a press held on it", () => {
  const held = async (p: Pt) => {
    const w = await page(chain);
    await w.hover(p);
    await w.event("Down", p);
    await w.wait(longPressMs() + 200);
    expect(w.st().sel.atoms.size).toBe(3);
    return w;
  };
  for (const [on, p] of [["bond", MIDDLE], ["atom", { x: -L, y: 0 }]] as const) {
    for (const px of [1, 3]) {
      it(`on ${on === "bond" ? "a bond" : "an atom"}, the hand ${px} px off before it lets go: nothing moves, no undo step, the structure chosen`, async () => {
        const w = await held(p);
        const from = w.placed();
        const depth = w.doc.history().undoDepth;
        await w.event("Move", p, { x: px, y: 0 });
        await w.event("Up", p, { x: px, y: 0 });
        expect(w.gone(from)).toEqual({});
        expect(w.doc.history().undoDepth).toBe(depth);
        expect(w.st().sel.atoms.size).toBe(3);
      });
    }

    it(`on ${on === "bond" ? "a bond" : "an atom"} and let go, a plain drag from there moves all of it - in one move of the pointer too - as one step`, async () => {
      const w = await held(p);
      await w.event("Up", p);
      await w.wait(80);
      const from = w.placed();
      const depth = w.doc.history().undoDepth;
      await w.event("Down", p);
      await w.event("Move", p, { x: 60, y: 30 });
      await w.event("Up", p, { x: 60, y: 30 });
      expect(w.gone(from)).toEqual(Object.fromEntries(w.drew.atoms.map((id) => [id, [60, 30]])));
      expect(w.doc.history().undoDepth).toBe(depth + 1);
    });
  }
});
