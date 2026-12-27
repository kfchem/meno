/**
 * A journal's column as a frame on the page (docs/PRESENTING.md, *A
 * column*): a print frame as wide as the column at its true size, whose
 * height follows what lies in it. Its height is settled as part of each edit
 * (../document `settle`), so that one undo takes back the two; the page eases
 * to it (components/Slides2D).
 *
 * - Its top edge stays where it was put. Its bottom lies `FOOT_MM` under the
 *   lowest thing in it; it is never lower than an empty one, `ROOM_MM`.
 * - What lies in it is what lies in a print frame: whatever has any part in
 *   its box (./printFrames `meet`, as ./printPage finds what it prints). A
 *   thing across its side edge does so too, and the edge cuts it.
 * - The room of an empty column is kept under what is in it: a thing put
 *   there is in it as well, and so one after another down the page. How fast
 *   something is dragged makes no difference: only where it lies.
 * - What was in it and has not moved in it stays in it, though what lay
 *   between was taken away; and moved, as long as it is no farther under the
 *   rest than the farthest that anything in it was from what was over it: so
 *   rows that are farther apart than an empty one's room go on together.
 * - Another print frame's top edge under it ends that room.
 */
import { structuresOf } from "../../../../lib/chem/magnified2d";
import { freeOrbitals } from "../../../../lib/chem/relation";
import { styleOf } from "../../../../lib/chem/style";
import type { WorkspaceDocument } from "../document";
import { pointOfStyle } from "../restyle";
import type { Atom, Bond, Slide } from "../store/types";
import { captionBox, selectedBox, type Box } from "../utils/extent";
import { editorLayoutOptions } from "../layoutOptions";
import { boxOfFrame, isColumn, meet, mmPt } from "./printFrames";

/** How high an empty column is, and how far under what is in it something put down is in it too, in millimetres. */
export const ROOM_MM = 20;
/** How far under the lowest thing in it a column ends, in millimetres. */
export const FOOT_MM = 3;
/** How far a label may reach past its atom, in points: no structure reaches lower than this under its lowest atom. */
const LABEL_PT = 40;
/** Two places are the same where they differ by no more. */
const EPS = 1e-6;

/** A thing on the page as a column sees it: its box - a structure's, of its atoms - how low it is drawn, where that is worked out only if it may matter, and its places, each by a name, to tell whether it has moved. */
export type OnPage = { box: Box; least: number; low: () => number; at: () => ReadonlyMap<string, { x: number; y: number }> };

/** The least of `least` that is drawn: `low` asked of the lowest things alone. */
function lowest(things: readonly OnPage[]): number {
  let low = Infinity;
  for (const t of [...things].sort((a, b) => a.least - b.least)) {
    if (t.least >= low) break;
    low = Math.min(low, t.low());
  }
  return low;
}

/**
 * The things in a column whose top edge is `top`, from `x0` to `x1`: those `held` - in it already - and, from the top down, each
 * that has a part in it or within `room` under what is in it so far, down to `floor`.
 */
export function thingsIn(col: { x0: number; x1: number; top: number }, things: readonly OnPage[], held: ReadonlySet<OnPage>, room: number, floor = -Infinity): OnPage[] {
  const found = things.filter((t) => held.has(t));
  let bottom = found.reduce((y, t) => Math.min(y, t.box.y0), col.top);
  for (const t of [...things].sort((a, b) => b.box.y1 - a.box.y1)) {
    if (held.has(t)) continue;
    const end = Math.min(bottom, Math.max(bottom - room, floor));
    if (t.box.y1 <= end) break;
    if (!meet(t.box, { x0: col.x0, x1: col.x1, y0: end, y1: col.top })) continue;
    found.push(t);
    bottom = Math.min(bottom, t.box.y0);
  }
  return found;
}

/** How far under what is over it - `top`, for the first - the farthest of `things` lies, from the top down. */
function farthest(things: readonly OnPage[], top: number): number {
  let [bottom, far] = [top, 0];
  for (const t of [...things].sort((a, b) => b.box.y1 - a.box.y1)) {
    far = Math.max(far, bottom - t.box.y1);
    bottom = Math.min(bottom, t.box.y0);
  }
  return far;
}

/** The lists of the page whose things lie in a print frame, but for the drawing's structures: each with the selection that measures one of it. */
const KINDS = [
  ["captions", "selCaptions"],
  ["arrows", "selArrows"],
  ["pluses", "selPluses"],
  ["shapes", "selShapes"],
  ["inks", "selInks"],
  ["pictures", "selPictures"],
  ["pdfs", "selPdfs"],
  ["cycles", "selCycles"],
  ["molecules3d", "sel3d"],
] as const;

