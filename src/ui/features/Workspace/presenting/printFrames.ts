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
 * The page's units, y up; a frame by its middle and its size.
 */
import type { Paper, PaperSize, Slide } from "../store/types";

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
const MM = 72 / 25.4;

/** Each paper: what it is called, and how wide and tall it stands (portrait), in points - ISO A4 is 210 by 297 mm, US Letter 8.5 by 11 inches. */
export const PAPERS: Record<PaperSize, { name: string; pt: readonly [number, number] }> = {
  a4: { name: "A4", pt: [210 * MM, 297 * MM] },
  letter: { name: "Letter", pt: [8.5 * 72, 11 * 72] },
};

/** The paper a print frame is made with: A4. */
export const FIRST_PAPER: PaperSize = "a4";

/** The papers in the order the frame's menu offers them: each size standing, then on its side. */
export const PAPER_CHOICES: readonly Paper[] = [{ size: "a4" }, { size: "a4", landscape: true }, { size: "letter" }, { size: "letter", landscape: true }];

/** The slides a talk is given from, in its order: all but the print frames. */
export const talkOf = <T extends Pick<Slide, "paper">>(slides: readonly T[]): T[] => slides.filter((s) => s.paper == null);

/** How wide and tall a paper lies, in points: on its side, wider than tall. */
export function paperPt(paper: Paper): [number, number] {
  const [w, h] = PAPERS[paper.size].pt;
  return paper.landscape ? [h, w] : [w, h];
}

/** A paper as its menu names it, its size and the way it lies: "A4 portrait", "Letter landscape". */
export const paperName = (paper: Paper): string => `${PAPERS[paper.size].name} ${paper.landscape ? "landscape" : "portrait"}`;

/** Whether two papers are the same size, lying the same way. */
export const samePaper = (a: Paper, b: Paper): boolean => a.size === b.size && !!a.landscape === !!b.landscape;

/** A print frame of `paper` about `at`, at its true size on a page of `point` units in a point. */
export function frameOfPaper(paper: Paper, at: { x: number; y: number }, point: number): Omit<Slide, "id"> & { paper: Paper } {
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

/** A print frame given another paper, or turned the other way: about the same middle, at its true size. */
export function withPaper(f: Pick<Slide, "x" | "y">, paper: Paper, point: number): Pick<Slide, "x" | "y" | "w" | "h" | "paper"> {
  return frameOfPaper(paper, f, point);
}
