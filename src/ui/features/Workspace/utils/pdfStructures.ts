/**
 * The structures of a PDF's figures as the pointer comes over them (docs/PDF.md,
 * *Structures picked from a PDF*): a figure read the first time it is
 * pointed at - drawn as the app's reader gives it (`pdf_figure`), read with
 * all of its page outside it beside it (./pageStructures) - and kept, so
 * that each later point is found at once.
 */
import type { Box } from "../../../../lib/figure/drawn";
import { whenCalm } from "../../../../lib/core/calm";
import { platform } from "../../../../lib/platform";
import { pdfHost } from "../../../../lib/pdf/host";
import { figuresHad, figuresOn, objectsHad, shapesAcross } from "../../../../lib/pdf/figures";
import type { PdfStructurePick } from "../store/types";
import { textHad } from "../../../../lib/pdf/text";
import type { CompoundLabel, PageStructure } from "./pageStructures";
import { labelsRead, wideRead, type PageLabels } from "./compoundIndex";
import { figureReadOff } from "./structuresOff";
import type { FigurePngJob, FigureStructures } from "./structuresRead";
import { boxPicture } from "../../../../lib/pdf/reader";
import { pngBuffer } from "./pngPixels";
import { systemGlyphs } from "./glyphShapes";

export type { FigureStructures } from "./structuresRead";

const had = new Map<string, FigureStructures | "asked">();
/** Those waiting for a figure being read (`figureStructuresOn`, and the pointer on a figure): each told what it read as, or none where it could not be read. */
const waiting = new Map<string, ((read: FigureStructures | null) => void)[]>();
const tell = (key: string, read: FigureStructures | null) => {
  for (const w of waiting.get(key) ?? []) w(read);
  waiting.delete(key);
};
/** Those that asked for a figure while it was being read, to be told once it has (`came`, a set: the pointer asks again at every move). */
const told = new Map<string, Set<() => void>>();
/** Figures asked for in the background and not begun - waiting for the hands to rest - each with what begins it at once, for the pointer on it. */
const hurried = new Map<string, () => void>();

/**
 * The structures of figure `k` of a page, if they have been read - asked for,
 * the first time, and `came` called once they have. None where the page's
 * objects are not known yet, or out of the app.
 *
 * Read in a worker, never on the thread the drawing runs on (./structuresOff),
 * the figure's bytes unpacked there too. Asked for by the pointer on it
 * (`urgent`, the default) it is read at once, in the worker kept for that; asked
 * for to be read ahead (`urgent` false) it waits for the hands to rest
 * (lib/core/calm) - and is read at once, should the pointer come to it meanwhile.
 */
export function figureStructuresHad(sha256: string, page: number, figures: readonly Box[], k: number, came: () => void = () => {}, urgent = true): FigureStructures | null {
  const key = `${sha256}:${page}:${k}`;
  const h = had.get(key);
  if (h && h !== "asked") return h;
  const objects = objectsHad(sha256, page);
  if (h) {
    // (being read already, or waiting for the hands to rest: the pointer on it begins it now)
    if (urgent) {
      hurried.get(key)?.();
      (told.get(key) ?? told.set(key, new Set()).get(key)!).add(came);
    }
    return null;
  }
  const pdf = platform().pdf;
  if (!objects || !pdf) return null;
  had.set(key, "asked");
  let begun = false;
  const begin = (now: boolean) => {
    if (begun) return;
    begun = true;
    hurried.delete(key);
    // (with the system's letters, drawn here by the window: a worker has nothing to draw them on, and a figure whose labels are outlines is read against them)
    const job = (drawn: ArrayBuffer): FigurePngJob => ({ objects, text: textHad(sha256, page), figures: [...figures], k, drawn, sha256, page, known: systemGlyphs() });
    pdf
      .figureBytes(sha256, page, figures[k])
      .then((drawn) => figureReadOff(job(drawn), now))
      // (a figure that is a picture: drawn by the PDF's reader as finely as the worker said, and read again, traced)
      .then((figure) => (figure.picture ? pictureAgain(job, sha256, page, figures[k], figure.picture.dpi, now).then((t): FigureStructures => ({ ...t, traced: true })) : figure))
      .then((figure) => {
        had.set(key, figure);
        // (its compounds' numbers, for the PDF's index of them: ./compoundIndex)
        labelsRead(sha256, page, figures[k], labelsDrawn(figure), !!(figure.picture || figure.traced));
        came();
        for (const c of told.get(key) ?? []) c();
        told.delete(key);
        tell(key, figure);
      })
      .catch(() => {
        had.delete(key);
        told.delete(key);
        tell(key, null);
      });
  };
  if (urgent) begin(true);
  else {
    const off = whenCalm(() => begin(false));
    hurried.set(key, () => {
      off();
      begin(true);
    });
  }
  return null;
}

/**
 * A figure that is a picture read again, traced: its box drawn by the PDF's reader (off this thread) at `dpi`, its PNG and the system's
 * letters (drawn here, with the window's own letters) sent with the figure to the worker, which decodes it - never this thread: a picture
 * at 600 dpi is tens of millions of pixels. Read ahead, not `now`: sent only once the page is calm, never during a scroll or a zoom.
 */
