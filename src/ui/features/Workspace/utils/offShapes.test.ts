// A shape is on the page as any thing is: what comes by itself - a file opened, a paste with the pointer off the drawing - lies neither on
// it nor in it; what the person puts there themselves stays there (docs/PRESENTING.md, *Shapes*).
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { shapeExtent } from "../../../../lib/chem/shapeWords";
import { MENO } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, Model, Shape } from "../store/types";
import { unpointedPaste } from "./arrivalPlace";
import { putPointed } from "./arrivalView";
import type { Box } from "./extent";
import { drawnFoot, freeRoomFor, pageBoxes } from "./freePlace";
import { putPdfs, putPictures, putSheets, putWords } from "./putRows";
import { putOpened, putSeveral, putStructure, readOne } from "./readEach";

const MIDDLE = { x: 0, y: 0 };
type Put = Omit<Shape, "id">;
/** One of each shape over the middle of the view, wider than the drawing put there. */
const SHAPES: [string, Put][] = [
  ["a rectangle", { kind: "rect", x0: -6 * B, y0: -4 * B, x1: 6 * B, y1: 4 * B }],
  ["an ellipse", { kind: "ellipse", x0: -6 * B, y0: -4 * B, x1: 6 * B, y1: 4 * B }],
  ["a line", { kind: "line", x0: -6 * B, y0: -B, x1: 6 * B, y1: B }],
  ["brackets", { kind: "brackets", x0: -6 * B, y0: -4 * B, x1: 6 * B, y1: 4 * B }],
];
const BOX = SHAPES[0][1];

function page(...shapes: Put[]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  for (const s of shapes) store.getState().addShape(s);
  return { doc, store, st: () => store.getState() };
}
type Page = ReturnType<typeof page>;

const drawn = (at = MIDDLE): Model => ({ atoms: [0, 1, 2].map((k) => ({ id: k + 1, el: "C", x: at.x + (k - 1) * B, y: at.y, r: 0.9 })), bonds: [{ id: 4, a: 1, b: 2, order: 1, stereo: "none" }, { id: 5, a: 2, b: 3, order: 1, stereo: "none" }] });
const MOL = "ethanol\n\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    0.8660    0.5000    0.0000 C   0  0\n    1.7320    0.0000    0.0000 O   0  0\n  1  2  1  0\n  2  3  1  0\nM  END\n";
const read = async () => {
  const r = await readOne(new File([MOL], "a.mol"));
  if (r.kind !== "structure") throw new Error(r.kind);
  return r;
};
const extent = (s: Put): Box => shapeExtent(s, editorLayoutOptions(MENO));
const roundOf = (points: readonly { x: number; y: number }[]): Box => ({ x0: Math.min(...points.map((p) => p.x)), x1: Math.max(...points.map((p) => p.x)), y0: Math.min(...points.map((p) => p.y)), y1: Math.max(...points.map((p) => p.y)) });
/** How far apart two boxes are, along the axis that parts them; less than nothing where they meet. */
const apart = (a: Box, b: Box) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
const atomsOf = (p: Page) => roundOf(p.st().model.atoms);
/** Where the drawing's middle atom came to rest. */
const middleOf = (p: Page) => ({ x: p.st().model.atoms[1].x, y: p.st().model.atoms[1].y });
const PDF = { name: "a.pdf", sha256: "0".repeat(64), pages: [[200, 200]] } as never;
const PICTURE = { sha256: "0".repeat(64), media: "image/png", name: "a.png", width: 200, height: 100 } as never;
const to = { texts: () => {}, failed: () => {}, ask: async () => null };

