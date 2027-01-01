/**
 * What a file opened onto an empty page puts there is all in the view it
 * leaves (docs/WORKSPACE.md, *Putting things down*): through the parts that
 * move the view as the page has them - FitToContent2D told of a fit by the
 * canvas it is in, which hears of it from the page round it, PanZoom2D by the
 * store - and the frames that follow, on a canvas that draws nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { Part, PointerPage } from "../../../../test/pointerPage";
import { currentForm, RECORD } from "../../../../lib/fileForms";
import { createWorkspaceDocument, nothingOnPage } from "../document";
import { connectStoreToDocument, documentOf, EditorProvider, storeOf, useEditor } from "../store";
import { flatMolfile } from "../chem/testdata/flatSeed";
import { readRecord } from "../utils/copyPaste";
import { processFileContent } from "../utils/io";
import { putPointed } from "../utils/arrivalView";
import { workspaceText } from "../utils/workspace";
import { openGiven, openRecorded, openSaved, openStructure, putAnswered, putOpened, putSeveral, putStructure } from "../utils/readEach";
import type { Drawn } from "../store/types";
import FitToContent2D from "./FitToContent2D";
import { PanZoom2D } from "./PanZoom2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Store = ReturnType<typeof storeOf>;
const gone: (() => Promise<void>)[] = [];
let win: PointerPage;
beforeEach(() => {
  win = new PointerPage();
  vi.stubGlobal("window", win);
  vi.stubGlobal("HTMLElement", Part);
});
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  vi.unstubAllGlobals();
});

/** A renderer that draws nothing, on `domElement`. */
function nothingDrawn(domElement: object): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

/** An empty page, 800 by 600 px at 20 px to a unit, its middle at 0, 0 - or one `first` has put something on before its canvas is there. */
async function page(first?: (store: Store) => Promise<unknown> | void) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  await first?.(store);
  const root = async () => {
    const box = Object.assign(win.part(), { querySelectorAll: () => [] });
    const part = Object.assign(win.part(box), { width: 800, height: 600 });
    const made = createRoot(part as never);
    await act(async () => void (await made.configure({ gl: nothingDrawn(part) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } })));
    gone.push(() => act(async () => void made.unmount()));
    return { made, state: () => _roots.get(part as never)!.store.getState() };
  };
  const [round, canvas] = [await root(), await root()];
  // (as Canvas does: what is in it drawn by a root of its own, given anew once the page round it has been)
  const Round = () => {
    const trigger = useEditor((s) => s.fitNonce);
    useLayoutEffect(() => {
      canvas.made.render(
        <EditorProvider tabId="t" document={doc}>
          <FitToContent2D trigger={trigger} />
          <PanZoom2D />
        </EditorProvider>,
      );
    });
    return null;
  };
  await act(async () => {
    round.made.render(
      <EditorProvider tabId="t" document={doc}>
        <Round />
      </EditorProvider>,
    );
  });
  let t = 0;
  /** Two seconds of frames: any move of the view done. */
  const rest = () => act(async () => {
    for (let k = 0; k < 120; k++) canvas.state().advance((t += 1 / 60));
  });
  await rest();
  /** The view at each of the next `n` frames. */
  const frames = async (n: number) => {
    const at: ReturnType<typeof seen>[] = [];
    await act(async () => {
      for (let k = 0; k < n; k++) {
        canvas.state().advance((t += 1 / 60));
        at.push(seen());
      }
    });
    return at;
  };
  const seen = () => {
    const cam = canvas.state().camera as THREE.OrthographicCamera;
    const { x, y } = cam.position;
    return { x0: x - 400 / cam.zoom, x1: x + 400 / cam.zoom, y0: y - 300 / cam.zoom, y1: y + 300 / cam.zoom, zoom: cam.zoom };
  };
  return { store, rest, seen, frames, put: async (f: () => void) => (await act(async () => f()), await rest()) };
}

