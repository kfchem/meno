/**
 * Print frames on the page, worked out (docs/PRESENTING.md, *Print frames*):
 * a frame as large as a sheet of paper at its true size - the page's units
 * are points at the workspace's style (lib/pdf/layout `pointFor`), so 1 pt
 * on the page is 1 pt on paper and nothing is scaled - where it is made, its
 * paper, and the talk the slides give without them. Pure, so that each rule
 * can be tested on its own.
 *
 * A print frame is a slide with a `paper` (store/types `Slide`): selected,
 * moved, copied, cut, pasted, deleted and undone as slides are, but never in
 * the talk, and never larger or smaller than its paper.
 *
 * A frame can be a journal's column instead: as wide as that at its true
 * size, its height what lies in it asks for (./columnFrame).
 *
 * The page's units, y up; a frame by its middle and its size.
 */
import type { Column, Paper, PaperSize, Sheet, Slide } from "../store/types";

type Box = { x0: number; y0: number; x1: number; y1: number };

/** A frame's box on the page. */
export const boxOfFrame = (f: Pick<Slide, "x" | "y" | "w" | "h">): Box => ({ x0: f.x - f.w / 2, x1: f.x + f.w / 2, y0: f.y - f.h / 2, y1: f.y + f.h / 2 });

/** Whether two boxes share more than an edge. */
export const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** One thing's name, and that of more of them. */
export type Name = readonly [one: string, more: string];

/** Things left out, by name, each name once: "a table", "2 tables". */
export function named(names: readonly Name[]): string[] {
  const all = new Map<string, { more: string; n: number }>();
  for (const [one, more] of names) all.set(one, { more, n: (all.get(one)?.n ?? 0) + 1 });
  return [...all].map(([one, { more, n }]) => (n > 1 ? `${n} ${more}` : one));
}

/** Points in a millimetre. */
export const mmPt = 72 / 25.4;

/** Each paper: what it is called, and how wide and tall it stands (portrait), in points - ISO A4 is 210 by 297 mm, US Letter 8.5 by 11 inches. */
export const PAPERS: Record<PaperSize, { name: string; pt: readonly [number, number] }> = {
  a4: { name: "A4", pt: [210 * mmPt, 297 * mmPt] },
  letter: { name: "Letter", pt: [8.5 * 72, 11 * 72] },
};

/** The paper a print frame is made with: A4. */
export const FIRST_PAPER: PaperSize = "a4";

/** The papers in the order the frame's menu offers them: each size standing, then on its side. */
export const PAPER_CHOICES: readonly Sheet[] = [{ size: "a4" }, { size: "a4", landscape: true }, { size: "letter" }, { size: "letter", landscape: true }];

/** The columns the frame's menu offers, as Export's *Width* does (lib/io/writers): a journal's single and double column. */
export const COLUMN_CHOICES: readonly Column[] = [{ width: 84 }, { width: 178 }];

/** The widths a column can be, in millimetres: from a bond or two to a poster's. */
export const COLUMN_LEAST = 10;
export const COLUMN_MOST = 2000;

/** Whether a print frame is a journal's column. */
export const isColumn = (paper: Paper | undefined): paper is Column => paper != null && "width" in paper;

/** The slides a talk is given from, in its order: all but the print frames. */
export const talkOf = <T extends Pick<Slide, "paper">>(slides: readonly T[]): T[] => slides.filter((s) => s.paper == null);

/** Whether anything of the talk is more than its slides, each whole, and the view's moves between them: a step, or a slide that comes by a fade. */
export const talkMoves = (slides: readonly Slide[]): boolean => talkOf(slides).some((s, i) => !!s.steps?.length || (i > 0 && !!s.change));

/** How wide and tall a paper lies, in points: on its side, wider than tall. */
export function paperPt(paper: Sheet): [number, number] {
  const [w, h] = PAPERS[paper.size].pt;
  return paper.landscape ? [h, w] : [w, h];
}

/** How wide and tall a print frame is, in points: its paper, or - a column - its width, as high as it is on the page. */
export function framePt(f: Pick<Slide, "w" | "h"> & { paper: Paper }): [number, number] {
  if (!isColumn(f.paper)) return paperPt(f.paper);
  const w = f.paper.width * mmPt;
  return [w, (w * f.h) / f.w];
}

/** A paper as its menu names it, its size and the way it lies: "A4 portrait", "Letter landscape"; a column by its width: "84 mm". */
export const paperName = (paper: Paper): string => (isColumn(paper) ? `${paper.width} mm` : `${PAPERS[paper.size].name} ${paper.landscape ? "landscape" : "portrait"}`);

/** What stands over a print frame's corner: its paper's name, "A4", or its column's width, "84 mm". */
export const frameName = (paper: Paper): string => (isColumn(paper) ? paperName(paper) : PAPERS[paper.size].name);

/** Whether two papers are the same size, lying the same way; or two columns as wide. */
export const samePaper = (a: Paper, b: Paper): boolean => (isColumn(a) || isColumn(b) ? isColumn(a) && isColumn(b) && a.width === b.width : a.size === b.size && !!a.landscape === !!b.landscape);

/** A print frame of `paper` about `at`, at its true size on a page of `point` units in a point. */
export function frameOfPaper(paper: Sheet, at: { x: number; y: number }, point: number): Omit<Slide, "id"> & { paper: Paper } {
  const [w, h] = paperPt(paper);
  return { x: at.x, y: at.y, w: w * point, h: h * point, paper: paper.landscape ? { size: paper.size, landscape: true } : { size: paper.size } };
}

/**
 * A print frame round a box - what is selected - centred on it, standing
 * or on its side as the box is taller or wider: never larger or smaller
 * than its paper, so that what is larger than the paper reaches past it.
 */
export function printFrameAround(b: Box, point: number, size: PaperSize = FIRST_PAPER): Omit<Slide, "id"> & { paper: Paper } {
  const wide = b.x1 - b.x0 > b.y1 - b.y0;
  return frameOfPaper(wide ? { size, landscape: true } : { size }, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, point);
}

/** A print frame given another paper, or turned the other way: about the same middle, at its true size; or made a column, whose height is then settled by what lies in it (./columnFrame `columnsSettled`). */
export function withPaper(f: Pick<Slide, "x" | "y" | "h">, paper: Paper, point: number): Pick<Slide, "x" | "y" | "w" | "h" | "paper"> {
  return isColumn(paper) ? { x: f.x, y: f.y, w: paper.width * mmPt * point, h: f.h, paper: { width: paper.width } } : frameOfPaper(paper, f, point);
}

/** An empty column about `at`, `high` millimetres high (./columnFrame `ROOM_MM`). */
export function columnAt(column: Column, at: { x: number; y: number }, high: number, point: number): Omit<Slide, "id"> & { paper: Column } {
  return { x: at.x, y: at.y, w: column.width * mmPt * point, h: high * mmPt * point, paper: { width: column.width } };
}
