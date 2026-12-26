/**
 * One more step put into a scheme (docs/EDITOR-2D.md, *A step put in*): a
 * compound with an arrow of its own at a reaction arrow, everything further
 * along the row moved on by just the room it takes (lib/chem/schemeRoom), all
 * of it one step to undo. The arrow there was keeps its words and its map;
 * the new one is of the same form, with neither. What each arrow leads from
 * and to is read from where things lie, as ever: every side stands as far
 * from its arrow as before.
 */
import { useNotices } from "../../../notices";
import { headSides, structuresNamed } from "../chem/atomMap";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowLines, headsOf, headBy, reactionsOf } from "../../../../lib/chem/arrowBranches";
import { boxFromLine } from "../../../../lib/chem/arrowSides";
import { arrowEnds, betweenStructures, stepNumbered } from "../../../../lib/chem/reactionScheme";
import { elsewhereThan, furtherAlong, goneWith, halfAt, onRow, roomTaken, rowOfArrow, type RoomBox, type Row, type RowThing, type StepRead } from "../../../../lib/chem/schemeRoom";
import { styleOf } from "../../../../lib/chem/style";
import type { WorkspaceDocument } from "../document";
import type { EditorStore } from "../store";
import type { Arrow, Drawn, EditorState } from "../store/types";
import { partToCopy } from "./copyPaste";
import { carriedByCycle, cycleThings } from "./cycles";
import { selectionCarried } from "./dragSelection";
import { noneSelected } from "./guiding";
import { goTogether } from "./lineUpMove";
import { withoutMapsLeft, withMapsTaken } from "./mapsCopied";
import type { OrderedKind } from "./pageOrder";
import { thingBoxes } from "./thingBoxes";
import { drawnStructureBox, neighbours, structureOf } from "./tiedCaptions";

type Pt = { x: number; y: number };
type Carried = ReturnType<typeof selectionCarried>;

/** Where a step can be put in at an arrow: its row; the arrow straight, as its row has it; and the compounds at its tail, each by its atoms, the first of the row first. */
export type StepPlace = { arrow: Arrow; row: Row; straight: Pick<Arrow, "x" | "y" | "angle" | "length">; tail: number[][]; branched: boolean; head: number };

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
  return { arrow, row, straight, tail: tail.map((t) => t.ids), branched, head };
}

/** The kinds of things that are of a row where they stand in it; documents - PDFs, sheets of text, a workflow's cards - and slides are not. */
const OF_ROW: ReadonlySet<OrderedKind> = new Set<OrderedKind>(["structure", "shape", "caption", "arrow", "plus", "cycle", "picture", "pen", "marker", "orbital"]);

type Thing = { kind: OrderedKind | "molecule3d"; id: number };

/** What goes on (`on`), and the arrow a step is put in at with its words (`arrow`); and the arrows that then have one of their compounds gone on and another not (`parted`), each compound by its atoms. */
export type MovedOn = { on: Carried; arrow: Carried; parted: Parted[] };
type Parted = { arrow: number; stay: number[][]; go: number[][] };

/**
 * What goes on along the row to make room at `place`, as a drag of it would
 * carry it: everything further along, structures with their words and the
 * brackets round them, arrows with the words over them - and what the sides
 * of those arrows hold in whatever row it lies, with what is by it
 * (`withTheirs`) - all of it `on`; and the arrow
 * itself with its words (`arrow`), which go too where the new compound is to
 * stand before them. Worked out once: where each is put, (dx, dy) on, is `at`
 * of it.
 */
export function movedOn(st: EditorState, place: StepPlace): MovedOn {
  const { arrow, row } = place;
  // (words that belong to a structure or stand over an arrow go with it, and brackets round atoms go round them: none by itself)
  const free = st.captions.filter((c) => !c.of && c.arrow == null);
  const shapes = st.shapes.filter((s) => !s.around);
  const page = { model: st.model, shapes, captions: free, arrows: st.arrows, pluses: st.pluses, cycles: st.cycles, inks: st.inks, pictures: st.pictures, pdfs: [], texts: [], molecules3d: [], relations: st.relations, style: st.docStyle } as unknown as WorkspaceDocument;
  const boxes = thingBoxes(page, (kind, id) => OF_ROW.has(kind) && !(kind === "arrow" && id === arrow.id));
  const things: RowThing<Thing>[] = [
    ...boxes.map(({ kind, id, box }) => ({ key: { kind, id }, box })),
    ...st.molecules3d.map((m) => ({ key: { kind: "molecule3d" as const, id: m.id }, box: { x0: m.at.x, y0: m.at.y, x1: m.at.x, y1: m.at.y } })),
  ];
  const by = neighbours(st.model.bonds);
  const atomsOf = (id: number) => [...structureOf(st.model.bonds, id, by)];
  const frames = st.slides.map((s) => ({ x0: s.x - s.w / 2, y0: s.y - s.h / 2, x1: s.x + s.w / 2, y1: s.y + s.h / 2 }));
  const { on, over, parted } = withTheirs(st, place, things, new Set(furtherAlong(row, things, frames)), elsewhereThan(row, frames), atomsOf);
  const ids = (...kinds: Thing["kind"][]) => new Set([...on].filter((k) => kinds.includes(k.kind)).map((k) => k.id));
  const atoms = new Set([...ids("structure")].flatMap(atomsOf));
  const [arrows, pluses, sel3d] = [ids("arrow"), ids("plus"), ids("molecule3d")];
  const captions = new Set([...ids("caption"), ...st.captions.filter((c) => (c.arrow != null && arrows.has(c.arrow)) || (c.of && ("atom" in c.of ? atoms.has(c.of.atom) : sel3d.has((c.of as { molecule: number }).molecule)))).map((c) => c.id)]);
  const wordsOver = new Set(st.captions.filter((c) => c.arrow === arrow.id).map((c) => c.id));
  return {
    on: carriedAlone(st, { sel: { atoms, bonds: new Set() }, sel3d, selArrows: arrows, selPluses: pluses, selCaptions: captions, selShapes: ids("shape"), selPictures: ids("picture"), selInks: ids("pen", "marker"), selCycles: ids("cycle") }),
    arrow: carriedAlone(st, { sel: { atoms: new Set(over.flatMap(atomsOf)), bonds: new Set() }, selArrows: new Set([arrow.id]), selCaptions: wordsOver }),
    parted,
  };
}