const NONE = new Set<number>();
/** A page with nothing on it and nothing selected: what one thing is measured on. */
const BARE = {
  model: { atoms: [], bonds: [] }, sel: { atoms: NONE, bonds: NONE }, sel3d: NONE, selCaptions: NONE, selArrows: NONE, selPluses: NONE, selPictures: NONE, selPdfs: NONE, selTexts: NONE, selSlides: NONE, selShapes: NONE, selInks: NONE, selCycles: NONE, selPushes: NONE,
  arrows: [], pluses: [], captions: [], molecules3d: [], turns3d: {}, frames3d: {}, pictures: [], pdfs: [], texts: [], slides: [], shapes: [], inks: [], cycles: [], relations: [],
} as unknown as Parameters<typeof selectedBox>[0];

/** The structures of a drawing, by their atoms' places in its list, kept for its list of bonds as long as the atoms are the same ones, in their order. */
const grouped = new WeakMap<readonly Bond[], { ids: readonly number[]; groups: { at: number[]; bonds: Bond[] }[] }>();
function groupsOf(atoms: readonly Atom[], bonds: readonly Bond[]) {
  const had = grouped.get(bonds);
  if (had && had.ids.length === atoms.length && atoms.every((a, i) => a.id === had.ids[i])) return had.groups;
  const of = new Map<number, number>();
  const groups = structuresOf(atoms, bonds).map((at, i) => {
    for (const k of at) of.set(atoms[k].id, i);
    return { at, bonds: [] as Bond[] };
  });
  for (const b of bonds) if (of.has(b.a)) groups[of.get(b.a)!].bonds.push(b);
  grouped.set(bonds, { ids: atoms.map((a) => a.id), groups });
  return groups;
}

/** The boxes of the page's things as they are drawn in a style, each kept with the thing itself: an edit makes anew only what it changes. */
const boxes = new WeakMap<object, { style: WorkspaceDocument["style"]; box: Box | null }>();

/** What can lie in a column on the page `doc`: everything that a print frame prints (./printPage `frameContents`). */
export function thingsOn(doc: WorkspaceDocument): OnPage[] {
  const style = styleOf(doc.style);
  const opts = editorLayoutOptions(style);
  const boxOf = (thing: object, measure: () => Box | null) => {
    const had = boxes.get(thing);
    if (had && had.style === doc.style) return had.box;
    const box = measure();
    boxes.set(thing, { style: doc.style, box });
    return box;
  };
  const out: OnPage[] = [];
  const all = doc.model.atoms;
  const reach = LABEL_PT * pointOfStyle(doc.style);
  for (const g of groupsOf(all, doc.model.bonds)) {
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const k of g.at) {
      const { x, y } = all[k];
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
    }
    const low = () => selectedBox({ ...BARE, model: { ...doc.model, atoms: g.at.map((k) => all[k]), bonds: g.bonds }, sel: { atoms: new Set(g.at.map((k) => all[k].id)), bonds: NONE } }, style)?.y0 ?? b.y0;
    // (an atom alone, or a line straight across: as thin as nothing, and there all the same)
    out.push({ box: { x0: b.x0 - EPS, x1: b.x1 + EPS, y0: b.y0 - EPS, y1: b.y1 + EPS }, least: b.y0 - reach, low, at: () => new Map(g.at.map((k) => [`atom ${all[k].id}`, all[k]])) });
  }
  const add = (name: string, box: Box | null, at: { x: number; y: number }) => box && out.push({ box, least: box.y0, low: () => box.y0, at: () => new Map([[name, at]]) });
  const arrows = new Map((doc.arrows ?? []).map((a) => [a.id, a]));
  for (const [list, sel] of KINDS)
    for (const t of (doc[list] ?? []) as readonly { id: number; x?: number; y?: number; at?: { x: number; y: number }; arrow?: number }[]) {
      // (words over an arrow in the lines they lie in, which go by the arrow and by its other words: measured on the page as it is)
      const over = list === "captions" && t.arrow != null ? arrows.get(t.arrow) : undefined;
      const box = over
        ? selectedBox({ ...BARE, arrows: [over], captions: (doc.captions ?? []).filter((c) => c.arrow === over.id), selCaptions: new Set([t.id]) }, style)
        : boxOf(t, () => (list === "captions" ? captionBox(t as never, opts) : selectedBox({ ...BARE, [list]: [t], [sel]: new Set([t.id]) }, style)));
      add(`${list} ${t.id}`, box, t.at ?? (t.x != null ? { x: t.x, y: t.y! } : { x: box?.x0 ?? 0, y: box?.y1 ?? 0 }));
    }
  for (const o of freeOrbitals(doc.relations ?? [])) add(`orbital ${o.id}`, boxOf(o, () => selectedBox({ ...BARE, relations: [o], selPushes: new Set([o.id]) }, style)), o.at);
  return out;
}

