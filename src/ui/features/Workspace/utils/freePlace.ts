import { arrowBox, besidesBoxes, captionBox, type Box } from "./extent";
import type { Drawn, EditorState, Model } from "../store/types";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { buildTextLabels, labelHulls, labelSetOf } from "../../../../lib/chem/layout2d";
import { chemistry } from "../../../../lib/chem/molecule";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { CARD_W } from "../workflow/look";
import { cardHighOf } from "../workflow/kinds";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { ImportedScheme } from "../document";
import { style3dOf } from "../style3dOf";
import type { Style3D } from "../../../../lib/chem/style3d";
import { lookOf, NOTES_MARK_GAP_PX, NOTES_MARK_PX, notesOf, poseOf, rowAbout, rowAfter, seenBounds, solidOf } from "./molecule3d";
import { openedAsStack } from "./stacks";
import { greatest } from "../../../../lib/chem/lists";
import { firstTurn } from "./firstTurn";
import { chipsUnder } from "../workflow/selectionSet";
import { PX } from "../workflow/look";
import type { Molecule3D, Turn3D } from "../store/types";
import type { ProcessedFileResult } from "./io";
import { boxOf, takenOnPage } from "../chem/make3d";

type Pt = { x: number; y: number };

/**
 * Where what a file brings goes, opened onto a page near `at` - the middle
 * of the view: at `at` itself where it is clear of all there is there
 * (`there`, each thing's box), else at the nearest point about `at`, of a
 * grid `step` apart, where it is - its own box (`foot`, about the point it
 * is put at) kept `gap` from each of theirs. Of points as near, the one to
 * the right comes first, then below. At `at`, where nothing within `reach`
 * steps of it is clear.
 */
export function freePlace(there: readonly Box[], foot: Box, at: Pt, step: number, gap = step, reach = 24): Pt {
  const clear = (c: Pt) => {
    const x0 = c.x + foot.x0 - gap;
    const x1 = c.x + foot.x1 + gap;
    const y0 = c.y + foot.y0 - gap;
    const y1 = c.y + foot.y1 + gap;
    return there.every((b) => b.x1 <= x0 || b.x0 >= x1 || b.y1 <= y0 || b.y0 >= y1);
  };
  if (clear(at)) return at;
  const points: [number, number][] = [];
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) if (i || j) points.push([i, j]);
  // (nearest first; of those as near, to the right, then below - the y axis up)
  points.sort((p, q) => p[0] * p[0] + p[1] * p[1] - (q[0] * q[0] + q[1] * q[1]) || q[0] - p[0] || p[1] - q[1]);
  for (const [i, j] of points) {
    const c = { x: at.x + i * step, y: at.y + j * step };
    if (clear(c)) return c;
  }
  // (nothing near clear - beside a drawing wider than the reach: past the
  // right of all there is, else below it, never over it)
  if (!there.length) return at;
  const right = { x: Math.max(...there.map((b) => b.x1)) + gap - foot.x0 + step / 2, y: at.y };
  if (clear(right)) return right;
  return { x: at.x, y: Math.min(...there.map((b) => b.y0)) - gap - foot.y1 - step / 2 };
}

const NONE = new Set<number>();

/**
 * Boxes round all there is on the page, selected or not, each as it is
 * drawn (./extent) - its structures' labels as far as the layout sets their
 * letters (`labelBoxes`, as they are drawn: an NHBoc or a PO3H2 reaches well
 * past its atom) - a workflow's sets and its steps' cards: a structure put
 * down in a set's frame would be taken as what the set holds
 * (workflow/entries), and one on a step's card would hide it - and the
 * frames of renders under way, where what they make will land.
 */
/** How wide a molecule's mark of what it says about its data stands beside its top right corner, the gap counted in, and how high (NotesMark3D). */
const NOTES_ROOM = (NOTES_MARK_GAP_PX + NOTES_MARK_PX) * PX;
const NOTES_HIGH = NOTES_MARK_PX * PX;