async function pictureAgain(job: (drawn: ArrayBuffer) => FigurePngJob, sha256: string, page: number, box: Box, dpi: number, now: boolean): Promise<FigureStructures> {
  const shot = await boxPicture(sha256, page, box, dpi);
  if (!now) await new Promise<void>((calm) => whenCalm(calm));
  const k = 72 / shot.dpi;
  const at = { scale: k, x: Math.floor(box[0] / k) * k, y: Math.floor(box[1] / k) * k };
  const drawn = await pdfHost().figureBytes(sha256, page, box);
  return figureReadOff({ ...job(drawn), picture: { png: pngBuffer(shot.png), at, known: systemGlyphs() } }, now);
}

/** Which of a page's figures a box is, among those worked out: none where they are not, or it is none of them. */
export function figureIndex(sha256: string, page: number, box: Box): number {
  const figures = figuresHad(sha256, page) ?? [];
  return figures.findIndex((f) => f.every((v, i) => Math.abs(v - box[i]) < 0.01));
}

/** A structure picked, as it was read: none where its figure has not been read, or holds it no more. */
export function pickedStructure(sha256: string, pick: Pick<PdfStructurePick, "page" | "figure" | "key">): PageStructure | null {
  const figures = figuresHad(sha256, pick.page);
  const k = figures ? figureIndex(sha256, pick.page, pick.figure) : -1;
  if (!figures || k < 0) return null;
  const read = figureStructuresHad(sha256, pick.page, figures, k);
  return read?.structures.find((s) => s.key === pick.key) ?? null;
}

/** The structures of a page's figure lying at `box`, where they have been read: none where they have not - never asked for here. */
export function structuresKept(sha256: string, page: number, box: Box): PageStructure[] | null {
  const h = had.get(`${sha256}:${page}:${figureIndex(sha256, page, box)}`);
  return h && h !== "asked" ? h.structures : null;
}

/** The structures of figure `k` of a page once they have been read: as `figureStructuresHad` reads them, waited for; none where they cannot be. */
export function figureStructuresOn(sha256: string, page: number, figures: readonly Box[], k: number): Promise<FigureStructures | null> {
  // (read ahead, in the background: the pointer on it, should it come, takes it first)
  const now = figureStructuresHad(sha256, page, figures, k, undefined, false);
  if (now) return Promise.resolve(now);
  // (none to wait for: its page's objects not known, or out of the app)
  if (!objectsHad(sha256, page) || !platform().pdf) return Promise.resolve(null);
  // (being read - asked for now, or before by the pointer on it: told when it has been, or could not be)
  const key = `${sha256}:${page}:${k}`;
  return new Promise((done) => (waiting.get(key) ?? waiting.set(key, []).get(key)!).push(done));
}

/** How much of a shape across the page a drawing in it spans, at the least, to be what the shape is; and the most of it one of its bonds is long - a frame's side is all of it. */
const SPANS = 0.9;
const BOND_MOST = 0.1;

/** How many shapes left out of a page's `figures` as grounds across it (lib/pdf/figures `shapesAcross`) are drawings: read as a structure from edge to edge, of many short bonds. */
async function wideDrawings(sha256: string, page: number, figures: readonly Box[]): Promise<number> {
  const objects = objectsHad(sha256, page);
  const pdf = platform().pdf;
  if (!objects || !pdf) return 0;
  let n = 0;
  for (const box of shapesAcross(objects, figures)) {
    const wide = box[2] - box[0];
    const read = await pdf
      .figureBytes(sha256, page, box)
      .then((drawn) => figureReadOff({ objects, text: textHad(sha256, page), figures: [box], k: 0, drawn, sha256, page, known: systemGlyphs() }, false))
      .catch(() => null);
    if (read?.structures.some((s) => "model" in s.read && s.box[2] - s.box[0] >= SPANS * wide && s.bonds.every(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y) <= BOND_MOST * wide))) n++;
  }
  return n;
}

/** A figure's numbers, each with where its structure is drawn: what the PDF's order of them goes by (./downAndAcross). */
const labelsDrawn = (read: Pick<FigureStructures, "labels" | "structures">): CompoundLabel[] => read.labels.map((l) => {
    const drawn = read.structures.find((s) => s.key === l.key)?.box;
    return drawn ? { ...l, drawn } : l;
  });

/** A PDF's pages read for their compounds' numbers, as the column reads them (./compoundIndex `indexPdf`): each page's figures, read ahead, and each figure's structures. */
export const pdfPageLabels =
  (sha256: string): PageLabels =>
  async (page) => {
    const figures = await figuresOn(sha256, page, true);
    const out: { figure: Box; labels: CompoundLabel[]; picture?: boolean }[] = [];
    for (let k = 0; k < figures.length; k++) {
      const read = await figureStructuresOn(sha256, page, figures, k);
      if (!read) return null;
      out.push({ figure: figures[k], labels: labelsDrawn(read), ...(read.picture || read.traced ? { picture: true } : {}) });
    }
    wideRead(sha256, page, await wideDrawings(sha256, page, figures));
    return out;
  };
