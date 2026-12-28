/**
 * Catalytic cycles join the rest of the selection (docs/EDITOR-2D.md,
 * *Catalytic cycles*): a box or a lasso takes one whose whole circle it
 * holds; Ctrl (⌘) and a click on its line adds it to the selection or takes
 * it out, the rest kept; the copy key and a drag from its line drags a copy
 * of it with what lies on it. Through the page's own box (Selection2D) and
 * the cycle's own press (Cycles2D), on a window and a canvas as a browser
 * sends pointers to them (test/pointerPage): a press is heard by the page's
 * box first, as it listens on the canvas's container in the capture phase,
 * and then by the cycle's line.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf, type EditorStore } from "../store";
import { createWorkspaceDocument, withImportedScheme } from "../document";
import { stacksTaken } from "../utils/stacks";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import type { Drawn } from "../store/types";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import Selection2D from "./Selection2D";
import Cycles2D from "./Cycles2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const B = NOMINAL_BOND_LENGTH;
/** The key that adds to the selection, and the one that copies on a drag: ⌘ and Option on a Mac, Ctrl for both elsewhere. */
const ADD = IS_MAC ? { metaKey: true } : { ctrlKey: true };
const COPY = IS_MAC ? { altKey: true } : { ctrlKey: true };

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
});

