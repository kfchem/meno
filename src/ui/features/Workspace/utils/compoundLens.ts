/**
 * The compound-number lens's reading of a page (docs/PDF.md, *A compound's
 * number*), the same in the column and on the canvas: the number mentioned
 * under a point of a page's letters, and its PDF's index begun the first
 * time the pointer is over it.
 */
import { letterAt, marksBetween, type PageText } from "../../../../lib/pdf/text";
import { indexPdf, indexStopped } from "./compoundIndex";
import { mentionAt } from "./compoundMentions";
import { pdfPageLabels } from "./pdfStructures";
import { pdfNamed } from "./pdfAnalysis";

/**
 * The compound's number mentioned under a point of a page (utils/compoundMentions) - every number of that shape with ⌥ (Alt)
 * held - and the box of its first line on the page, in points from the page's top left; or null.
 */
export function mentionUnder(t: PageText, x: number, y: number, any: boolean): { label: string; box: [number, number, number, number] } | null {
  const i = letterAt(t, x, y);
  const m = i != null ? mentionAt(t, i, any) : null;
  const box = m ? marksBetween(t, m.start, m.end)[0] : null;
  return m && box ? { label: m.label, box } : null;
}

/**
 * A box on a page - in points from its top left, as `mentionUnder` gives
 * one - on the canvas: its corners in the canvas's units, the page's sheet
 * standing centred at `sheet` (its y up), `unit` of its units a point.
 */
export function boxOnSheet(box: readonly [number, number, number, number], sheet: { x: number; y: number; w: number; h: number }, unit: number): { x0: number; y0: number; x1: number; y1: number } {
  const left = sheet.x - sheet.w / 2;
  const top = sheet.y + sheet.h / 2;
  return { x0: left + box[0] * unit, y0: top - box[1] * unit, x1: left + box[2] * unit, y1: top - box[3] * unit };
}

const indexed = new Set<string>();

/** A PDF's compounds' numbers read through in idle time, from the first time the pointer is over it: once a PDF - one the person stopped is not begun again so (components/CompoundCard has *Go on*). `name`, the PDF's, for what is said of it being analyzed. */
export function indexOnce(sha256: string, pages: number, name?: string): void {
  if (name) pdfNamed(sha256, name);
  if (indexed.has(sha256) || indexStopped(sha256)) return;
  indexed.add(sha256);
  void indexPdf(sha256, pages, pdfPageLabels(sha256));
}

/**
 * A column's card let go whenever the column is moved by a hand - scrolled or zoomed - as the word it stood by is elsewhere now: eased
 * out as when the pointer leaves (components/CompoundCard), and brought again by the pointer resting on a number. `reader` is the
 * column's (components/pdfColumnReader `listen`); only a card of the column's own PDF, `id`, goes. What stops listening is given back.
 */
export function lensGoesWhenMoved(
  reader: { listen(f: (what: "moved" | "page") => void): () => void },
  state: () => { pdfLens: { id: number } | null; setPdfLens(lens: null): void },
  id: number,
): () => void {
  return reader.listen((what) => {
    const st = state();
    if (what === "moved" && st.pdfLens?.id === id) st.setPdfLens(null);
  });
}
