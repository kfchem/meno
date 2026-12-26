/**
 * One more step put into a scheme (docs/EDITOR-2D.md, *A step put in*): a
 * compound with an arrow of its own at a reaction arrow, everything further
 * along the row moved on by just the room it takes (lib/chem/schemeRoom), all
 * of it one step to undo. The arrow there was keeps its words and its map;
 * the new one is of the same form, with neither. What each arrow leads from
 * and to is read from where things lie, as ever: every side stands as far
 * from its arrow as before.
 */
import { headSides } from "../chem/atomMap";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowLines, headsOf, headBy, reactionsOf } from "../../../../lib/chem/arrowBranches";
import { arrowEnds, stepNumbered } from "../../../../lib/chem/reactionScheme";
import { furtherAlong, halfAt, onRow, roomTaken, rowOfArrow, type RoomBox, type Row, type RowThing } from "../../../../lib/chem/schemeRoom";
import type { WorkspaceDocument } from "../document";
import type { EditorStore } from "../store";
import type { Arrow, Drawn, EditorState } from "../store/types";
import { partToCopy } from "./copyPaste";
import { selectionCarried } from "./dragSelection";
import { noneSelected } from "./guiding";
import { goTogether } from "./lineUpMove";
import { withoutMapsLeft, withMapsTaken } from "./mapsCopied";
import type { OrderedKind } from "./pageOrder";
import { thingBoxes } from "./thingBoxes";
import { drawnStructureBox, structureOf } from "./tiedCaptions";

type Pt = { x: number; y: number };
type Carried = ReturnType<typeof selectionCarried>;

/** Where a step can be put in at an arrow: its row; the arrow straight, as its row has it; and the compounds at its tail, each by its atoms, the first of the row first. */
export type StepPlace = { arrow: Arrow; row: Row; straight: Pick<Arrow, "x" | "y" | "angle" | "length">; tail: number[][]; branched: boolean };

/**
 * Where a step can be put in at the arrow `id`: at a step of a scheme drawn
 * with a compound at one of its ends at least, its line straight. One with
 * several heads by the head whose own line is at `at`; none on the line they
 * share, nor at a line that turns at a corner, which is in no one row.
 */
export function stepPlace(st: EditorState, id: number, at: Pt): StepPlace | null {
  const arrow = st.arrows.find((a) => a.id === id);
  if (!arrow || !stepNumbered(arrow)) return null;
  const branched = headsOf(arrow) > 1;
  const head = branched ? headBy(arrow, at) : 0;
  if (head == null || arrow.corners?.length || (head > 0 && arrow.branches?.[head - 1].corners?.length)) return null;
  const read = headSides(st.model, arrow, st.pluses, st.arrows, st.cycles);
  // (what it goes on from in the row above stands in no row of its own)
  const sides = read.fromAbove ? { ...read, reactants: [] } : read;
  const products = sides.heads.find((h) => h.head === head)?.products ?? [];
  const boxes = (all: readonly number[][]): RoomBox[] => all.flatMap((ids) => drawnStructureBox(st.model, new Set(ids), st.docStyle) ?? []);
  const { x, y, angle, length } = branched ? reactionsOf(st.model, arrow, st.pluses).find((r) => r.head === head)!.arrow : arrow;
  const straight = { x, y, angle, length };
  const from = arrowEnds(arrow).from;
  const next = arrowLines(arrow).line[1];
  const far = Math.hypot(next.x - from.x, next.y - from.y);
  const row = rowOfArrow(straight, boxes(sides.reactants), boxes(products), branched ? { from, u: { x: (next.x - from.x) / far, y: (next.y - from.y) / far } } : undefined);
  if (!row) return null;
  const along = (b: RoomBox) => onRow(row, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }).along;
  const tail = sides.reactants.map((ids) => ({ ids, along: along(boxes([ids])[0]) })).sort((p, q) => p.along - q.along);
  return { arrow, row, straight, tail: tail.map((t) => t.ids), branched };
}

/** The kinds of things that are of a row where they stand in it; documents - PDFs, sheets of text, a workflow's cards - and slides are not. */
const OF_ROW: ReadonlySet<OrderedKind> = new Set<OrderedKind>(["structure", "shape", "caption", "arrow", "plus", "cycle", "picture", "pen", "marker", "orbital"]);