/** A renderer that draws nothing, on `dom`. */
function nothingDrawn(dom: Part): object {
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
    domElement: dom,
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

// (20 px of the screen to a unit of the page, its middle at the canvas's: 800 x 600)
const screenOf = (p: { x: number; y: number }) => ({ x: 400 + p.x * 20, y: 300 - p.y * 20 });

/** A two-carbon structure whose middle is at (x, y), let go of. */
function ethane(store: EditorStore, x: number, y: number) {
  const n = store.getState().model.atoms.length;
  const atoms = [
    { id: 1, x: x - B / 2, y, el: "C" },
    { id: 2, x: x + B / 2, y, el: "C" },
  ];
  store.getState().pasteModel({ atoms, bonds: [{ id: 1, a: 1, b: 2, order: 1 }] } as unknown as Drawn);
  store.getState().clearSel();
  return store.getState().model.atoms.slice(n).map((a) => a.id);
}

/**
 * The page: the box and the catalytic cycles, on a canvas within the box
 * its events are heard on - and a cycle two bonds round (3.6 units, 72 px)
 * about the page's middle.
 */
async function page() {
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const before = { window: g.window, HTMLElement: g.HTMLElement, PointerEvent: g.PointerEvent };
  g.window = win;
  g.HTMLElement = Part;
  g.PointerEvent = function PointerEvent(type: string, init: Record<string, unknown>) {
    return pageEvent(type, init);
  };
  gone.push(() => void Object.assign(g, before));
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  const app = win.part();
  const host = win.part(app);
  const canvas = win.part(host);
  const root3 = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(root3);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <Selection2D make3d={() => undefined} />
            <Cycles2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const cycle = await act(async () => st().addCycle({ x: 0, y: 0, r: 2 * B })!);
  const three = _roots.get(root3)!.store;
  /** The handlers of a cycle's line, `id`'s: the unseen ring that takes a press. */
  const line = (id: number) => {
    const c = st().cycles.find((x) => x.id === id)!;
    let found: { onPointerMove: (e: unknown) => void; onPointerDown: (e: unknown) => void } | null = null;
    three.getState().scene.traverse((o) => {
      const h = (o as unknown as { __r3f?: { handlers?: { onPointerMove?: (e: unknown) => void; onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers;
      if (h?.onPointerMove && h.onPointerDown && o.position.x === c.x && o.position.y === c.y) found = h as never;
    });
    return { c, h: found! };
  };
  /** A pointer event as the page hears it - with the main button held, unless told - and its frames run. */
  const send = async (type: string, x: number, y: number, fields: Record<string, unknown> = {}) => {
    let e: unknown = null;
    await act(() => {
      e = win.pointer(type, canvas, x, y, fields);
      win.runFrames();
    });
    return e;
  };
  /**
   * A press on the line of the cycle `id`, at `deg` round from its right, with `keys` held: the pointer brought over it first
   * (its line lit), then the press - heard by the page's box, then by the line.
   */
  const pressOnLine = async (id: number, deg: number, keys: Record<string, unknown> = {}) => {
    const { c, h } = line(id);
    const a = (deg * Math.PI) / 180;
    const at = { x: c.x + c.r * Math.cos(a), y: c.y + c.r * Math.sin(a) };
    const s = screenOf(at);
    await act(async () => h.onPointerMove({ point: new THREE.Vector3(at.x, at.y, 0), stopPropagation: () => undefined }));
    const e = await send("pointerdown", s.x, s.y, keys);
    await act(async () => h.onPointerDown({ nativeEvent: e, point: new THREE.Vector3(at.x, at.y, 0), stopPropagation: () => undefined }));
    return s;
  };
  /** A click on its line, with `keys` held. */
  const clickLine = async (id: number, deg: number, keys: Record<string, unknown> = {}) => {
    const s = await pressOnLine(id, deg, keys);
    await send("pointerup", s.x, s.y, keys);
    // (the next click a click of its own, not a double-click's second)
    win.wait(1000);
  };
  /** A box (or, Alt held, a lasso) from a long press on empty space at `from`, led through `via` to `to`, and let go. */
  const box = async (from: { x: number; y: number }, to: { x: number; y: number }, keys: Record<string, unknown> = {}, via: { x: number; y: number }[] = []) => {
    // (the pointer on nothing: no line lit)
    await act(async () => st().setHoveredCycle(null));
    await send("pointerdown", from.x, from.y, keys);
    await act(() => win.runTimers());
    for (const p of [...via, to]) await send("pointermove", p.x, p.y, keys);
    await send("pointerup", to.x, to.y, keys);
    win.wait(1000);
  };
  return { win, doc, store, st, cycle, line, send, pressOnLine, clickLine, box };
}

describe("a print frame and the box", () => {
  it("is not taken by a box inside it, Ctrl or \u2318 held or not, which takes the structure alone; it is by one round the whole of it", async () => {
    const { doc, st, store, box } = await page();
    const atoms = await act(async () => ethane(store, 0, 8));
    // (24 by 28 about the page's middle: from 160 to 640 px across, 20 to 580 down; a journal's column likewise)
    for (const paper of [{ size: "a4" as const }, { width: 84 }]) {
      await act(async () => void doc.edit("draw", (d) => ({ ...d, slides: [{ id: 70, x: 0, y: 0, w: 24, h: 28, paper }] })));
      for (const keys of [{}, ADD]) {
        await act(async () => st().clearSel());
        await box({ x: 300, y: 100 }, { x: 560, y: 440 }, keys);
        expect([...st().sel.atoms].sort()).toEqual(atoms);
        expect([...st().selSlides]).toEqual([]);
      }
      await box({ x: 100, y: 10 }, { x: 700, y: 590 });
      expect([...st().selSlides]).toEqual([70]);
    }
  });
});

describe("two clicks on a catalytic cycle's line", () => {
  /** Clicks on the line of `id`, one after another as a double-click's are, with `keys` held. */
  const twice = async (p: Awaited<ReturnType<typeof page>>, id: number, deg: number, keys: Record<string, unknown> = {}) => {
    for (let k = 0; k < 2; k++) {
      const s = await p.pressOnLine(id, deg, keys);
      await p.send("pointerup", s.x, s.y, keys);
      p.win.wait(100);
    }
  };

  it("open Quick Add there, as on nothing, the cycle chosen - let go of before or chosen already; one click, or two apart, none", async () => {
    const p = await page();
    const { store, st, cycle, clickLine, win } = p;
    await clickLine(cycle, 270);
    await clickLine(cycle, 270);
    expect(st().quickAdd).toBeNull();
    for (const chosen of [false, true]) {
      await act(async () => (store.setState({ quickAdd: null }), chosen ? st().selectCycles([cycle]) : st().clearSel()));
      win.wait(1000);
      await twice(p, cycle, 270);
      expect(st().quickAdd!.at.x).toBeCloseTo(0, 6);
      expect(st().quickAdd!.at.y).toBeCloseTo(-2 * B, 6);
      expect([...st().selCycles]).toEqual([cycle]);
    }
  });

  it("open nothing with a key held, nor where the second is dragged: the cycle goes with it", async () => {
    const p = await page();
    const { st, cycle, pressOnLine, send, win } = p;
    for (const keys of [ADD, { shiftKey: true }]) {
      await twice(p, cycle, 0, keys);
      expect(st().quickAdd).toBeNull();
      win.wait(1000);
    }
    await act(async () => st().clearSel());
    const s = await pressOnLine(cycle, 0);
    await send("pointerup", s.x, s.y);
    win.wait(100);
    await pressOnLine(cycle, 0);
    await send("pointermove", s.x + 40, s.y);
    await send("pointermove", s.x + 60, s.y);
    await send("pointerup", s.x + 60, s.y);
    expect(st().quickAdd).toBeNull();
    expect(st().cycles[0].x).toBeGreaterThan(1);
  });

  it("begin no box from the line where the press is held", async () => {
    const { st, cycle, pressOnLine, send, win } = await page();
    const s = await pressOnLine(cycle, 0);
    await act(() => win.runTimers());
    await send("pointermove", 200, 100);
    await send("pointerup", s.x, s.y);
    expect(st().quickAdd).toBeNull();
    expect([...st().selCycles]).toEqual([cycle]);
  });
});

describe("a catalytic cycle and the box", () => {
  it("is taken by a box round its whole circle; not by one round its middle alone, nor by one cutting across its line", async () => {
    const { st, cycle, box } = await page();
    // (the circle from 328 to 472 px across and down: a box from 300 to 500 holds it)
    await box({ x: 300, y: 200 }, { x: 500, y: 400 });
    expect([...st().selCycles]).toEqual([cycle]);
    await act(async () => st().clearSel());
    // (round its middle alone)
    await box({ x: 370, y: 270 }, { x: 430, y: 330 });
    expect([...st().selCycles]).toEqual([]);
    // (its left edge at 340 px: across the line, 12 px inside the circle)
    await box({ x: 340, y: 200 }, { x: 500, y: 400 });
    expect([...st().selCycles]).toEqual([]);
  });

  it("is let go by a box drawn without Ctrl or ⌘ that does not hold it, as everything else selected is; with the key, kept and the box's added", async () => {
    const { st, cycle, box } = await page();
    const other = await act(async () => st().addCycle({ x: 12, y: 0, r: 2 * B })!);
    await act(async () => st().selectCycles([cycle]));
    // (round the other alone - its circle from 568 to 712 px across)
    await box({ x: 540, y: 200 }, { x: 740, y: 400 });
    expect([...st().selCycles]).toEqual([other]);
    // (with the key: the first added, the other kept - a box at once, no long press)
    await act(async () => st().setHoveredCycle(null));
    await box({ x: 300, y: 200 }, { x: 500, y: 400 }, ADD);
    expect([...st().selCycles].sort()).toEqual([cycle, other].sort());
  });

  it("is taken by a lasso round its whole circle, Alt (Option) held, and not by one across its line", async () => {
    const { st, cycle, box } = await page();
    await box({ x: 300, y: 200 }, { x: 300, y: 390 }, { altKey: true }, [
      { x: 500, y: 200 },
      { x: 500, y: 400 },
      { x: 300, y: 400 },
    ]);
    expect([...st().selCycles]).toEqual([cycle]);
    await act(async () => st().clearSel());
    // (a diamond through the circle's four outermost points' outside - 90 px out from its middle each way - whose sides pass
    //  90 / sqrt 2 = 64 px from the middle, inside the 72 px circle)
    await box({ x: 310, y: 300 }, { x: 315, y: 295 }, { altKey: true }, [
      { x: 400, y: 210 },
      { x: 490, y: 300 },
      { x: 400, y: 390 },
    ]);
    expect([...st().selCycles]).toEqual([]);
  });
});

describe("a stack of molecules in 3D and the box", () => {
  it("is taken whole by a box round it, all of it to go with a Delete; one molecule of it pressed, alone", async () => {
    const { doc, st, box } = await page();
    const o = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }], bonds: [] };
    await act(async () => doc.edit("open", (d) => withImportedScheme(d, { molecules3d: [1, 2, 3].map(() => ({ ...o, at: { x: 12, y: 0 }, stack: { id: 1 } })) })));
    const [first] = st().molecules3d.map((m) => m.id);
    await box({ x: 600, y: 260 }, { x: 680, y: 340 });
    expect([[...st().sel3d], [...stacksTaken(st())]]).toEqual([[first], st().molecules3d.map((m) => m.id)]);
    await act(async () => st().selectAlone("molecule3d", first));
    expect([...stacksTaken(st())]).toEqual([first]);
  });
});

describe("a press on a catalytic cycle's line", () => {
  it("with Ctrl or ⌘ held, adds the cycle to the selection, the rest kept; a second takes it out, the rest still kept", async () => {
    const { doc, st, cycle, clickLine } = await page();
    const shape = await act(async () => st().addShape({ kind: "rect", x0: 10, y0: -1, x1: 12, y1: 1 })!);
    await act(async () => st().selectShapes([shape]));
    const depth = doc.history().undoDepth;
    await clickLine(cycle, 0, ADD);
    expect([...st().selCycles]).toEqual([cycle]);
    expect([...st().selShapes]).toEqual([shape]);
    await clickLine(cycle, 90, ADD);
    expect([...st().selCycles]).toEqual([]);
    expect([...st().selShapes]).toEqual([shape]);
    // (selecting is no step of the document)
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("with no key, still selects it alone, what was selected let go", async () => {
    const { st, cycle, clickLine } = await page();
    const shape = await act(async () => st().addShape({ kind: "rect", x0: 10, y0: -1, x1: 12, y1: 1 })!);
    await act(async () => st().selectShapes([shape]));
    await clickLine(cycle, 0);
    expect([...st().selCycles]).toEqual([cycle]);
    expect([...st().selShapes]).toEqual([]);
  });

  it("with Ctrl or ⌘ held and dragged, is the cycle's: no box is drawn from it", async () => {
    const { st, cycle, send, pressOnLine } = await page();
    const s = await pressOnLine(cycle, 0, ADD);
    await send("pointermove", s.x + 30, s.y + 30, ADD);
    await send("pointermove", s.x + 60, s.y + 60, ADD);
    expect(st().boxSelect.active).toBe(false);
    await send("pointerup", s.x + 60, s.y + 60, ADD);
    expect(st().boxSelect.active).toBe(false);
  });

  it("held still a moment and dragged, moves the cycle and draws no box from under it", async () => {
    const { win, st, cycle, send, pressOnLine } = await page();
    const s = await pressOnLine(cycle, 0);
    // (the long press: the cycle's hold, and no box's)
    await act(() => win.runTimers());
    await send("pointermove", s.x + 40, s.y);
    await send("pointermove", s.x + 100, s.y);
    expect(st().boxSelect.active).toBe(false);
    await send("pointerup", s.x + 100, s.y);
    expect(st().boxSelect.active).toBe(false);
    expect([...st().selCycles]).toEqual([cycle]);
    // (100 px: 5 units to the right)
    expect(st().cycles[0].x).toBeCloseTo(5, 6);
    expect(st().cycles[0].y).toBeCloseTo(0, 6);
  });

  it("with the copy key held and dragged, puts down a copy of the cycle and the structures and words on it, selected, the original left where it was; one undo takes the copy away", async () => {
    const { doc, store, st, cycle, send, pressOnLine } = await page();
    // (two structures on its line: their middles on it, below and above; and words on it at its left)
    const low = await act(async () => ethane(store, 0, -2 * B));
    const high = await act(async () => ethane(store, 0, 2 * B));
    const words = await act(async () => st().addCaption("L2Pd", -2 * B, 0));
    const atomsBefore = st().model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y }));
    const wordsAt = (id: number) => st().captions.filter((c) => c.id === id).map((c) => ({ x: c.x, y: c.y }));
    const wordsBefore = wordsAt(words);
    const depth = doc.history().undoDepth;
    const s = await pressOnLine(cycle, 0, COPY);
    // (340 px to the right: 17 units, the copy well clear of the original)
    await send("pointermove", s.x + 40, s.y, COPY);
    await send("pointermove", s.x + 340, s.y, COPY);
    await send("pointerup", s.x + 340, s.y, COPY);
    expect(st().cycles).toHaveLength(2);
    const original = st().cycles.find((c) => c.id === cycle)!;
    const copy = st().cycles.find((c) => c.id !== cycle)!;
    expect({ x: original.x, y: original.y }).toEqual({ x: 0, y: 0 });
    expect(copy.x).toBeCloseTo(17, 6);
    expect(copy.y).toBeCloseTo(0, 6);
    expect(copy.r).toBeCloseTo(2 * B, 9);
    // (the structures on it copied with it, by as much; the originals where they were)
    expect(st().model.atoms.filter((a) => [...low, ...high].includes(a.id)).map((a) => ({ id: a.id, x: a.x, y: a.y }))).toEqual(atomsBefore);
    const copies = st().model.atoms.filter((a) => ![...low, ...high].includes(a.id));
    expect(copies).toHaveLength(4);
    expect(copies.map((a) => [+(a.x - 17).toFixed(6), +a.y.toFixed(6)]).sort()).toEqual(atomsBefore.map((a) => [+a.x.toFixed(6), +a.y.toFixed(6)]).sort());
    // (its words likewise: the original's where they were, a copy of them 17 to the right)
    expect(wordsAt(words)).toEqual(wordsBefore);
    const wordsCopied = st().captions.filter((c) => c.id !== words);
    expect(wordsCopied.map((c) => [c.text, +(c.x - 17).toFixed(6), +c.y.toFixed(6)])).toEqual([["L2Pd", +wordsBefore[0].x.toFixed(6), +wordsBefore[0].y.toFixed(6)]]);
    // (the copy selected, not the original)
    expect([...st().selCycles]).toEqual([copy.id]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    await act(async () => doc.undo());
    expect(st().cycles.map((c) => c.id)).toEqual([cycle]);
    expect(st().model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y }))).toEqual(atomsBefore);
    expect(st().captions.map((c) => c.id)).toEqual([words]);
  });
});