/** Two atoms 1.8 apart, and words far to their right: twenty capital Ms, their middle 30 units from the first atom. */
const drawing = readRecord(
  JSON.stringify({
    format: "meno-structure",
    version: currentForm(RECORD),
    bondPt: 28.8,
    labelPt: 20,
    atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.8, y: 0, el: "C" }],
    bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
    captions: [{ id: 1, x: 30, y: 2, text: "M".repeat(20), size: 20 }],
  }),
) as Drawn;
/** Half as wide as the words are, by hand: an M is 0.833 of the letters' size wide, so twenty at 20 pt are 333.2 pt, 1.8 units to 28.8 pt. */
const HALF = (0.833 * 20 * 20 * (1.8 / 28.8)) / 2;

describe("a file opened onto an empty page", () => {
  it.each([
    ["opened with Open", (store: Store) => putOpened(store, drawing, { x: 0, y: 0 }, true)],
    ["a canvas starts with", (store: Store) => openGiven(store, drawing)],
  ] as const)("a drawing's, %s, its words far to the right of its atoms: the words' whole box is in the view, and the atoms", async (_, open) => {
    const { store, put, seen } = await page();
    await put(() => open(store));
    const { model, captions } = store.getState();
    const [words] = captions;
    expect(words.x - model.atoms[0].x).toBeCloseTo(30, 6);
    const view = seen();
    expect(view.x1).toBeGreaterThan(words.x + HALF);
    expect(view.x0).toBeLessThan(model.atoms[0].x);
    // (as high as a line of 20 pt at most)
    expect(view.y1).toBeGreaterThan(words.y + 20 * (1.8 / 28.8));
    expect(view.y0).toBeLessThan(model.atoms[0].y);
    // (no closer to one side than to the other: what is there in the middle of the view)
    expect(view.x1 - (words.x + HALF)).toBeCloseTo(model.atoms[0].x - view.x0, 0);
  });

  it("a structure of an Office document, drawn far from its page's middle: in the middle of the view from the first, and the fit asked for once the canvas is up moves nothing", async () => {
    const { store, seen, frames, rest } = await page();
    // (one bond in a box from 28.2 to 33.6 across and from 8.2 to 11.8 up)
    const far = { ...framed, atoms: framed.atoms.map((a) => ({ ...a, x: a.x + 30, y: a.y + 10 })), shapes: framed.shapes!.map((b) => ({ ...b, x0: b.x0 + 30, x1: b.x1 + 30, y0: b.y0 + 10, y1: b.y1 + 10 })) };
    await act(async () => openRecorded(store, far));
    const first = seen();
    expect([(first.x0 + first.x1) / 2, (first.y0 + first.y1) / 2]).toEqual([expect.closeTo(30.9, 3), expect.closeTo(10, 3)]);
    await rest();
    await act(async () => store.getState().requestFit());
    for (const v of await frames(30)) for (const k of ["x0", "x1", "y0", "y1", "zoom"] as const) expect(v[k]).toBeCloseTo(first[k], 6);
  });

  it("a structure's: the view as it has been, its middle where the page's was", async () => {
    const { store, put, seen } = await page();
    const mol = ["", "  made up", "", "  3  2  0  0  0  0  0  0  0  0999 V2000", "    0.0000    0.0000    0.0000 C   0  0", "    1.5000    0.0000    0.0000 C   0  0", "    1.5000    1.5000    0.0000 O   0  0", "  1  2  1  0", "  2  3  1  0", "M  END", ""].join("\n");
    const result = await processFileContent("one.mol", mol, { id: "mol" } as never);
    await put(() => putStructure(store.getState(), result, { x: 0, y: 0 }, "opened"));
    const view = seen();
    expect([view.x0 + view.x1, view.y0 + view.y1]).toEqual([0, 0]);
    for (const a of store.getState().model.atoms) expect(a.x > view.x0 && a.x < view.x1 && a.y > view.y0 && a.y < view.y1).toBe(true);
  });
});

/** A structure's file of `smiles` opened onto an empty page: the view as soon as it is there, and at rest. */
async function structureOpened(smiles: string) {
  const { store, rest, seen } = await page();
  const result = await processFileContent("one.mol", flatMolfile(smiles), { id: "mol" } as never);
  await act(async () => putStructure(store.getState(), result, { x: 0, y: 0 }, "opened"));
  const first = seen();
  await rest();
  return { first, view: seen(), atoms: store.getState().model.atoms };
}

