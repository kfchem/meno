// A picture, words and a structure carried out of a PDF and let go by a conversation's frame (docs/PDF.md, *Taking things out*): whole in it where it has
// room and the pointer is in it, else outside, never across its side; where no frame is by, just where they are let go.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { headLines, wordsHead } from "../../../../lib/chem/arrowBranches";
import { pointOf } from "../../../../lib/pdf/layout";
import type { PageText } from "../../../../lib/pdf/text";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { PdfSelection } from "../store/types";
import { arrivedRoom } from "../utils/arrivalView";
import { captionBox, type Box } from "../utils/extent";
import { putFound } from "../utils/putRows";
import { around } from "../utils/guiding";
import type { PageStructure } from "../utils/pageStructures";
import { viewToShow } from "../utils/viewShow";
import { dragBox, putBox } from "./boxDrag";
import { dragStructure } from "./structureDrag";
import { dragWords, setCanvasPlace } from "./wordsDrag";

const WORDS = "to a stirred solution of the made-up ketone in dry solvent";
const letters = (text: string): PageText => ({
  codes: Uint32Array.from([...text].map((c) => c.codePointAt(0)!)),
  boxes: Float32Array.from([...text].flatMap((_, i) => [100 + 5 * i, 100, 105 + 5 * i, 110])),
  bold: new Uint8Array(text.length),
});
vi.mock("../../../../lib/pdf/reader", async (original) => ({
  ...(await original<typeof import("../../../../lib/pdf/reader")>()),
  boxPicture: async (_: string, __: number, [x0, y0, x1, y1]: number[]) => ({ png: new Uint8Array([1]), width: (x1 - x0) * 4, height: (y1 - y0) * 4, dpi: 288 }),
}));
vi.mock("../../../../lib/picture/held", async (original) => ({ ...(await original<typeof import("../../../../lib/picture/held")>()), holdPicture: async () => ({ sha256: "b".repeat(64) }) }));
vi.mock("../../../../lib/binary/png", async (original) => ({ ...(await original<typeof import("../../../../lib/binary/png")>()), withDpi: (png: Uint8Array) => png }));
vi.mock("../../../../lib/pdf/text", async (original) => ({ ...(await original<typeof import("../../../../lib/pdf/text")>()), textOf: async () => letters(WORDS) }));
vi.mock("../utils/compoundIndex", async (original) => ({ ...(await original<typeof import("../utils/compoundIndex")>()), ownNumberIn: () => "4" }));
vi.mock("../utils/pdfSelection", async (original) => ({ ...(await original<typeof import("../utils/pdfSelection")>()), selectedWords: async () => WORDS }));

/** The window's pixels a unit of the page is shown in, on the canvas and on the PDF alike. */
const PX = 10;
const canvas = {} as HTMLElement;
beforeEach(() => {
  vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout, devicePixelRatio: 1 }));
  vi.stubGlobal("document", { elementFromPoint: () => canvas });
  vi.stubGlobal("createImageBitmap", async () => ({}));
});
afterEach(() => vi.unstubAllGlobals());

/** A page with a frame `w` by `h` bonds about its middle and a PDF far from it, whose page lies in the window as it does on the canvas. */
function page(w: number, h: number) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().addPdfs([{ name: "paper.pdf", sha256: "a".repeat(64), pages: [[595, 842]] }], { x: 5000, y: 0 });
  const id = store.getState().addConversation({ x0: (-w / 2) * B, y0: (-h / 2) * B, x1: (w / 2) * B, y1: (h / 2) * B })!;
  setCanvasPlace(store, { canvas: () => canvas, worldAt: (x, y) => ({ x: x / PX, y: -y / PX }) });
  const pdf = store.getState().pdfs[0];
  const k = pointOf(pdf) * PX;
  return { store, doc, pdf, st: () => store.getState(), frame: () => store.getState().conversations.find((c) => c.id === id)!, screen: { pxPerPoint: k, at: (_: number, x: number, y: number) => ({ x: x * k, y: y * k }) }, k };
}
type Page = ReturnType<typeof page>;

const letGo = (at: { x: number; y: number }) => window.dispatchEvent(Object.assign(new Event("pointerup"), { clientX: at.x * PX, clientY: -at.y * PX }));
const settled = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