/** How near a compound or an arrow of another row what goes with it lies, in bonds: a "+" sign, as far as one joins two compounds; anything else, a yield or a name written by hand. */
const BY_IT = { plus: 2.5, other: 1.5 };
/** How near an arrow's line a structure is written over or under it: in bonds (as lib/chem/arrowSides takes a reagent). */
const OVER_IT = 5;

/**
 * What lies further along the row (`along`, of `things`) with all that the
 * page's arrows ask to go with it, whatever row it lies in, for each arrow to
 * have on its sides what it had (lib/chem/schemeRoom `goneWith`), its sides
 * read as an atom map reads them. What stands at the tail of the arrow at
 * `place`, or past another head of it, holds its place, and so does what is
 * `elsewhere`, on another slide. With an arrow go the structures written over
 * it, and with what goes in another row what lies by it and by nothing nearer
 * - words, "+" signs, marks - and a frame round nothing but what goes.
 */
function withTheirs(st: EditorState, place: StepPlace, things: readonly RowThing<Thing>[], along: ReadonlySet<Thing>, elsewhere: (box: RoomBox) => boolean, atomsOf: (id: number) => number[]): { on: Set<Thing>; /** The structures written over the arrow at `place`. */ over: number[]; parted: MovedOn["parted"] } {
  const drawn = things.filter((t) => t.key.kind === "structure");
  const which = new Map(drawn.flatMap((t, k) => atomsOf(t.key.id).map((id) => [id, k] as const)));
  const keyed = (all: readonly (readonly number[])[]) => [...new Set(all.flat().flatMap((id) => which.get(id) ?? []))];
  const sides = (a: Arrow) => headSides(st.model, a, st.pluses, st.arrows, st.cycles);
  const steps = st.arrows
    .filter((a) => a.id !== place.arrow.id && betweenStructures(a))
    .map((a) => ({ a, read: sides(a) }))
    // (what a row goes on from in the row above is that row's)
    .map(({ a, read }) => ({ arrow: a.id, tail: read.fromAbove ? [] : keyed(read.reactants), heads: keyed(read.heads.flatMap((h) => h.products)) }));
  const own = sides(place.arrow);
  const past = keyed(own.heads.filter((h) => h.head === place.head).flatMap((h) => h.products));
  const stays = new Set([...keyed([...own.reactants, ...own.heads.filter((h) => h.head !== place.head).flatMap((h) => h.products)]), ...drawn.flatMap((t, k) => (elsewhere(t.box) ? [k] : []))]);
  const onThem = st.cycles.length ? cycleThings(st.model, st.captions, styleOf(st.docStyle), st.cycles) : [];
  const cycles = new Map(st.cycles.map((c) => [c.id, keyed([carriedByCycle(c, onThem).atoms])]));
  const inRow = { arrows: new Set([...along].flatMap((k) => (k.kind === "arrow" ? [k.id] : []))), compounds: new Set([...past, ...drawn.flatMap((t, k) => (along.has(t.key) ? [k] : []))]) };
  const { arrows, compounds, parted } = goneWith(steps, inRow, stays, (k) => onRow(place.row, middleOf(drawn[k].box)).along > place.row.length, [...cycles.values()]);

  const goes = ({ kind, id }: Thing, k = -1) => (kind === "structure" ? compounds.has(k) : kind === "arrow" ? arrows.has(id) : kind === "cycle" ? !!cycles.get(id)?.some((c) => compounds.has(c)) : false);
  const on = new Set([...along].filter((k) => k.kind !== "structure"));
  for (const t of things) if (goes(t.key, t.key.kind === "structure" ? which.get(t.key.id) : -1)) on.add(t.key);

  const sided = new Set([...steps.flatMap((s) => [...s.tail, ...s.heads]), ...past, ...stays].map((k) => drawn[k].key));
  const over = withWhatIsBy(st, place, things.filter((t) => !elsewhere(t.box)), along, on, sided);
  const named = (of: readonly number[]) => of.map((k) => atomsOf(drawn[k].key.id));
  const partedBy = ({ arrow, tail, heads }: StepRead): Parted => {
    // (those at the one end that stayed, and those at the other that went)
    const [stay, go] = tail.length && tail.every((k) => compounds.has(k)) ? [heads, tail] : [tail, heads];
    const some = (of: readonly number[], went: boolean) => named((of.some((k) => compounds.has(k) === went) ? of : [...tail, ...heads]).filter((k) => compounds.has(k) === went));
    return { arrow, stay: some(stay, false), go: some(go, true) };
  };
  return { on, over, parted: parted.map(partedBy) };
}