describe("a structure's file opened onto an empty page", () => {
  it("a chain of 26 with three rings at its end, the middle of its atoms far from the middle of what it reaches: no atom past the view's edge, nor nearer to it than the margin, from the first", async () => {
    const { first, view, atoms } = await structureOpened(`${"C".repeat(27)}(c1ccccc1)(c1ccccc1)c1ccccc1`);
    const xs = atoms.map((a) => a.x);
    // (48 px round it: on the view's middle as it was, its last atom lay 35 px past the edge)
    expect((Math.min(...xs) - view.x0) * view.zoom).toBeGreaterThan(47);
    expect((view.x1 - Math.max(...xs)) * view.zoom).toBeGreaterThan(47);
    expect(first).toEqual(view);
  });

  it.each([["benzene", "c1ccccc1"], ["ethanol", "CCO"], ["caffeine", "Cn1cnc2c1c(=O)n(C)c(=O)n2C"]])("%s, all of it seen about the middle it was put at: the middle kept", async (_, smiles) => {
    const { view } = await structureOpened(smiles);
    expect(view.x0 + view.x1).toBeCloseTo(0, 9);
    expect(view.y0 + view.y1).toBeCloseTo(0, 9);
  });
});

/** One bond, 1.8 long once on the page, as a structure's file. */
const BOND = ["", "  made up", "", "  2  1  0  0  0  0  0  0  0  0999 V2000", "    0.0000    0.0000    0.0000 C   0  0", "    1.5000    0.0000    0.0000 C   0  0", "  1  2  1  0", "M  END", ""].join("\n");
/** The same bond as a drawing, in a frame 1.8 out from its atoms on every side: the box a structure's file of that bond is shown by. */
const framed = readRecord(
  JSON.stringify({
    format: "meno-structure",
    version: currentForm(RECORD),
    bondPt: 28.8,
    labelPt: 20,
    atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.8, y: 0, el: "C" }],
    bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
    shapes: [{ id: 1, kind: "rect", x0: -1.8, y0: -1.8, x1: 3.6, y1: 1.8 }],
  }),
) as Drawn;
const structure = async () => ({ kind: "structure" as const, name: "one.mol", result: await processFileContent("one.mol", BOND, { id: "mol" } as never) });
const quiet = { texts: () => {}, failed: () => {}, ask: async () => null };
/** An atom in the middle of the page, or where `full` one structure as large as the view, 40 by 30 units: its atoms at the corners. */
const holding = (full: boolean) => ({
  atoms: (full ? [[-20, -15], [20, -15], [20, 15], [-20, 15]] : [[0, 0]]).map(([x, y], i) => ({ id: i + 1, x, y, r: 0.3, el: "C" })),
  bonds: (full ? [1, 2, 3, 4] : []).map((a) => ({ id: 10 + a, a, b: (a % 4) + 1, order: 1 })),
}) as unknown as Drawn;
/** The room round what is shown, 48 px at 20 px to a unit, and the 1.8 round the atoms. */
const ROUND = 48 / 20 + 1.8;

type Put = (store: Store, at: { x: number; y: number }) => Promise<unknown> | void;
const OPENED: [string, Put][] = [
  ["a structure's", async (store, at) => putStructure(store.getState(), (await structure()).result, at, "opened")],
  ["a drawing's", (store, at) => putOpened(store, framed, at, true)],
];
const DROPPED: [string, Put][] = [
  ["a structure's", async (store, at) => putStructure(store.getState(), (await structure()).result, at, false)],
  ["a drawing's", (store, at) => putPointed(store, framed, at, "add structure", true)],
];
const AMONG: [string, Put][] = [
  ["a structure's", async (store, at) => putSeveral(store.getState, [await structure()], at, quiet)],
  ["a drawing's", (store, at) => putSeveral(store.getState, [{ kind: "record", name: "one.doodle", drawn: framed, given: true }], at, quiet)],
];

