import { arrowBox, besidesBoxes, captionBox, orbitalBox, shapeFrame, type Box } from "./extent";
import { groupBoxes, labelBoxes, labelledPart } from "./labelBoxes";
import { propertiesBoxes } from "./propertiesPlace";
import { bracketsSaid, withTheirWords } from "./bracketsRound";
import { conversationRooms, cycleRooms, holds, nearestWithin, outOfRooms, touching } from "./conversationRooms";
import { cardRect } from "../pageGl/conversationFrame";
import { wordsAsLaid } from "./arrowWords";
export { labelBoxes, labelledPart, conversationRooms, outOfRooms };
import type { Drawn, EditorState, Model, Molecule3D } from "../store/types";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { CARD_W, PX } from "../workflow/look";
import { cardHighOf } from "../workflow/kinds";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { ImportedScheme } from "../document";
import { style3dOf } from "../style3dOf";
import type { Style3D } from "../../../../lib/chem/style3d";
import { lookOf, NOTES_MARK_GAP_PX, NOTES_MARK_PX, notesOf, rowAbout, rowAfter, searchCutShort, solidOf } from "./molecule3d";
import { openedAsStack } from "./stacks";
import { greatest } from "../../../../lib/chem/lists";
import { arrowReach } from "../../../../lib/chem/arrowBranches";
import { inkWidth, strokesBounds } from "../../../../lib/chem/ink";
import { shapeExtent } from "../../../../lib/chem/shapeWords";
import { freeOrbitals } from "../../../../lib/chem/relation";
import { bondLinePtOf } from "../../../../lib/chem/shapes";
import { firstTurn } from "./firstTurn";
import { cornersOf } from "./corners";
import { chipsRoom, seenFrame as seenBox, type ChipsAround } from "../workflow/selectionSet";
import { drawnIn } from "./chipsPlace";
import { partsBounds } from "../workflow/parts";
import { boxOf as slideBox } from "../presenting/slides";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { sheetRoom } from "./textSheets";
import { schemeRead } from "./fileDrawn";
import type { ProcessedFileResult } from "./io";
import { boxOf, takenOnPage } from "../chem/blocks3d";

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

/** As `freePlace`, for what comes onto the page by itself: clear of `there` and of the conversations' frames `rooms`, near `at` even where a frame reaches further than the search does. */
export function freeOutside(there: readonly Box[], rooms: readonly Box[], foot: Box, at: Pt, step: number, gap = step, reach = 24): Pt {
  return freePlace([...there, ...rooms], foot, outOfRooms(rooms, foot, at), step, gap, reach);
}

const NONE = new Set<number>();

/**
 * Boxes round all there is on the page, selected or not, each as it is
 * drawn (./extent) - its structures' labels as far as the layout sets their
 * letters (`labelBoxes`, as they are drawn: an NHBoc or a PO3H2 reaches well
 * past its atom), its shapes with all they draw and what lies in them (`shapeRooms`) - a workflow's sets and its steps' cards: a structure put
 * down in a set's frame would be taken as what the set holds
 * (workflow/entries), and one on a step's card would hide it - the circle
 * of each catalytic cycle, and the frames of renders under way, where what
 * they make will land.
 */
/** How wide a molecule's mark of what it says about its data stands beside its top right corner, the gap counted in, and how high (NotesMark3D). */
const NOTES_ROOM = (NOTES_MARK_GAP_PX + NOTES_MARK_PX) * PX;
const NOTES_HIGH = NOTES_MARK_PX * PX;

/**
 * Boxes round what a molecule in 3D shows besides its atoms, as it is seen
 * (`seen`, its atoms' bounds on the page): its frames chip under it, as
 * wide as it is (pageGl/liveChip), and the mark of its notes beside its top right corner (`notesOf`; what it was edited from; its search cut short). A place
 * found clear of its atoms alone was found over these: a TS's notes over
 * the chip of the molecule above it. `around`: what it stands among - one superposed has the chips of them all, given with the first of
 * them, where no drawing lies (workflow/selectionSet `chipsRoom`).
 */
