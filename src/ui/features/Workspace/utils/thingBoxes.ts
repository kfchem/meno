import { labelSetOf, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { wordsSet } from "../../../../lib/chem/captions";
import { arrowPoints } from "../../../../lib/chem/reactionScheme";
import { asBonds, bondLinePtOf, shapeBounds } from "../../../../lib/chem/shapes";
import { inkWidth, strokesBounds } from "../../../../lib/chem/ink";
import { freeOrbitals } from "../../../../lib/chem/relation";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import { pdfRoom } from "../../../../lib/pdf/layout";
import type { WorkspaceDocument } from "../document";
import { editorLayoutOptions } from "../layoutOptions";
import type { Caption, Molecule3D } from "../store/types";
import { arrowsAsLaid, wordsAsLaid } from "./arrowWords";
import { freeOrbitalBox } from "./orbitals";
import { structuresHeld, type OrderedKind } from "./pageOrder";
import { cornersOf } from "./selection";
import { sheetRoom } from "./textSheets";

/** A box on the page. */
export type Box = { x0: number; y0: number; x1: number; y1: number };

/** Whether two boxes meet, more than along an edge. */
export const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const roundPoints = (pts: readonly { x: number; y: number }[], pad = 0): Box => ({
  x0: Math.min(...pts.map((p) => p.x)) - pad,
  y0: Math.min(...pts.map((p) => p.y)) - pad,
  x1: Math.max(...pts.map((p) => p.x)) + pad,
  y1: Math.max(...pts.map((p) => p.y)) + pad,
});

/** What the boxes are measured in: the page's things, and the style they are drawn in. */
type Page = Pick<WorkspaceDocument, "model" | "shapes" | "captions" | "arrows" | "pluses" | "cycles" | "inks" | "pictures" | "pdfs" | "texts" | "molecules3d" | "relations" | "style">;

/** One thing on the page and the box round it: its kind and id, a structure's its first atom's. */
export type BoxedThing = { kind: OrderedKind; id: number; box: Box };

/** The box round words as they are laid (./arrowWords `wordsAsLaid`). */
export function captionBox(c: Caption, opts: LayoutOptions): Box {
  const set = wordsSet(c, opts, labelSetOf(opts));
  return { x0: c.x - set.halfW, y0: c.y - set.halfH, x1: c.x + set.halfW, y1: c.y + set.halfH };
}

/**
 * The box round each of the page's things, about as it is drawn: what tells
 * which lie over which (utils/pageOrder). A structure's is its atoms', half
 * a label more round them. `only`: the things to give, by kind and id - a
 * structure where any of its atoms is; all of them, unsaid. `molecule`: how
 * far a molecule in 3D reaches from its middle, as it is turned.
 */
export function thingBoxes(doc: Page, only?: (kind: OrderedKind, id: number) => boolean, molecule?: (m: Molecule3D) => Box): BoxedThing[] {
  const out: BoxedThing[] = [];
  const opts = editorLayoutOptions(styleOf(doc.style));
  const put = (kind: OrderedKind, id: number, box: Box | null) => {
    if (box) out.push({ kind, id, box });
  };
  const each = <T extends { id: number }>(kind: OrderedKind, xs: readonly T[] | undefined, boxOf: (x: T) => Box | null) => {
    for (const x of xs ?? []) if (!only || only(kind, x.id)) put(kind, x.id, boxOf(x));
  };
  const { atoms, bonds } = doc.model;
  if (atoms.length)
    for (const s of structuresHeld(atoms, bonds)) {
      if (only && !s.some((i) => only("structure", atoms[i].id))) continue;
      put("structure", atoms[s[0]].id, roundPoints(s.map((i) => atoms[i]), opts.fontPx * 0.45));
    }
  each("shape", doc.shapes, (s) => shapeBounds(asBonds(s, bondLinePtOf(opts)), opts.pointPx ?? 0));
  each("orbital", doc.relations && freeOrbitals(doc.relations), freeOrbitalBox);
  each("caption", doc.captions && wordsAsLaid(doc, opts), (c) => captionBox(c, opts));
  each("arrow", doc.arrows && arrowsAsLaid(doc, opts), (a) => roundPoints(arrowPoints(a), opts.fontPx * 0.25));
  each("plus", doc.pluses, (p) => roundPoints([p], opts.fontPx / 2));
  each("cycle", doc.cycles, (c) => roundPoints([c], c.r));
  for (const k of doc.inks ?? []) {
    const kind = k.pen === "marker" ? "marker" : "pen";
    if (!only || only(kind, k.id)) put(kind, k.id, strokesBounds(k.strokes, inkWidth(k, opts.pointPx ?? 0, bondLinePtOf(opts)) / 2));
  }
  each("picture", doc.pictures, (p) => roundPoints(cornersOf(p)));
  each("pdf", doc.pdfs, (p) => pdfRoom(p));
  each("text", doc.texts, (t) => (t.at ? sheetRoom(t) : null));
  each("molecule", doc.molecules3d, (m) => {
    const r = molecule?.(m);
    return r ? { x0: m.at.x + r.x0, y0: m.at.y + r.y0, x1: m.at.x + r.x1, y1: m.at.y + r.y1 } : roundPoints([m.at], 2 * NOMINAL_BOND_LENGTH);
  });
  return out;
}