/**
 * Boxes round what a molecule in 3D shows besides its atoms, as it is seen
 * (`seen`, its atoms' bounds on the page): its frames chip under it, as
 * wide as it is (pageGl/liveChip), and the mark of its notes beside its top right corner (`notesOf`; what it was edited from). A place
 * found clear of its atoms alone was found over these: a TS's notes over
 * the chip of the molecule above it. `molecules`, those it stands among, in the frames `frames` shows: one superposed has under it the
 * chips of them all.
 */
export function shownBeside(m: Molecule3D, seen: Box, style: Style3D, molecules: readonly Molecule3D[] = [], frames: Readonly<Record<number, number>> = {}): Box[] {
  const out: Box[] = [];
  const chips = chipsUnder(m, molecules, frames);
  if (chips.high) {
    const half = Math.max(chips.wide / 2, (seen.x1 - seen.x0) / 2);
    out.push({ x0: chips.x - half, x1: chips.x + half, y0: seen.y0 - chips.high, y1: seen.y0 });
  }
  if (notesOf(m, solidOf(m, style), lookOf(m)).length || m.edited) out.push({ x0: seen.x1, x1: seen.x1 + NOTES_ROOM, y0: seen.y1 - NOTES_HIGH, y1: seen.y1 });
  return out;
}

/** A molecule in 3D's atoms' bounds on the page, turned as it is (`turn`), as a box. */
function seenBox(m: Molecule3D, style: Style3D, turn?: Turn3D, frame?: number): Box {
  const b = seenBounds(poseOf(m, solidOf(m, style), lookOf(m), turn, frame));
  return { x0: b.minX, x1: b.maxX, y0: b.minY, y1: b.maxY };
}

export function pageBoxes(st: EditorState, style: DrawingStyle): Box[] {
  const out = besidesBoxes(
    { ...st, sel: { atoms: NONE, bonds: NONE }, sel3d: NONE, selCaptions: NONE, selArrows: NONE, selPluses: NONE, selPictures: NONE, selPdfs: NONE, selPdfPage: null, selTexts: NONE, selSlides: NONE, selShapes: NONE, selInks: NONE, selCycles: NONE, selPushes: NONE },
    style,
  );
  out.push(...labelBoxes(labelledPart(st.model), style));
  // (and where renders under way will put what they make: render/renders)
  out.push(...(st.renderFrames ?? []));
  for (const b of st.sets ?? []) out.push({ x0: Math.min(b.x0, b.x1), y0: Math.min(b.y0, b.y1), x1: Math.max(b.x0, b.x1), y1: Math.max(b.y0, b.y1) });
  // (each as far as its card closed reaches, as workflow/parts measures them)
  for (const s of st.steps ?? []) out.push({ x0: s.x, y0: s.y - cardHighOf(s.kind), x1: s.x + CARD_W, y1: s.y });
  // (and what each molecule in 3D shows besides its atoms: its frames chip, its notes)
  const style3d = style3dOf(st);
  for (const m of st.molecules3d) out.push(...shownBeside(m, seenBox(m, style3d, st.turns3d[m.id], st.frames3d[m.id]), style3d, st.molecules3d, st.frames3d));
  return out;
}

/**
 * What molecules in 3D made from these drawings keep clear of as they come to
 * rest (chem/besideDrawings `placeBeside`): every structure drawn - each of
 * these drawings as it is drawn, so that what one is made stands clear of
 * the others - each arrow and "+", the molecules in 3D there already as they
 * are seen now, with their chips and notes, and all else on the page: words,
 * pictures, PDFs, texts, slides, shapes, writing by hand, sets, steps' cards
 * and renders under way.
 */
