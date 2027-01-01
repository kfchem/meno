/**
 * What is selected goes together, whatever its kinds are and whichever of them is taken hold of (docs/EDITOR-2D.md, *Selecting*): on a
 * page with one of every kind, all of it selected, a drag begun on each in turn moves every one of them as far as the pointer goes, in
 * one undo step, and what was selected is selected still; Undo, Redo and the page written out as *Save As* writes it do what they do
 * after any move. Through the page's own layers, each pressed where it lies by a pointer as a browser sends one (test/pointerPage), in
 * a scene drawn by nothing.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { EditorProvider, connectStoreToDocument, storeOf } from "../store";
import { addMolecule3d, createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { tableText } from "../../../../lib/chem/tableWords";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import type { Atom, Bond, EditorState } from "../store/types";
import { sendEscape } from "../columnEscape";
import { gestureUnderWay } from "../store/gesture";
import { pageEvents } from "../utils/pageEvents";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { markKey, marksShown } from "../utils/markPlaces";
import { selectionOf } from "../utils/dragSelection";
import { pressCard, pressTab } from "../conversation/cardPress";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import { heard } from "./pressHeld";
import { Atoms2D } from "./Atoms2D";
import Arrows2D from "./Arrows2D";
import BondsPick2D from "./BondsPick2D";
import Captions2D from "./Captions2D";
import Cycles2D from "./Cycles2D";
import Inks2D from "./Inks2D";
import LabelTyping2D from "./LabelTyping2D";
import Lobes2D from "./Lobes2D";
import Molecules3D from "./Molecules3D";
import Pdfs2D from "./Pdfs2D";
import { PdfPictures } from "./pdfPictures";
import Pictures2D from "./Pictures2D";
import Pluses2D from "./Pluses2D";
import PushArrows2D from "./PushArrows2D";
import Shapes2D from "./Shapes2D";
import Slides2D from "./Slides2D";
import UnitBrackets2D from "./UnitBrackets2D";
import { ChargeHolds2D } from "./MarkHold2D";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
vi.mock("./WarmShaders3D", () => ({ default: () => null }));
vi.mock("../utils/occlusions", async (actual) => ({ ...(await actual<object>()), askOcclusion: () => new Promise(() => undefined) }));
vi.mock("../../../fonts/typefaces", async (actual) => ({ ...(await actual<object>()), useLabelFontUrl: () => "typeface-a.woff", useRunFontUrls: () => ({}), needsFallback: () => false }));
// (letters as they are drawn: not what is pressed)
vi.mock("@react-three/drei", async (actual) => ({ ...(await actual<object>()), Text: () => null }));
vi.mock("./Labels2D", async (actual) => ({ ...(await actual<object>()), WholeTexts2D: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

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
  const xr = { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none };
  return new Proxy({ render: none, getPixelRatio: () => 1, capabilities: { isWebGL2: true }, shadowMap: {}, domElement: dom, xr }, handler);
}

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const L = 1.65;
const ZOOM = 10;
const atom = (id: number, x: number, y: number, more: Partial<Atom> = {}) => ({ id, x, y, el: "C", ...more }) as Atom;
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 }) as Bond;
const REPEAT = [{ id: 1, type: "SRU", subscript: "n", connect: "HT" }];

/** One of each kind, well apart: 10 px of the screen to a unit of the page, the page's middle in the canvas's. */
const WATER = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], at: { x: 30, y: 20 } };
const model = {
  atoms: [
    // (ethanol's skeleton, whole; and an ammonium, its charge)
    atom(101, -36, 24), atom(102, -36 + 0.87 * L, 24 + 0.5 * L), atom(103, -36 + 1.73 * L, 24, { el: "O" }),
    atom(104, -26, 24), atom(105, -26 + L, 24, { el: "N", charge: 1 }),
    // (a chain with a repeat unit in brackets in its middle)
    atom(121, -36, -22), atom(122, -36 + L, -22), atom(123, -36 + 2 * L, -22, { sgroups: REPEAT }), atom(124, -36 + 3 * L, -22, { sgroups: REPEAT }), atom(125, -36 + 4 * L, -22), atom(126, -36 + 5 * L, -22),
  ],
  bonds: [bond(111, 101, 102), bond(112, 102, 103), bond(113, 104, 105), bond(131, 121, 122), bond(132, 122, 123), bond(133, 123, 124), bond(134, 124, 125), bond(135, 125, 126)],
};
const pageOf = (d: WorkspaceDocument) =>
  ({
    ...addMolecule3d(d, WATER),
    model,
    nextId: 200,
    arrows: [{ id: 21, x: -14, y: 24, angle: 0, length: 5 }],
    pluses: [{ id: 22, x: 0, y: 24 }],
    captions: [
      { id: 23, x: 10, y: 24, text: "heated for an hour" },
      { id: 24, x: 20, y: 8, text: tableText([["entry", "yield"], ["1", "90"]]), grid: {} },
    ],
    pictures: [{ id: 25, name: "a.png", sha256: "1".repeat(64), media: "image/png", px: [10, 10], x: -34, y: 10, w: 4, h: 4 }],
    pdfs: [{ id: 26, name: "a.pdf", sha256: "2".repeat(64), pages: [[595, 842]], x: -20, y: 10, page: 0, point: 0.01 }],
    slides: [{ id: 27, x: 0, y: -20, w: 16, h: 9 }],
    shapes: [
      { id: 28, kind: "rect", x0: -4, y0: 8, x1: 0, y1: 12, fill: "#cfe3f7", stroke: "#2b6cb0" },
      { id: 29, kind: "brackets", x0: 6, y0: 6, x1: 10, y1: 14, stroke: "#000000" },
    ],
    inks: [{ id: 30, pen: "pen", width: 2, color: "#c0392b", strokes: [{ points: [0, 1, 2, 3].flatMap((i) => [30 + i, 8, 0.5]) }] }],
    cycles: [{ id: 33, x: -30, y: -8, r: 4 }],
    relations: [
      { id: 34, kind: "electrons", ends: [{ atom: 103 }, { atom: 104 }] },
      { id: 35, kind: "orbital", ends: [], at: { x: 18, y: -8 }, shape: { form: "p" } },
      { id: 37, kind: "orbital", ends: [{ atom: 126 }], shape: { form: "p" } },
    ],
    // (its card and what it sees: far below)
    conversations: [{ id: 36, x0: -10, y0: -80, x1: 20, y1: -66, rights: { read: true, propose: false }, said: [], sent: [] }],
  }) as unknown as WorkspaceDocument;

