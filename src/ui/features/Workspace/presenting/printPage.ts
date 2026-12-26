/**
 * What a print frame prints (docs/PRESENTING.md, *Print frames*): one page,
 * the paper's size, holding what lies in the frame at its true size - 1 pt on
 * the page 1 pt on paper - and nothing of the frame itself, its edge or its
 * name. The drawing and its words are drawn as an Export to SVG draws them,
 * lines as lines and words as words; molecules in 3D as the canvas draws
 * them, in pixels at the printer's resolution; pictures and the pages of
 * PDFs as they lie, under the drawing - or over what they were brought in
 * front of (utils/pageOrder) - a PDF only as its author allows printing it
 * (lib/pdf/print). Whatever lies partly in the frame is printed
 * whole, the paper's edge cutting it where the frame's does.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { shownSheet, spreadOrder, type Sheet } from "../../../../lib/pdf/layout";
import { levelOf } from "../../../../lib/doc/level";
import type { Printing } from "../../../../lib/pdf/print";
import type { Drawn, EditorState, PdfItem, PictureItem, Slide } from "../store/types";
import { withNothingSelected } from "../store/oneSelection";
import { partTaken } from "../utils/partTaken";
import { selectedBox, type Box } from "../utils/extent";
import { bondsAmong } from "../utils/selection";
import { hiddenInStacks } from "../utils/stacks";
import { sheetRoom } from "../utils/textSheets";
import { paperPt } from "./printFrames";
import { freeOrbitals } from "../../../../lib/chem/relation";

/** How far past a print frame's edge an atom may lie and still be printed - its bonds, its label reaching in - in the page's units: two bonds. */
const REACH = 2 * NOMINAL_BOND_LENGTH;

/** A frame's box on the page. */
export const boxOfFrame = (f: Pick<Slide, "x" | "y" | "w" | "h">): Box => ({ x0: f.x - f.w / 2, x1: f.x + f.w / 2, y0: f.y - f.h / 2, y1: f.y + f.h / 2 });

/** Whether two boxes share more than an edge. */
export const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** What lies in a print frame: the drawing's part - copied as a copy takes it, its molecules in 3D as they are shown - and the pictures and PDFs, from the back. */
export type FrameContents = { part: Drawn | null; pictures: PictureItem[]; pdfs: PdfItem[] };

/**
 * Everything on the page any part of which lies in the frame `f`: the atoms
 * within reach of it with the bonds among them; the arrows, "+" signs,
 * words, shapes, writing by hand and catalytic cycles whose boxes meet it;
 * the molecules in 3D, as each is shown now - of a stack, the one it shows -
 * whose boxes meet it; and the pictures and PDFs that do. Taken as a copy
 * would take them were they selected (utils/partTaken), and nothing else:
 * no slide, print frame, text, workflow or conversation.
 */
export function frameContents(st: EditorState, f: Pick<Slide, "x" | "y" | "w" | "h">, style: DrawingStyle): FrameContents {
  const { part: taken, meets } = lyingIn(st, f, style);
  // (the pictures and PDFs drawn apart from the drawing, under it: not in its part)
  const part = taken ? { ...taken.part, pictures: undefined, pdfs: undefined } : null;
  return {
    part: part && draws(part) ? part : null,
    pictures: st.pictures.filter((p) => meets({ selPictures: new Set([p.id]) })),
    pdfs: st.pdfs.filter((p) => meets({ selPdfs: new Set([p.id]) })),
  };
}

/** Whether a part holds anything an Export draws: a structure, an arrow, a "+", words, a picture, a molecule in 3D, a shape, writing by hand, a catalytic cycle, an orbital free on the page. */
export const draws = (part: Drawn): boolean =>
  !!(part.atoms.length || part.arrows?.length || part.pluses?.length || part.captions?.length || part.molecules3d?.length || part.shapes?.length || part.inks?.length || part.cycles?.length || part.relations?.length || part.pictures?.length);

/**
 * What *Export…* on a slide's own menu writes: what lies on the slide - the slide itself is a frame, and draws
 * nothing - as `frameContents` finds it, but each structure whole, one with an atom on the slide, and none beside it: what is written may be a
 * file of a compound, which half a structure is not. With the ids of its molecules in 3D; null where nothing there would be drawn.
 */
export function slideExport(st: EditorState, f: Pick<Slide, "x" | "y" | "w" | "h">, style: DrawingStyle): { part: Drawn; ids3d: number[] } | null {
  const { part: taken } = lyingIn(st, f, style, true);
  if (!taken || !draws(taken.part)) return null;
  // (and the PDFs and the texts' sheets lying on it, for what is written to say it leaves them out: utils/pictureShown `notInSvg`)
  const pdfs = st.pdfs.filter((p) => pagesShown(p, f).length);
  const sheets = st.texts.filter((t) => { const r = sheetRoom(t); return r && meet(r, boxOfFrame(f)); });
  return { ...taken, part: { ...taken.part, ...(pdfs.length ? { pdfs } : {}), ...(sheets.length ? { sheets } : {}) } };
}

