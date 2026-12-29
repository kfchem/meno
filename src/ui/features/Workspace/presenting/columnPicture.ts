/**
 * A column of the page (./columnFrame) as a picture of itself: *Export…* on
 * its menu, as SVG, PNG and PDF. The page a print of it is (./printPage) -
 * exactly as wide as the column and as high as the frame, what reaches past
 * its edge cut there - with no width to choose.
 */
import { SolidsNotDrawn } from "../../../../lib/chem/layout2d";
import { structuresOf } from "../../../../lib/chem/magnified2d";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { toBase64 } from "../../../../lib/clipboard";
import { withDpi } from "../../../../lib/binary/png";
import { mmOfPx, type PictureDrawn } from "../../../../lib/picture/askedWidth";
import type { SvgLetters } from "../../../../lib/chem/layout2d";
import { pdfOfPages, type PagesDeps } from "../../../../lib/pdf/drawnPages";
import type { ColumnFrame, EditorState, Thing, ThingKind } from "../store/types";
import { notDrawnOn } from "./notDrawn";
import { PART_DPI } from "./partPdf";
import { frameContents, printPage, type PageDeps, type PrintPage } from "./printPage";
import { boxOfFrame, framePt, named, type Name } from "./printFrames";
import type { Box } from "../utils/extent";
import { boxOfThing } from "./stepThings";
import { leftOutWords, titleOf } from "./slidesPdf";
import { leftOutOfPrint } from "./usePrintFrame";

/** How large a column is written, as Export's card asks (lib/picture/askedWidth): its own width, and as high as it is; its drawing at its own size, so that no size of it is said. */
export function columnDrawn(f: ColumnFrame): PictureDrawn {
  const [w, h] = framePt(f).map((pt) => (pt * 96) / 72);
  return { width: w, height: h, bond: null, letters: null, smallest: null, line: null };
}

/** The same, with the typefaces an SVG of it only names: `drawn`, its drawing as Export measures any other. */
export const columnMeasured = async (f: ColumnFrame, drawn: Promise<PictureDrawn>): Promise<PictureDrawn> => ({ ...columnDrawn(f), named: (await drawn).named });

/** The width a column says on Export's card: "84 mm". */
export const columnSaid = (f: ColumnFrame): string => `${Number(mmOfPx(columnDrawn(f).width).toFixed(1))} mm`;

/** By how much, in angstroms, a thing reaches past the edge before it is said to be cut: its line drawn on the edge is not. */
const PAST = 0.05;

/** The things the column's edge cuts of what lies in it: how each is named, and its box on the page. */
function cutBy(st: EditorState, f: ColumnFrame, style: DrawingStyle): { name: Name | "words"; box: Box }[] {
  const at = boxOfFrame(f);
  const cut = (t: Thing) => {
    const b = boxOfThing(st, t, style);
    if (!b || b.x1 <= at.x0 || b.x0 >= at.x1 || b.y1 <= at.y0 || b.y0 >= at.y1) return null;
    return b.x0 < at.x0 - PAST || b.x1 > at.x1 + PAST || b.y0 < at.y0 - PAST || b.y1 > at.y1 + PAST ? b : null;
  };
  const as = (name: Name | "words") => (t: Thing) => {
    const box = cut(t);
    return box ? [{ name, box }] : [];
  };
  const of = (thing: ThingKind, xs: readonly { id: number }[], name: Name | "words") => xs.map((x): Thing => ({ thing, id: x.id })).flatMap(as(name));
  return [
    ...structuresOf(st.model.atoms, st.model.bonds).map((s): Thing => ({ structure: st.model.atoms[s[0]].id })).flatMap(as(["a structure", "structures"])),
    ...of("molecule", st.molecules3d, ["a molecule in 3D", "molecules in 3D"]),
    ...of("arrow", st.arrows, ["an arrow", "arrows"]),
    ...of("shape", st.shapes, ["a shape", "shapes"]),
    ...of("picture", st.pictures, ["a picture", "pictures"]),
    ...of("caption", st.captions, "words"),
  ];
}

/** What the column's edge cuts of what lies in it, in words, as Export's card says it: "Cut at the column's edge: a structure and words." None where it holds all of it whole. */
export function cutSaid(st: EditorState, f: ColumnFrame, style: DrawingStyle): string[] {
  const cut = cutBy(st, f, style);
  const names = [...named(cut.flatMap(({ name }) => (name === "words" ? [] : [name]))), ...(cut.some(({ name }) => name === "words") ? ["words"] : [])];
  return names.length ? [`Cut at the column's edge: ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]}.`] : [];
}

/** The box round all that the column's edge cuts, on the page: what is to be seen while Export's card says so. None where it cuts nothing. */
export function cutBox(st: EditorState, f: ColumnFrame, style: DrawingStyle): Box | null {
  const boxes = cutBy(st, f, style).map((c) => c.box);
  return boxes.length ? { x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) } : null;
}

/** A page's size in CSS pixels, as what draws a picture of it reads it (../picture `rasterFrame`), in place of its points. */
export const inPixels = (svg: string): string => svg.replace(/^<svg\b[^>]*>/, (head) => head.replace(/ (width|height)="([\d.]+)pt"/g, (_, side: string, pt: string) => ` ${side}="${(Number(pt) * 96) / 72}"`));

/** What a column is written with, for each kind: as a print is, its images in the file itself. */
type Deps = PageDeps & PagesDeps;
type Draw = (letters: SvgLetters) => PageDeps["drawing"];
type Raster = (svg: string, dpi: number) => Promise<{ png: Uint8Array; dpi: number } | null>;

/**
 * The file of a column `f` of the page `st`, and what is to be said of what is not in it. `dpi`: a PNG's. Refused where it would be more
 * pixels than can be drawn: never made at a lower resolution than asked.
 */
export async function columnFile(kind: "svg" | "png" | "pdf", st: EditorState, f: ColumnFrame, style: DrawingStyle, dpi: number, deps: Deps, draw: Draw, raster: Raster, tooLarge: string, path: string): Promise<{ made: string | Uint8Array; said: string | null }> {
  const contents = frameContents(st, f, style);
  const inFile: PageDeps = { ...deps, drawing: draw(kind === "png" ? "drawn" : kind === "svg"), ...(kind === "pdf" ? {} : { hold: (bytes: Uint8Array, media: string) => `data:${media};base64,${toBase64(bytes)}` }) };
  const page: PrintPage = await printPage(contents, f, inFile, framePt(f), kind === "png" ? dpi : PART_DPI);
  const left = leftOutOfPrint({ ...page, undrawn: notDrawnOn(st, f) });
  if (kind === "svg") return { made: page.svg, said: left };
  if (kind === "pdf") {
    const { bytes, notCarried } = await pdfOfPages([page.svg], deps, titleOf(path));
    return { made: bytes, said: [left, leftOutWords({ notDrawn: [], refused: [], notCarried })].filter(Boolean).join(" ") || null };
  }
  const at = await raster(inPixels(page.svg), dpi);
  if (!at) throw new SolidsNotDrawn();
  if (at.dpi < dpi) throw new Error(tooLarge);
  return { made: withDpi(at.png, dpi), said: left };
}
