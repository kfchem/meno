/**
 * How each set of a PDF's compounds stands as it fills (docs/PDF.md, *A
 * PDF's compounds as a set*; ./compoundSetFill): for its table, and for the
 * column, which keeps it open as a table while it is still empty - its
 * first pages being read. By workspace: two open at once each have a set 1.
 */
import { create } from "zustand";
import { analyzedPercent } from "./compoundIndex";

/**
 * How a set of a PDF's compounds stands as it fills: its PDF; how many pages have been read, and how many gone through (`past`), of how
 * many, and whether they are being gone through now, or the person stopped it with pages left (`stopped`), or it ended so as the PDF was taken off the page and is open nowhere else (`left`); how many numbered structures could not be read, and on which pages; and the page of each figure read that is a picture,
 * whose structures are not taken.
 */
export type PdfFill = { sha256: string; pdf: number; read: number; past: number; of: number; reading: boolean; stopped?: true; left?: true; unread: { label: string; page: number }[]; pictures: number[]; /** The pages of the drawings left out as wide as their page, one for each. */ wide?: number[]; name?: string };
/** How a set stands as it fills: how its PDF does - or, of one filled from several, how the first of them does, and the `rest` in their order, each by its `name`. */
export type CompoundFill = PdfFill & { rest?: PdfFill[] };

/** How each of a set's PDFs stands as it fills - of those it is filled from (`pdfs`) where that is said: one undone from it is no longer said of. */
export const fillParts = (fill: CompoundFill | undefined, pdfs?: readonly string[]): PdfFill[] => {
  if (!fill) return [];
  const all = [fill, ...(fill.rest ?? [])];
  return fill.rest && pdfs ? all.filter((p) => pdfs.includes(p.sha256)) : all;
};

/** Pages said of a PDF among several by its name: "SI.pdf, p. 2, p. 5" - of the only one, the pages alone. */
export const inPdf = (part: PdfFill, said: string, parts: readonly PdfFill[]): string => (parts.length > 1 && part.name ? `${part.name}, ${said}` : said);

/** What a set's table head says of its PDF being analyzed: how much of it has been, in percent, while its pages are being gone through - nothing once none is left to read, a page that could not be read included. Of several, the one being read, by its name. */
export function fillReading(fill: CompoundFill | undefined, pdfs?: readonly string[]): string | null {
  const parts = fillParts(fill, pdfs);
  const now = parts.find((p) => p.reading && p.past < p.of);
  return now ? `analyzing ${parts.length > 1 && now.name ? now.name : "the PDF"}, ${analyzedPercent(now)} %` : null;
}

/** What a set's table head says of its PDF whose analysis the person stopped with pages left - *Go on* beside it (./compoundSetFill `compoundsGoOn`): how far it had come; of several, the one stopped, by its name, or how many were. */
export function fillStopped(fill: CompoundFill | undefined, pdfs?: readonly string[]): string | null {
  const parts = fillParts(fill, pdfs);
  const [one, more] = parts.filter((p) => p.stopped);
  if (!one) return null;
  if (more) return `analysis of ${parts.filter((p) => p.stopped).length} PDFs stopped`;
  return `analysis${parts.length > 1 && one.name ? ` of ${one.name}` : ""} stopped at ${analyzedPercent(one)} %`;
}

/** What a set's table head says of its PDF taken off the page before all of it was analyzed (./compoundIndex `leaveIndex`): how far it had come; of several, the one, by its name, or how many were. Nothing to press: put back on the page, it goes on. */
export function fillCutShort(fill: CompoundFill | undefined, pdfs?: readonly string[]): string | null {
  const parts = fillParts(fill, pdfs);
  const [one, more] = parts.filter((p) => p.left);
  if (!one) return null;
  if (more) return `${parts.filter((p) => p.left).length} PDFs no longer on the page, analyzed in part`;
  return `${parts.length > 1 && one.name ? one.name : "the PDF"} no longer on the page, analyzed to ${analyzedPercent(one)} %`;
}

/** What a set's table head says of what gives none of its structures, `pagesOf` each PDF - and, resting on it, their pages: nothing where there is none. */
function fillLeft(fill: CompoundFill | undefined, pdfs: readonly string[] | undefined, pagesOf: (p: PdfFill) => readonly number[], [one, more]: [string, string]): { said: string; pages: string } | null {
  const parts = fillParts(fill, pdfs);
  const n = parts.reduce((all, p) => all + pagesOf(p).length, 0);
  if (!n) return null;
  return { said: `${n.toLocaleString("en-US")} ${n === 1 ? one : more}`, pages: parts.flatMap((part) => (pagesOf(part).length ? [inPdf(part, [...new Set(pagesOf(part).map((p) => `p. ${p + 1}`))].join(", "), parts)] : [])).join("; ") };
}

/** Of the figures that are pictures (`fillLeft`). */
export const fillPictures = (fill: CompoundFill | undefined, pdfs?: readonly string[]) => fillLeft(fill, pdfs, (p) => p.pictures, ["figure is a picture", "figures are pictures"]);
/** Of the drawings as wide as their page, left out (`fillLeft`). */
export const fillWide = (fill: CompoundFill | undefined, pdfs?: readonly string[]) => fillLeft(fill, pdfs, (p) => p.wide ?? [], ["drawing as wide as the page left out", "drawings as wide as the page left out"]);

/** Each set of a PDF's compounds filling - or filled - this session, by its workspace and id (`fillKey`). */
export const useCompoundFills = create<{ fills: Record<string, CompoundFill> }>(() => ({ fills: {} }));

const serials = new WeakMap<object, number>();
let nextSerial = 1;
/** A set's key among those filling: its workspace's document, by a number of its own this session, and its id. */
export function fillKey(doc: object, id: number): string {
  let n = serials.get(doc);
  if (n == null) serials.set(doc, (n = nextSerial++));
  return `${n}:${id}`;
}

/** How set `id` of a workspace's document stands as it fills, where it is one of a PDF's compounds filling this session. */
export const fillOf = (fills: Record<string, CompoundFill>, doc: object | undefined, id: number): CompoundFill | undefined => (doc ? fills[fillKey(doc, id)] : undefined);

/** Whether set `id` of a workspace's document is one of a PDF's compounds filling this session: read as a table, empty or not. */
export const isFilling = (doc: object | undefined, id: number): boolean => !!fillOf(useCompoundFills.getState().fills, doc, id);
