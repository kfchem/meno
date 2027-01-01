// What comes by itself - a file opened, a paste with the pointer off the drawing, a structure typed in Space's field - covers nothing on
// the page (docs/WORKSPACE.md, *Putting things down*). A shape is there as any thing is: it lies neither on one nor in it; what the person
// puts there themselves stays there (docs/PRESENTING.md, *Shapes*).
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { shapeExtent } from "../../../../lib/chem/shapeWords";
import { holdPicture } from "../../../../lib/picture/held";
import { MENO } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { centredAt, pastePlace, type PastesAt } from "./copyPaste";
import { editorLayoutOptions } from "../layoutOptions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, Model, Shape } from "../store/types";
import { unpointedPaste } from "./arrivalPlace";
import { arrivedRoom, putPointed } from "./arrivalView";
import type { Box } from "./extent";
import { drawnFoot, freeRoomFor, pageBoxes } from "./freePlace";
import { groupRead } from "./grow";
import { putPasted, putPdfs, putPictures, putSheets, putWords } from "./putRows";
import { boxOf } from "../presenting/slides";
import { putDownFound, putDownGroup, putDownSmiles } from "./quickAddSmiles";
import { putDownWords } from "./wordsTyped";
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
      (p) => putPdfs(p.store, [PDF], MIDDLE, true),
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

  it("a slide pasted again and again, the pointer off the drawing: each a bond's length clear of every other", () => {
    const bringing = { ...drawn(), slides: [{ id: 1, ...MIDDLE, w: 40 * B, h: 22 * B }] } as Drawn;
    const p = page();
    let last: PastesAt | null = null;
    for (let n = 0; n < 4; n++) {
      const { place, pastes } = pastePlace(last, MIDDLE);
      last = pastes;
      const at = unpointedPaste(p.st(), place, bringing, pastes.count > 1);
      // (as the paste remembers it: clipboardActions)
      if (pastes.count === 1) last = { ...pastes, off: { x: at.x - place.x, y: at.y - place.y } };
      p.st().pasteModel(centredAt(bringing, at));
    }
    const boxes = p.st().slides.map(boxOf);
    expect(boxes).toHaveLength(4);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(apart(a, b)).toBeGreaterThanOrEqual(B - 1e-9);
  });

  it.each([["with a structure on it", drawn()], ["with nothing on it", { atoms: [], bonds: [] }]])("a slide itself, %s: a bond's length clear of the slide there, blank where it would lie or not", async (_what, on) => {
    const sheet = { ...MIDDLE, w: 40 * B, h: 22 * B };
    const bringing = { ...on, slides: [{ id: 1, ...sheet }] } as Drawn;
    const ways: [string, (p: Page) => unknown][] = [
      ["opened", (p) => putOpened(p.store, bringing, MIDDLE)],
      ["among files pasted", (p) => putSeveral(p.st, [{ kind: "record", name: "a", drawn: bringing }], MIDDLE, { ...to, unpointed: true })],
      ["a file's, pasted", (p) => putPointed(p.store, bringing, MIDDLE, undefined, false, true)],
      ["pasted", (p) => p.st().pasteModel(centredAt(bringing, unpointedPaste(p.st(), MIDDLE, bringing)))],
    ];
    for (const [way, put] of ways) {
      const p = page();
      p.st().addSlide(sheet as never);
      await put(p);
      const [there, came] = p.st().slides.map(boxOf);
      expect(there, way).toEqual({ x0: -20 * B, x1: 20 * B, y0: -11 * B, y1: 11 * B });
      expect(apart(came, there), way).toBeGreaterThanOrEqual(B - 1e-9);
    }
  });
});