/**
 * To what goes on (`on`, added to in place) what is on no arrow's side (not `sided`) and by what goes: the structures written over an
 * arrow, and outside the row (`along`) the words, "+" signs, marks and frames of what goes there. The structures written over the arrow
 * at `place` itself, which go where it goes, are given back.
 */
function withWhatIsBy(st: EditorState, place: StepPlace, things: readonly RowThing<Thing>[], along: ReadonlySet<Thing>, on: Set<Thing>, sided: ReadonlySet<Thing>): number[] {
  const drawn = things.filter((t) => t.key.kind === "structure");
  const went = new Set([...on].flatMap((k) => (k.kind === "arrow" ? [k.id] : [])));
  /** Each arrow's straight stretches, a branch's too. */
  const lines = st.arrows.flatMap((a) => [arrowLines(a).line, ...arrowLines(a).branches].flatMap((pts) => pts.slice(1).map((to, i) => ({ id: a.id, from: pts[i], to }))));
  type By = { arrow?: number; key?: Thing; off: number };
  const nearer = (p: By, q: By) => (q.off < p.off ? q : p);
  /** The arrow a structure is written over or under: the nearest of those it lies along. */
  const writtenOver = (b: RoomBox) => {
    const m = middleOf(b);
    const beside = lines.filter(({ from, to }) => {
      const t = (m.x - from.x) * (to.x - from.x) + (m.y - from.y) * (to.y - from.y);
      return t >= 0 && t <= (to.x - from.x) ** 2 + (to.y - from.y) ** 2;
    });
    return beside.map(({ id, from, to }): By => ({ arrow: id, off: boxFromLine(b, from, to) })).reduce(nearer, { off: OVER_IT * NOMINAL_BOND_LENGTH }).arrow;
  };
  const nearest = (b: RoomBox) => [...drawn.map((t): By => ({ key: t.key, off: boxGap(b, t.box) })), ...lines.map(({ id, from, to }): By => ({ arrow: id, off: boxFromLine(b, from, to) }))].reduce(nearer);
  const inRow = new Set([...along].flatMap((k) => (k.kind === "arrow" ? [k.id] : [])));
  const far = ({ key, arrow }: Pick<By, "key" | "arrow">) => (key ? on.has(key) && !along.has(key) : went.has(arrow!) && !inRow.has(arrow!));
  const beyondRow = [...on].some((key) => far({ key }));
  const over: number[] = [];
  for (const { key, box } of things) {
    if (on.has(key) || sided.has(key) || key.kind === "arrow" || key.kind === "cycle") continue;
    if (key.kind === "structure") {
      const by = writtenOver(box);
      if (by === place.arrow.id) over.push(key.id);
      else if (by != null && went.has(by)) on.add(key);
    } else if (beyondRow) {
      const round = drawn.filter((m) => within(box, middleOf(m.box)));
      const by = nearest(box);
      if (round.length ? round.every((m) => on.has(m.key)) && round.some((m) => far(m)) : far(by) && by.off < BY_IT[key.kind === "plus" ? "plus" : "other"] * NOMINAL_BOND_LENGTH) on.add(key);
    }
  }
  return over;
}

/** What is said as a step is put in, once: the compounds that went on without another at their arrow. Nothing, where every arrow has what it had. */
export function sayStep(st: EditorState, { parted }: Pick<MovedOn, "parted">): void {
  const said = parted.map(({ stay, go }) => `${structuresNamed(st.model, go)} went on with the row, and ${structuresNamed(st.model, stay)} stayed. Drag the arrow between them so that it reaches both again.`);
  if (said.length) useNotices.getState().show({ id: "step-put-in", title: "Reaction step added", text: said.join(" ") });
}

const middleOf = (b: RoomBox): Pt => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
const within = (b: RoomBox, p: Pt) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
const boxGap = (p: RoomBox, q: RoomBox) => Math.hypot(Math.max(0, q.x0 - p.x1, p.x0 - q.x1), Math.max(0, q.y0 - p.y1, p.y0 - q.y1));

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
  const moved = movedOn(st, place);
  const { on, arrow } = moved;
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
  sayStep(st, moved);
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