export function shownBeside(m: Molecule3D, seen: Box, style: Style3D, around: ChipsAround = { molecules: [], frames: {}, turns: {}, drawn: () => false }): Box[] {
  const out: Box[] = [];
  const first = m.superposed && around.molecules.find((o) => o.superposed?.id === m.superposed!.id);
  const chips = !first || first.id === m.id ? chipsRoom(m, seen, style, around) : null;
  if (chips) out.push(chips);
  if (notesOf(m, solidOf(m, style), lookOf(m)).length || m.edited || searchCutShort(m.made)) out.push({ x0: seen.x1, x1: seen.x1 + NOTES_ROOM, y0: seen.y1 - NOTES_HIGH, y1: seen.y1 });
  return out;
}

/** What the chips of `st`'s molecules in 3D stand among (`shownBeside`), its drawings' labels reaching as far as `labels`. */
const chipsAround = (st: EditorState, labels: readonly Box[]): ChipsAround => ({ molecules: st.molecules3d, frames: st.frames3d, turns: st.turns3d, drawn: drawnIn(st.model, labels) });

/** `st` without the cycles a thing may stand on (./conversationRooms `cycleRooms`): those round the point `at`, which the person put it at or where what it is made of lies; none given, all of them. */
export const offCycles = (st: EditorState, at?: Pt): EditorState => ({ ...st, cycles: at ? st.cycles.filter((c) => cycleRooms({ cycles: [c] }, at).length) : [] });

/** Each of `st`'s shapes, all it draws: a rectangle or an ellipse with its inside, a line by its own box, brackets with the word at them. */
export const shapeRooms = (st: Pick<EditorState, "shapes" | "model">, style: DrawingStyle): Box[] => {
  const opts = editorLayoutOptions(style);
  return withTheirWords(st.shapes, bracketsSaid(st.shapes, st.model)).map((s) => shapeExtent(s, opts));
};

/** The boxes round all there is on the page (above). `framed`: its shapes by their frames, as they are lined up by (./extent `shapeFrame`), not by all they draw - for the view that shows what came, and for files dropped at a point. */
export function pageBoxes(st: EditorState, style: DrawingStyle, framed = false): Box[] {
  const out = besidesBoxes(
    { ...st, shapes: [], sel: { atoms: NONE, bonds: NONE }, sel3d: NONE, selCaptions: NONE, selArrows: NONE, selPluses: NONE, selPictures: NONE, selPdfs: NONE, selPdfPage: null, selTexts: NONE, selSlides: NONE, selShapes: NONE, selInks: NONE, selCycles: NONE, selPushes: NONE },
    style,
  );
  const labels = labelBoxes(labelledPart(st.model), style);
  out.push(...labels, ...groupBoxes(st.model, style));
  out.push(...(framed ? st.shapes.map(shapeFrame) : shapeRooms(st, style)));
  // (and where renders under way will put what they make: render/renders)
  out.push(...(st.renderFrames ?? []));
  // (a catalytic cycle whole: what comes by itself lies neither on its circle nor in it)
  out.push(...cycleRooms(st));
  for (const b of st.sets ?? []) out.push({ x0: Math.min(b.x0, b.x1), y0: Math.min(b.y0, b.y1), x1: Math.max(b.x0, b.x1), y1: Math.max(b.y0, b.y1) });
  // (each as far as its card closed reaches, as workflow/parts measures them)
  for (const s of st.steps ?? []) out.push({ x0: s.x, y0: s.y - cardHighOf(s.kind), x1: s.x + CARD_W, y1: s.y });
  // (and what each molecule in 3D shows besides its atoms: its frames chip, its notes)
  const style3d = style3dOf(st);
  const around = chipsAround(st, labels);
  for (const m of st.molecules3d) out.push(...shownBeside(m, seenBox(m, style3d, st.turns3d[m.id], st.frames3d[m.id]), style3d, around));
  // (and the chip of each structure that shows its properties)
  out.push(...propertiesBoxes(st, style));
  return out;
}

/**
 * What molecules in 3D made from these drawings keep clear of as they come to
 * rest (chem/besideDrawings `placeBeside`): every structure drawn - each of
 * these drawings as it is drawn, so that what one is made stands clear of
 * the others - each arrow and "+", the molecules in 3D there already as they
 * are seen now, with their chips and notes, the chips of properties, and all else on the page: words,
 * pictures, PDFs, texts, slides, shapes, writing by hand, sets, steps' cards
 * and renders under way.
 */