/** The page's structures as its layers are given them. */
function laid(m: { atoms: Atom[]; bonds: Bond[] }): DrawnLayout {
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const atoms = m.atoms.map((a) => layoutAtomOf(a));
  const bonds = layoutBonds(m.bonds, new Map(atoms.map((a, i) => [a.id, i])));
  return { atoms, bonds, opts, laidAt: ZOOM, layout: layoutByStructure(atoms, bonds, opts, ZOOM, structureLayouts()) } as unknown as DrawnLayout;
}

type Pt = { x: number; y: number };
const middle = (st: EditorState, a: number, b: number): Pt => {
  const [p, q] = [a, b].map((id) => st.model.atoms.find((x) => x.id === id)!);
  return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
};
const by = <T extends { id: number }>(xs: readonly T[] | undefined, id: number): T => xs!.find((x) => x.id === id)!;

/** Where the ammonium's charge was put by hand, from where the drawing puts it, on the page. */
const chargeFrom = (st: EditorState): Pt => {
  const put = by(st.model.atoms, 105).chargeAt;
  if (!put) return { x: 0, y: 0 };
  const m = marksShown(shownOn!).get("charge:105")!;
  const own = m.own()!;
  return { x: m.from.x + put.x * m.em - own.x, y: m.from.y + put.y * m.em - own.y };
};
/** The store of the page a test is on: the marks shown are kept by it. */
let shownOn: object | null = null;

