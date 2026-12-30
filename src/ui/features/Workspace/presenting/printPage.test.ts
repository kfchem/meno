import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import { pointOfStyle } from "../restyle";
import { styleOf } from "../../../../lib/chem/style";
import type { EditorState, PdfItem, PictureItem } from "../store/types";
import { draws } from "./notDrawn";
import { frameOfPaper } from "./printFrames";
import { frameContents, inPlace, pagesShown, paperSvg, printPage, slideExport, PAPER_DPI, type PageDeps } from "./printPage";
import { partTaken } from "../utils/partTaken";
import { set, TABLE } from "./testdata/oneOfEach";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, state: () => store.getState() };
}

/** The print document's root: its size in points and its view, in the page's units, y down. */
function rootOf(svg: string) {
  const head = /<svg\b[^>]*>/.exec(svg)![0];
  const num = (name: string) => Number(new RegExp(` ${name}="([-\\d.e]+)(pt)?"`).exec(head)![1]);
  const view = / viewBox="([^"]+)"/.exec(head)![1].split(" ").map(Number);
  return { width: num("width"), height: num("height"), view };
}

/** Each path's x coordinates in an SVG: the figures after M and L. */
const pathXs = (svg: string) => [...svg.matchAll(/[ML]\s*(-?[\d.e-]+)\s/g)].map((m) => Number(m[1]));

const picture = (id: number, x: number, y: number, w: number, h: number): PictureItem => ({ id, name: `p${id}`, sha256: `${id}`.padStart(64, "0"), media: "image/png", px: [10, 10], x, y, w, h });

describe("what a print frame prints", () => {
  it("is everything any part of which lies in it - a structure across its edge whole - and nothing that lies outside it, nor any frame", () => {
    const { state } = editor();
    const style = styleOf(state().docStyle);
    const point = pointOfStyle(state().docStyle);
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point);
    // (a bond whose one end lies outside the frame, one far off, a shape in it and one far off)
    state().addBondedPair({ x: f.w / 2 - 0.5, y: 0 }, { x: f.w / 2 + 1, y: 0 });
    state().addBondedPair({ x: 10 * f.w, y: 0 }, { x: 10 * f.w + 1.8, y: 0 });
    const inside = state().addShape({ kind: "rect", x0: -2, y0: -2, x1: 2, y1: 2 })!;
    state().addShape({ kind: "rect", x0: 10 * f.w, y0: -2, x1: 10 * f.w + 4, y1: 2 });
    state().addSlide({ x: 0, y: 0, w: 8, h: 4.5 });
    const st: EditorState = { ...state(), pictures: [picture(1, -f.w / 2, 0, 4, 4), picture(2, 10 * f.w, 0, 4, 4)] };
    const got = frameContents(st, f, style);
    expect(got.part!.atoms).toHaveLength(2);
    expect(got.part!.bonds).toHaveLength(1);
    expect(got.part!.shapes!.map((s) => s.id)).toEqual([inside]);
    expect(got.part!.slides).toBeUndefined();
    // (a picture half in it is printed, cut at the edge; one far off is not)
    expect(got.pictures.map((p) => p.id)).toEqual([1]);
    expect(got.pdfs).toEqual([]);
  });

  it("is all that lies on a slide, whatever its steps bring, take away or have become something else, and nothing of the steps", () => {
    const { doc, state } = editor();
    const style = styleOf(state().docStyle);
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, pointOfStyle(state().docStyle));
    for (const x of [-8, -2, 4]) state().addBondedPair({ x, y: 0 }, { x: x + 1.8, y: 0 });
    state().addSlide({ x: 0, y: 0, w: f.w / 2, h: f.w / 4 });
    const without = frameContents(state(), f, style);
    const [a, b, c] = state().model.bonds.map((x) => ({ structure: x.a }));
    doc.edit("steps", (d) => ({ ...d, slides: d.slides!.map((s) => ({ ...s, steps: [{ id: 1, motion: "in" as const, things: [a], start: "click" as const, seconds: 1 }, { id: 2, motion: "morph" as const, things: [a], into: b, start: "click" as const, seconds: 1 }, { id: 3, motion: "out" as const, things: [c], start: "click" as const, seconds: 1 }] })) }));
    expect(state().slides[0].steps).toHaveLength(3);
    expect(without.part!.atoms).toHaveLength(6);
    expect(frameContents(state(), f, style)).toEqual(without);
  });

  it("of an empty frame is nothing at all", () => {
    const { state } = editor();
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, pointOfStyle(state().docStyle));
    state().addBondedPair({ x: 10 * f.w, y: 0 }, { x: 10 * f.w + 1.8, y: 0 });
    expect(frameContents(state(), f, styleOf(state().docStyle))).toEqual({ part: null, pictures: [], pdfs: [] });
  });
});