export function takenBy3d(st: EditorState, style: DrawingStyle, drawings: readonly { atoms: readonly number[]; part: Model }[]): Box[] {
  const style3d = style3dOf(st);
  const solids = st.molecules3d.flatMap((m) => {
    const seen = seenBox(m, style3d, st.turns3d[m.id], st.frames3d[m.id]);
    return [seen, ...shownBeside(m, seen, style3d, st.molecules3d, st.frames3d)];
  });
  const rest = pageBoxes({ ...st, model: { atoms: [], bonds: [] }, arrows: [], pluses: [], molecules3d: [] }, style);
  return [...takenOnPage(st, drawings.flatMap((d) => d.atoms), solids), ...drawings.map((d) => boxOf(d.part)), ...rest];
}

/**
 * How far a drawing's labels reach: about each atom that has one, as far as
 * the layout sets its letters - a reagent written over a reaction's arrow,
 * Pd(PPh3)4, reaches well past its atom.
 */
export function labelBoxes(model: Model, style: DrawingStyle): Box[] {
  const opts = editorLayoutOptions(style);
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  const atoms = model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el, ...chemistry(a), ...(a.labelSide ? { labelSide: a.labelSide } : {}), ...(a.numberText ? { numberText: a.numberText } : {}) }));
  const set = labelSetOf(opts);
  return buildTextLabels(atoms, opts, layoutBonds(model.bonds, index)).flatMap((t) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const hull of labelHulls(t, opts.fontPx, set, false)) {
      for (const q of hull) {
        x0 = Math.min(x0, t.x + q.x);
        y0 = Math.min(y0, t.y + q.y);
        x1 = Math.max(x1, t.x + q.x);
        y1 = Math.max(y1, t.y + q.y);
      }
    }
    return x0 <= x1 ? [{ x0, y0, x1, y1 }] : [];
  });
}

/**
 * The part of a drawing whose labels can reach past half a bond: its atoms
 * that may carry one - all but plain carbons - and those bonded to them,
 * which decide where its letters go. A carbon written bare is no further
 * than half a bond round its atom, which every atom is given anyway; so a
 * thousand records of a stack are not all set out in letters to be
 * measured, only their labels' atoms.
 */
export function labelledPart(model: Model): Model {
  const labelled = new Set(model.atoms.filter((a) => a.el !== "C" || a.charge || a.isotope || a.radical || a.hCount != null).map((a) => a.id));
  if (!labelled.size) return { atoms: [], bonds: [] };
  const near = new Set(labelled);
  for (const b of model.bonds) {
    if (labelled.has(b.a)) near.add(b.b);
    if (labelled.has(b.b)) near.add(b.a);
  }
  return { atoms: model.atoms.filter((a) => near.has(a.id)), bonds: model.bonds.filter((b) => near.has(b.a) && near.has(b.b)) };
}

/**
 * The room what a file brings takes, about the middle of its atoms (its
 * centroid): its atoms, its labels as far as they reach - a reagent written
 * over the arrow - its molecules in 3D, its arrow, its "+" signs and its
 * words, as `scheme` places them about that middle.
 */