/** The bytes of a picture one pixel each way, as a PNG file has them. */
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0));
const [FAR, HIGH] = [5 * B, 3 * B];
const duo = (at: { x: number; y: number }) => ({ atoms: [-1, 1].map((k) => ({ el: "C", x: k * B, y: 0, z: 0 })), bonds: [], at });
/** One thing of each kind a drawing may carry besides its atoms, five bonds to each side of them and three up and down: one not counted in the drawing's room lies over what is there. */
const CARRIED: Record<string, (sha256: string) => object> = {
  "a shape": () => ({ shapes: [{ id: 1, kind: "ellipse", x0: -FAR, y0: -HIGH, x1: FAR, y1: HIGH }] }),
  "writing by hand": () => ({ inks: [{ id: 1, pen: "pen", width: 1, strokes: [{ points: [-FAR, -HIGH, 1, FAR, HIGH, 1] }] }] }),
  "orbitals": () => ({ relations: [-1, 1].map((k) => ({ id: 20 + k, kind: "orbital", ends: [], shape: { form: "p", way: 90 }, at: { x: k * FAR, y: k * HIGH } })) }),
  "a picture": (sha256) => ({ pictures: [{ id: 1, name: "b.png", media: "image/png", sha256, ...MIDDLE, w: 2 * FAR, h: 2 * HIGH }] }),
  "molecules in 3D": () => ({ molecules3d: [-1, 1].map((k) => duo({ x: k * FAR, y: k * HIGH })) }),
  "a catalytic cycle": () => ({ cycles: [{ id: 1, ...MIDDLE, r: FAR }] }),
  "a PDF": () => ({ pdfs: [{ id: 1, name: "a.pdf", sha256: "0".repeat(64), pages: [[200, 200]], ...MIDDLE, w: 2 * FAR, h: 2 * FAR, page: 0 }] }),
  "a text's sheet": () => ({ sheets: [{ id: 1, name: "notes.txt", text: "a note", at: { x: -FAR, y: HIGH } }] }),
  "a slide": () => ({ slides: [{ id: 1, ...MIDDLE, w: 2 * FAR, h: 2 * HIGH }] }),
  "a set": () => ({ flow: { sets: [{ id: 1, x0: -FAR, x1: FAR, y0: -HIGH, y1: HIGH }], steps: [], wires: [] } }),
};

describe("a drawing that comes by itself is one block with all it carries", () => {
  it.each(Object.entries(CARRIED))("%s far to each side of its atoms: a record opened, dropped with others or pasted with the pointer off the drawing, none of it over the structure there", async (_kind, carried) => {
    const drawing = { ...drawn(), ...carried((await holdPicture(PNG))!.sha256) } as Drawn;
    const ways: [string, (p: Page) => unknown][] = [
      ["opened", (p) => putOpened(p.store, drawing, MIDDLE)],
      ["among files pasted", (p) => putSeveral(p.st, [{ kind: "record", name: "a", drawn: drawing }], MIDDLE, { ...to, unpointed: true })],
      ["pasted", (p) => p.st().pasteModel(centredAt(drawing, unpointedPaste(p.st(), MIDDLE, drawing)))],
    ];
    for (const [way, put] of ways) {
      const p = page();
      p.st().pasteModel(drawn());
      const was = p.st();
      await put(p);
      const came = arrivedRoom(was, p.st())!;
      expect(came.x1 - came.x0, way).toBeGreaterThan(FAR);
      for (const b of pageBoxes(was, MENO)) expect(apart(came, b), way).toBeGreaterThanOrEqual(B - 1e-9);
    }
  });
});