describe("the first fit of a page drawn on, none asked for before", () => {
  /** An arrow drawn far from the middle, and the fit asked for: the view before, in that moment, at each frame after, and at rest. */
  async function fittedFirst(ask: (store: Store) => void) {
    const { store, rest, seen, put, frames } = await page();
    await put(() => store.getState().addArrow(30, 20));
    const was = seen();
    await act(async () => ask(store));
    const asked = seen();
    const steps = [asked, ...(await frames(60))];
    await rest();
    return { was, asked, steps, view: seen() };
  }

  it("asked for by its key: the view goes there as at any later fit, no step of it half the way", async () => {
    const { was, asked, steps, view } = await fittedFirst((store) => store.getState().requestFit(true));
    expect(asked).toEqual(was);
    const middle = (v: typeof was) => (v.x0 + v.x1) / 2;
    expect(middle(was)).toBe(0);
    expect(middle(view)).toBeGreaterThan(29);
    const way = steps.map(middle).map((x, i, all) => (i ? x - all[i - 1] : 0));
    expect(Math.max(...way)).toBeLessThan(0.5 * middle(view));
    expect(way.filter((d) => d > 0.01 * middle(view)).length).toBeGreaterThan(5);
  });

  it("asked for as what was opened is shown: there at once", async () => {
    const { was, asked, view } = await fittedFirst((store) => store.getState().requestFit());
    expect(asked).not.toEqual(was);
    expect(asked).toEqual(view);
  });
});

describe("a file dropped on an empty page", () => {
  /** A page, drawn on, fitted and emptied again where `used`; a file dropped on it at `at`: the view as it is there, and at rest. */
  async function dropped(put: Put, at: { x: number; y: number }, used = false) {
    const { store, put: done, seen, rest } = await page();
    if (used) {
      await done(() => store.getState().pasteModel(holding(true)));
      await done(() => store.getState().requestFit(true));
      await done(() => (store.getState().selectAll(), store.getState().deleteSelection()));
    }
    const was = seen();
    await act(async () => void (await put(store, at)));
    const first = seen();
    await rest();
    return { store, was, first, view: seen(), atoms: store.getState().model.atoms };
  }

  it.each([["never drawn on", false], ["drawn on and emptied", true]])("one %s: a drawing's is seen as a structure's of the same size is, one alone or among several", async (_, used) => {
    const at = { x: 8, y: 5 };
    const structures = await dropped(DROPPED[0][1], at, used);
    // (no nearer than the view was: at the zoom it opened at, or that of the structure as large as the view, fitted)
    expect(structures.view.zoom).toBeCloseTo(used ? structures.was.zoom : 20, 6);
    for (const [name, put] of [DROPPED[1], ...AMONG]) {
      const { first, view, atoms } = await dropped(put, at, used);
      expect([(atoms[0].x + atoms[1].x) / 2, atoms[0].y]).toEqual([expect.closeTo(8, 6), expect.closeTo(5, 6)]);
      expect(view.zoom, name).toBeCloseTo(structures.view.zoom, 6);
      expect(atoms.every((a) => a.x > view.x0 && a.x < view.x1 && a.y > view.y0 && a.y < view.y1)).toBe(true);
      // (there from the first on a page that has shown nothing, eased to on one that has)
      if (!used) expect(first).toEqual(view);
      else expect(first).not.toEqual(view);
    }
  });

  it("one with a text read in the column alone: nothing is on the page, and a file of either kind is fitted as on an empty one", async () => {
    const empty = await dropped(DROPPED[0][1], { x: 8, y: 5 });
    for (const [name, put] of DROPPED) {
      const { store, put: done, seen, rest } = await page();
      await done(() => store.getState().addTexts([{ name: "a.txt", text: "a" }]));
      await act(async () => void (await put(store, { x: 8, y: 5 })));
      await rest();
      expect(seen().zoom, name).toBeCloseTo(empty.view.zoom, 6);
    }
  });

  it("a drawing's larger than the view: all of it seen", async () => {
    for (const [name, put] of [["alone", (s, at) => putPointed(s, drawing, at, "add structure", true)], ["among several", (s, at) => putSeveral(s.getState, [{ kind: "record", name: "one.doodle", drawn: drawing, given: true }], at, quiet)]] as [string, Put][]) {
      const { store, first, view, atoms } = await dropped(put, { x: 0, y: 0 });
      const [words] = store.getState().captions;
      expect(first, name).toEqual(view);
      expect(view.x1).toBeGreaterThan(words.x + HALF);
      expect(view.x0).toBeLessThan(atoms[0].x);
    }
  });

  it.each(DROPPED)("%s, undone: the view as the empty page had it", async (_, put) => {
    const { store, seen, rest } = await page();
    const was = seen();
    await act(async () => void (await put(store, { x: 8, y: 5 })));
    await rest();
    expect(seen()).not.toEqual(was);
    await act(async () => void documentOf(store)!.undo());
    await rest();
    for (const k of ["x0", "x1", "y0", "y1", "zoom"] as const) expect(seen()[k]).toBeCloseTo(was[k], 6);
  });
});

