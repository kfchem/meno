/**
 * A workspace's drawing style changed, and the page with it (docs/WORKSPACE.md,
 * *Drawing style*). A bond is 1.8 units in every style and the style says
 * how long it prints, so the page's unit is the bond: what keeps its places
 * and sizes in units grows or shrinks by the one ratio the structures do -
 * the new bond's length in pt over the old one's. So a page with anything
 * drawn on it is left as it stands, all of it, and looks the same at another
 * size; and what is given in points on it is changed by that ratio - words'
 * sizes, a rectangle's rounded corners. A print frame alone is as large as
 * its paper before and after.
 * A page with nothing drawn on it - PDFs being read, pictures, texts,
 * handwriting - has nothing the style draws: all on it keeps its printed
 * size and its place.
 * `k` is the old bond's length over the new one's: units in a point, after
 * over before.
 */
import { inPoints, styleOf, type StyleChoice } from "../../../lib/chem/style";
import { POINT, pointFor, pointOf } from "../../../lib/pdf/layout";
import type { WorkspaceDocument } from "./document";
import type { Slide } from "./store/types";
import { isFree } from "../../../lib/chem/relation";

type Pt = { x: number; y: number };
const ORIGIN: Pt = { x: 0, y: 0 };

/** The page's parts a change of style converts: a whole document's, or a copy's - those that are there. */
export type Restylable = Partial<
  Pick<WorkspaceDocument, "model" | "arrows" | "pluses" | "captions" | "molecules3d" | "texts" | "pdfs" | "pictures" | "slides" | "shapes" | "inks" | "cycles" | "sets" | "steps" | "relations" | "conversations">
>;

/** How long a style prints a bond, in pt. */
export function bondPtOf(style: StyleChoice): number {
  return styleOf(style).bondLengthPt;
}

/** The page's units in a point in a workspace of `style`: what a PDF or a text put on its page is laid at (lib/pdf/layout `pointFor`); ACS 1996's where it has none yet. */
export function pointOfStyle(style: StyleChoice | undefined): number {
  return style ? pointFor(bondPtOf(style)) : POINT;
}

/**
 * Whether anything the style draws is among `parts`: a structure, an arrow,
 * a "+", words, a cycle, an orbital, a shape, a molecule in 3D, a workflow's
 * step or set. With one there, all the rest - slides, pictures, PDFs, texts,
 * handwriting - is part of the scheme it stands beside, and goes with it.
 */
export function holdsDrawn(parts: Restylable): boolean {
  return !!(
    parts.model?.atoms.length ||
    parts.arrows?.length ||
    parts.pluses?.length ||
    parts.captions?.length ||
    parts.cycles?.length ||
    parts.relations?.some(isFree) ||
    parts.shapes?.length ||
    parts.molecules3d?.length ||
    parts.steps?.length ||
    parts.sets?.length
  );
}

/**
 * `parts` as a change of style that prints a bond k times shorter leaves
 * them. With anything drawn among them, all keep their places and sizes in
 * units - so by one ratio in print - but a print frame, as large as its
 * paper about the middle of its top edge, and a rectangle's corners, their
 * radius held in points. With nothing drawn, all are scaled in units about
 * `about`, and so keep their printed sizes and places. (Words' sizes:
 * `wordsBy`, which has the labels' sizes to go by.) Where k is 1, `parts`
 * itself.
 */
export function restyled<T extends Restylable>(parts: T, k: number, about: Pt = ORIGIN): T {
  if (k === 1 || !(k > 0) || !Number.isFinite(k)) return parts;
  if (!holdsDrawn(parts)) return keptInPrint(parts, k, about);
  const out: Restylable = { ...parts };
  if (parts.slides?.some((s) => s.paper)) out.slides = parts.slides.map((s) => (s.paper ? onItsPaper(s, k) : s));
  if (parts.shapes?.some((s) => s.radius)) out.shapes = parts.shapes.map((s) => (s.radius ? { ...s, radius: s.radius / k } : s));
  return out as T;
}

/**
 * What stays where it is on the screen as the page's style is changed, seen
 * from `middle`: with anything drawn on it, that middle of the view - the
 * scheme grows or shrinks about what is looked at - and with nothing, the
 * page's origin, which its places are scaled about: all of it stays.
 */
export const stillPoint = (parts: Restylable, middle: Pt): Pt => (holdsDrawn(parts) ? { x: middle.x, y: middle.y } : ORIGIN);