/** What stands on the page before anything comes, and how it is put there. */
const picture = (w: number, h: number) => (p: Page) => p.doc.edit("full", (d) => ({ ...d, pictures: [{ id: 1, name: "b.png", mime: "image/png", data: "", ...MIDDLE, w: w * B, h: h * B }], nextPictureId: 2 }) as never);
const THERE: Record<string, (p: Page) => void> = {
  "an empty page": () => {},
  // (its box from -1 to 1 bonds across, and no higher than its line)
  "a structure in the middle": (p) => p.st().pasteModel(drawn()),
  // (its two atoms a bond to each side, as they are seen: 1.44 bonds to each side, 0.24 up and down)
  "a molecule in 3D in the middle": (p) => p.st().pasteModel({ atoms: [], bonds: [], molecules3d: [{ atoms: [-1, 1].map((k) => ({ el: "C", x: k * B, y: 0, z: 0 })), bonds: [], at: MIDDLE }] } as never),
  "a picture in the middle, 8 bonds wide and 20 high": picture(8, 20),
  "a page full to the edges, 60 bonds each way": picture(60, 60),
};
/** Quick Add as Space pressed twice opens it, its field in the middle of the view, the pointer at `pointer` or nowhere on the page - or, `typed` false, as a double-click opens it at `at`. */
const field = (p: Page, at = MIDDLE, pointer?: typeof MIDDLE, typed = true) => {
  p.st().setQuickAdd({ at, x: 400, y: 300, within: { width: 800, height: 600 }, ...(typed ? { typed: true } : {}), ...(pointer ? { aim: { at: pointer } } : {}) } as never);
  return p.st().quickAdd!;
};
const lastOf = <T,>(xs: readonly T[]) => xs[xs.length - 1];
/** The five kinds: how each is put at a point, pointed at or not, and where the last of it lies. */
const KINDS: Record<string, [(p: Page, at: typeof MIDDLE, unpointed: boolean) => unknown, (p: Page) => { x: number; y: number }]> = {
  words: [(p, at, unpointed) => putPasted(p.store, { text: "words" }, at, unpointed), (p) => lastOf(p.st().captions)],
  "a table": [(p, at, unpointed) => putPasted(p.store, { text: "a\tb\n1\t2", grid: {} }, at, unpointed), (p) => lastOf(p.st().captions)],
  "a picture": [(p, at, unpointed) => putPictures(p.store, [PICTURE], at, unpointed), (p) => lastOf(p.st().pictures)],
  "a PDF": [(p, at, unpointed) => putPdfs(p.store, [PDF], at, unpointed), (p) => lastOf(p.st().pdfs)],
  "a structure typed": [(p, at, unpointed) => putDownSmiles(p.store, field(p, at, undefined, unpointed), drawn()), (p) => lastOf(p.st().model.atoms.slice(0, -1))],
};
/**
 * Where each goes, in bonds from the middle, worked out by hand: the nearest whole number of bonds at which its own box - words 0.96 to
 * each side, 0.35 up and down; the table 1.81 and 1.22; the picture 5.21 and 2.60; the PDF 3.47 to each side, 1.74 up and 3.82 down with
 * its name; the structure 1.5 and 0.5, half a bond round its atoms - is a bond clear of what is there, below before above, to the right
 * first. Past a page wider than that is looked for in: a bond and a half to the right of it.
 */
const PLACES: [string, [string, number, number][]][] = [
  ["an empty page", [["words", 0, 0], ["a table", 0, 0], ["a picture", 0, 0], ["a PDF", 0, 0], ["a structure typed", 0, 0]]],
  ["a structure in the middle", [["words", 0, -2], ["a table", 0, -3], ["a picture", 0, -4], ["a PDF", 0, -3], ["a structure typed", 0, -2]]],
  ["a molecule in 3D in the middle", [["words", 0, -2], ["a table", 0, -3], ["a picture", 0, -4], ["a PDF", 0, -3], ["a structure typed", 0, -2]]],
  ["a picture in the middle, 8 bonds wide and 20 high", [["words", 6, 0], ["a table", 7, 0], ["a picture", 11, 0], ["a PDF", 9, 0], ["a structure typed", 7, 0]]],
  ["a page full to the edges, 60 bonds each way", [["words", 32.46, 0], ["a table", 33.31, 0], ["a picture", 36.71, 0], ["a PDF", 34.97, 0], ["a structure typed", 33, 0]]],
];