/** A box `w` by `h` points pressed at its middle and let go with the pointer at `at`: what came, and how far from there its flight goes on. */
async function boxTo(p: Page, w: number, h: number, at: { x: number; y: number }, pressed = { x: 0.5, y: 0.5 }) {
  const was = p.st();
  const box = { id: p.pdf.id, page: 0, box: [100, 100, 100 + w, 100 + h] as [number, number, number, number] };
  await dragBox(p.store, p.pdf, box, { x: (100 + pressed.x * w) * p.k, y: (100 + pressed.y * h) * p.k }, p.screen);
  letGo(at);
  const by = p.st().pdfPicture!.now.end!.by;
  await vi.waitFor(() => expect(p.st().pictures).toHaveLength(1));
  return { room: arrivedRoom(was, p.st())!, by: by!, x: p.st().pictures[0].x, y: p.st().pictures[0].y };
}
/** The words let go with the pointer at `at`, held there by their middle. */
async function wordsTo(p: Page, at: { x: number; y: number }) {
  const was = p.st();
  const sel: PdfSelection = { id: p.pdf.id, anchor: { page: 0, at: 0 }, focus: { page: 0, at: WORDS.length } };
  await dragWords(p.store, p.pdf, sel, { x: 100 * p.k, y: 100 * p.k }, p.screen);
  await settled();
  p.st().pdfWords!.now.held = { x: 0, y: 0 };
  letGo(at);
  const by = p.st().pdfWords!.now.end!.by!;
  const c = p.st().captions[0];
  return { room: arrivedRoom(was, p.st())!, by, x: c.x, y: c.y };
}
const PROPANOL = { atoms: [0, 1, 2, 3].map((i) => ({ id: i + 1, x: (i - 1.5) * 0.866 * B, y: (i % 2 ? 0.25 : -0.25) * B, r: 0.9, el: i === 3 ? "O" : "C" })), bonds: [1, 2, 3].map((i) => ({ id: 10 + i, a: i, b: i + 1, order: 1 as const })) };
/** A structure of the PDF's page, numbered 4 there, let go with the pointer at `at`: its middle comes under it. */
async function structureTo(p: Page, at: { x: number; y: number }) {
  const was = p.st();
  const read = { figure: 0, key: "0:0", box: [100, 100, 130, 110], atoms: [], read: { model: PROPANOL } } as unknown as PageStructure;
  dragStructure(p.store, p.pdf, 0, read, { x: 115 * p.k, y: 105 * p.k }, p.screen);
  letGo(at);
  const by = p.st().pdfStructureFlight!.now.end!.by!;
  const [first, last] = [p.st().model.atoms[0], p.st().model.atoms[3]];
  expect(p.st().captions.map((c) => c.text)).toEqual(["4"]);
  return { room: around([arrivedRoom(was, p.st())!, ...p.st().captions.map((c) => captionBox(c, editorLayoutOptions(styleOf(p.st().docStyle))))])!, by, x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 };
}
const inside = (f: Box, r: Box) => r.x0 >= f.x0 && r.x1 <= f.x1 && r.y0 >= f.y0 && r.y1 <= f.y1;
const apart = (f: Box, r: Box) => r.x0 >= f.x1 || r.x1 <= f.x0 || r.y0 >= f.y1 || r.y1 <= f.y0;