describe("undone, a file opened takes the view back with it", () => {
  const mid = (v: { x0: number; x1: number; y0: number; y1: number; zoom: number }) => [(v.x0 + v.x1) / 2, (v.y0 + v.y1) / 2, v.zoom];
  const near = (v: readonly number[]) => v.map((n) => expect.closeTo(n, 6));

  it.each([...OPENED, ...AMONG])("%s, the view full: undone, eased back to where it was; redone, to the file again", async (_, open) => {
    const { store, put, seen, rest } = await page();
    await put(() => store.getState().pasteModel(holding(true)));
    const was = seen();
    await act(async () => void (await open(store, { x: 0, y: 0 })));
    await rest();
    const there = seen();
    expect(mid(there)).not.toEqual(near(mid(was)));
    await act(async () => void documentOf(store)!.undo());
    // (eased: not there at once)
    expect(mid(seen())).toEqual(near(mid(there)));
    await rest();
    expect(store.getState().model.atoms).toHaveLength(4);
    expect(mid(seen())).toEqual(near(mid(was)));
    await put(() => documentOf(store)!.redo());
    expect(mid(seen())).toEqual(near(mid(there)));
  });

  it.each([
    ["a structure's", async (store, at) => putStructure(store.getState(), await processFileContent("one.mol", flatMolfile("C".repeat(40)), { id: "mol" } as never), at, "opened")],
    ["a drawing's", (store, at) => putOpened(store, drawing, at, true)],
  ] as [string, Put][])("%s larger than the view, onto an empty page: undone, the view as the empty page had it", async (_, open) => {
    const { store, put, seen, rest } = await page();
    const was = seen();
    await act(async () => void (await open(store, { x: 0, y: 0 })));
    await rest();
    expect(seen().zoom).not.toBeCloseTo(was.zoom, 1);
    await put(() => documentOf(store)!.undo());
    expect(mid(seen())).toEqual(near(mid(was)));
  });

  it("the view fitted by hand since, or another step undone: the view as it is", async () => {
    const { store, put, seen, rest } = await page();
    await put(() => store.getState().pasteModel(holding(true)));
    await act(async () => void (await OPENED[0][1](store, { x: 0, y: 0 })));
    await rest();
    const there = seen();
    await put(() => store.getState().addArrow(there.x0 + 5, there.y0 + 5));
    await put(() => documentOf(store)!.undo());
    expect(mid(seen())).toEqual(near(mid(there)));
    await put(() => store.getState().requestFit());
    const fitted = seen();
    await put(() => documentOf(store)!.undo());
    expect(mid(seen())).toEqual(near(mid(fitted)));
  });
});