describe("words, a table, a picture and a PDF pasted with the pointer off the drawing, and a structure typed in Space's field", () => {
  it.each(PLACES)("%s: each where it covers nothing, and seen", (there, places) => {
    for (const [kind, x, y] of places) {
      const p = page();
      THERE[there](p);
      const [put, place] = KINDS[kind];
      const was = p.st();
      put(p, MIDDLE, true);
      expect([kind, place(p).x / B, place(p).y / B]).toEqual([kind, expect.closeTo(x, 2), expect.closeTo(y, 2)]);
      const came = arrivedRoom(was, p.st())!;
      for (const b of pageBoxes(was, MENO)) expect(apart(came, b)).toBeGreaterThanOrEqual(B - 1e-9);
      // (elsewhere than the middle: the view is asked to show the whole of it)
      const box = p.st().showRequest?.box;
      if (x || y) expect(box && box.x0 <= came.x0 && box.x1 >= came.x1 && box.y0 <= came.y0 && box.y1 >= came.y1).toBe(true);
      // (one step to undo)
      p.doc.undo();
      expect([p.st().captions, p.st().pdfs, p.st().pictures, p.st().model.atoms]).toEqual([was.captions, was.pdfs, was.pictures, was.model.atoms]);
    }
  });

  it.each(["an empty page", "a structure in the middle", "a molecule in 3D in the middle"])("%s: pasted where the pointer is, just there, over what is there too", (there) => {
    const at = { x: 0.3 * B, y: -0.2 * B };
    for (const kind of ["words", "a table", "a picture", "a PDF"]) {
      const p = page();
      THERE[there](p);
      const [put, place] = KINDS[kind];
      put(p, at, false);
      expect([kind, place(p).x, place(p).y]).toEqual([kind, at.x, at.y]);
    }
  });

  it("pasted again and again: each where none of the others is", () => {
    for (const kind of ["words", "a table", "a picture", "a PDF"]) {
      const p = page();
      p.st().pasteModel(drawn());
      const boxes = [atomsOf(p)];
      let last: PastesAt | null = null;
      for (let n = 0; n < 4; n++) {
        const was = p.st();
        const { place, pastes } = pastePlace(last, MIDDLE);
        last = pastes;
        KINDS[kind][0](p, place, true);
        boxes.push(arrivedRoom(was, p.st())!);
      }
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(apart(a, b)).toBeGreaterThanOrEqual(0);
    }
  });

  it("files pasted so, one or several: over nothing there either", async () => {
    const each: ((p: Page) => unknown)[] = [
      (p) => putPointed(p.store, drawn(), MIDDLE, undefined, false, true),
      async (p) => putStructure(p.st(), (await read()).result, MIDDLE, false, true),
      (p) => putSheets(p.store, [{ name: "a.txt", text: "words" }], MIDDLE, false, true),
      async (p) => putSeveral(p.st, [{ kind: "record", name: "a.json", drawn: drawn() }, await read()], MIDDLE, { ...to, unpointed: true }),
    ];
    for (const there of Object.keys(THERE).slice(1)) {
      for (const put of each) {
        const p = page();
        THERE[there](p);
        const was = pageBoxes(p.st(), MENO);
        await put(p);
        const came = pageBoxes(p.st(), MENO).filter((b) => !was.some((w) => JSON.stringify(w) === JSON.stringify(b)));
        expect(came.length).toBeGreaterThan(0);
        for (const c of came) for (const b of was) expect(apart(c, b)).toBeGreaterThanOrEqual(0);
        // (of several, the one clear of the other)
        const atoms = p.st().model.atoms.slice(-6);
        if (put === each[3]) expect(apart(roundOf(atoms.slice(0, 3)), roundOf(atoms.slice(3)))).toBeGreaterThanOrEqual(B - 1e-9);
      }
    }
  });
});