/** Where every thing on the page is, by its name. */
const places = (st: EditorState): Record<string, Pt> => ({
  ...Object.fromEntries(st.model.atoms.map((a) => [`atom ${a.id}`, a])),
  arrow: by(st.arrows, 21),
  plus: by(st.pluses, 22),
  words: by(st.captions, 23),
  table: by(st.captions, 24),
  picture: by(st.pictures, 25),
  pdf: by(st.pdfs, 26),
  slide: by(st.slides, 27),
  shape: { x: by(st.shapes, 28).x0, y: by(st.shapes, 28).y0 },
  brackets: { x: by(st.shapes, 29).x0, y: by(st.shapes, 29).y0 },
  ink: { x: by(st.inks, 30).strokes[0].points[0], y: by(st.inks, 30).strokes[0].points[1] },
  cycle: by(st.cycles, 33),
  orbital: (by(st.relations, 35) as unknown as { at: Pt }).at,
  molecule: st.molecules3d[0].at,
  // (from its atom, in the page's units: 0 where the drawing puts it)
  charge: chargeFrom(st),
  conversation: { x: by(st.conversations, 36).x0, y: by(st.conversations, 36).y0 },
});
const rounded = (p: Record<string, Pt>) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, [+v.x.toFixed(6), +v.y.toFixed(6)]]));

/** Every thing of the page selected, as a box round all of it leaves it. */
const ALL = (st: EditorState): Partial<EditorState> => ({
  sel: { atoms: new Set(st.model.atoms.map((a) => a.id)), bonds: new Set(st.model.bonds.map((b) => b.id)) },
  selArrows: new Set([21]),
  selPluses: new Set([22]),
  selCaptions: new Set([23, 24]),
  selPictures: new Set([25]),
  selPdfs: new Set([26]),
  selSlides: new Set([27]),
  selShapes: new Set([28, 29]),
  selInks: new Set([30]),
  selCycles: new Set([33]),
  selPushes: new Set([34, 35, 37]),
  selMarks: new Set([markKey({ atom: 105, kind: "charge" }), markKey({ unit: 1 })]),
  selConversations: new Set([36]),
  sel3d: new Set(st.molecules3d.map((m) => m.id)),
});

async function page() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance"] });
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const names = ["window", "HTMLElement", "PointerEvent", "requestAnimationFrame", "cancelAnimationFrame"];
  const before = Object.fromEntries(names.map((k) => [k, g[k]]));
  Object.assign(win, {
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    setInterval: () => 0,
    clearInterval: () => undefined,
    requestAnimationFrame: (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16),
    cancelAnimationFrame: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    devicePixelRatio: 1,
  });
  Object.assign(g, {
    window: win,
    HTMLElement: Part,
    PointerEvent: function PointerEvent(type: string, init: Record<string, unknown>) {
      return pageEvent(type, init);
    },
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
  });
  gone.push(() => void Object.assign(g, before));
  // (the button held, heard first, as the window of the app hears it)
  for (const type of ["pointerdown", "pointermove", "pointerup"]) win.addEventListener(type, (e) => heard(e as never), true);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.reset(pageOf(doc.getState()) as never);
  shownOn = store;
  const st = () => store.getState();
  const canvas = win.part(win.part(win.part()));
  const el = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(el);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: ZOOM, position: [0, 0, 1000], near: 0.1, far: 5000 } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={laid(model)}>
          <DrawnZoomContext.Provider value={drawnZoomOf(ZOOM)}>
            <PdfPictures>
              <Pdfs2D />
            </PdfPictures>
            <Pictures2D />
            <Shapes2D />
            <UnitBrackets2D />
            <Lobes2D />
            <Inks2D />
            <BondsPick2D />
            <Atoms2D />
            <PushArrows2D />
            <LabelTyping2D />
            <ChargeHolds2D />
            <Arrows2D />
            <Cycles2D />
            <Captions2D />
            <Slides2D />
            <Pluses2D />
            <Molecules3D style={STYLE_3D} />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(el)!.store.getState();
  three.camera.updateMatrixWorld();
  await act(async () => three.events.connect?.(canvas as never));
  await act(async () => void vi.advanceTimersByTime(1000));
  let frame = 0;
  /** Drawn on, `n` frames. */
  const frames = async (n: number) => {
    for (let k = 0; k < n; k++) await act(async () => void three.advance(performance.now() + 17 * frame++));
  };
  await frames(40);
  await act(async () => void vi.advanceTimersByTime(1000));
  /** The point `p` of the page on the screen, and back. */
  const onScreen = (p: Pt) => ({ x: 400 + p.x * ZOOM, y: 300 - p.y * ZOOM });
  const toWorld = (cx: number, cy: number) => ({ x: (cx - 400) / ZOOM, y: -(cy - 300) / ZOOM });
  const send = async (type: string, x: number, y: number, more: Record<string, unknown> = {}) => {
    three.scene.updateMatrixWorld(true);
    await act(async () => void win.pointer(type, canvas, x, y, more));
  };
  /** A place in `box` of the page where the pointer lights what `lit` says, looked for a pixel at a time. */
  const seek = async (box: { x0: number; y0: number; x1: number; y1: number }, lit: (st: EditorState) => boolean): Promise<Pt> => {
    for (let y = box.y0; y <= box.y1; y += 1 / ZOOM)
      for (let x = box.x0; x <= box.x1; x += 1 / ZOOM) {
        const s = onScreen({ x, y });
        await send("pointermove", s.x, s.y, { buttons: 0 });
        if (lit(st())) return { x, y };
      }
    throw new Error("nothing lit there");
  };
  return { win, canvas, doc, store, st, onScreen, toWorld, send, seek, frames };
}
type Page = Awaited<ReturnType<typeof page>>;