/** A print frame as large as its paper where a point is k times as many units: the middle of its top edge stays where it lies, as what is on a paper is laid from its top. */
const onItsPaper = (s: Slide, k: number): Slide => ({ ...s, y: s.y + (s.h / 2) * (1 - k), w: s.w * k, h: s.h * k });

/** Parts with nothing drawn among them, their printed sizes and places kept where a point is k times as many units, about `about`. */
function keptInPrint<T extends Restylable>(parts: T, k: number, about: Pt): T {
  const x = (v: number) => about.x + (v - about.x) * k;
  const y = (v: number) => about.y + (v - about.y) * k;
  const out: Restylable = { ...parts };
  // (a text's sheet laid at a point k times larger in units, printed as before - where it lies on the page, and where it will)
  if (parts.texts) out.texts = parts.texts.map((t) => ({ ...t, ...(t.at ? { at: { x: x(t.at.x), y: y(t.at.y) } } : {}), point: pointOf(t) * k }));
  if (parts.pdfs)
    out.pdfs = parts.pdfs.map((p) => ({
      ...p,
      x: x(p.x),
      y: y(p.y),
      // (its pages laid at a point k times larger in units: printed as before)
      point: pointOf(p) * k,
      ...(p.placed ? { placed: p.placed.map((q) => ({ ...q, x: x(q.x), y: y(q.y) })) } : {}),
    }));
  if (parts.pictures) out.pictures = parts.pictures.map((p) => ({ ...p, x: x(p.x), y: y(p.y), w: p.w * k, h: p.h * k }));
  if (parts.slides) out.slides = parts.slides.map((s) => ({ ...s, x: x(s.x), y: y(s.y), w: s.w * k, h: s.h * k }));
  if (parts.conversations) out.conversations = parts.conversations.map((c) => ({ ...c, x0: x(c.x0), y0: y(c.y0), x1: x(c.x1), y1: y(c.y1) }));
  if (parts.inks)
    out.inks = parts.inks.map((ink) => ({
      ...ink,
      strokes: ink.strokes.map((s) => {
        // (x, y and the pressure at each point: the pressure kept)
        const points = s.points.slice();
        for (let i = 0; i + 1 < points.length; i += 3) {
          points[i] = x(points[i]);
          points[i + 1] = y(points[i + 1]);
        }
        return { ...s, points };
      }),
    }));
  return out as T;
}

/**
 * The document a change to `style` leaves: the style set, and the page
 * converted by the old bond's length in pt over the new one's - one edit,
 * so one undo step. (Not `setDocumentStyle`, which sets a style alone: a
 * file opened without one is given one, not converted.)
 */
export function restyledDocument(doc: WorkspaceDocument, style: StyleChoice): WorkspaceDocument {
  // (the style it has: no change, and no step to undo)
  if (doc.style && (doc.style === style || JSON.stringify(doc.style) === JSON.stringify(style))) return doc;
  const k = doc.style ? bondPtOf(doc.style) / bondPtOf(style) : 1;
  const out = restyled({ ...doc, style }, k);
  if (!doc.style || !out.captions?.length) return out;
  const captions = wordsBy(out.captions, k, labelPtOf(doc.style), labelPtOf(style));
  return captions === out.captions ? out : { ...out, captions };
}

/** How large a style sets its labels, in pt - and words given no size of their own. */
export function labelPtOf(style: StyleChoice): number {
  const s = styleOf(style);
  return inPoints(s.fontSize, s);
}

/**
 * Words' sizes changed by the ratio their page is, 1 / k, where the labels
 * go from `from` pt to `to` - a change of style, or a paste from a workspace
 * in another. A style gives a size to its labels and none to words, whose
 * lengths the arrows and gaps were drawn to: taken to the new labels' size
 * they would grow by another ratio than the arrow they stand over. So words
 * given a size of their own have it times the ratio, and words given none
 * were at the labels' size `from`, and are at that times the ratio. Any that
 * come to the new labels' size are given none, so that going over and back
 * leaves them as they were. Where neither the bond nor the labels change,
 * the very words.
 */
export function wordsBy<C extends { size?: number }>(words: C[], k: number, from: number, to: number): C[] {
  if (k === 1 && Math.abs(from - to) < 1e-9) return words;
  return words.map((c) => {
    const size = (c.size ?? from) / k;
    if (Math.abs(size - to) >= 1e-9) return { ...c, size };
    if (c.size == null) return c;
    const { size: _, ...rest } = c;
    return rest as C;
  });
}