/**
 * What goes on along the row to make room at `place`, as a drag of it would
 * carry it: everything further along, structures with their words and the
 * brackets round them, arrows with the words over them (`on`); and the arrow
 * itself with its words (`arrow`), which go too where the new compound is to
 * stand before them. Worked out once: where each is put, (dx, dy) on, is `at`
 * of it.
 */
export function movedOn(st: EditorState, place: StepPlace): { on: Carried; arrow: Carried } {
  const { arrow, row } = place;
  const page = { model: st.model, shapes: st.shapes, captions: st.captions, arrows: st.arrows, pluses: st.pluses, cycles: st.cycles, inks: st.inks, pictures: st.pictures, pdfs: [], texts: [], molecules3d: [], relations: st.relations, style: st.docStyle } as unknown as WorkspaceDocument;
  // (words that belong to a structure or stand over an arrow go with it, and brackets round atoms go round them: none by itself)
  const tied = new Set(st.captions.filter((c) => c.of || c.arrow != null).map((c) => c.id));
  const round = new Set(st.shapes.filter((s) => s.around).map((s) => s.id));
  const boxes = thingBoxes(page, (kind, id) => OF_ROW.has(kind) && !(kind === "caption" && tied.has(id)) && !(kind === "shape" && round.has(id)) && !(kind === "arrow" && id === arrow.id));
  const things: RowThing<{ kind: OrderedKind | "molecule3d"; id: number }>[] = [
    ...boxes.map(({ kind, id, box }) => ({ key: { kind, id }, box })),
    ...st.molecules3d.map((m) => ({ key: { kind: "molecule3d" as const, id: m.id }, box: { x0: m.at.x, y0: m.at.y, x1: m.at.x, y1: m.at.y } })),
  ];
  const frames = st.slides.map((s) => ({ x0: s.x - s.w / 2, y0: s.y - s.h / 2, x1: s.x + s.w / 2, y1: s.y + s.h / 2 }));
  const on = furtherAlong(row, things, frames);
  const ids = (...kinds: (OrderedKind | "molecule3d")[]) => new Set(on.filter((k) => kinds.includes(k.kind)).map((k) => k.id));
  const atoms = new Set([...ids("structure")].flatMap((id) => [...structureOf(st.model.bonds, id)]));
  const [arrows, pluses, sel3d] = [ids("arrow"), ids("plus"), ids("molecule3d")];
  const captions = new Set([...ids("caption"), ...st.captions.filter((c) => (c.arrow != null && arrows.has(c.arrow)) || (c.of && ("atom" in c.of ? atoms.has(c.of.atom) : sel3d.has((c.of as { molecule: number }).molecule)))).map((c) => c.id)]);
  const wordsOver = new Set(st.captions.filter((c) => c.arrow === arrow.id).map((c) => c.id));
  return {
    on: carriedAlone(st, { sel: { atoms, bonds: new Set() }, sel3d, selArrows: arrows, selPluses: pluses, selCaptions: captions, selShapes: ids("shape"), selPictures: ids("picture"), selInks: ids("pen", "marker"), selCycles: ids("cycle") }),
    arrow: carriedAlone(st, { selArrows: new Set([arrow.id]), selCaptions: wordsOver }),
  };
}

/** What a drag of `sel` carries, and no more: not the arrows, "+" signs and words that happen to lie among it, of another row. */
export function carriedAlone(st: EditorState, sel: Partial<EditorState>): Carried {
  const but = (xs: readonly { id: number }[], mine?: ReadonlySet<number>) => new Set(xs.flatMap((x) => (mine?.has(x.id) ? [] : [x.id])));
  const only: EditorState = { ...noneSelected(st), selFlow: { sets: new Set(), steps: new Set() }, ...sel };
  return selectionCarried(only, { arrows: but(st.arrows, sel.selArrows), pluses: but(st.pluses, sel.selPluses), captions: but(st.captions, sel.selCaptions) });
}

/** An arrow of `a`'s form, look and colour, straight as `at` says: no words, no map, no corners, no other heads. */
export function arrowLike(a: Arrow, at: Pick<Arrow, "x" | "y" | "angle" | "length">): Arrow {
  const { atomMap: _map, corners: _corners, branches: _branches, ...form } = a;
  return { ...form, ...at, id: 0 };
}

/**
 * *Add a reaction step*, at the arrow `id` pointed at `at`: a copy of its starting
 * material past its point - of several, of the first along the arrow - and a
 * new arrow from it on, all further along the row going on together. The copy
 * comes out from where what it is of stands and is left selected, to be
 * changed. Nothing where the arrow has no starting material.
 */
