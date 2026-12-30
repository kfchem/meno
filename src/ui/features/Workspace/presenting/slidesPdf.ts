/**
 * The talk's slides as a PDF (docs/PRESENTING.md, *Slides as a PDF*): a page
 * to a slide, in the talk's order, each as wide and in its slide's own
 * proportions, holding all
 * that lies on it, whatever its steps bring or take away - found and drawn
 * as a print frame finds and draws what it prints (./printPage) - with
 * nothing of the slide itself: no edge, no number, no steps. Written by Meno
 * itself (lib/pdf/drawnPages) rather than through the system's print dialog,
 * whose print has one paper for all its pages.
 */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { pdfOfPages, type PagesDeps } from "../../../../lib/pdf/drawnPages";
import { withEnding } from "../../../../lib/io/beside";
import { holdsOf, suggestedExportPath, type PictureState } from "../fileActions";
import { seenDrawingSvgs } from "../exportMade";
import { pointOfStyle } from "../restyle";
import type { EditorState, Slide } from "../store/types";
import { talkOf } from "./printFrames";
import { notDrawnOn } from "./notDrawn";
import { frameContents, PAPER_DPI, printPage, type PageDeps } from "./printPage";

/** How wide every page is, in points: a wide slide's usual 13 1/3 inches (the maintainer's ruling), however large its slide lies on the page. */
export const PAGE_WIDTH = 960;

/** A slide's page in points: `PAGE_WIDTH` wide, as high as the slide's own proportions make it - to a hundredth, so that slides alike are pages alike however they were dragged. */
export function pageSize(s: Pick<Slide, "w" | "h">): [number, number] {
  return [PAGE_WIDTH, Math.max(1, Math.round((PAGE_WIDTH * s.h * 100) / s.w) / 100)];
}

/** The resolution molecules in 3D are drawn at for a slide `width` points wide on the page, in dots an inch of it: the printer's, on the PDF's page. */
export const pageDpi = (width: number): number => Math.ceil((PAPER_DPI * PAGE_WIDTH) / width);

/**
 * How what lies on a slide is drawn for its page: as Export draws it, but for what a molecule in 3D says of itself in words over it
 * ("Bond orders unknown") - Meno's words, not the slide's, which shows them on the page only where its mark is pointed at.
 */
export function slideDrawing(st: PictureState, style: DrawingStyle): PageDeps["drawing"] {
  return (part, dpi) => seenDrawingSvgs(part, { ...st, notes: false }, style, false, dpi);
}

/** What was left out of a PDF, or drawn otherwise, in a line; null where nothing was. */
export function leftOutSaid(o: { notDrawn: readonly (readonly string[])[]; refused: readonly string[]; notCarried: readonly string[] }): string | null {
  return leftOutWords({ ...o, notDrawn: o.notDrawn.flatMap((names, i) => names.map((n) => `${n} on slide ${i + 1}`)) });
}

/** `leftOutSaid`, each thing left out said as it is named here. */
export function leftOutWords(o: { notDrawn: readonly string[]; refused: readonly string[]; notCarried: readonly string[] }): string | null {
  const said: string[] = [];
  if (o.notDrawn.length) said.push(`Left out of the PDF: ${o.notDrawn.join(", ")}.`);
  if (o.refused.length) said.push(`Left out of the PDF, as ${o.refused.length === 1 ? "its author does" : "their authors do"} not allow printing: ${o.refused.join(", ")}.`);
  if (o.notCarried.length) said.push(`${o.notCarried.join(", ")} may not be put in a file: the words are in IBM Plex Sans.`);
  return said.length ? said.join(" ") : null;
}

/** Where the PDF is suggested to be written: the workspace's own name as a PDF, beside it - never over a file it was opened from. */
export function suggestedPdfPath(st: EditorState, taken?: (path: string) => boolean): string {
  return (st.savedPath ?? st.openedName) ? suggestedExportPath(st, holdsOf(st), "pdf", taken) : "slides.pdf";
}

/** The name a path's file goes by, without its ending. */
export const titleOf = (path: string) => withEnding(path.replace(/^.*[\\/]/, ""), "pdf").slice(0, -4);

/** The slides' PDF, and what is to be said of it. */
export async function slidesPdf(st: EditorState, style: DrawingStyle, deps: PageDeps & PagesDeps, path: string): Promise<{ bytes: Uint8Array; said: string | null }> {
  const talk = talkOf(st.slides);
  if (!talk.length) throw new Error("there are no slides");
  const point = pointOfStyle(st.docStyle);
  const pages: string[] = [];
  const notDrawn: string[][] = [];
  const refused = new Set<string>();
  for (const s of talk) {
    const page = await printPage(frameContents(st, s, style), s, deps, pageSize(s), pageDpi(s.w / point));
    page.refused.forEach((n) => refused.add(n));
    notDrawn.push([...notDrawnOn(st, s), ...page.missing]);
    pages.push(page.svg);
  }
  const { bytes, notCarried } = await pdfOfPages(pages, deps, titleOf(path));
  return { bytes, said: leftOutSaid({ notDrawn, refused: [...refused], notCarried }) };
}
