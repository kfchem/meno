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
import { DOUBLE_CLICK_MS, MOV_PX } from "../constants";
import { Atoms2D } from "./Atoms2D";
import BondsPick2D from "./BondsPick2D";

// In the drawing a click selects, and a click again edits (docs/EDITOR-2D.md, *How it is worked*), through the real components -
// Atoms2D's and BondsPick2D's own press and release, the window's capturing listeners, the clock faked: on a bond, a click selects it
// alone and changes nothing, a click again turns it, a double-click makes it double as one step whether it was selected or not; on an
// atom, a click selects it alone, a click again pulses it and opens its label, quiet, once DOUBLE_CLICK_MS has passed since the press
// with no second press - a second press drawing a bond instead, no field ever, a key or another press letting the wait go.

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

type Handlers = { onPointerDown?: (e: unknown) => void; onPointerUp?: (e: unknown) => void };

/** A page with a ring of six (three double bonds), a chain of two out of it ending in an O, and an N alone; one of the page's layers on it. */
async function page(layer: ReactElement) {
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
  const L = 1.5;
  const ring: number[] = [];
  for (let i = 0; i < 6; i++) ring.push(st().addAtom(L * Math.cos((Math.PI / 3) * i), L * Math.sin((Math.PI / 3) * i), "C"));
  for (let i = 0; i < 6; i++) st().addBond(ring[i], ring[(i + 1) % 6], i % 2 === 0 ? 2 : 1);
  const c1 = st().addAtom(3, 0, "C");
  const o = st().addAtom(4.3, 0.75, "O");
  st().addBond(ring[0], c1, 1);
  st().addBond(c1, o, 1);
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
  let handlers: Handlers | null = null;
  three.scene.traverse((o) => {
    const h = (o as unknown as { __r3f?: { handlers?: Handlers } }).__r3f?.handlers;
    if (!handlers && h?.onPointerDown && (o as THREE.InstancedMesh).isInstancedMesh) handlers = h;
  });
  const at = { x: 400, y: 300 };
  const pointer = (x: number, buttons: number) => ({ clientX: x, clientY: at.y, button: 0, buttons, pointerId: 1, altKey: false, shiftKey: false, metaKey: false, ctrlKey: false });
  /** A press on the thing of index `index` in its layer, at `point` on the page: the window's capturing listeners first, then the layer's own. */
  const press = async (index: number, point: { x: number; y: number }) => {
    await act(async () => fire("pointerdown", pointer(at.x, 1)));
    await act(async () => handlers!.onPointerDown!({ instanceId: index, point, pointerId: 1, stopPropagation: () => undefined, nativeEvent: pointer(at.x, 1) }));
  };
  /** The button let go, `dx` pixels across from where it was pressed: the window's capturing listeners first, then the layer's own. */
  const release = async (index: number, dx = 0) => {
    await act(async () => fire("pointerup", pointer(at.x + dx, 0)));
    await act(async () => handlers!.onPointerUp?.({ instanceId: index, pointerId: 1, stopPropagation: () => undefined, nativeEvent: pointer(at.x + dx, 0) }));
  };
  const click = async (index: number, point: { x: number; y: number }) => {
    await press(index, point);
    await release(index);
  };
  /** A press somewhere else on the page - nothing of this layer's under it. */
  const pressElsewhere = async () => {
    await act(async () => fire("pointerdown", pointer(at.x + 200, 1)));
    await act(async () => fire("pointerup", pointer(at.x + 200, 0)));
  };
  const key = async (k: string) => act(async () => fire("keydown", { key: k, code: k, target: null, ctrlKey: false, metaKey: false, altKey: false, shiftKey: k === "Shift", preventDefault: () => undefined }));
  const wait = async (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
  const move = async (dx: number) => act(async () => fire("pointermove", pointer(at.x + dx, 1)));
  const index = (id: number) => st().model.atoms.findIndex((a) => a.id === id);
  const chain = () => st().model.bonds.findIndex((b) => b.a === c1 && b.b === o);
  const ringDouble = () => st().model.bonds.findIndex((b) => b.a === ring[0] && b.b === ring[1]);
  const atomAt = (id: number) => {
    const a = st().model.atoms.find((x) => x.id === id)!;
    return { x: a.x, y: a.y };
  };
  return { doc, store, st, ring, c1, o, alone, press, release, click, pressElsewhere, key, wait, move, index, chain, ringDouble, atomAt, found: handlers != null };
}

const ids = (s: Set<number>) => new Set(s);
const CHAIN_MIDDLE = { x: 3.65, y: 0.375 };

describe("a bond: a click selects it, a click again turns it", () => {
  it("one click on a bond not selected selects it alone - no atoms, what else was selected let go - and changes nothing, no step", async () => {
    const w = await page(<BondsPick2D />);
    expect(w.found).toBe(true);
    w.st().setSel({ atoms: new Set([w.alone]), bonds: new Set() }, w.alone);
    w.st().selectAlone("picture", 7);
    const depth = w.doc.history().undoDepth;
    const before = w.st().model.bonds[w.chain()];
    await w.click(w.chain(), CHAIN_MIDDLE);
    // (at once, as the button comes up)
    expect(ids(w.st().sel.bonds)).toEqual(new Set([before.id]));
    expect(w.st().sel.atoms.size).toBe(0);
    expect(w.st().selPictures.size).toBe(0);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(w.st().model.bonds[w.chain()]).toEqual(before);
    expect(w.doc.history().undoDepth).toBe(depth);
  });

  it("a click again on the bond selected alone turns it as the key 1 does, after the double-click's short wait, one step - and each click after that turns it again", async () => {
    const w = await page(<BondsPick2D />);
    const id = w.st().model.bonds[w.chain()].id;
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(400);
    const depth = w.doc.history().undoDepth;
    const pulses = w.st().hoverPulse.nonce;
    await w.click(w.chain(), CHAIN_MIDDLE);
    // (its band pulses at the press that changes it)
    expect(w.st().hoverPulse.nonce).toBe(pulses + 1);
    await w.wait(199);
    expect(w.st().model.bonds[w.chain()].stereo ?? "none").toBe("none");
    await w.wait(1);
    expect(w.st().model.bonds[w.chain()].stereo).toBe("up");
    expect(w.doc.history().undoDepth).toBe(depth + 1);
    expect(ids(w.st().sel.bonds)).toEqual(new Set([id]));
    await w.wait(400);
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(400);
    expect(w.st().model.bonds[w.chain()].stereo).toBe("down");
    expect(w.doc.history().undoDepth).toBe(depth + 2);
  });

  it("a click on a bond not selected does not pulse its band: nothing about it changes", async () => {
    const w = await page(<BondsPick2D />);
    // (the pointer on it already, as it is when it is clicked)
    w.st().setHoveredFromId(w.st().model.bonds[w.chain()].id);
    await w.wait(1);
    const pulses = w.st().hoverPulse.nonce;
    await w.click(w.chain(), CHAIN_MIDDLE);
    expect(w.st().hoverPulse.nonce).toBe(pulses);
  });

  for (const selected of [false, true]) {
    it(`a double-click on a bond ${selected ? "selected alone" : "not selected"} makes it double, one step${selected ? ", the bond still selected" : ", the selection as it was before the first click"}`, async () => {
      const w = await page(<BondsPick2D />);
      const id = w.st().model.bonds[w.chain()].id;
      if (selected) {
        await w.click(w.chain(), CHAIN_MIDDLE);
        await w.wait(400);
      } else w.st().setSel({ atoms: new Set([w.alone]), bonds: new Set() }, w.alone);
      const depth = w.doc.history().undoDepth;
      await w.click(w.chain(), CHAIN_MIDDLE);
      await w.wait(80);
      await w.click(w.chain(), CHAIN_MIDDLE);
      await w.wait(DOUBLE_CLICK_MS + 400);
      expect(w.st().model.bonds[w.chain()].order).toBe(2);
      expect(w.doc.history().undoDepth).toBe(depth + 1);
      if (selected) expect(ids(w.st().sel.bonds)).toEqual(new Set([id]));
      else {
        expect(ids(w.st().sel.atoms)).toEqual(new Set([w.alone]));
        expect(w.st().sel.bonds.size).toBe(0);
      }
    });
  }

  it("a double-click whose second click comes after the selected bond's turn: the turn taken back, made double, one step", async () => {
    const w = await page(<BondsPick2D />);
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(400);
    const depth = w.doc.history().undoDepth;
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(250);
    expect(w.st().model.bonds[w.chain()].stereo).toBe("up");
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(w.st().model.bonds[w.chain()].order).toBe(2);
    expect(w.st().model.bonds[w.chain()].stereo ?? "none").toBe("none");
    expect(w.doc.history().undoDepth).toBe(depth + 1);
  });

  it("a triple-click on a bond not selected makes it triple; a double bond of the ring double-clicked moves its second line", async () => {
    const w = await page(<BondsPick2D />);
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(60);
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(60);
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(w.st().model.bonds[w.chain()].order).toBe(3);
    const ringMiddle = { x: 0.75 * (1 + Math.cos(Math.PI / 3)), y: 0.75 * Math.sin(Math.PI / 3) };
    const before = w.st().model.bonds[w.ringDouble()];
    await w.click(w.ringDouble(), ringMiddle);
    await w.wait(60);
    await w.click(w.ringDouble(), ringMiddle);
    await w.wait(DOUBLE_CLICK_MS + 400);
    const after = w.st().model.bonds[w.ringDouble()];
    expect(after.order).toBe(2);
    expect(after.doubleMode).not.toBe(before.doubleMode);
  });

  it("a click on a bond in a larger selection selects it alone and turns nothing", async () => {
    const w = await page(<BondsPick2D />);
    w.st().selectStructure(w.c1);
    const before = w.st().model.bonds[w.chain()];
    const depth = w.doc.history().undoDepth;
    await w.click(w.chain(), CHAIN_MIDDLE);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(ids(w.st().sel.bonds)).toEqual(new Set([before.id]));
    expect(w.st().sel.atoms.size).toBe(0);
    expect(w.st().model.bonds[w.chain()]).toEqual(before);
    expect(w.doc.history().undoDepth).toBe(depth);
  });
});

describe("an atom: a click selects it, a click again opens its label after the double-click's wait", () => {
  it("one click on an atom not selected selects it alone at once - what else was selected let go - and opens nothing", async () => {
    const w = await page(<Atoms2D />);
    expect(w.found).toBe(true);
    w.st().selectAlone("arrow", 3);
    const depth = w.doc.history().undoDepth;
    await w.click(w.index(w.ring[3]), w.atomAt(w.ring[3]));
    expect(ids(w.st().sel.atoms)).toEqual(new Set([w.ring[3]]));
    expect(w.st().selArrows.size).toBe(0);
    await w.wait(DOUBLE_CLICK_MS + 400);
    expect(w.st().labelEdit.active).toBe(false);
    expect(w.doc.history().undoDepth).toBe(depth);
  });

  it("a click again on a carbon selected alone: its ring pulses at once, and once DOUBLE_CLICK_MS has passed since the press its label opens quiet - no C, all selected - no step", async () => {
    const w = await page(<Atoms2D />);
    const a = w.ring[3];
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(DOUBLE_CLICK_MS + 100);
    const depth = w.doc.history().undoDepth;
    const pulses = w.st().atomPulse.nonce;
    await w.click(w.index(a), w.atomAt(a));
    expect(w.st().atomPulse).toEqual({ id: a, nonce: pulses + 1 });
    expect(ids(w.st().sel.atoms)).toEqual(new Set([a]));
    await w.wait(DOUBLE_CLICK_MS - 1);
    expect(w.st().labelEdit.active).toBe(false);
    await w.wait(1);
    expect(w.st().labelEdit).toMatchObject({ active: true, atomId: a, value: "", selectAll: true, quiet: true });
    expect(w.st().labelEdit.grow).toBe(false);
    expect(w.doc.history().undoDepth).toBe(depth);
  });

  it("a click again on an O selected alone opens its label with the O in it, all selected, to be typed over", async () => {
    const w = await page(<Atoms2D />);
    await w.click(w.index(w.o), w.atomAt(w.o));
    await w.wait(DOUBLE_CLICK_MS + 100);
    await w.click(w.index(w.o), w.atomAt(w.o));
    await w.wait(DOUBLE_CLICK_MS);
    expect(w.st().labelEdit).toMatchObject({ active: true, atomId: w.o, value: "O", selectAll: true, quiet: true });
  });

  it("a second press inside the wait lets it go and draws the bond it is dragged out to: no field ever, the atom still selected, one step", async () => {
    const w = await page(<Atoms2D />);
    const a = w.ring[3];
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(DOUBLE_CLICK_MS + 100);
    const bonds = w.st().model.bonds.length;
    const depth = w.doc.history().undoDepth;
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(120);
    await w.press(w.index(a), w.atomAt(a));
    await w.move(MOV_PX + 20);
    await w.move(60);
    await w.release(w.index(a), 60);
    await w.wait(DOUBLE_CLICK_MS * 3);
    expect(w.st().labelEdit.active).toBe(false);
    expect(w.st().labelEnd).toBeNull();
    expect(w.st().model.bonds.length).toBe(bonds + 1);
    expect(w.doc.history().undoDepth).toBe(depth + 1);
    expect(ids(w.st().sel.atoms)).toEqual(new Set([a]));
  });

  it("a double-click on an atom not selected takes the first click's selection back: the selection as it was", async () => {
    const w = await page(<Atoms2D />);
    w.st().setSel({ atoms: new Set([w.alone]), bonds: new Set() }, w.alone);
    const a = w.ring[3];
    await w.click(w.index(a), w.atomAt(a));
    expect(ids(w.st().sel.atoms)).toEqual(new Set([a]));
    await w.wait(100);
    await w.click(w.index(a), w.atomAt(a));
    expect(ids(w.st().sel.atoms)).toEqual(new Set([w.alone]));
    await w.wait(DOUBLE_CLICK_MS * 3);
    expect(w.st().labelEdit.active).toBe(false);
  });

  for (const k of ["1", "Delete", "o", "+", " "]) {
    it(`the key ${JSON.stringify(k)} pressed during the wait lets it go: no field opens after it`, async () => {
      const w = await page(<Atoms2D />);
      const a = w.ring[3];
      await w.click(w.index(a), w.atomAt(a));
      await w.wait(DOUBLE_CLICK_MS + 100);
      await w.click(w.index(a), w.atomAt(a));
      await w.wait(200);
      await w.key(k);
      await w.wait(DOUBLE_CLICK_MS * 2);
      expect(w.st().labelEdit.active).toBe(false);
    });
  }

  it("Shift alone during the wait does nothing to it: the field opens", async () => {
    const w = await page(<Atoms2D />);
    const a = w.ring[3];
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(DOUBLE_CLICK_MS + 100);
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(200);
    await w.key("Shift");
    await w.wait(DOUBLE_CLICK_MS);
    expect(w.st().labelEdit.active).toBe(true);
  });

  it("a press anywhere else during the wait lets it go", async () => {
    const w = await page(<Atoms2D />);
    const a = w.ring[3];
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(DOUBLE_CLICK_MS + 100);
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(200);
    await w.pressElsewhere();
    await w.wait(DOUBLE_CLICK_MS * 2);
    expect(w.st().labelEdit.active).toBe(false);
  });

  it("a click on one atom of a larger selection selects it alone as the button comes up, and never opens its label", async () => {
    const w = await page(<Atoms2D />);
    w.st().selectStructure(w.c1);
    const a = w.ring[3];
    await w.click(w.index(a), w.atomAt(a));
    expect(ids(w.st().sel.atoms)).toEqual(new Set([a]));
    expect(w.st().sel.bonds.size).toBe(0);
    await w.wait(DOUBLE_CLICK_MS * 3);
    expect(w.st().labelEdit.active).toBe(false);
  });

  it("held on the atom selected alone: the hold wins - its structure selected, no field after the release", async () => {
    const w = await page(<Atoms2D />);
    const a = w.ring[3];
    await w.click(w.index(a), w.atomAt(a));
    await w.wait(DOUBLE_CLICK_MS + 100);
    await w.press(w.index(a), w.atomAt(a));
    await w.wait(longPressMs() + 10);
    await w.release(w.index(a));
    await w.wait(DOUBLE_CLICK_MS * 2);
    expect(w.st().sel.atoms.size).toBe(8);
    expect(w.st().labelEdit.active).toBe(false);
  });

  // (an arrow being drawn, a chain being traced, a question asked on the page, ink: each takes the press as its own - and none of them
  //  is left with a field opening, nor the selection changed, by a click again or a wait begun before it)
  const modes: [string, (w: Awaited<ReturnType<typeof page>>) => void][] = [
    ["an arrow being drawn", (w) => w.st().setPushDraw({ from: null, half: false, pointer: null, to: null })],
    ["a chain being traced", (w) => w.st().startExtend(w.alone, "chain", true)],
    ["a question asked on the page", (w) => w.store.setState({ asked: { conversation: 1, structure: 1, atoms: [w.ring[0]], question: "Which atom?" } })],
    ["ink", (w) => w.st().setInkMode({ tool: "pen", color: null, width: 1 } as never)],
  ];
  for (const [what, begin] of modes) {
    it(`with ${what}: a click again opens no field and changes no selection; a wait begun before it opens none`, async () => {
      const w = await page(<Atoms2D />);
      const a = w.ring[3];
      await w.click(w.index(a), w.atomAt(a));
      await w.wait(DOUBLE_CLICK_MS + 100);
      begin(w);
      const pulses = w.st().atomPulse.nonce;
      await w.click(w.index(a), w.atomAt(a));
      await w.wait(DOUBLE_CLICK_MS * 2);
      expect(w.st().labelEdit.active).toBe(false);
      expect(w.st().atomPulse.nonce).toBe(pulses);
      expect(ids(w.st().sel.atoms)).toEqual(new Set([a]));
      // (a wait already under way as it begins)
      const w2 = await page(<Atoms2D />);
      await w2.click(w2.index(a), w2.atomAt(a));
      await w2.wait(DOUBLE_CLICK_MS + 100);
      await w2.click(w2.index(a), w2.atomAt(a));
      await w2.wait(100);
      begin(w2);
      await w2.wait(DOUBLE_CLICK_MS * 2);
      expect(w2.st().labelEdit.active).toBe(false);
    });
  }
});

describe("a label opened by a click again", () => {
  it("left as it was, kept by Enter: nothing written, no step, nothing armed for an Enter after it", async () => {
    const w = await page(<Atoms2D />);
    const depth = w.doc.history().undoDepth;
    w.st().beginLabelEdit(w.o, "", { select: true, quiet: true });
    w.st().commitLabelEdit("O", true);
    expect(w.st().labelEdit.active).toBe(false);
    expect(w.st().labelEnd?.how).toBe("same");
    expect(w.st().labelKept).toBeNull();
    expect(w.doc.history().undoDepth).toBe(depth);
  });

  it("a carbon's left empty: nothing written, no step", async () => {
    const w = await page(<Atoms2D />);
    const depth = w.doc.history().undoDepth;
    w.st().beginLabelEdit(w.ring[3], "", { select: true, quiet: true });
    w.st().commitLabelEdit("", true);
    expect(w.st().labelKept).toBeNull();
    expect(w.doc.history().undoDepth).toBe(depth);
    expect(w.st().model.atoms.find((a) => a.id === w.ring[3])!.el).toBe("C");
  });

  it("typed over - OMe: written as one step, Enter armed as ever; Escape instead: nothing written", async () => {
    const w = await page(<Atoms2D />);
    const depth = w.doc.history().undoDepth;
    w.st().beginLabelEdit(w.ring[3], "", { select: true, quiet: true });
    w.st().setLabelEditValue("OMe");
    w.st().commitLabelEdit("OMe", true);
    expect(w.doc.history().undoDepth).toBe(depth + 1);
    expect(w.st().labelEnd?.how).toBe("kept");
    expect(w.st().labelKept?.atomId).toBe(w.ring[3]);
    const depth2 = w.doc.history().undoDepth;
    w.st().beginLabelEdit(w.ring[4], "", { select: true, quiet: true });
    w.st().setLabelEditValue("OMe");
    w.st().cancelLabelEdit();
    expect(w.st().labelEnd?.how).toBe("cancelled");
    expect(w.doc.history().undoDepth).toBe(depth2);
  });
});