/** What a copy would take of the drawing lying in the frame `f` - its structures' atoms in it and a little beyond, for what a picture cuts at its edge, or `whole` structures, those with an atom in it - and whether something of the page's meets it. */
function lyingIn(st: EditorState, f: Pick<Slide, "x" | "y" | "w" | "h">, style: DrawingStyle, whole = false) {
  const box = boxOfFrame(f);
  // (the page with nothing selected, under nothing: what each box is measured from)
  const bare = withNothingSelected(st);
  const meets = (one: Partial<EditorState>) => {
    const b = selectedBox({ ...bare, ...one }, style);
    return !!b && meet(b, box);
  };
  const near = (p: { x: number; y: number }) => p.x > box.x0 - REACH && p.x < box.x1 + REACH && p.y > box.y0 - REACH && p.y < box.y1 + REACH;
  const all = st.model.atoms;
  const on = (a: { x: number; y: number }) => a.x >= box.x0 && a.x <= box.x1 && a.y >= box.y0 && a.y <= box.y1;
  // (`structuresOf` gives each structure as its atoms' places in the drawing's list)
  const taken = whole ? structuresOf(all, st.model.bonds).filter((at) => at.some((i) => on(all[i]))).flatMap((at) => at.map((i) => all[i])) : all.filter(near);
  const atoms = new Set(taken.map((a) => a.id));
  const ids = <T extends { id: number }>(xs: readonly T[], key: keyof EditorState) => new Set(xs.filter((x) => meets({ [key]: new Set([x.id]) })).map((x) => x.id));
  const hidden = hiddenInStacks(st.molecules3d, st.stacksShown);
  const picked: EditorState = {
    ...bare,
    sel: { atoms, bonds: bondsAmong(st.model, atoms) },
    sel3d: ids(st.molecules3d.filter((m) => !hidden.has(m.id)), "sel3d"),
    selCaptions: ids(st.captions, "selCaptions"),
    selArrows: ids(st.arrows, "selArrows"),
    selPluses: ids(st.pluses, "selPluses"),
    selShapes: ids(st.shapes, "selShapes"),
    selInks: ids(st.inks, "selInks"),
    selPictures: ids(st.pictures, "selPictures"),
    selCycles: ids(st.cycles ?? [], "selCycles"),
    // (the orbitals free on the page; those on its atoms go with them)
    selPushes: ids(freeOrbitals(st.relations), "selPushes"),
  };
  return { part: partTaken(picked), meets };
}

/** An image laid on the page: what it is drawn from, its middle, width and height in the page's units, and its turn, anticlockwise, in radians. */
export type Laid = { href: string; x: number; y: number; w: number; h: number; turn?: number };

/** A number as the page's SVG writes it. */
const num = (v: number) => String(Math.round(v * 1e6) / 1e6);

/** Text made safe in an attribute. */
const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** An image laid on the page as SVG: y down, as the drawing's SVG has it (lib/chem/layout2d `createSVG`), turned about its middle. */
function laidSvg(l: Laid): string {
  const turn = l.turn ? ` transform="rotate(${num((-l.turn * 180) / Math.PI)} ${num(l.x)} ${num(-l.y)})"` : "";
  return `<image href="${attr(l.href)}" x="${num(l.x - l.w / 2)}" y="${num(-l.y - l.h / 2)}" width="${num(l.w)}" height="${num(l.h)}" preserveAspectRatio="none"${turn}/>`;
}

/**
 * The drawing's SVG put where it lies on the page: its root's size made its
 * own view, so that a unit of the page is a unit in it - as large as it lies,
 * not as large as a file of it would be.
 */
export function inPlace(svg: string): string {
  const head = /<svg\b[^>]*>/.exec(svg)?.[0];
  const view = head && / viewBox="([^"]+)"/.exec(head)?.[1].trim().split(/\s+/).map(Number);
  if (!head || !view || view.length !== 4 || !view.every(Number.isFinite)) return "";
  const [x, y, w, h] = view;
  const placed = head
    .replace(/ width="[^"]*"/, "")
    .replace(/ height="[^"]*"/, "")
    .replace(/^<svg\b/, `<svg x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" overflow="visible"`);
  return svg.slice(svg.indexOf(head)).replace(head, placed);
}

/**
 * The print document's one page: an SVG the paper's size, in points, its view
 * the frame's - so that what is `point` units of the page is 1 pt on it -
 * holding, from the back, the images laid on it and the drawing - an SVG, as
 * `inPlace` puts it. The frame's edge and name are no part of it: an empty
 * frame is an empty page. (`size`: a slide's, which has no paper.)
 */