describe("a file brought onto a page that holds something", () => {
  /** The page holding something, `put` done at `at`, the view before and after, and the two atoms that came. */
  async function brought(full: boolean, put: Put, at = { x: 0, y: 0 }) {
    const { store, put: done, seen, rest } = await page();
    await done(() => store.getState().pasteModel(holding(full)));
    const was = seen();
    await act(async () => void (await put(store, at)));
    await rest();
    return { store, was, view: seen(), atoms: store.getState().model.atoms.slice(-2) };
  }

  it.each([...OPENED, ...AMONG])("%s, opened or among several, the view full: the view goes along to it, no further than shows it with its margin, the zoom kept", async (_, put) => {
    const { was, view, atoms } = await brought(true, put);
    expect(was).toEqual({ x0: -20, x1: 20, y0: -15, y1: 15, zoom: 20 });
    expect(view.zoom).toBe(20);
    const [a, b] = atoms;
    expect(b.x - a.x).toBeCloseTo(1.8, 6);
    // (put above or below what is there, the nearest free space: the view's edge there 2.4 past the 1.8 round the atoms)
    expect(Math.abs(a.y)).toBeGreaterThan(15);
    expect(a.y > 0 ? view.y1 - a.y : a.y - view.y0).toBeCloseTo(ROUND, 3);
    expect([view.x0, view.x1]).toEqual([-20, 20]);
  });

  it("a drawing's, its words far to the right of its atoms: all of it in the view, its margin round it", async () => {
    const { store, view, atoms } = await brought(true, (s) => putOpened(s, drawing, { x: 0, y: 0 }, true));
    const [words] = store.getState().captions;
    // (wider than the view at its zoom: out, by its width - from the first atom to the words' end, by hand, half a unit off at most - and 48 px on each side)
    const wide = words.x + HALF - atoms[0].x;
    expect(wide).toBeGreaterThan(40);
    expect(view.zoom).toBeCloseTo((800 - 96) / wide, 0);
    expect(atoms[0].x - view.x0).toBeCloseTo(48 / view.zoom, 0);
    expect(view.x1 - (words.x + HALF)).toBeCloseTo(48 / view.zoom, 0);
    for (const y of [atoms[0].y, words.y + 20 * (1.8 / 28.8), words.y - 20 * (1.8 / 28.8)]) expect(y > view.y0 && y < view.y1).toBe(true);
  });

  it.each([...DROPPED, ...AMONG])("%s, dropped where all of it is seen: just there, the view as it was", async (_, put) => {
    const { was, view, atoms } = await brought(false, put, { x: 8, y: 5 });
    expect([(atoms[0].x + atoms[1].x) / 2, atoms[0].y]).toEqual([expect.closeTo(8, 6), expect.closeTo(5, 6)]);
    expect(view).toEqual(was);
  });

  it.each([...DROPPED, ...AMONG])("%s, dropped by the view's edge, part of it past it: just there, the view along to show it whole", async (_, put) => {
    const { view, atoms } = await brought(false, put, { x: 19, y: 0 });
    expect(atoms[1].x).toBeCloseTo(19.9, 6);
    expect(view.x1).toBeCloseTo(19.9 + ROUND, 3);
    expect([view.zoom, view.y0, view.y1]).toEqual([20, -15, 15]);
  });

  it.each([
    ["opened", (store, at) => putOpened(store, framed, at)],
    ["among files pasted with the pointer off the drawing", (store, at) => putSeveral(store.getState, [{ kind: "record", name: "one", drawn: framed }], at, { ...quiet, unpointed: true })],
  ] as [string, Put][])("a record of Meno's own, %s, the view full: the view goes along to it, no further than shows it with its margin, the zoom kept", async (_, put) => {
    const { view, atoms } = await brought(true, put);
    const [a] = atoms;
    expect(Math.abs(a.y)).toBeGreaterThan(15);
    expect(a.y > 0 ? view.y1 - a.y : a.y - view.y0).toBeCloseTo(ROUND, 3);
    expect([view.x0, view.x1, view.zoom]).toEqual([-20, 20, 20]);
  });

  it.each([
    ["opened", (store, at) => putOpened(store, drawing, at)],
    ["among files pasted with the pointer off the drawing", (store, at) => putSeveral(store.getState, [{ kind: "record", name: "one", drawn: drawing }], at, { ...quiet, unpointed: true })],
  ] as [string, Put][])("a record of Meno's own, %s onto an empty page: its words far to one side seen whole; one seen already leaves the view", async (_, open) => {
    const { store, seen, rest } = await page();
    const was = seen();
    await act(async () => void (await open(store, { x: 0, y: 0 })));
    await rest();
    const [words] = store.getState().captions;
    expect(words.x + HALF).toBeGreaterThan(was.x1);
    expect(seen().x1).toBeGreaterThan(words.x + HALF);
    const other = await page();
    await other.put(() => putOpened(other.store, framed, { x: 0, y: 0 }));
    expect(other.seen()).toEqual(was);
  });

  it.each([
    ["a box", (s) => s.getState().addShape({ kind: "rect", x0: -6, y0: -6, x1: 6, y1: 6 } as never)],
    ["an arrow", (s) => s.getState().addArrow(-10, -8)],
  ] as [string, (s: Store) => void][])("a page that holds %s alone holds something: a structure's file dropped there, and a drawing's opened, leave the view, all of it seen", async (_, holds) => {
    for (const come of [
      async (s: Store) => putStructure(s.getState(), (await structure()).result, { x: 8, y: 5 }, false),
      async (s: Store) => putOpened(s, framed, { x: 8, y: 5 }, true),
    ]) {
      const { store, put, seen, rest } = await page();
      await put(() => holds(store));
      const was = seen();
      await act(async () => come(store));
      expect(seen()).toEqual(was);
      await rest();
      expect(seen()).toEqual(was);
      expect(store.getState().model.atoms.length).toBeGreaterThan(0);
    }
  });

  it("a record of Meno's own, and a paste, by the view's edge: the view as it was", async () => {
    const { was, view } = await brought(false, (s) => putPointed(s, framed, { x: 19, y: 0 }));
    expect(view).toEqual(was);
  });
});