type Row = {
  /** Where it is taken hold of: off the handles of those that have any. */
  at: (st: EditorState, p: Page) => Pt | Promise<Pt>;
  /** It selected, as a click or a long press selects it. */
  sel: Partial<EditorState>;
  /** The pointer rests on it before the press, until any handle there is seen. */
  rests?: true;
  /** What goes, by its name in `places`, it being selected with something else: itself - or nothing of its own, where it stands on atoms. */
  goes: string[];
};
const of = (...ids: number[]) => new Set(ids);
const orbitalAt = (st: EditorState) => (by(st.relations, 35) as unknown as { at: Pt }).at;
const KINDS: Record<string, Row> = {
  "an atom": { at: (st) => by(st.model.atoms, 101), sel: { sel: { atoms: of(101), bonds: of() } }, goes: ["atom 101"] },
  "a bond": { at: (st) => middle(st, 101, 102), sel: { sel: { atoms: of(), bonds: of(111) } }, goes: ["atom 101", "atom 102"] },
  "a structure, by a bond of it": { at: (st) => middle(st, 121, 122), sel: { sel: { atoms: of(121, 122, 123, 124, 125, 126), bonds: of(131, 132, 133, 134, 135) } }, goes: [121, 122, 123, 124, 125, 126].map((id) => `atom ${id}`) },
  "a reaction arrow": { at: (st) => by(st.arrows, 21), sel: { selArrows: of(21) }, goes: ["arrow"] },
  "a reaction arrow, by its middle, the pointer come to rest": { at: (st) => by(st.arrows, 21), sel: { selArrows: of(21) }, goes: ["arrow"], rests: true },
  "an electron-pushing arrow, by its middle": { at: (_, p) => p.seek({ x0: -32, y0: 18, x1: -27, y1: 30 }, (s) => s.hoveredPush === 34 && s.hoveredPushGrip === "middle"), sel: { selPushes: of(34) }, goes: [], rests: true },
  "an electron-pushing arrow, by its head": { at: (_, p) => p.seek({ x0: -32, y0: 18, x1: -27, y1: 30 }, (s) => s.hoveredPush === 34 && s.hoveredPushGrip === "to"), sel: { selPushes: of(34) }, goes: [], rests: true },
  'a "+"': { at: (st) => by(st.pluses, 22), sel: { selPluses: of(22) }, goes: ["plus"] },
  words: { at: (st) => by(st.captions, 23), sel: { selCaptions: of(23) }, goes: ["words"] },
  // (on a word of it: its middle is the edge between its two columns, which a drag moves)
  "a table": { at: (st) => ({ x: by(st.captions, 24).x - 1.5, y: by(st.captions, 24).y + 0.5 }), sel: { selCaptions: of(24) }, goes: ["table"] },
  "a picture": { at: (st) => by(st.pictures, 25), sel: { selPictures: of(25) }, goes: ["picture"] },
  "a PDF": { at: (st) => by(st.pdfs, 26), sel: { selPdfs: of(26) }, goes: ["pdf"] },
  "a slide, by its edge": { at: (st) => ({ x: by(st.slides, 27).x - 8, y: by(st.slides, 27).y }), sel: { selSlides: of(27) }, goes: ["slide"] },
  "a shape": { at: () => ({ x: -2, y: 10 }), sel: { selShapes: of(28) }, goes: ["shape"] },
  "brackets on the page": { at: () => ({ x: 6, y: 12 }), sel: { selShapes: of(29) }, goes: ["brackets"] },
  "writing by hand": { at: () => ({ x: 31.5, y: 8 }), sel: { selInks: of(30) }, goes: ["ink"] },
  "a catalytic cycle": { at: (st) => ({ x: by(st.cycles, 33).x, y: by(st.cycles, 33).y + 4 }), sel: { selCycles: of(33) }, goes: ["cycle"] },
  "a molecule in 3D": { at: (st) => st.molecules3d[0].at, sel: { sel3d: of(1) }, goes: ["molecule"] },
  "an electron-pushing arrow, by its line": { at: (_, p) => p.seek({ x0: -32, y0: 18, x1: -27, y1: 30 }, (s) => s.hoveredPush === 34 && s.hoveredPushGrip == null), sel: { selPushes: of(34) }, goes: [] },
  "an atom's charge": { at: (_, p) => p.seek({ x0: -25, y0: 24, x1: -22, y1: 26 }, (s) => s.hoveredMark != null && "atom" in s.hoveredMark), sel: { selMarks: new Set([markKey({ atom: 105, kind: "charge" })]) }, goes: ["charge"] },
  "a repeat unit's brackets": { at: (_, p) => p.seek({ x0: -34, y0: -21.4, x1: -29, y1: -20 }, (s) => s.hoveredMark != null && "unit" in s.hoveredMark), sel: { selMarks: new Set([markKey({ unit: 1 })]) }, goes: [] },
  "an orbital on an atom": { at: () => ({ x: -36 + 5 * L, y: -22 + 1.1 }), sel: { selPushes: of(37) }, goes: [] },
  "an orbital free on the page": { at: (st) => ({ x: orbitalAt(st).x, y: orbitalAt(st).y + 0.6 }), sel: { selPushes: of(35) }, goes: ["orbital"] },
  // (its card and its tab are drawn by the frames' own layer, which hands their presses on to these: conversation/cardPress)
  "a conversation, by its card": { at: () => ({ x: 0, y: 0 }), sel: { selConversations: of(36) }, goes: ["conversation"] },
  "a conversation, by its tab": { at: () => ({ x: 0, y: 0 }), sel: { selConversations: of(36) }, goes: ["conversation"] },
};