export function paperSvg(f: Pick<Slide, "x" | "y" | "w" | "h" | "paper">, laid: readonly (Laid | string)[], size?: readonly [number, number]): string {
  const [w, h] = size ?? (f.paper ? paperPt(f.paper) : [f.w, f.h]);
  const b = boxOfFrame(f);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="meno-paper" width="${num(w)}pt" height="${num(h)}pt" viewBox="${num(b.x0)} ${num(-b.y1)} ${num(f.w)} ${num(f.h)}" preserveAspectRatio="xMidYMid meet" overflow="hidden">` +
    laid.map((l) => (typeof l === "string" ? inPlace(l) : laidSvg(l))).join("") +
    `</svg>`
  );
}

/** A PDF's pages that show where a print frame lies, from the back: the top page of a stack, an icon's page, or the pages spread that meet it. */
export function pagesShown(p: PdfItem, f: Pick<Slide, "x" | "y" | "w" | "h">): { page: number; sheet: Sheet }[] {
  const box = boxOfFrame(f);
  const order = p.spread && !p.icon ? spreadOrder(p) : [p.page];
  return order.flatMap((page) => {
    const sheet = shownSheet(p, page);
    return sheet && meet({ x0: sheet.x - sheet.w / 2, x1: sheet.x + sheet.w / 2, y0: sheet.y - sheet.h / 2, y1: sheet.y + sheet.h / 2 }, box) ? [{ page, sheet }] : [];
  });
}

/** What making the print document needs of the window - each a part that a test can put in its place. */
export type PageDeps = {
  /** The drawing's SVG, its molecules in 3D drawn at `dpi`, its words carrying the letters of their typefaces: one for each level of the page its things lie on, from the back. */
  drawing: (part: Drawn, dpi: number) => Promise<{ level: number; svg: string }[]>;
  /** What a PDF's author allows of printing it. */
  allowed: (sha256: string) => Promise<Printing>;
  /** A page of a PDF drawn at `dpi`: its PNG. */
  pdfPage: (sha256: string, page: number, size: readonly [number, number], printing: "full" | "low") => Promise<Uint8Array>;
  /** A picture as it shows now - an image's bytes, a film's frame on the page - or none, where it cannot be had. */
  picture: (p: PictureItem) => Promise<{ bytes: Uint8Array; media: string } | null>;
  /** Bytes held by an address for the print document, let go of once it is printed. */
  hold: (bytes: Uint8Array, media: string) => string;
};

/** The print document of a frame, and what was left out of it: the PDFs whose authors do not allow printing, by name; and the pictures whose image could not be had ("a picture", "2 films"). */
export type PrintPage = { svg: string; refused: string[]; missing: string[] };

/** One thing's name, and that of more of them. */
export type Name = readonly [one: string, more: string];

/** Things left out, by name, each name once: "a table", "2 tables". */
export function named(names: readonly Name[]): string[] {
  const all = new Map<string, { more: string; n: number }>();
  for (const [one, more] of names) all.set(one, { more, n: (all.get(one)?.n ?? 0) + 1 });
  return [...all].map(([one, { more, n }]) => (n > 1 ? `${n} ${more}` : one));
}

/** The resolution molecules in 3D are drawn at for the printer, in dots an inch (lib/pdf/print `PRINT_DPI`). */
export const PAPER_DPI = 300;

/**
 * The print document of the frame `f` (`paperSvg`) from what lies in it
 * (`frameContents`): the pages of PDFs drawn as their authors allow - one
 * that may not be printed left out, and said - the pictures as they show,
 * and the drawing over them, its molecules in 3D at `dpi`: on each level of
 * the page, from the back.
 */
export async function printPage(contents: FrameContents, f: Pick<Slide, "x" | "y" | "w" | "h" | "paper">, deps: PageDeps, size?: readonly [number, number], dpi = PAPER_DPI): Promise<PrintPage> {
  const laid: { level: number; it: Laid | string }[] = [];
  const refused: string[] = [];
  const missing: Name[] = [];
  for (const p of contents.pdfs) {
    const allowed = await deps.allowed(p.sha256);
    if (allowed === "no") {
      refused.push(p.name);
      continue;
    }
    for (const { page, sheet } of pagesShown(p, f)) {
      const png = await deps.pdfPage(p.sha256, page, p.pages[page], allowed);
      laid.push({ level: levelOf(p), it: { href: deps.hold(png, "image/png"), x: sheet.x, y: sheet.y, w: sheet.w, h: sheet.h } });
    }
  }
  for (const p of contents.pictures) {
    const had = await deps.picture(p);
    if (!had) missing.push(p.media === "video/mp4" ? ["a film", "films"] : ["a picture", "pictures"]);
    else laid.push({ level: levelOf(p), it: { href: deps.hold(had.bytes, had.media), x: p.x, y: p.y, w: p.w, h: p.h, turn: p.turn } });
  }
  for (const { level, svg } of contents.part ? await deps.drawing(contents.part, dpi) : []) laid.push({ level, it: svg });
  // (on a level, as they were put here: PDFs, pictures, the drawing - a sort that keeps that)
  laid.sort((a, b) => a.level - b.level);
  return { svg: paperSvg(f, laid.map((l) => l.it), size), refused, missing: named(missing) };
}