describe("carried out of a PDF, let go by a conversation's frame", () => {
  const WAYS: [string, (p: Page, at: { x: number; y: number }) => ReturnType<typeof wordsTo>][] = [
    ["a picture", (p, at) => boxTo(p, 120, 60, at)],
    ["words", wordsTo],
    ["a structure", structureTo],
  ];

  it.each(WAYS)("%s across its side, the pointer in it: whole in it, and the flight goes on there; one step to undo", async (_, go) => {
    const p = page(140, 60);
    const at = { x: p.frame().x0 + B, y: 0 };
    const { room, by, x, y } = await go(p, at);
    expect(inside(p.frame(), room)).toBe(true);
    expect(by.x).toBeGreaterThan(0);
    expect([at.x + by.x, at.y + by.y]).toEqual([expect.closeTo(x, 6), expect.closeTo(y, 6)]);
    p.doc.undo();
    expect([p.st().pictures.length, p.st().captions.length, p.st().model.atoms.length]).toEqual([0, 0, 0]);
  });

  it.each(WAYS)("%s let go in one too small for it, or beside one: outside, clear of it", async (_, go) => {
    for (const [w, x] of [[8, 0], [140, -71 * B]]) {
      const p = page(w, 14);
      const { room } = await go(p, { x, y: 0 });
      expect(apart(p.frame(), room), `${w}`).toBe(true);
    }
  });

  it.each(WAYS)("%s let go far from it, or whole in it already: just there", async (_, go) => {
    for (const at of [{ x: -400 * B, y: 3 }, { x: -20 * B, y: 15 * B }]) {
      const p = page(140, 60);
      const { x, y, by } = await go(p, at);
      expect([x, y, by]).toEqual([expect.closeTo(at.x, 6), expect.closeTo(at.y, 6), { x: 0, y: 0 }]);
    }
  });

  it("words by a reaction arrow are that arrow's: of one with several heads, by the head they are let go by, one step to undo - and words well away are nobody's", async () => {
    for (const head of [0, 1]) {
      const p = page(8, 8);
      p.st().addArrow(900, 0);
      p.st().addArrowHead(p.st().arrows[0].id);
      const { line } = headLines(p.st().arrows[0]).find((l) => l.head === head)!;
      const { x, y, by } = await wordsTo(p, { x: line.x + 0.3, y: line.y - 0.8 });
      const [c] = p.st().captions;
      expect([c.text, c.arrow, wordsHead(p.st().arrows[0], c), y < line.y]).toEqual([WORDS, p.st().arrows[0].id, head, true]);
      // (centred on its line, not where they were let go)
      expect(x).toBeCloseTo(line.x, 6);
      expect(c.from).toMatchObject({ sha256: "a".repeat(64) });
      expect([line.x + 0.3 + by.x, line.y - 0.8 + by.y]).toEqual([expect.closeTo(x, 6), expect.closeTo(y, 6)]);
      p.doc.undo();
      expect(p.st().captions).toEqual([]);
      await wordsTo(p, { x: line.x, y: line.y + 60 });
      expect(p.st().captions[0].arrow).toBeUndefined();
    }
  });

  it("a structure goes with the number it has in the PDF: moved up where that alone would cross the frame's side", async () => {
    const p = page(140, 60);
    const { room, by } = await structureTo(p, { x: -20 * B, y: p.frame().y0 + 0.9 * B });
    expect(by.y).toBeGreaterThan(0);
    // (to the side itself, but for rounding)
    expect(room.y0).toBeGreaterThan(p.frame().y0 - 1e-6);
  });

  it("a picture held by its edge goes by the pointer: in the frame where that is in it, though its middle is not", async () => {
    const p = page(140, 60);
    const held = await boxTo(p, 120, 60, { x: p.frame().x0 + B, y: 0 }, { x: 0.95, y: 0.5 });
    expect(inside(p.frame(), held.room)).toBe(true);
    const q = page(140, 60);
    const out = await boxTo(q, 120, 60, { x: q.frame().x0 - B, y: 0 }, { x: 0.05, y: 0.5 });
    expect(apart(q.frame(), out.room)).toBe(true);
  });
});

describe("put on the page by a menu of a PDF read in the column", () => {
  /** What is seen beside the open column: the view's middle, where a menu in the column puts things. */
  const SCREEN = { w: 800, h: 536, cover: 600 };
  const VIEW = { x: 0, y: 0, zoom: 20 };
  const seen = (r: Box, v = VIEW) => {
    const at = (x: number, y: number) => [(x - v.x) * v.zoom + SCREEN.w / 2, SCREEN.h / 2 - (y - v.y) * v.zoom];
    const [[l, b], [rr, t]] = [at(r.x0, r.y0), at(r.x1, r.y1)];
    return l >= 0 && rr <= SCREEN.w - SCREEN.cover && t >= 0 && b <= SCREEN.h;
  };
  const middle = { x: -SCREEN.cover / 2 / VIEW.zoom, y: 0 };
  const blank = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, store, st: () => store.getState() };
  };
  /** The view after what was put down, and that it takes in the whole of it. */
  const eased = (p: ReturnType<typeof blank>, was: ReturnType<typeof p.st>) => {
    const room = arrivedRoom(was, p.st())!;
    expect(seen(room)).toBe(false);
    const box = p.st().showRequest?.box;
    expect(box).toEqual(room);
    expect(seen(room, viewToShow(VIEW, SCREEN, box!)!)).toBe(true);
  };

  it("a box's picture, moved clear of the PDF and so under the column: the view eases to it; one step to undo", async () => {
    const p = blank();
    p.st().addPdfs([{ name: "paper.pdf", sha256: "a".repeat(64), pages: [[100, 140]] }], middle);
    const was = p.st();
    await putBox(p.store, was.pdfs[0], { id: was.pdfs[0].id, page: 0, box: [10, 10, 80, 60] }, middle);
    expect(p.st().pictures).toHaveLength(1);
    eased(p, was);
    p.doc.undo();
    expect(p.st().pictures).toHaveLength(0);
  });

  it("structures of the coordinates in it, likewise", () => {
    const p = blank();
    p.st().addPdfs([{ name: "paper.pdf", sha256: "a".repeat(64), pages: [[595, 842]] }], middle);
    // (its page as large as it is, not an icon: past the edge of what is seen on every side)
    p.st().iconPdfs([p.st().pdfs[0].id], false);
    const was = p.st();
    putFound(p.store, [{ atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }] }], middle, "paper, p. 1");
    expect(p.st().sets.map((b) => b.name)).toEqual(["paper, p. 1"]);
    eased(p, was);
  });
});