export function addStep(store: EditorStore, id: number, at: Pt, then?: () => void): void {
  const st = store.getState();
  const place = stepPlace(st, id, at);
  const from = place?.tail[0];
  const foot = from && drawnStructureBox(st.model, new Set(from), st.docStyle);
  const copied = from && partToCopy({ ...st.model, relations: st.relations }, { atoms: new Set(from), bonds: new Set() }, null);
  if (!place || !foot || !copied) return;
  const part = { ...withoutMapsLeft(withMapsTaken(copied, st as never, [])), pluses: [], captions: [], shapes: [] };
  putIn(store, place, "head", part, roomTaken(place.row, foot, true), then);
}

/**
 * `part` - one compound, as it is drawn there - put down at `place` with an
 * arrow of its own, and taken from where it is put down to its place as the
 * row makes room: before the words of the arrow there (`side` "tail"), which
 * goes on with all the rest, or after them.
 */
function putIn(store: EditorStore, place: StepPlace, side: "tail" | "head", part: Drawn, { by, compound }: ReturnType<typeof roomTaken>, then?: () => void): void {
  const st = store.getState();
  const { on, arrow } = movedOn(st, place);
  const gesture = `step-${performance.now()}`;
  const framed = st.writing();
  st.pasteModel({ ...part, arrows: [arrowLike(place.arrow, place.straight)] }, undefined, gesture);
  // (the compound is what is selected: its arrow only stands by it)
  store.setState({ selArrows: new Set() });
  const now = store.getState();
  const made = <T extends { id: number }>(xs: readonly T[], had: readonly T[]) => {
    const there = new Set(had.map((x) => x.id));
    return new Set(xs.flatMap((x) => (there.has(x.id) ? [] : [x.id])));
  };
  const own = carriedAlone(now, { selArrows: made(now.arrows, st.arrows) });
  const put = carriedAlone(now, { sel: { atoms: made(now.model.atoms, st.model.atoms), bonds: new Set() }, selCaptions: made(now.captions, st.captions) });
  goTogether(store, gesture, [{ of: on, by }, { of: side === "tail" ? arrow : own, by }, { of: put, by: compound }], framed, then);
}

/** How far to either side of an arrow's line is over it, for a structure carried there: a bond. */
const OVER = NOMINAL_BOND_LENGTH;

/** Whether `p` is over the line of `row`: beside it, between its ends. */
export function overRow(row: Pick<Row, "from" | "u" | "length">, p: Pt): boolean {
  const { along, across } = onRow(row, p);
  return along >= 0 && along <= row.length && Math.abs(across) <= OVER;
}

/** Where a step can be put in at the arrow whose line `p` is over, the one on top first (`stepPlace`); none over none. */
export function placeOver(st: EditorState, p: Pt): StepPlace | null {
  for (const a of [...st.arrows].reverse()) {
    if (Math.hypot(p.x - a.x, p.y - a.y) > a.length + OVER) continue;
    const place = stepPlace(st, a.id, p);
    if (place && overRow(place.row, p)) return place;
  }
  return null;
}

/** The half of the row at `p` a compound goes to: past an arrow's head alone, where it has several. */
export const sideAt = (place: StepPlace, p: Pt): "tail" | "head" => (place.branched ? "head" : halfAt(place.row, p));

/**
 * A structure put down at `p` by a paste or from Quick add: over an
 * arrow's line, a step put in there - on the half `p` is over, before the
 * arrow's words or after them - and true. False anywhere else, and of
 * anything but one structure with its own words: put down as ever, then.
 */
export function stepDropped(store: EditorStore, part: Drawn, p: Pt, then?: () => void): boolean {
  const more = Object.entries(part).some(([k, v]) => !["atoms", "bonds", "relations", "captions"].includes(k) && Array.isArray(v) && v.length > 0);
  if (!part.atoms.length || more || part.flow || part.captions?.some((c) => !c.of) || structureOf(part.bonds, part.atoms[0].id).size !== part.atoms.length) return false;
  const st = store.getState();
  const place = placeOver(st, p);
  const foot = place && drawnStructureBox(part, new Set(part.atoms.map((a) => a.id)), st.docStyle);
  if (!place || !foot) return false;
  putIn(store, place, sideAt(place, p), part, roomTaken(place.row, foot), then);
  return true;
}
