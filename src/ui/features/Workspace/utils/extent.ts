/**
 * How far what is selected reaches on the page, as it is drawn: the
 * structures with their labels, the arrows, "+" signs and words among them
 * and the words selected, the molecules in 3D as each is turned and shown
 * now, the pictures as they are turned, the PDFs and texts' sheets with
 * their names, and the slides. What a slide is made round
 * (docs/PRESENTING.md).
 */
import { labelSetOf, type Atom as LAtom, type Bond as LBond, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { chemistry } from "../../../../lib/chem/molecule";
import { wordsSet, type Words } from "../../../../lib/chem/captions";
import { bondLinePtOf, flattenedCurve, type ShapeGeometry } from "../../../../lib/chem/shapes";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { shapeExtent } from "../../../../lib/chem/shapeWords";
import { bracketsSaid, withTheirWords } from "./bracketsRound";
import { inkWidth, strokesBounds } from "../../../../lib/chem/ink";
import { arrowsAsLaid, wordsAsLaid } from "./arrowWords";
import { arrowReach } from "../../../../lib/chem/arrowBranches";

/** The box round an arrow's line: its ends and the corners it turns at. */
export function arrowBox(a: Parameters<typeof arrowReach>[0]): { x0: number; y0: number; x1: number; y1: number } {
  const pts = arrowReach(a);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
import { pdfRoom, spreadSheets } from "../../../../lib/pdf/layout";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { style3dOf } from "../style3dOf";
import type { EditorState } from "../store/types";
import { lookOf, poseOf, seenBounds, solidOf } from "./molecule3d";
import { atomsTaken, cornersOf } from "./selection";
import { sheetRoom } from "./textSheets";
import { selectionScheme } from "./selectionScheme";
import { boxOf } from "../presenting/slides";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { freeOrbitals, type FreeOrbital } from "../../../../lib/chem/relation";
import { freeOrbitalBox, orbitalShapes } from "./orbitals";
import { relationsWithin } from "./relations";

export type Box = { x0: number; y0: number; x1: number; y1: number };

type Selected = Pick<
  EditorState,
  "model" | "sel" | "sel3d" | "selCaptions" | "selArrows" | "selPluses" | "selPictures" | "selPdfs" | "selTexts" | "selSlides" | "selShapes" | "selInks" | "arrows" | "pluses" | "captions" | "molecules3d" | "turns3d" | "frames3d" | "pictures" | "pdfs" | "texts" | "slides" | "shapes" | "inks"
> &
  Partial<Pick<EditorState, "selCycles" | "cycles" | "docStyle3d" | "selPdfPage" | "relations" | "selPushes">>;

/** The box round an orbital free on the page as it is drawn, half its lines' width with it. */
export const orbitalBox = (r: FreeOrbital, opts: LayoutOptions): Box => {
  const b = freeOrbitalBox(r);
  const h = opts.lineWidthPx / 2;
  return { x0: b.x0 - h, y0: b.y0 - h, x1: b.x1 + h, y1: b.y1 + h };
};

/** The box round what is selected, as it is drawn - or null with nothing selected. `zoom`: the view's (labels' sizes do not depend on it). */
export function selectedBox(st: Selected, style: DrawingStyle, zoom = 1, eyeHeight?: number, frames = false, orbitals = false): Box | null {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const take = (x0: number, y0: number, x1: number, y1: number) => {
    b.x0 = Math.min(b.x0, x0);
    b.y0 = Math.min(b.y0, y0);
    b.x1 = Math.max(b.x1, x1);
    b.y1 = Math.max(b.y1, y1);
  };
  const opts = editorLayoutOptions(style);
  // the structures selected, with what their labels reach - a bond selected by its two atoms (utils/selection `atomsTaken`)
  const taken = atomsTaken(st.model, st.sel);
  const atoms = st.model.atoms.filter((a) => taken.has(a.id));
  if (atoms.length) {
    const index = new Map<number, number>();
    const la: LAtom[] = atoms.map((a, i) => {
      index.set(a.id, i);
      return { id: a.id, x: a.x, y: a.y, el: a.el, ...chemistry(a), ...(a.chargeAt ? { chargeAt: a.chargeAt } : {}), ...(a.reads ? { reads: a.reads } : {}), ...(a.labelSide ? { labelSide: a.labelSide } : {}), ...(a.numberText ? { numberText: a.numberText } : {}) };
    });
    const lb: LBond[] = layoutBonds(
      st.model.bonds.filter((x) => index.has(x.a) && index.has(x.b)),
      index,
    );
    const laid = layoutByStructure(la, lb, opts, zoom, structureLayouts());
    const r = laid.bounds;
    take(r.min.x, r.min.y, r.max.x, r.max.y);
    // (asked for: the orbitals on them, each to its lobes' edges, half its lines' width with it - as an export's picture takes them)
    if (orbitals) {
      const edge = opts.lineWidthPx / 2;
      for (const o of orbitalShapes(relationsWithin(st.relations, st.model, taken), atoms, st.model.bonds, laid, opts, opts.fontPx, NOMINAL_BOND_LENGTH))
        for (const p of o.lobes.flatMap((l) => flattenedCurve(l.curve))) take(p.x - edge, p.y - edge, p.x + edge, p.y + edge);
    }
  }
  // the arrows, "+" signs and words among them, and those selected for themselves
  const among = selectionScheme(st, taken);
  const drawn = new Map(arrowsAsLaid(st, opts).map((a) => [a.id, a]));
  for (const a of among.arrows) {
    const b = arrowBox(drawn.get(a.id) ?? a);
    take(b.x0, b.y0, b.x1, b.y1);
  }
  for (const p of among.pluses) take(p.x - opts.fontPx / 2, p.y - opts.fontPx / 2, p.x + opts.fontPx / 2, p.y + opts.fontPx / 2);
  // (words over an arrow in the lines they lie in, on both sides of it)
  const lying = among.captions.some((c) => c.arrow != null || c.stands) ? new Map(wordsAsLaid(st, opts).map((c) => [c.id, c])) : null;
  for (const c of among.captions) {
    // (at their own size, their letters as they are marked)
    const b = captionBox(lying?.get(c.id) ?? c, opts);
    take(b.x0, b.y0, b.x1, b.y1);
  }
  // the molecules in 3D, as each is turned and shown now
  const style3d = style3dOf(st);
  for (const m of st.molecules3d) {
    if (!st.sel3d.has(m.id)) continue;
    const pose = poseOf(m, solidOf(m, style3d), lookOf(m), st.turns3d[m.id], st.frames3d[m.id]);
    const s = seenBounds(pose, eyeHeight == null ? undefined : { x: m.at.x, y: m.at.y, z: eyeHeight });
    take(s.minX, s.minY, s.maxX, s.maxY);
  }
  for (const q of st.pictures.filter((p) => st.selPictures.has(p.id)).flatMap(cornersOf)) take(q.x, q.y, q.x, q.y);
  for (const p of st.pdfs) if (st.selPdfs.has(p.id)) {
    const r = pdfRoom(p);
    take(r.x0, r.y0, r.x1, r.y1);
  }
  // (a page of a PDF spread, selected alone: its sheet)
  const page = pageSelected(st);
  if (page) take(page.x - page.w / 2, page.y - page.h / 2, page.x + page.w / 2, page.y + page.h / 2);
  for (const t of st.texts) if (st.selTexts.has(t.id)) {
    const r = sheetRoom(t);
    if (r) take(r.x0, r.y0, r.x1, r.y1);
  }
  for (const s of st.slides) if (st.selSlides.has(s.id)) {
    const r = boxOf(s);
    take(r.x0, r.y0, r.x1, r.y1);
  }
  for (const s of frames ? st.shapes : withTheirWords(st.shapes, bracketsSaid(st.shapes, st.model))) if (st.selShapes.has(s.id)) {
    // (for guides, its frame: what lines up and is sized - the word at brackets no part of it)
    const r = frames ? shapeFrame(s) : shapeExtent(s, opts);
    take(r.x0, r.y0, r.x1, r.y1);
  }
  for (const o of freeOrbitals(st.relations ?? [])) if (st.selPushes?.has(o.id)) {
    const r = orbitalBox(o, opts);
    take(r.x0, r.y0, r.x1, r.y1);
  }
  for (const k of st.inks) if (st.selInks.has(k.id)) {
    const r = strokesBounds(k.strokes, inkWidth(k, opts.pointPx ?? 0, bondLinePtOf(opts)) / 2);
    if (r) take(r.x0, r.y0, r.x1, r.y1);
  }
  // (a catalytic cycle: its circle)
  for (const c of st.cycles ?? []) if (st.selCycles?.has(c.id)) take(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r);
  return Number.isFinite(b.x0) && Number.isFinite(b.y0) ? b : null;
}

/** The sheet of the page of a PDF spread selected, where it lies: none, with none selected. */
function pageSelected(st: Pick<Selected, "pdfs" | "selPdfPage">): { x: number; y: number; w: number; h: number } | null {
  const sel = st.selPdfPage;
  const p = sel ? st.pdfs.find((x) => x.id === sel.id) : undefined;
  return sel && p?.spread && !p.icon ? (spreadSheets(p)[sel.page] ?? null) : null;
}

/** The room words take on the page: at their own size, their letters as they are marked - as the page measures what lies on it. */
export function captionBox(c: Words, opts: LayoutOptions): Box {
  const set = wordsSet(c, opts, labelSetOf(opts));
  return { x0: c.x - set.halfW, y0: c.y - set.halfH, x1: c.x + set.halfW, y1: c.y + set.halfH };
}

/** The box round one arrow of the page as it was made - as it is drawn once it is dragged by itself, its words let go -, or null where there is none by that id. */
export function arrowBoxOf(st: Selected, id: number): Box | null {
  const a = st.arrows.find((x) => x.id === id);
  return a ? arrowBox(a) : null;
}

/**
 * Boxes round what is on the page and not selected, each as it is drawn -
 * each structure, each reaction arrow and "+" and words, each molecule in
 * 3D, picture, PDF, text's sheet, slide and shape: what something moved lines up
 * with (presenting/guides). A structure's box is its atoms', and half a
 * label more round those that show one.
 */
export function besidesBoxes(st: Selected, style: DrawingStyle, eyeHeight?: number, leave?: { caption?: number; arrow?: number }): Box[] {
  const out: Box[] = [];
  const opts = editorLayoutOptions(style);
  const pad = opts.fontPx * 0.45;
  // the structures not selected: each its own, its atoms joined by their bonds
  const moving = atomsTaken(st.model, st.sel);
  const free = st.model.atoms.filter((a) => !moving.has(a.id));
  if (free.length) {
    const root = new Map(free.map((a) => [a.id, a.id]));
    const find = (id: number): number => {
      let r = id;
      while (root.get(r) !== r) r = root.get(r)!;
      root.set(id, r);
      return r;
    };
    for (const b of st.model.bonds) if (root.has(b.a) && root.has(b.b)) root.set(find(b.a), find(b.b));
    const boxes = new Map<number, Box>();
    for (const a of free) {
      const r = a.el === "C" ? 0 : pad;
      const k = find(a.id);
      const b = boxes.get(k);
      boxes.set(k, b ? { x0: Math.min(b.x0, a.x - r), y0: Math.min(b.y0, a.y - r), x1: Math.max(b.x1, a.x + r), y1: Math.max(b.y1, a.y + r) } : { x0: a.x - r, y0: a.y - r, x1: a.x + r, y1: a.y + r });
    }
    out.push(...boxes.values());
  }
  // the arrows, "+" signs and words not among what is selected, nor selected themselves
  const among = selectionScheme(st, moving);
  const taken = (xs: readonly { id: number }[], id: number) => xs.some((x) => x.id === id);
  for (const a of arrowsAsLaid(st, opts)) {
    if (taken(among.arrows, a.id) || a.id === leave?.arrow) continue;
    out.push(arrowBox(a));
  }
  for (const p of st.pluses) if (!taken(among.pluses, p.id)) out.push({ x0: p.x - opts.fontPx / 2, y0: p.y - opts.fontPx / 2, x1: p.x + opts.fontPx / 2, y1: p.y + opts.fontPx / 2 });
  for (const c of wordsAsLaid(st, opts)) {
    if (taken(among.captions, c.id) || c.id === leave?.caption) continue;
    out.push(captionBox(c, opts));
  }
  const style3d = style3dOf(st);
  for (const m of st.molecules3d) {
    if (st.sel3d.has(m.id)) continue;
    const pose = poseOf(m, solidOf(m, style3d), lookOf(m), st.turns3d[m.id], st.frames3d[m.id]);
    const s = seenBounds(pose, eyeHeight == null ? undefined : { x: m.at.x, y: m.at.y, z: eyeHeight });
    out.push({ x0: s.minX, y0: s.minY, x1: s.maxX, y1: s.maxY });
  }
  for (const p of st.pictures) {
    if (st.selPictures.has(p.id)) continue;
    const q = cornersOf(p);
    out.push({ x0: Math.min(...q.map((v) => v.x)), y0: Math.min(...q.map((v) => v.y)), x1: Math.max(...q.map((v) => v.x)), y1: Math.max(...q.map((v) => v.y)) });
  }
  // (a PDF a page of which is selected: its other pages, each its own - the page lines up with them, not with where it lay)
  const page = st.selPdfPage;
  for (const p of st.pdfs) {
    if (st.selPdfs.has(p.id)) continue;
    if (page?.id === p.id && p.spread && !p.icon) out.push(...spreadSheets(p).flatMap((s, i) => (i === page.page ? [] : [{ x0: s.x - s.w / 2, y0: s.y - s.h / 2, x1: s.x + s.w / 2, y1: s.y + s.h / 2 }])));
    else out.push(pdfRoom(p));
  }
  for (const t of st.texts) {
    if (st.selTexts.has(t.id)) continue;
    const r = sheetRoom(t);
    if (r) out.push(r);
  }
  for (const s of st.slides) if (!st.selSlides.has(s.id)) out.push(boxOf(s));
  // and the shapes, all each draws (docs/PRESENTING.md, *Shapes*)
  for (const s of st.shapes) if (!st.selShapes.has(s.id)) out.push(shapeFrame(s));
  // and the orbitals free on the page
  for (const o of freeOrbitals(st.relations ?? [])) if (!st.selPushes?.has(o.id)) out.push(orbitalBox(o, opts));
  // and writing by hand, each piece
  for (const k of st.inks) {
    if (st.selInks.has(k.id)) continue;
    const r = strokesBounds(k.strokes, inkWidth(k, opts.pointPx ?? 0, bondLinePtOf(opts)) / 2);
    if (r) out.push(r);
  }
  return out;
}

/**
 * A shape's frame, as guides line it up and size it: the box its line runs
 * round - the middle of its line - or a line's or an arrow's ends; a
 * callout's tail and an arrow's heads not counted. Shapes line up by it as
 * drawn, whatever their lines' weights.
 */
export function shapeFrame(s: ShapeGeometry): Box {
  return { x0: Math.min(s.x0, s.x1), y0: Math.min(s.y0, s.y1), x1: Math.max(s.x0, s.x1), y1: Math.max(s.y0, s.y1) };
}