/** What `held` pressed at `from` on the screen, dragged 40 px right and 20 down and let go, does: how far each thing went, by its name. */
async function dragged(p: Page, name: string, keys: Record<string, unknown> = NO_GUIDES, rests = KINDS[name].rests ? 40 : 0) {
  const from = p.onScreen(await KINDS[name].at(p.st(), p));
  const before = rounded(places(p.st()));
  await p.send("pointermove", from.x, from.y, { buttons: 0 });
  if (rests) await p.frames(rests);
  if (name.startsWith("a conversation")) {
    const ev = { clientX: from.x, clientY: from.y, pointerId: 1, button: 0, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false };
    if (name.endsWith("card")) pressCard(p.store, p.toWorld, 36, ev);
    else pressTab(p.store, p.toWorld, 36, ev, () => undefined);
  } else await p.send("pointerdown", from.x, from.y);
  for (let k = 1; k <= 4; k++) {
    await p.send("pointermove", from.x + 10 * k, from.y + 5 * k, keys);
    await act(async () => void vi.advanceTimersByTime(20));
  }
  await p.send("pointerup", from.x + 40, from.y + 20, keys);
  await act(async () => void vi.advanceTimersByTime(1500));
  const after = rounded(places(p.st()));
  return { before, after, went: Object.fromEntries(Object.entries(before).map(([k, [x, y]]) => [k, `${+(after[k][0] - x).toFixed(5)} ${+(after[k][1] - y).toFixed(5)}`])) };
}
/** The key that holds the guides off, held: how far a drag goes is then as far as the pointer. */
const NO_GUIDES = IS_MAC ? { metaKey: true } : { altKey: true };
/** What is selected, of every kind, to be told alike before and after. */
const selected = (st: EditorState) => JSON.stringify(selectionOf(st), (_, v: unknown) => (v instanceof Set ? [...v].sort() : v));