const ETHANOL = readRecord(
  JSON.stringify({
    format: "meno-structure",
    version: currentForm(RECORD),
    bondPt: 28.8,
    labelPt: 20,
    atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.56, y: 0.9, el: "C" }, { id: 3, x: 3.12, y: 0, el: "O" }],
    bonds: [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }],
  }),
) as Drawn;
/** Ethanol's heavy atoms in space, 1.51 and 1.43 long, as an XYZ file of one frame. */
const XYZ = "3\nmade up\nC 0.00 0.00 0.00\nC 1.51 0.00 0.00\nO 1.99 1.35 0.00\n";
const ethanolFile = async (kind: "mol" | "xyz") => ({ kind: "structure" as const, name: `one.${kind}`, result: await processFileContent(`one.${kind}`, kind === "mol" ? flatMolfile("CCO") : XYZ, { id: kind } as never) });

/** Every way a structure's file comes onto a page with nothing on it: a drawing, a molecule in 3D, a drawing its reader gave. */
const WAYS: [string, Put][] = [
  ...(["mol", "xyz"] as const).flatMap((kind): [string, Put][] => [
    [`${kind}, opened with Open or handed to Meno`, async (store, at) => putStructure(store.getState(), (await ethanolFile(kind)).result, at, "opened")],
    [`${kind}, a tab or the element starts with`, async (store) => openStructure(store.getState(), (await ethanolFile(kind)).result)],
    [`${kind}, dropped`, async (store, at) => putStructure(store.getState(), (await ethanolFile(kind)).result, at, false)],
    [`${kind}, dropped among several`, async (store, at) => putSeveral(store.getState, [await ethanolFile(kind)], at, quiet)],
  ]),
  ["xyz, two answered as one molecule's frames", async (store, at) => { const f = await ethanolFile("xyz"); putAnswered(store.getState(), [[f, f]], "frames", at); }],
  ["a drawing given by its reader, opened with Open", (store, at) => putOpened(store, ETHANOL, at, true)],
  ["a drawing given by its reader, a tab starts with", (store) => openGiven(store, ETHANOL)],
  ["a drawing given by its reader, dropped", (store, at) => putPointed(store, ETHANOL, at, "add structure", true)],
  ["a drawing given by its reader, dropped among several", (store, at) => putSeveral(store.getState, [{ kind: "record", name: "one.doodle", drawn: ETHANOL, given: true }], at, quiet)],
];

/** Where the middle of what the page holds is: its atoms', and its molecules' in 3D. */
const middleHeld = (store: Store) => {
  const { model, molecules3d } = store.getState();
  const at = [...model.atoms, ...molecules3d.map((m) => m.at)];
  const middle = (vs: number[]) => (Math.min(...vs) + Math.max(...vs)) / 2;
  return { x: middle(at.map((p) => p.x)), y: middle(at.map((p) => p.y)) };
};