export function takenBy3d(st: EditorState, style: DrawingStyle, drawings: readonly { atoms: readonly number[]; part: Model }[]): Box[] {
  const style3d = style3dOf(st);
  const around = chipsAround(st, st.molecules3d.some((m) => m.superposed) ? labelBoxes(labelledPart(st.model), style) : []);
  const solids = st.molecules3d.flatMap((m) => {
    const seen = seenBox(m, style3d, st.turns3d[m.id], st.frames3d[m.id]);
    return [seen, ...shownBeside(m, seen, style3d, around)];
  });
  // (words over an arrow in the lines they lie in by it, the arrows counted already)
  const captions = wordsAsLaid(st, editorLayoutOptions(style));
  const own = drawings.map((d) => boxOf(d.part));
  // (nor a cycle one of these drawings stands on or in: what is made of it stands beside it there)
  const cycles = st.cycles.filter((c) => !own.some((b) => touching(cycleRooms({ cycles: [c] }), b, { x: 0, y: 0 })));
  const rest = pageBoxes({ ...st, captions, model: { atoms: [], bonds: [] }, arrows: [], pluses: [], molecules3d: [], cycles }, style);
  // (and the conversations' frames, but one the drawing itself lies in)
  const rooms = conversationRooms(st).filter((r) => !own.some((b) => touching([r], b, { x: 0, y: 0 })));
  return [...takenOnPage(st, drawings.flatMap((d) => d.atoms), solids), ...own, ...rest, ...propertiesBoxes(st, style), ...rooms];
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
  for (const b of [...labelBoxes(labelledPart(result.model), drawingStyle), ...groupBoxes(result.model, drawingStyle)]) take(b.x0 - cx, b.y0 - cy, b.x1 - cx, b.y1 - cy);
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
    for (const p of arrowReach(a)) take(p.x - pad, p.y - pad, p.x + pad, p.y + pad);
  }
  return x0 <= x1 ? { x0, y0, x1, y1 } : { x0: -pad, y0: -pad, x1: pad, y1: pad };
}

/** The room a drawing takes about `at`: its atoms, half a bond round each, and its labels as far as they reach (`labelBoxes`) - and its arrows, "+" signs, words, shapes, writing by hand, orbitals free of it and all else it carries but molecules in 3D (`pointedFoot`), where it has any: all of it one block, as `centredAt` puts it down. `whole`: its shapes with all they draw, the word at brackets too, its slides, and the chips of its properties, as what comes by itself is measured (`roomByItself`). */
export function drawnFoot(model: Drawn, at: Pt, style: DrawingStyle, whole = false): Box {
  const pad = NOMINAL_BOND_LENGTH / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const take = (b: Box) => {
    x0 = Math.min(x0, b.x0 - at.x);
    y0 = Math.min(y0, b.y0 - at.y);
    x1 = Math.max(x1, b.x1 - at.x);
    y1 = Math.max(y1, b.y1 - at.y);
  };
  for (const a of model.atoms) take({ x0: a.x - pad, y0: a.y - pad, x1: a.x + pad, y1: a.y + pad });
  for (const b of [...labelBoxes(labelledPart(model), style), ...groupBoxes(model, style)]) take(b);
  for (const p of model.pluses ?? []) take({ x0: p.x - pad, y0: p.y - pad, x1: p.x + pad, y1: p.y + pad });
  for (const c of model.captions ?? []) take(captionBox(c, editorLayoutOptions(style)));
  for (const b of (model.arrows ?? []).map(arrowBox)) take({ x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad });
  const opts = editorLayoutOptions(style);
  for (const b of whole ? shapeRooms({ shapes: model.shapes ?? [], model }, style) : (model.shapes ?? []).map(shapeFrame)) take(b);
  for (const q of (model.pictures ?? []).flatMap(cornersOf)) take({ x0: q.x, y0: q.y, x1: q.x, y1: q.y });
  for (const o of freeOrbitals(model.relations ?? [])) take(orbitalBox(o, opts));
  for (const k of model.inks ?? []) {
    const b = strokesBounds(k.strokes, inkWidth(k, opts.pointPx ?? 0, bondLinePtOf(opts)) / 2);
    if (b) take(b);
  }
  // (and what else a copy or a record carries: its cycles, PDFs, texts' sheets, sets and steps' cards)
  for (const b of [...cycleRooms(model), ...(model.pdfs ?? []).map(pdfRoom), ...(model.sheets ?? []).map(sheetRoom), model.flow ? partsBounds(model.flow) : null]) if (b) take(b);
  // (its slides where it comes by itself: one put down by hand may reach over a conversation's frame beside it, ./arrivalPlace `sheetPlace`)
  if (whole) for (const s of model.slides ?? []) take(slideBox(s));
  // (and the chips of properties its structures bring with them, as a molecule in 3D its frames chip: `pointedFoot`)
  if (whole) for (const b of propertiesBoxes({ model, captions: model.captions }, style)) take(b);
  return x0 <= x1 ? { x0, y0, x1, y1 } : { x0: -pad, y0: -pad, x1: pad, y1: pad };
}