describe("a structure typed in Quick Add's field", () => {
  const phenyl = groupRead("Ph", "point", false, () => false) as never;
  /** The middle of the box round the atoms on the page, in bonds. */
  const lies = (p: Page) => {
    const b = atomsOf(p);
    return [(b.x0 + b.x1) / 2 / B, (b.y0 + b.y1) / 2 / B];
  };

  it.each(SHAPES)("Space pressed twice, in the middle of the view: off %s there, the pointer on the page or not, and found once its field has gone too", (_name, shape) => {
    for (const pointer of [undefined, { x: 3 * B, y: 2 * B }]) {
      const typed = page(shape);
      putDownSmiles(typed.store, field(typed, MIDDLE, pointer), drawn());
      expect(apart(atomsOf(typed), extent(shape))).toBeGreaterThanOrEqual(1.5 * B - 1e-9);
      const found = page(shape);
      const asked = field(found, MIDDLE, pointer);
      found.st().setQuickAdd(null);
      expect(putDownFound(found.store, asked, drawn(), "add structure", () => false)).toBe(true);
      expect(atomsOf(found)).toEqual(atomsOf(typed));
    }
  });

  it.each(SHAPES)("where the person pointed, on %s: just there - Quick Add double-clicked open, and a group typed with the pointer on the page", (_name, shape) => {
    const at = { x: 2 * B, y: B };
    const clicked = page(shape);
    putDownSmiles(clicked.store, field(clicked, at, undefined, false), drawn());
    expect(middleOf(clicked)).toEqual(at);
    const group = page(shape);
    putDownGroup(group.store, field(group, MIDDLE, at), phenyl);
    expect(lies(group)).toEqual([expect.closeTo(2, 6), expect.closeTo(1, 6)]);
    // (the pointer nowhere on the page: in the middle of the view, nobody having pointed at it)
    const alone = page(shape);
    putDownGroup(alone.store, field(alone), phenyl);
    expect(apart(atomsOf(alone), extent(shape))).toBeGreaterThanOrEqual(1.5 * B - 1e-9);
  });

  it("words typed there: at the pointer's point just there, else clear of what is in the middle of the view", () => {
    for (const [pointer, x, y] of [[{ x: 0.3 * B, y: -0.2 * B }, 0.3, -0.2], [undefined, 0, -2]] as const) {
      const p = page();
      p.st().pasteModel(drawn());
      expect(putDownWords(p.store, field(p, MIDDLE, pointer), { typed: "words", as: "words", over: false } as never)).toBe(true);
      expect([p.st().captions[0].x / B, p.st().captions[0].y / B]).toEqual([expect.closeTo(x, 6), expect.closeTo(y, 6)]);
    }
  });

  it("drawn of words, beside them: there, on a shape too", () => {
    const p = page(BOX);
    p.st().setQuickAdd({ at: MIDDLE, x: 0, y: 0, within: { width: 800, height: 600 }, typed: true, given: "CCC", wordsAt: { x: -4 * B, y: 0 }, aim: { at: MIDDLE } } as never);
    putDownSmiles(p.store, p.st().quickAdd, drawn());
    expect(middleOf(p)).toEqual(MIDDLE);
  });

  it("in a conversation's frame as ever, on a shape in it too: where the pointer and the middle of the view both lie in it", () => {
    const framed = () => {
      const p = page();
      p.st().addConversation({ x0: -20 * B, y0: -10 * B, x1: 20 * B, y1: 10 * B });
      p.st().addShape({ kind: "rect", x0: -3 * B, y0: -2 * B, x1: 3 * B, y1: 2 * B });
      return p;
    };
    const inside = framed();
    putDownSmiles(inside.store, field(inside, MIDDLE, { x: 5 * B, y: 5 * B }), drawn());
    expect(middleOf(inside)).toEqual(MIDDLE);
    for (const pointer of [undefined, { x: -25 * B, y: 0 }]) {
      const outside = framed();
      putDownSmiles(outside.store, field(outside, MIDDLE, pointer), drawn());
      const f = outside.st().conversations[0];
      expect(apart(atomsOf(outside), f)).toBeGreaterThan(0);
    }
  });
});