describe("the size what is opened onto an empty page stands at", () => {
  /** An empty page, seen as it opens, or `zoomed` to `zoom` round (3, 2), having been drawn on and fitted. */
  async function empty(zoom?: number) {
    const on = await page();
    if (zoom) {
      await on.put(() => on.store.getState().pasteModel({ ...holding(false), shapes: [{ id: 1, kind: "rect", x0: 3 - 352 / zoom, y0: 2 - 252 / zoom, x1: 3 + 352 / zoom, y1: 2 + 252 / zoom }] } as unknown as Drawn));
      await on.put(() => on.store.getState().requestFit(true));
      await on.put(() => (on.store.getState().selectAll(), on.store.getState().deleteSelection()));
      expect(nothingOnPage(on.store.getState().writing())).toBe(true);
    }
    return on;
  }
  /** The zoom of an empty page after ethanol is pasted there. */
  const pasted = async (zoom?: number) => {
    const { store, put, seen } = await empty(zoom);
    await put(() => putPointed(store, ETHANOL, { x: 0, y: 0 }, undefined, false, true));
    return seen().zoom;
  };

  it.each(WAYS)("%s: ethanol as large as one pasted, in the middle of the view", async (way, open) => {
    const { store, seen, rest } = await empty();
    await act(async () => void (await open(store, { x: 8, y: 5 })));
    const first = seen();
    await rest();
    const view = seen();
    expect(view.zoom).toBe(await pasted());
    expect(view.zoom).toBe(20);
    const { x, y } = middleHeld(store);
    // (a drawing's middle counts the letters of its OH, a structure's is the mean of its atoms)
    const off = way.startsWith("a drawing") ? 0.8 : 0.2;
    expect(Math.abs((view.x0 + view.x1) / 2 - x)).toBeLessThan(off);
    expect(Math.abs((view.y0 + view.y1) / 2 - y)).toBeLessThan(off);
    // (there from the first: nothing moves after)
    expect(first).toEqual(view);
  });

  it.each(WAYS.filter(([way]) => way.includes("starts with")))("%s, read before the canvas is there: the same", async (way, open) => {
    const { store, seen } = await page((on) => open(on, { x: 0, y: 0 }));
    const view = seen();
    expect(view.zoom).toBe(20);
    expect(Math.abs((view.x0 + view.x1) / 2 - middleHeld(store).x)).toBeLessThan(way.startsWith("a drawing") ? 0.8 : 0.2);
  });

  it.each(WAYS)("%s: on a page drawn on, zoomed and emptied, as large as one pasted there", async (_, open) => {
    for (const zoom of [35, 12]) {
      const { store, seen, put } = await empty(zoom);
      const was = seen().zoom;
      expect(was).toBeGreaterThan(zoom - 3);
      await act(async () => void (await open(store, { x: 3, y: 2 })));
      await put(() => undefined);
      expect(seen().zoom).toBeCloseTo(was, 6);
      expect(seen().zoom).toBeCloseTo(await pasted(zoom), 6);
    }
  });

  it("a saved workspace opened is seen as it was before: whole, as near as a fit goes", async () => {
    const drawn = await empty();
    await drawn.put(() => drawn.store.getState().pasteModel(ETHANOL));
    const saved = workspaceText(drawn.store.getState());
    for (const start of [true, false]) {
      const { store, seen, put } = await empty();
      await act(async () => void (await openSaved(store, saved, start)));
      await put(() => undefined);
      expect(store.getState().model.atoms).toHaveLength(3);
      expect(seen().zoom).toBe(80);
    }
  });

  it("Fit to content goes in on it still", async () => {
    const { store, seen, put } = await empty();
    await put(async () => putStructure(store.getState(), (await ethanolFile("mol")).result, { x: 0, y: 0 }, "opened"));
    await put(() => store.getState().requestFit(true));
    expect(seen().zoom).toBeGreaterThan(60);
  });
});