export function footOf(result: ProcessedFileResult, scheme: ImportedScheme, drawingStyle: DrawingStyle, style: Style3D): Box {
  const pad = NOMINAL_BOND_LENGTH / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (ax: number, ay: number, bx: number, by: number) => {
    x0 = Math.min(x0, ax);
    y0 = Math.min(y0, ay);
    x1 = Math.max(x1, bx);
    y1 = Math.max(y1, by);
  };
  const { x: cx, y: cy } = result.centroid;
  for (const a of result.model.atoms) take(a.x - cx - pad, a.y - cy - pad, a.x - cx + pad, a.y - cy + pad);
  for (const b of labelBoxes(labelledPart(result.model), drawingStyle)) take(b.x0 - cx, b.y0 - cy, b.x1 - cx, b.y1 - cy);
  // (its "+" signs, each a label's size, as the page measures them: ./extent)
  const plusHalf = editorLayoutOptions(drawingStyle).fontPx / 2;
  for (const p of scheme.pluses ?? []) take(p.x - plusHalf, p.y - plusHalf, p.x + plusHalf, p.y + plusHalf);
  // (each molecule in 3D as it will first be seen - in the frame it is first shown at, turned as modelSlice `shownTurns` turns
  //  it, by the one rule of utils/firstTurn - with its frames chip and its notes)
  (result.molecules3d ?? []).forEach((m, i) => {
    const at = scheme.molecules3d?.[i]?.at;
    if (!at) return;
    const placed = { ...m, id: 0, at } as Molecule3D;
    const frame = (scheme.molecules3d?.[i] as { frame?: number } | undefined)?.frame;
    const turn = firstTurn({ ...m, ...(frame != null ? { frame } : {}) });
    const seen = seenBox(placed, style, turn, frame);
    for (const b of [seen, ...shownBeside(placed, seen, style)]) take(b.x0, b.y0, b.x1, b.y1);
  });
  // (its words, as far as they are set: ./extent)
  for (const c of scheme.captions ?? []) {
    const b = captionBox(c, editorLayoutOptions(drawingStyle));
    take(b.x0, b.y0, b.x1, b.y1);
  }
  for (const a of scheme.arrows ?? []) {
    const hx = (a.length / 2) * Math.abs(Math.cos(a.angle));
    const hy = (a.length / 2) * Math.abs(Math.sin(a.angle));
    take(a.x - hx - pad, a.y - hy - pad, a.x + hx + pad, a.y + hy + pad);
  }
  return x0 <= x1 ? { x0, y0, x1, y1 } : { x0: -pad, y0: -pad, x1: pad, y1: pad };
}

/** The room a drawing takes about `at`: its atoms, half a bond round each, and its labels as far as they reach (`labelBoxes`) - and its arrows, "+" signs and words, where it has any - as `footOf` takes a file's. */
export function drawnFoot(model: Drawn, at: Pt, style: DrawingStyle): Box {
  const pad = NOMINAL_BOND_LENGTH / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (b: Box) => {
    x0 = Math.min(x0, b.x0 - at.x);
    y0 = Math.min(y0, b.y0 - at.y);
    x1 = Math.max(x1, b.x1 - at.x);
    y1 = Math.max(y1, b.y1 - at.y);
  };
  for (const a of model.atoms) take({ x0: a.x - pad, y0: a.y - pad, x1: a.x + pad, y1: a.y + pad });
  for (const b of labelBoxes(labelledPart(model), style)) take(b);
  for (const p of model.pluses ?? []) take({ x0: p.x - pad, y0: p.y - pad, x1: p.x + pad, y1: p.y + pad });
  for (const c of model.captions ?? []) take(captionBox(c, editorLayoutOptions(style)));
  for (const b of (model.arrows ?? []).map(arrowBox)) take({ x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad });
  return x0 <= x1 ? { x0, y0, x1, y1 } : { x0: -pad, y0: -pad, x1: pad, y1: pad };
}

/**
 * Where a drawing asked for at `at` goes on `st`'s page (its own box `foot`
 * about the point it is put at, half a bond round its atoms already): the
 * point asked is the chemist's, kept exactly wherever its box touches
 * nothing there is (`pageBoxes`), however near; else the nearest free room
 * about it (`freePlace`), clear by a bond's length - as a conversation's
 * frame is put down (conversationsSlice `freeFrame`). A conversation's
 * frame is taken whole, `at` inside it or not: never inside one, nor half -
 * what lies inside it is what it may send, and goes in only by the
 * chemist's own drag; so are a set's frame, steps' cards and renders under
 * way. A slide is not, nor a shape - a rectangle or an ellipse drawn round
 * things or under them: only what stands on or in them is taken, and a
 * drawing asked for there is put there, as anything on the page is
 * (docs/PRESENTING.md).
 */