describe("what a slide's own Export writes", () => {
  it("is what lies on the slide, the slide right-clicked and selected alone: its structure's bond, a shape and a molecule in 3D, and nothing off it", () => {
    const { doc, state, store } = editor();
    const style = styleOf(state().docStyle);
    const id = state().addSlide({ x: 0, y: 0, w: 32, h: 18 })!;
    state().addBondedPair({ x: -1, y: 0 }, { x: 1, y: 0 });
    state().addBondedPair({ x: 199, y: 0 }, { x: 201, y: 0 });
    const shape = state().addShape({ kind: "rect", x0: -5, y0: -3, x1: 5, y1: 3 })!;
    doc.edit("water", (d) => addMolecule3d(d, { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.76, y: 0.59, z: 0 }, { el: "H", x: -0.76, y: 0.59, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }], at: { x: 8, y: 0 } }));
    const water = state().molecules3d[0].id;
    state().selectSlides([id]);
    // (the slide alone, as its menu selects it: a frame, which draws nothing - a picture of it was empty, 29 x 29)
    const alone = partTaken(store.getState())!;
    expect(alone.part.slides).toHaveLength(1);
    expect(draws(alone.part)).toBe(false);
    const got = slideExport(state(), state().slides[0], style)!;
    expect(got.part.atoms).toHaveLength(2);
    expect(got.part.shapes!.map((x) => x.id)).toEqual([shape]);
    expect(got.part.molecules3d).toHaveLength(1);
    expect(got.ids3d).toEqual([water]);
    expect(got.part.slides).toBeUndefined();
    // (the picture written: the bond a line of its own in it, the page's bond long - not a page of nothing)
    const drawn = drawingSvg({ ...got.part, molecules3d: undefined }, state(), style);
    expect(drawn).toMatch(/<path /);
    const size = / width="([\d.]+)(?:pt)?" height="([\d.]+)/.exec(drawn)!;
    expect(Number(size[1])).toBeGreaterThan(60);
  });

  it("holds the orbitals free on the slide, and is there for one that holds nothing else - as a print frame prints them; none off it", () => {
    const { state, store } = editor();
    const style = styleOf(state().docStyle);
    state().addSlide({ x: 0, y: 0, w: 32, h: 18 });
    state().putOrbital("p", { at: { x: 3, y: 2 } });
    state().putOrbital("p", { at: { x: 200, y: 0 } });
    const on = state().relations.find((r) => r.at!.x === 3)!;
    const got = slideExport(state(), state().slides[0], style)!;
    expect(got.part.atoms).toEqual([]);
    expect(got.part.relations!.map((r) => r.id)).toEqual([on.id]);
    expect(frameContents(store.getState(), state().slides[0], style).part!.relations!.map((r) => r.id)).toEqual([on.id]);
    // (drawn: its two lobes, over a page of nothing)
    expect(drawingSvg(got.part, state(), style)).toMatch(/<path /);
  });

  it("holds each structure on the slide whole, and nothing of one beside it - where a print frame takes the atoms near its edge", () => {
    const { store, state } = editor();
    const style = styleOf(state().docStyle);
    state().addSlide({ x: 0, y: 0, w: 32, h: 18 });
    // (a chain of ten from the slide's middle out over its right edge, at x = 16; another of four that begins a bond past that edge)
    const chain = (from: number, n: number, y: number) => {
      const ids = Array.from({ length: n }, (_, i) => state().addAtom(from + 1.5 * i, y + (i % 2 ? 0.75 : 0), "C"));
      for (let i = 1; i < n; i++) state().addBond(ids[i - 1], ids[i], 1);
      return ids;
    };
    const half = chain(8, 10, 0);
    const beside = chain(17, 4, 5);
    const got = slideExport(state(), state().slides[0], style)!;
    expect(got.part.atoms.map((a) => a.id).sort((a, b) => a - b)).toEqual(half);
    expect(got.part.bonds).toHaveLength(9);
    const framed = frameContents(store.getState(), state().slides[0], style).part!.atoms.map((a) => a.id);
    expect(framed).toContain(beside[0]);
    expect(framed.length).toBeLessThan(14);
  });

  it("is not there for a slide with nothing on it that is drawn - and is for one that holds a picture alone", () => {
    const { state } = editor();
    const style = styleOf(state().docStyle);
    state().addSlide({ x: 0, y: 0, w: 32, h: 18 });
    state().addBondedPair({ x: 199, y: 0 }, { x: 201, y: 0 });
    expect(slideExport(state(), state().slides[0], style)).toBeNull();
    expect(slideExport({ ...state(), pictures: [picture(1, 0, 0, 4, 4), picture(2, 200, 0, 4, 4)] }, state().slides[0], style)!.part.pictures!.map((p) => p.id)).toEqual([1]);
  });
});