/** What is in the way of a thing the person asks for at a point: all there is, but slides, shapes and catalytic cycles - or, `off` given, the cycles round that point alone - which a thing may be put on. */
export const standing = (st: EditorState, style: DrawingStyle, off?: Pt): Box[] => pageBoxes(offCycles({ ...st, slides: [], shapes: [] }, off), style);

/**
 * Where a thing whose box is `foot` goes that the person themselves puts at
 * `at` in a conversation's frame - one that holds each of `by`, the points
 * they put it by: there exactly, where the whole of it lies in the frame,
 * off its card, and touches nothing `there`; else moved the least that does
 * so, `gap` clear of what is there and of another conversation's frame. In
 * two frames laid over each other, in both. Null, where no frame holds them
 * all, or it has no room: then the thing goes outside. The frame stays as
 * it is (docs/CONVERSATIONS.md, *The frame is its scope*).
 */
export function roomInFrame(st: Pick<EditorState, "conversations">, foot: Box, at: Pt, by: readonly Pt[], there: () => readonly Box[], gap = NOMINAL_BOND_LENGTH): Pt | null {
  const frames = conversationRooms(st);
  const own = frames.filter((f) => by.every((p) => holds(f, p)));
  if (!own.length) return null;
  const area = own.reduce((u, f) => ({ x0: Math.max(u.x0, f.x0), y0: Math.max(u.y0, f.y0), x1: Math.min(u.x1, f.x1), y1: Math.min(u.y1, f.y1) }));
  const cards = own.flatMap((f) => cardRect(f) ?? []);
  const taken = [...there(), ...frames.filter((f) => !own.includes(f))];
  const whole = at.x + foot.x0 >= area.x0 && at.x + foot.x1 <= area.x1 && at.y + foot.y0 >= area.y0 && at.y + foot.y1 <= area.y1;
  return whole && !touching([...cards, ...taken], foot, at) ? at : nearestWithin(area, cards, taken, gap, foot, at);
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
 * chemist's own hand: a drag, or asked for in it by points of the chemist's
 * own that all lie in it too - where they have the pointer, or the words the
 * drawing is made of (`by`; `roomInFrame`). So are a set's
 * frame, steps' cards and renders under way. A slide is not, nor a shape - a rectangle or an ellipse drawn round
 * things or under them - nor a catalytic cycle's circle: only what stands on
 * or in them is taken, and a drawing asked for there is put there, as
 * anything on the page is (docs/PRESENTING.md).
 */
export function freeRoomFor(st: EditorState, foot: Box, at: Pt, style: DrawingStyle, by: readonly Pt[] = []): Pt {
  const there = standing(st, style);
  const inside = by.length ? roomInFrame(st, foot, at, by, () => there) : null;
  if (inside) return inside;
  return nearestRoom(st, there, foot, at);
}

/** `at` itself where `foot` about it touches nothing `there`, nor a conversation's frame; else the nearest free room, clear by a bond's length. */
function nearestRoom(st: EditorState, there: readonly Box[], foot: Box, at: Pt): Pt {
  const rooms = conversationRooms(st);
  if (!touching([...there, ...rooms], foot, at)) return at;
  return freeOutside(there, rooms, foot, at, NOMINAL_BOND_LENGTH);
}

/**
 * Where a thing goes that comes by itself, nobody having pointed a place for
 * it - a file's drawing opened, whatever is pasted with the pointer off the
 * drawing, a structure typed in Space's field - near `at`, the middle of the
 * view: as one asked for there goes (`freeRoomFor`, `by` too), and clear of
 * the page's shapes, neither on one nor in it. A shape is a place to put a
 * thing only for the person's own hand. A slide is one for this too - but not
 * for what `brings` a slide of its own, a slide copied or a record with one,
 * which goes clear of the slides there as well.
 */
export function roomByItself(st: EditorState, foot: Box, at: Pt, style: DrawingStyle, by: readonly Pt[] = [], brings: Pick<Drawn, "slides"> = {}): Pt {
  const inside = by.length ? roomInFrame(st, foot, at, by, () => standing(st, style)) : null;
  return inside ?? nearestRoom(st, pageBoxes(offCycles(brings.slides?.length ? st : { ...st, slides: [] }), style), foot, at);
}

/**
 * Where a thing goes that the person pastes or drops at `at` - a drawing, a
 * file's, pictures, words, PDFs - with a box `foot` of its own: just there,
 * over what is there too. In a conversation's frame, where that would lay it
 * past a side of the frame or over its card: as one typed there goes
 * (`freeRoomFor`), in the frame where there is room, else outside. Beside a
 * frame, where it would reach into it: likewise, clear of the frame.
 * `bare`: its box where it is found room, where `foot` is that of a row moved
 * along off what lies there already. `by`: where the pointer is, for a thing
 * carried in by another point of it than the one it is put at.
 */
export function pointedPlace(st: EditorState, foot: Box, at: Pt, style: DrawingStyle, bare = foot, by = at): Pt {
  const rooms = conversationRooms(st);
  if (rooms.some((f) => holds(f, by))) {
    const there = roomInFrame(st, foot, at, [by], () => []);
    if (there?.x === at.x && there.y === at.y) return at;
  } else if (!touching(rooms, foot, at)) return at;
  return freeRoomFor(st, bare, at, style, [by]);
}

/** The room `drawn` takes about `at` (`drawnFoot`, `whole` too), its molecules in 3D with it, each as it will first be seen - `whole`, with its frames chip and its notes. */
export function pointedFoot(st: EditorState, drawn: Drawn, at: Pt, style: DrawingStyle, whole = false): Box {
  const style3d = style3dOf(st);
  const solids = (drawn.molecules3d ?? []).flatMap((m) => {
    const seen = seenBox(m as Molecule3D, style3d, m.turn ?? firstTurn(m), m.frame);
    return whole ? [seen, ...shownBeside(m as Molecule3D, seen, style3d)] : [seen];
  });
  const flat = drawnFoot(drawn, at, style, whole);
  return solids.reduce((u, b) => ({ x0: Math.min(u.x0, b.x0 - at.x), y0: Math.min(u.y0, b.y0 - at.y), x1: Math.max(u.x1, b.x1 - at.x), y1: Math.max(u.y1, b.y1 - at.y) }), flat);
}

/**
 * Where what a file brings goes, opened onto `st`'s page near `at` - the
 * middle of the view: in free space (`freePlace`), clear of all there is
 * (`pageBoxes`) by a bond's length, and out of every conversation's frame,
 * `at` inside it or not. `scheme` places its arrow, "+" signs and molecules
 * in 3D about the middle of its atoms. `dropped`: `at` is where the person
 * let the files go, or pasted them, not the view's middle - a frame round
 * it is the one they put them in, where that has room for the whole of it
 * (`roomInFrame`), and so is a catalytic cycle.
 */
export function placeOpened(st: EditorState, result: ProcessedFileResult, scheme: ImportedScheme, at: Pt, drawingStyle: DrawingStyle, dropped = false): Pt & { beyond: boolean } {
  const reach = 24;
  const there = pageBoxes(dropped ? offCycles(st, at) : st, drawingStyle, dropped);
  const foot = footOf(result, scheme, drawingStyle, style3dOf(st));
  const place = (dropped ? roomInFrame(st, foot, at, [at], () => there) : null) ?? freeOutside(there, conversationRooms(st), foot, at, NOMINAL_BOND_LENGTH, NOMINAL_BOND_LENGTH, reach);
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
    ...schemeRead(result, dx, dy),
  };
}