/** What of the page can change what lies in a column. */
const LISTS = ["model", "slides", "style", "relations", ...KINDS.map(([list]) => list)] as const;

/** `doc` with each column as high as what is in it, as the edit from `before` leaves it; `doc` itself, where none changes. */
export function columnsSettled(doc: WorkspaceDocument, before?: WorkspaceDocument): WorkspaceDocument {
  if (!doc.slides?.some((s) => isColumn(s.paper)) || (before && LISTS.every((k) => doc[k] === before[k]))) return doc;
  const point = pointOfStyle(doc.style);
  const things = thingsOn(doc);
  let was: Map<string, { x: number; y: number }> | undefined;
  let old: OnPage[] | undefined;
  const slides = doc.slides.map((f): Slide => {
    if (!isColumn(f.paper)) return f;
    const had = before?.slides?.find((s) => s.id === f.id);
    const b = boxOfFrame(f);
    // (made, pasted, given its width or restyled by this edit: all that lies in it as it is put; else what was in it and has not moved in it)
    const put = !had || Math.abs(had.h - f.h) > EPS || Math.abs(had.w - f.w) > EPS;
    const by = had ? { x: f.x - had.x, y: b.y1 - boxOfFrame(had).y1 } : { x: 0, y: 0 };
    const still = (t: OnPage) => {
      was ??= new Map(before ? placesOf(before) : []);
      for (const [name, p] of t.at()) {
        const q = was.get(name);
        if (q && Math.abs(p.x - q.x - by.x) <= EPS && Math.abs(p.y - q.y - by.y) <= EPS) return true;
      }
      return false;
    };
    const held = new Set(put ? things.filter((t) => meet(t.box, b)) : []);
    // (a paper given a column's width: its top just over what lay on it)
    const paper = had?.paper && !isColumn(had.paper);
    const top = paper && held.size ? [...held].reduce((y, t) => Math.max(y, t.box.y1), -Infinity) + FOOT_MM * mmPt * point : b.y1;
    const below = doc.slides!.filter((s) => s !== f && s.paper).map(boxOfFrame).filter((o) => o.y1 < top && o.x0 < b.x1 && b.x0 < o.x1);
    const floor = below.reduce((y, o) => Math.max(y, o.y1), -Infinity);
    const room = ROOM_MM * mmPt * point;
    const col = { x0: b.x0, x1: b.x1, top };
    let found = thingsIn(col, things, held, room, floor);
    if (!put) {
      // (what was in it, has not moved, and is not found from the top down: asked of that alone, so that a drag of all that is in it asks nothing)
      const known = new Set(found);
      const kept = things.filter((t) => !known.has(t) && meet(t.box, b) && still(t));
      if (kept.length) found = thingsIn(col, things, new Set(kept), room, floor);
      // (what was in it, has moved, and is not found so: no farther under the rest than things in it were)
      const now = new Set(found);
      const gone = things.filter((t) => !now.has(t) && t.box.y1 < top && t.box.x0 < b.x1 && b.x0 < t.box.x1 && !still(t));
      if (gone.length) {
        const box = boxOfFrame(had);
        old ??= thingsOn(before!);
        const were = old.filter((t) => meet(t.box, box));
        const names = new Set(were.flatMap((t) => [...t.at().keys()]));
        const back = gone.filter((t) => [...t.at().keys()].some((name) => names.has(name)));
        const far = back.length ? farthest(were, box.y1) : 0;
        if (far > room) {
          const more = thingsIn(col, [...found, ...back], now, far + EPS, floor);
          if (more.length > found.length) found = thingsIn(col, things, new Set(more), room, floor);
        }
      }
    }
    const low = lowest(found);
    const h = Math.max(room, top - low + FOOT_MM * mmPt * point);
    return Math.abs(h - f.h) <= EPS && Math.abs(top - b.y1) <= EPS ? f : { ...f, h, y: top - h / 2 };
  });
  return slides.some((s, i) => s !== doc.slides![i]) ? { ...doc, slides } : doc;
}

/** Where each thing of a page lies, by the names `thingsOn` gives them. */
function* placesOf(doc: WorkspaceDocument): Iterable<[string, { x: number; y: number }]> {
  for (const a of doc.model.atoms) yield [`atom ${a.id}`, a];
  for (const [list] of KINDS)
    for (const t of (doc[list] ?? []) as readonly { id: number; x?: number; y?: number; at?: { x: number; y: number } }[]) {
      const box = t.at || t.x != null ? null : boxes.get(t)?.box;
      yield [`${list} ${t.id}`, t.at ?? (t.x != null ? { x: t.x, y: t.y! } : { x: box?.x0 ?? 0, y: box?.y1 ?? 0 })];
    }
  for (const o of freeOrbitals(doc.relations ?? [])) yield [`orbital ${o.id}`, o.at];
}