describe("what comes onto the page by itself keeps clear of its shapes", () => {
  it.each(SHAPES)("a file's drawing opened, and a structure pasted with the pointer off the drawing: a bond's length and more from %s", (_name, shape) => {
    const opened = page(shape);
    putOpened(opened.store, drawn(), MIDDLE, true);
    expect(apart(atomsOf(opened), extent(shape))).toBeGreaterThanOrEqual(1.5 * B - 1e-9);
    const pasted = page(shape);
    const at = unpointedPaste(pasted.st(), MIDDLE, drawn());
    expect(apart(roundOf(drawn(at).atoms), extent(shape))).toBeGreaterThanOrEqual(1.5 * B - 1e-9);
  });

  it("a box with nothing in the middle of it has room for the drawing, and it is not put there", () => {
    const wide: Put = { kind: "rect", x0: -20 * B, y0: -15 * B, x1: 20 * B, y1: 15 * B };
    const p = page(wide);
    putOpened(p.store, drawn(), MIDDLE);
    expect(apart(atomsOf(p), extent(wide))).toBeGreaterThan(0);
  });

  it("one file's drawing after another: the second clear of the shapes the first brought, its own shapes with it", () => {
    const first: Drawn = { ...drawn(), shapes: [{ id: 1, kind: "ellipse", x0: 3 * B, y0: -2 * B, x1: 7 * B, y1: 2 * B }] };
    const p = page();
    putOpened(p.store, first, MIDDLE, true);
    const there = [...p.st().shapes.map(extent), atomsOf(p)];
    putOpened(p.store, first, MIDDLE, true);
    const mine = [extent(p.st().shapes[1]), roundOf(p.st().model.atoms.slice(3))];
    for (const m of mine) for (const t of there) expect(apart(m, t)).toBeGreaterThanOrEqual(B - 1e-9);
  });

  it("pasted again, a step on from the last: that step, but off a shape there", () => {
    expect(unpointedPaste(page().st(), MIDDLE, drawn(), true)).toEqual(MIDDLE);
    const at = unpointedPaste(page(BOX).st(), MIDDLE, drawn(), true);
    expect(apart(roundOf(drawn(at).atoms), extent(BOX))).toBeGreaterThanOrEqual(1.5 * B - 1e-9);
  });

  it("the word at brackets is part of them: of those on the page, and of those a file brings", () => {
    const word = { kind: "brackets" as const, word: "a long word at them" };
    const theirs: Put = { ...word, x0: -14 * B, y0: -B, x1: -6 * B, y1: B };
    const on = page(theirs);
    // (its middle off the brackets themselves, over the word beside them)
    putOpened(on.store, drawn(), { x: -4 * B, y: B });
    expect(apart(atomsOf(on), extent(theirs))).toBeGreaterThan(0);
    const wide = page(BOX);
    putOpened(wide.store, { ...drawn(), shapes: [{ id: 1, ...word, x0: -2 * B, y0: -B, x1: 2 * B, y1: B }] }, { x: -13 * B, y: 0 });
    expect(apart(extent(wide.st().shapes[1]), extent(BOX))).toBeGreaterThanOrEqual(B - 1e-9);
  });

  it.each(SHAPES)("words, a picture, PDFs, a text and files pasted with the pointer off the drawing: off %s", async (_name, shape) => {
    const clear = (p: Page) => {
      const came = pageBoxes({ ...p.st(), shapes: [] }, MENO);
      expect(came.length).toBeGreaterThan(0);
      for (const b of came) expect(apart(b, extent(shape))).toBeGreaterThanOrEqual(0);
    };
    const each: ((p: Page) => unknown)[] = [
      (p) => putWords(p.store, { text: "words" }, MIDDLE, true),
      (p) => putPictures(p.store, [PICTURE], MIDDLE, true),
      (p) => putPictures(p.store, [PICTURE], MIDDLE, "file"),
      (p) => putPdfs(p.store, [PDF], MIDDLE, "file"),
      (p) => putSheets(p.store, [{ name: "a.txt", text: "words" }], MIDDLE, false, true),
      (p) => putPointed(p.store, drawn(), MIDDLE, undefined, false, true),
      async (p) => putStructure(p.st(), (await read()).result, MIDDLE, false, true),
      (p) => putSeveral(p.st, [{ kind: "record", name: "a.json", drawn: drawn() }], MIDDLE, { ...to, unpointed: true }),
    ];
    for (const put of each) {
      const p = page(shape);
      await put(p);
      clear(p);
    }
  });
});

describe("what the person puts on a shape, or in it, stays there", () => {
  it.each(SHAPES)("a structure typed, pasted or dropped, files dropped, words, a picture, a PDF and a text: on %s", async (_name, shape) => {
    for (const at of [MIDDLE, { x: 6 * B, y: B }]) {
      const p = page(shape);
      expect(freeRoomFor(p.st(), drawnFoot(drawn(at), at, MENO), at, MENO, [at])).toBe(at);
      putPointed(p.store, drawn(), at);
      expect(middleOf(p)).toEqual(at);
      const several = page(shape);
      await putSeveral(several.st, [{ kind: "record", name: "a.json", drawn: drawn() }], at, to);
      expect(middleOf(several)).toEqual(at);
      const file = page(shape);
      putStructure(file.st(), (await read()).result, at, false);
      const b = atomsOf(file);
      expect([(b.x0 + b.x1) / 2, Math.abs((b.y0 + b.y1) / 2 - at.y) < B]).toEqual([expect.closeTo(at.x, 6), true]);
      const rows = page(shape);
      const id = putWords(rows.store, { text: "words" }, at);
      expect(rows.st().captions.find((c) => c.id === id)).toMatchObject(at);
      putPictures(rows.store, [PICTURE], at);
      expect(rows.st().pictures[0]).toMatchObject(at);
      const sheet = page(shape);
      putSheets(sheet.store, [{ name: "a.txt", text: "words" }], at);
      const bare = page();
      putSheets(bare.store, [{ name: "a.txt", text: "words" }], at);
      expect(sheet.st().texts[0].at).toEqual(bare.st().texts[0].at);
      const pdf = page(shape);
      putPdfs(pdf.store, [PDF], at);
      const alone = page();
      putPdfs(alone.store, [PDF], at);
      expect([pdf.st().pdfs[0].x, pdf.st().pdfs[0].y]).toEqual([alone.st().pdfs[0].x, alone.st().pdfs[0].y]);
    }
  });
});

describe("with no shape in it, a place found is as it is without them", () => {
  it("in the middle of an empty page; of points as near, to the right of a structure there, in whole bonds", () => {
    const p = page();
    putOpened(p.store, drawn(), MIDDLE);
    expect(middleOf(p)).toEqual(MIDDLE);
    // (the row of three below it: half a bond round each, a bond between, and the grid's next)
    expect(unpointedPaste(p.st(), MIDDLE, drawn())).toEqual({ x: 0, y: -2 * B });
    expect(unpointedPaste(p.st(), { x: 8 * B, y: 0 }, drawn())).toEqual({ x: 8 * B, y: 0 });
  });

  it("on a slide, as a thing put down there: a slide is not in the way", () => {
    const p = page();
    p.st().addSlide({ ...MIDDLE, w: 40 * B, h: 22 * B } as never);
    putOpened(p.store, drawn(), MIDDLE);
    expect(middleOf(p)).toEqual(MIDDLE);
  });

  it("words and a picture pasted with the pointer off the drawing lie where they are asked for, over a structure too", () => {
    const p = page();
    p.st().pasteModel(drawn());
    const id = putWords(p.store, { text: "words" }, MIDDLE, true);
    expect(p.st().captions.find((c) => c.id === id)).toMatchObject(MIDDLE);
    putPictures(p.store, [PICTURE], MIDDLE, true);
    expect(p.st().pictures[0]).toMatchObject(MIDDLE);
  });
});