export function freeRoomFor(st: EditorState, foot: Box, at: Pt, style: DrawingStyle): Pt {
  const frames = (st.conversations ?? []).filter((c) => !c.wholePage).map((c) => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }));
  const there = [...pageBoxes({ ...st, slides: [], shapes: [] }, style), ...frames];
  const touches = (b: Box) => b.x0 < at.x + foot.x1 && at.x + foot.x0 < b.x1 && b.y0 < at.y + foot.y1 && at.y + foot.y0 < b.y1;
  if (!there.some(touches)) return at;
  return freePlace(there, foot, at, NOMINAL_BOND_LENGTH);
}

/**
 * Where what a file brings goes, opened onto `st`'s page near `at` - the
 * middle of the view: in free space (`freePlace`), clear of all there is
 * (`pageBoxes`) by a bond's length. `scheme` places its arrow, "+" signs
 * and molecules in 3D about the middle of its atoms.
 */
export function placeOpened(st: EditorState, result: ProcessedFileResult, scheme: ImportedScheme, at: Pt, drawingStyle: DrawingStyle): Pt & { beyond: boolean } {
  const reach = 24;
  const place = freePlace(pageBoxes(st, drawingStyle), footOf(result, scheme, drawingStyle, style3dOf(st)), at, NOMINAL_BOND_LENGTH, NOMINAL_BOND_LENGTH, reach);
  // (put past the edge of all there is, out of the view, perhaps: the view is to go to it)
  const beyond = Math.max(Math.abs(place.x - at.x), Math.abs(place.y - at.y)) > reach * NOMINAL_BOND_LENGTH;
  return { ...place, beyond };
}

/**
 * A file's reaction arrow and pluses, moved by (dx, dy) along with its
 * atoms, and its molecules in 3D standing in a row about `at` - beside a
 * drawing the same file brings, to its right - in the workspace's styles in
 * 3D (`style`): what is placed in the same edit as its atoms are, as a file
 * is opened or dropped (hooks/useStructureEvents).
 */
export function importedScheme(
  result: Pick<ProcessedFileResult, "arrow" | "pluses" | "molecules3d"> & { model?: ProcessedFileResult["model"] },
  dx: number,
  dy: number,
  style: Style3D,
  at: { x: number; y: number } = { x: 0, y: 0 },
  /** Several files' molecules, put down together: side by side, never a stack. */
  sideBySide = false,
): ImportedScheme {
  const a = result.arrow;
  const solids = (result.molecules3d ?? []).map((m) => ({ ...m, id: 0, at }));
  // (several - an SD file's records - a stack, standing in one place, one
  // shown at a time: utils/stacks; numbered as the document's own when added.
  // An output's jobs stand side by side, as several files' molecules do)
  const stacked = !sideBySide && openedAsStack(solids);
  const reaches = solids.map((m) => solidOf(m, style).reach[lookOf(m)]);
  const room = stacked ? [greatest(reaches)] : reaches;
  // (beside a drawing the same file brings, to its right)
  const drawn = result.model?.atoms ?? [];
  const row = drawn.length
    ? rowAfter(
        greatest(drawn.map((a) => a.x)) + dx + 2 * NOMINAL_BOND_LENGTH,
        drawn.reduce((y, a) => y + a.y, 0) / drawn.length + dy,
        room,
      )
    : rowAbout(at, room);
  const places = stacked ? solids.map(() => row[0]) : row;
  return {
    ...(solids.length
      ? { molecules3d: solids.map(({ id: _id, ...m }, i) => ({ ...m, at: places[i], ...(stacked ? { stack: { id: 1 } } : {}) })) }
      : {}),
    arrows: a
      ? [
          {
            x: (a.x1 + a.x2) / 2 + dx,
            y: (a.y1 + a.y2) / 2 + dy,
            angle: Math.atan2(a.y2 - a.y1, a.x2 - a.x1),
            length: Math.hypot(a.x2 - a.x1, a.y2 - a.y1),
          },
        ]
      : [],
    pluses: (result.pluses ?? []).map((p) => ({ x: p.x + dx, y: p.y + dy })),
  };
}