describe("a print frame's print document", () => {
  it("is one page the paper's size in points, its view the frame's", () => {
    const point = pointOfStyle(undefined);
    const f = frameOfPaper({ size: "a4" }, { x: 10, y: 20 }, point);
    const root = rootOf(paperSvg(f, []));
    expect(root.width).toBeCloseTo(595.28, 2);
    expect(root.height).toBeCloseTo(841.89, 2);
    expect(root.view[0]).toBeCloseTo(10 - f.w / 2, 6);
    expect(root.view[1]).toBeCloseTo(-(20 + f.h / 2), 6);
    expect(root.view[2]).toBeCloseTo(f.w, 6);
    expect(root.view[3]).toBeCloseTo(f.h, 6);
    const turned = rootOf(paperSvg(frameOfPaper({ size: "letter", landscape: true }, { x: 0, y: 0 }, point), []));
    expect([turned.width, turned.height]).toEqual([792, 612]);
  });

  it("never holds the frame's edge or its name: an empty frame is an empty page", () => {
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, pointOfStyle(undefined));
    const svg = paperSvg(f, []);
    expect(svg.replace(/<svg\b[^>]*>/, "")).toBe("</svg>");
    expect(svg).not.toMatch(/A4|rect|path|line|text/);
  });

  it("holds what is 100 pt wide on the page 100 pt wide on paper: a picture, and a line of the drawing", () => {
    const { state } = editor();
    const style = styleOf(state().docStyle);
    const point = pointOfStyle(state().docStyle);
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point);
    const ptPerUnit = (svg: string) => {
      const r = rootOf(svg);
      return r.width / r.view[2];
    };
    // (a picture 100 pt wide where it lies)
    const withPicture = paperSvg(f, [{ href: "blob:p", x: 0, y: 0, w: 100 * point, h: 50 * point }]);
    const width = Number(/<image [^>]*width="([\d.]+)"/.exec(withPicture)![1]);
    expect(width * ptPerUnit(withPicture)).toBeCloseTo(100, 6);
    // (a line drawn 100 pt long, across)
    state().addShape({ kind: "line", x0: -50 * point, y0: 0, x1: 50 * point, y1: 0 });
    const got = frameContents(state(), f, style);
    const svg = paperSvg(f, [drawingSvg(got.part!, state(), style)]);
    const xs = pathXs(inPlace(drawingSvg(got.part!, state(), style)).replace(/<svg\b[^>]*>/, ""));
    expect((Math.max(...xs) - Math.min(...xs)) * ptPerUnit(svg)).toBeCloseTo(100, 6);
  });

  it("puts the drawing where it lies, a unit of the page a unit in it", () => {
    const placed = inPlace(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -4 10 5" width="200" height="100" fill="none"><path d="M0 0"/></svg>`);
    expect(placed).toBe(`<svg x="-3" y="-4" width="10" height="5" overflow="visible" xmlns="http://www.w3.org/2000/svg" viewBox="-3 -4 10 5" fill="none"><path d="M0 0"/></svg>`);
    expect(inPlace("<svg>no view</svg>")).toBe("");
  });

  it("shows of a PDF the pages that meet the frame: its top page stacked, or of its pages spread those in it", () => {
    const point = pointOfStyle(undefined);
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point);
    const pdf: PdfItem = { id: 1, name: "a.pdf", sha256: "a".repeat(64), pages: [[595, 842], [595, 842], [595, 842]], x: 0, y: 0, page: 1, point };
    expect(pagesShown(pdf, f).map((p) => p.page)).toEqual([1]);
    // (spread from where the top page lay: the first in the frame, the next to its right reaching into it, the third past it)
    const spread = { ...pdf, page: 0, spread: true, x: 0, y: 0 };
    expect(pagesShown(spread, { ...f, w: f.w * 1.2 }).map((p) => p.page)).toEqual([0, 1]);
  });

  it("is made from what lies in the frame: PDFs' pages as their authors allow - one that may not be printed left out and said - pictures, then the drawing at 300 dpi", async () => {
    const point = pointOfStyle(undefined);
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point);
    const asked: string[] = [];
    const deps: PageDeps = {
      drawing: async (_part, dpi) => (asked.push(`drawing ${dpi}`), [{ level: 0, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="1" height="1"><path d="M0 0"/></svg>` }]),
      allowed: async (sha) => (sha.startsWith("n") ? "no" : sha.startsWith("l") ? "low" : "full"),
      pdfPage: async (sha, page, _size, printing) => (asked.push(`${sha[0]} ${page} ${printing}`), new Uint8Array([1])),
      picture: async (p) => (asked.push(`picture ${p.id}`), { bytes: new Uint8Array([2]), media: p.media }),
      hold: (_b, media) => `blob:${media}`,
    };
    const pdf = (name: string, sha: string): PdfItem => ({ id: 1, name, sha256: sha.repeat(64), pages: [[595, 842]], x: 0, y: 0, page: 0, point });
    const page = await printPage({ part: { atoms: [], bonds: [] }, pictures: [picture(3, 0, 0, 4, 4)], pdfs: [pdf("Not this.pdf", "n"), pdf("Low.pdf", "l")] }, f, deps);
    expect(page.refused).toEqual(["Not this.pdf"]);
    expect(asked).toEqual(["l 0 low", "picture 3", `drawing ${PAPER_DPI}`]);
    expect(PAPER_DPI).toBe(300);
    // (under the drawing, from the back: the PDF's page, then the picture)
    expect([...page.svg.matchAll(/<image href="([^"]+)"/g)].map((m) => m[1])).toEqual(["blob:image/png", "blob:image/png"]);
    expect(page.svg.indexOf("<image")).toBeLessThan(page.svg.indexOf("<path"));
  });

  it("lays them as they lie on the page where some were brought to the front or sent to the back", async () => {
    const point = pointOfStyle(undefined);
    const f = frameOfPaper({ size: "a4" }, { x: 0, y: 0 }, point);
    const svg = (d: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1" width="1" height="1"><path d="${d}"/></svg>`;
    const deps: PageDeps = {
      drawing: async () => [{ level: -1, svg: svg("M1 1") }, { level: 2, svg: svg("M2 2") }],
      allowed: async () => "full",
      pdfPage: async () => new Uint8Array([1]),
      picture: async (p) => ({ bytes: new Uint8Array([2]), media: p.name }),
      hold: (_b, media) => media,
    };
    const pdf: PdfItem = { id: 1, name: "a.pdf", sha256: "a".repeat(64), pages: [[595, 842]], x: 0, y: 0, page: 0, point, level: 3 };
    const pictures = [{ ...picture(3, 0, 0, 4, 4), name: "over", level: 2 }, { ...picture(4, 0, 0, 4, 4), name: "usual" }];
    const page = await printPage({ part: { atoms: [], bonds: [] }, pictures, pdfs: [pdf] }, f, deps);
    // (from the back: the drawing sent to the back, the picture where pictures lie, the one brought in front of it with the drawing on its level over it, and the PDF over all)
    expect([...page.svg.matchAll(/href="([^"]+)"|<path d="([^"]+)"/g)].map((m) => m[1] ?? m[2])).toEqual(["M1 1", "usual", "over", "M2 2", "image/png"]);
  });
});

describe("what a set's own menu has to export", () => {
  it("is what it holds on the page, though nothing but the set is selected - and nothing, of a set that is a table", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const [a, b] = [store.getState().addAtom(0, 0, "C"), store.getState().addAtom(1.5, 0, "O")];
    store.getState().addBond(a, b, 1);
    store.getState().addAtom(40, 0, "N");
    doc.edit("sets", (d) => ({ ...d, sets: [set({ id: 90, members: [{ structure: [a, b] }] }), set({ id: 91, x0: 60, x1: 70, table: TABLE })] }));
    const taken = (id: number) => {
      store.getState().selectAlone("set", id);
      expect(store.getState().sel.atoms.size).toBe(0);
      return partTaken(store.getState());
    };
    const held = taken(90)!;
    expect([held.part.atoms.map((x) => x.el).sort(), draws(held.part)]).toEqual([["C", "O"], true]);
    const table = taken(91);
    expect(!!table && draws(table.part)).toBe(false);
  });
});