describe.each(Object.keys(KINDS))("a drag begun on %s", (name) => {
  it("with one of every kind selected: moves all of it, one undo step, all of it selected still; Undo, Redo and the page written out as after any move", async () => {
    const p = await page();
    await act(async () => p.store.setState(ALL(p.st())));
    const depth = p.doc.history().undoDepth;
    const was = selected(p.st());
    const { before, after, went } = await dragged(p, name);
    // (its charge goes with its atom, as far from it as it was)
    expect(Object.entries(went).filter(([k, w]) => w !== (k === "charge" ? "0 0" : "4 -2"))).toEqual([]);
    expect(p.doc.history().undoDepth).toBe(depth + 1);
    expect(selected(p.st())).toBe(was);
    // (nothing left under way: an undo now undoes the move, and does not let go of a gesture that is over)
    expect(gestureUnderWay(p.st())).toBe(false);
    await act(async () => {
      sendEscape(p.win as unknown as EventTarget, () => pageEvent("keydown", { key: "Escape", code: "Escape" }) as unknown as Event);
      p.doc.undo();
    });
    expect(rounded(places(p.st()))).toEqual(before);
    expect(p.doc.history().undoDepth).toBe(depth);
    await act(async () => void p.doc.redo());
    expect(rounded(places(p.st()))).toEqual(after);
    const opened = readWorkspace(workspaceText(p.st()))!.drawn;
    expect(opened.atoms.map((a) => [+a.x.toFixed(4), +a.y.toFixed(4)])).toEqual(p.st().model.atoms.map((a) => [+a.x.toFixed(4), +a.y.toFixed(4)]));
  }, measured(2_000));

  it("selected with one thing more: moves the two, and nothing else", async () => {
    const p = await page();
    const row = KINDS[name];
    // (a "+" - or, on the "+", a picture)
    const more = name === 'a "+"' ? { sel: { selPictures: of(25) }, goes: "picture" } : { sel: { selPluses: of(22) }, goes: "plus" };
    await act(async () => p.store.setState({ ...row.sel, ...more.sel }));
    const depth = p.doc.history().undoDepth;
    const { went } = await dragged(p, name);
    expect(Object.entries(went).flatMap(([k, w]) => (w === "0 0" ? [] : [k])).sort()).toEqual([...row.goes, more.goes].sort());
    for (const k of [...row.goes, more.goes]) expect([k, went[k]]).toEqual([k, "4 -2"]);
    expect(p.doc.history().undoDepth).toBe(depth + 1);
  }, measured(1_650));
});

describe("a straight reaction arrow pressed at its middle, not among others", () => {
  it("is bent there once its handle is seen, selected alone or not at all; pressed before, it goes whole", async () => {
    for (const sel of [{}, { selArrows: of(21) }]) {
      const p = await page();
      await act(async () => p.store.setState(sel));
      const { went } = await dragged(p, "a reaction arrow, by its middle, the pointer come to rest");
      expect([went.arrow, by(p.st().arrows, 21).corners?.length]).toEqual(["0 0", 1]);
      const q = await page();
      await act(async () => q.store.setState(sel));
      // (a frame after the pointer came: its handles only begun)
      const whole = await dragged(q, "a reaction arrow", NO_GUIDES, 1);
      expect([whole.went.arrow, by(q.st().arrows, 21).corners]).toEqual(["4 -2", undefined]);
    }
  });
});
