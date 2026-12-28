/**
 * How far everything goes as one more step is put into a scheme
 * (docs/EDITOR-2D.md, *A step put in*, *A full row*): along the row by the
 * room it takes (lib/chem/schemeRoom), and, where the row then no longer fits
 * the slide, print frame or column it lies in, what does not fit on to the
 * next row, its arrow first, what lies below going down by it
 * (lib/chem/schemeRows). Only a row that goes to the right by arrows of one
 * head is broken, and only where every arrow is then read as before.
 */
import { headSides } from "../chem/atomMap";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { headsOf } from "../../../../lib/chem/arrowBranches";
import { wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { arrowEnds, arrowPoints } from "../../../../lib/chem/reactionScheme";
import { LEAST_GAP, roomTaken, type RoomBox, type Row, type RowThing } from "../../../../lib/chem/schemeRoom";
import { rowsFilled, type SchemeRow } from "../../../../lib/chem/schemeRows";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { boxOfFrame, isColumn } from "../presenting/printFrames";
import type { Arrow, Atom, Bond, Caption, EditorState, Slide } from "../store/types";
import { arrowsAsLaid, wordsAsLaid } from "./arrowWords";
import { clearedFor, isIn, keepsPlace } from "./stepClear";
import { boxGap, middleOf, movedOn, partOf, stepPlace, within, type MovedOn, type Part, type StepPlace, type Thing } from "./stepGoing";
import { captionBox } from "./thingBoxes";
import { drawnStructureBox, neighbours, structureOf } from "./tiedCaptions";

type Pt = { x: number; y: number };
/** Before the words of the arrow there, or after them. */
export type Side = "tail" | "head";
/** The compound put in: its atoms and bonds where they are drawn, the box round them, and how far under that its words and its number reach. */
export type PutIn = { atoms: readonly Atom[]; bonds: readonly Bond[]; box: RoomBox; under?: number };
/**
 * The room made for a step, by the side it is put in on: what goes, each part
 * `by` how far (`going`); how far the arrow there was goes with its words
 * (`arrow`), and the new one from where that stands (`made`); the box the
 * compound goes to (`compound`); and what is to be said of it (`said`).
 */
export type StepRoom = { going: { of: Part; by: Record<Side, Pt> }[]; arrow: { of: Part; by: Record<Side, Pt> }; made: Record<Side, Pt>; compound: Record<Side, RoomBox>; parted: MovedOn["parted"]; said: Record<Side, string[]> };

/** How far under a compound's box its own `words` reach, and - where its scheme is `numbered` and it has none - the number it is given. */
export function underIt(st: EditorState, box: RoomBox, words: readonly Caption[], numbered: boolean): number {
  const opts = editorLayoutOptions(styleOf(st.docStyle));
  const low = Math.min(box.y0, ...words.map((c) => c.y - wordsSet(c, opts, labelSetOf(opts)).halfH));
  return box.y0 - low + (numbered && !words.some((c) => c.number) ? 1.6 * opts.fontPx : 0);
}

/** How far apart rows are set where the page has none to go by, and how far at the most, in bonds. */
const [APART, MOST_APART] = [2, 6];
/** Arrows whose middles are no farther apart in height are in one row, as a scheme is read (lib/chem/arrowSides). */
const ONE_ROW = NOMINAL_BOND_LENGTH / 2;
const EPS = 1e-6;
const STAYS: Pt = { x: 0, y: 0 };
const name = (t: Thing) => `${t.kind} ${t.id}`;
const sum = (p: Pt, q: Pt): Pt => ({ x: p.x + q.x, y: p.y + q.y });
const shifted = (b: RoomBox, by: Pt): RoomBox => ({ x0: b.x0 + by.x, x1: b.x1 + by.x, y0: b.y0 + by.y, y1: b.y1 + by.y });
const round = (boxes: readonly RoomBox[]): RoomBox => ({ x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) });
const lineBox = (a: Pick<Arrow, "x" | "y" | "angle" | "length">, by: Pt = STAYS): RoomBox => {
  const { from, to } = arrowEnds(a);
  return shifted(round([from, to].map((p) => ({ x0: p.x, x1: p.x, y0: p.y, y1: p.y }))), by);
};

/** Where everything goes, the compound put in on one side: the page's things by name, the arrow in the first place and the one in the second, the compound's box. */
type Laid = { to: Map<string, { thing: Thing; by: Pt }>; first: Pt; second: Pt; compound: RoomBox; said: string[] };

/** Work done a piece at a time: each piece a few milliseconds on a page of a hundred structures, so that a drag can do one or two in a frame and be drawn on time (./arrowDrop). */
export type Pieces<T = void> = Generator<undefined, T, undefined>;
/** All of `pieces`, one after another. */
export function done<T>(pieces: Pieces<T>): T {
  for (;;) {
    const next = pieces.next();
    if (next.done) return next.value;
  }
}

/** The room for the compound `put` at `place`, for each of `sides`; `level`: as far off the row's line as it is drawn. */
export function stepRoom(st: EditorState, place: StepPlace, put: PutIn, { level = false, sides = ["tail", "head"] }: { level?: boolean; sides?: readonly Side[] } = {}): StepRoom {
  const room = roomWorked(st, place, put, { level });
  for (const side of sides) done(room.half(side));
  return room.known();
}

/**
 * The room for the compound `put` at `place`, one half of the arrow's line
 * worked out by itself (`half`), and what is `known` of it once one is: a
 * half not worked out yet as the other. What both ask of the page is read
 * once; `opts`: what it is drawn by, where that was read of it already.
 */
export function roomWorked(st: EditorState, place: StepPlace, put: PutIn, { level = false, opts = editorLayoutOptions(styleOf(st.docStyle)) }: { level?: boolean; opts?: LayoutOptions } = {}): { half: (side: Side) => Pieces; known: () => StepRoom } {
  const laid = new Map<Side, Laid>();
  let page: { moved: MovedOn; boxes: Boxes; more: number; frame: Slide | null } | undefined;
  function* half(side: Side): Pieces {
    if (laid.has(side)) return;
    if (!page) {
      const moved = movedOn(st, place);
      yield;
      const more = wordsRoom(st, place, opts);
      yield;
      page = { moved, more, boxes: drawnBoxes(st, opts), frame: frameRound(st, place.row) };
    }
    const { moved, boxes, more, frame } = page;
    const cleared = (l: Laid) => outOfTheWay(st, place, put, l, side, moved, boxes, frame);
    // (what goes, as it is drawn: a thing at a time)
    for (const t of moved.read.things) {
      if (!moved.read.on.has(t.key)) continue;
      boxes(t);
      yield;
    }
    const { by, compound } = roomTaken(place.row, put.box, level, side === "head" ? { before: more } : { past: more });
    const plain: Laid = { to: new Map([...moved.read.on].map((thing) => [name(thing), { thing, by }])), first: STAYS, second: by, compound: shifted(put.box, compound), said: [] };
    const edge = frame && pastEdge(frame, place, side, plain, moved, boxes);
    yield;
    if (frame && edge) {
      // (what lies under the rows and is not of the scheme keeps its place, but for what they run into; as far under them as it was, where an arrow would be read otherwise then;
      //  and where it would be so either way with the rows clear of what stays, they stand over that)
      let held = true;
      for (const [asFar, clear] of [[false, true], [true, true], [false, false], [true, false]]) {
        if (!clear && !held) break;
        const inThem = yield* inRows(st, frame, place, side, put, plain, moved, boxes, opts, asFar, clear);
        yield;
        if (clear) held = !!inThem?.held;
        const rows = inThem && (yield* cleared(inThem));
        if (rows && (yield* readAsBefore(st, place, put, rows, moved))) laid.set(side, rows);
        if (!rows || laid.has(side)) break;
      }
      if (!laid.has(side)) laid.set(side, yield* cleared({ ...plain, said: [edge] }));
    } else laid.set(side, yield* cleared(plain));
  }
  const known = (): StepRoom => {
    const [any] = laid;
    const both = <T>(get: (l: Laid, side: Side) => T): Record<Side, T> => {
      const of = (side: Side) => (laid.has(side) ? get(laid.get(side)!, side) : get(any[1], any[0]));
      return { tail: of("tail"), head: of("head") };
    };
    const { moved } = page!;
    const parts = new Map<string, { things: Thing[]; by: Record<Side, Pt> }>();
    for (const [key, { thing }] of new Map([...laid.values()].flatMap((l) => [...l.to]))) {
      const far = both((l) => l.to.get(key)?.by ?? STAYS);
      const alike = [far.tail.x, far.tail.y, far.head.x, far.head.y].map((v) => v.toFixed(6)).join();
      const part = parts.get(alike);
      if (part) part.things.push(thing);
      else parts.set(alike, { things: [thing], by: far });
    }
    return {
      going: [...parts.values()].map((p) => ({ of: partOf(st, moved.read.selOf(p.things)), by: p.by })),
      arrow: { of: moved.arrow, by: both((l, side) => (side === "tail" ? l.second : l.first)) },
      made: both((l, side) => (side === "tail" ? l.first : l.second)),
      compound: both((l) => l.compound),
      parted: moved.parted,
      said: both((l) => l.said),
    };
  };
  return { half, known };
}

/** How much farther than its gaps the arrow at `place` keeps the compound put in, for it to be drawn as long as it is now (./arrowWords), its words on the lines they are on. */
function wordsRoom(st: EditorState, { arrow, row, branched }: StepPlace, opts: LayoutOptions): number {
  if (branched || !st.captions.some((c) => c.arrow === arrow.id)) return 0;
  const drawn = arrowsAsLaid(st, opts).find((a) => a.id === arrow.id)!;
  return drawn.length > arrow.length ? Math.max(0, (drawn.length - arrow.length) / 2 + LEAST_GAP - Math.min(row.headGap, row.tailGap)) : 0;
}

/** The slide, print frame or column the row's arrow lies in: of several, the smallest. */
function frameRound(st: EditorState, row: Row): Slide | null {
  const middle = { x: row.from.x + (row.u.x * row.length) / 2, y: row.from.y + (row.u.y * row.length) / 2 };
  return st.slides.filter((s) => within(boxOfFrame(s), middle)).reduce<Slide | null>((best, s) => (best && best.w * best.h <= s.w * s.h ? best : s), null);
}
/** What there is of a frame to lay a scheme in: a column is as high as what is in it, as far as the next frame under it. */
function areaOf(st: EditorState, frame: Slide): RoomBox {
  const f = boxOfFrame(frame);
  if (!isColumn(frame.paper)) return f;
  return { ...f, y0: Math.max(-Infinity, ...st.slides.filter((s) => s !== frame && s.paper).map(boxOfFrame).filter((b) => b.y1 < f.y0 && b.x0 < f.x1 && f.x0 < b.x1).map((b) => b.y1)), y1: Infinity };
}
const frameSaid = (f: Slide) => (!f.paper ? "slide" : isColumn(f.paper) ? "column" : "print frame");

/** The box round each thing as it is drawn, its own words in it. */
function drawnBoxes(st: EditorState, opts: LayoutOptions): (t: RowThing<Thing>) => RoomBox {
  let read: { words: Map<number, Caption>; lines: Map<number, Arrow>; by: ReturnType<typeof neighbours> } | undefined;
  const known = new Map<string, RoomBox>();
  return ({ key, box }) => {
    const had = known.get(name(key));
    if (had) return had;
    read ??= {
      words: new Map(wordsAsLaid(st, opts).map((c) => [c.id, c])),
      lines: new Map(arrowsAsLaid(st, opts).map((a) => [a.id, a])),
      by: neighbours(st.model.bonds),
    };
    const { words, lines, by } = read;
    const its = (mine: (c: Caption) => boolean) => st.captions.flatMap((c) => (mine(c) ? [captionBox(words.get(c.id)!, opts)] : []));
    let out = box;
    if (key.kind === "arrow") out = round([...arrowPoints(lines.get(key.id)!).map((p) => ({ x0: p.x, x1: p.x, y0: p.y, y1: p.y })), ...its((c) => c.arrow === key.id)]);
    else if (key.kind === "structure") {
      const atoms = structureOf(st.model.bonds, key.id, by);
      out = round([drawnStructureBox(st.model, atoms, st.docStyle) ?? box, ...its((c) => !!c.of && "atom" in c.of && atoms.has(c.of.atom))]);
    }
    known.set(name(key), out);
    return out;
  };
}

type Boxes = ReturnType<typeof drawnBoxes>;

/** What is said of a row that now runs past a side edge of the frame it lies in, one that was in it: null where it does not. */
function pastEdge(frame: Slide, { arrow, straight, row }: StepPlace, side: Side, l: Laid, { read }: MovedOn, boxes: Boxes): string | null {
  const f = boxOfFrame(frame);
  // (a column is as high as what is in it: its sides alone)
  const out = (b: RoomBox) => b.x0 < f.x0 - EPS || b.x1 > f.x1 + EPS || (!isColumn(frame.paper) && Math.abs(row.u.y) > Math.abs(row.u.x) && (b.y0 < f.y0 - EPS || b.y1 > f.y1 + EPS));
  const its = boxes({ key: { kind: "arrow", id: arrow.id }, box: lineBox(arrow) });
  const second = side === "tail" ? shifted(its, l.second) : lineBox(straight, l.second);
  const went = read.things.some((t) => l.to.has(name(t.key)) && !out(boxes(t)) && out(shifted(boxes(t), l.to.get(name(t.key))!.by)));
  return went || out(l.compound) || out(second) ? `The row now runs past the edge of the ${frameSaid(frame)}.` : null;
}

const rightward = (a: Arrow) => headsOf(a) === 1 && !a.corners?.length && Math.cos(a.angle) > 0 && Math.abs(Math.sin(a.angle)) * a.length <= ONE_ROW;
/** Whether what goes on at `place` may be broken into rows: all of it in this one, to the right, by arrows of one head. */
const mayBreak = (st: EditorState, place: StepPlace, { parted, read }: MovedOn) =>
  !place.branched && !parted.length && rightward(place.arrow) && st.arrows.every((a) => ![...read.on].some((t) => t.kind === "arrow" && t.id === a.id) || (rightward(a) && Math.abs(a.y - place.arrow.y) <= ONE_ROW)) && ![...read.on].some((t) => t.kind === "cycle");

/**
 * The step put in with what no longer fits the frame on to the next row
 * (lib/chem/schemeRows `rowsFilled`): null where the row may not be broken so.
 * `clear`: each row filled stands where it lies over nothing that keeps its
 * place (./stepClear `keepsPlace`), in the frame, where it has such a place;
 * `held`: whether there is anything that does.
 * `asFar`: all that lies below in the frame goes down by what the rows over it
 * grew, not the scheme's own rows alone.
 */
function* inRows(st: EditorState, frame: Slide, place: StepPlace, side: Side, put: PutIn, plain: Laid, moved: MovedOn, boxes: Boxes, opts: LayoutOptions, asFar: boolean, clear: boolean): Pieces<(Laid & { held: boolean }) | null> {
  if (!mayBreak(st, place, moved)) return null;
  const { read } = moved;
  const { arrow, straight, row } = place;
  const byName = new Map(read.things.map((t) => [name(t.key), t]));
  const arrowOf = (id: number) => st.arrows.find((a) => a.id === id)!;
  const boxOf = (t: Thing): RoomBox => boxes(byName.get(name(t)) ?? { key: t, box: lineBox(arrowOf(t.id)) });
  const at = (b: RoomBox) => middleOf(b).x;
  const own: Thing = { kind: "arrow", id: arrow.id };
  const inOrder = (all: Iterable<Thing>) => [...all].flatMap((t) => (t.kind === "arrow" ? [arrowOf(t.id)] : [])).sort((p, q) => p.x - q.x);
  /** `things` dealt out to the steps of `arrows`: each to the last whose tail it stands past; before the first, to none (0). */
  const dealt = (things: Iterable<Thing>, arrows: readonly Arrow[]) => {
    const out: Thing[][] = [[], ...arrows.map((): Thing[] => [])];
    for (const t of things) out[t.kind === "arrow" ? arrows.findIndex((a) => a.id === t.id) + 1 : arrows.filter((a) => arrowEnds(a).from.x <= at(byName.get(name(t))!.box)).length].push(t);
    return out;
  };

  // (the row's start: what stands before the step, back along its arrows)
  const kept = new Map(read.sides.get(arrow.id)!.tail.map((t) => [name(t), t]));
  let begun = false;
  for (let grown = true; grown; ) {
    grown = false;
    for (const [id, s] of read.sides) {
      const a = arrowOf(id);
      if (id === arrow.id || kept.has(`arrow ${id}`) || Math.abs(a.y - arrow.y) > ONE_ROW || a.x >= arrow.x || !rightward(a) || !s.heads.some((t) => kept.has(name(t)))) continue;
      for (const t of [{ kind: "arrow" as const, id }, ...s.tail, ...s.heads]) kept.set(name(t), t);
      begun = grown = true;
    }
  }
  const start = [...kept.values()].map(boxOf);
  const further = inOrder(read.on);
  const its = boxOf(own);
  const [firstBox, secondBox] = side === "head" ? [its, lineBox(straight)] : [lineBox(straight), its];
  const members: Thing[][][] = [[[], ...dealt(read.on, further)]];
  const under = { ...plain.compound, y0: plain.compound.y0 - (put.under ?? 0) };
  const whole = round([...start, its, ...[...read.on].map(boxOf)]);
  const steps = members[0].map((of, i) => ({ before: row.tailGap, box: i === 0 ? round([firstBox, under]) : round([...(i === 1 ? [shifted(secondBox, plain.second)] : []), ...of.map((t) => shifted(boxOf(t), plain.second))]) }));
  const rows: SchemeRow[] = [{ y: row.from.y, x: Math.min(...start.map((b) => b.x0), ...(start.length ? [] : [its.x0])), steps, top: whole.y1, bottom: whole.y0, start: Math.min(Infinity, ...start.map((b) => b.y0)) }];

  // (the rows that go on from it, one from the last compound of the other)
  for (let end = read.sides.get(further.length ? further[further.length - 1].id : arrow.id)!.heads; ; ) {
    const next = [...read.sides].find(([, s]) => s.above.some((p) => end.some((t) => name(t) === name(p))));
    if (!next) break;
    const b = arrowOf(next[0]);
    yield;
    const there = stepPlace(st, b.id, b);
    const goes = there && movedOn(st, there);
    // (one that may not be broken is not filled: a row is opened over it)
    if (!there || !goes || !mayBreak(st, there, goes)) break;
    const things: Thing[] = [{ kind: "arrow", id: b.id }, ...goes.read.over, ...goes.read.on];
    const arrows = inOrder(things);
    const of = dealt(things, arrows);
    members.push([[...of[0], ...of[1]], ...of.slice(2)]);
    const boxed = members[members.length - 1].map((all) => round(all.map(boxOf)));
    const all = round(boxed);
    rows.push({ y: b.y, x: boxed[0].x0, steps: boxed.map((box) => ({ box, before: Math.max(row.tailGap, wordsRoom(st, there, opts) + Math.min(there.row.headGap, there.row.tailGap)) })), top: all.y1, bottom: all.y0, start: Infinity });
    end = read.sides.get(arrows[arrows.length - 1].id)!.heads;
  }

  // (what else is in the frame, or of the scheme: under the row, and over it for how far apart its rows are)
  const f = boxOfFrame(frame);
  const mine = new Set([...kept.keys(), name(own), ...read.over.map(name), ...members.flat(2).map(name)]);
  const scheme = connected(read.sides, arrow.id);
  const drawn = (t: RowThing<Thing>) => t.key.kind !== "picture" && !(t.key.kind === "caption" && st.captions.find((c) => c.id === t.key.id)?.grid);
  const others = read.things.filter((t) => !mine.has(name(t.key)) && drawn(t) && !read.elsewhere(t.box) && (within(f, middleOf(t.box)) || scheme.has(name(t.key))));
  const holdsRow = (t: RowThing<Thing>) => t.key.kind === "shape" && [...start, its].some((b) => within(t.box, middleOf(b)));
  const last = rows[rows.length - 1];
  const below = others.filter((t) => middleOf(t.box).y < whole.y0 && !holdsRow(t));
  const over = others.filter((t) => middleOf(t.box).y > whole.y1 && !holdsRow(t));
  const beneath = below.filter((t) => middleOf(t.box).y < last.bottom);
  const hasRow = (some: readonly RowThing<Thing>[]) => some.some((t) => t.key.kind === "arrow");
  const between = rows.length > 1 ? whole.y0 - rows[1].top : hasRow(beneath) ? last.bottom - Math.max(...beneath.map((t) => boxes(t).y1)) : hasRow(over) ? Math.min(...over.map((t) => boxes(t).y0)) - whole.y1 : APART * NOMINAL_BOND_LENGTH;
  const gap = Math.min(Math.max(between, LEAST_GAP), MOST_APART * NOMINAL_BOND_LENGTH);

  const floor = areaOf(st, frame).y0;
  const stays = clear ? keepsPlace(st, place, moved, mine, boxes) : [];
  const filled = rowsFilled(rows, f.x1, gap, begun ? 0 : 1, { stays, floor });
  if (!filled) return null;
  const [first, second] = [filled.steps[0][0], sum(plain.second, filled.steps[0][1])];
  const to: Laid["to"] = new Map();
  members.forEach((row, r) => row.forEach((all, i) => all.forEach((thing) => to.set(name(thing), { thing, by: r === 0 ? sum(plain.second, filled.steps[0][i]) : filled.steps[r][i] }))));
  // (the scheme's rows under a row go down with it, and words, a sign or a mark by a compound or an arrow of the scheme with that)
  const rowThings = [...new Set([...mine, ...scheme])].flatMap((n) => byName.get(n) ?? []).filter((t) => t.key.kind === "structure" || t.key.kind === "arrow");
  for (const t of [...below].sort((p, q) => Number(scheme.has(name(q.key))) - Number(scheme.has(name(p.key))))) {
    const near = ["structure", "arrow", "cycle", "molecule3d"].includes(t.key.kind) ? null : rowThings.map((m) => ({ m, off: boxGap(m.box, t.box) })).reduce<{ m: RowThing<Thing>; off: number } | null>((best, q) => (best && best.off <= q.off ? best : q), null);
    const its = near && near.off < 1.5 * NOMINAL_BOND_LENGTH ? (to.get(name(near.m.key))?.by ?? STAYS) : null;
    const r = rows.reduce((n, q, i) => (middleOf(t.box).y < q.bottom ? i : n), 0);
    const by = its ? (Math.abs(its.y) > EPS ? its : STAYS) : asFar || scheme.has(name(t.key)) ? { x: 0, y: -filled.down[r] } : STAYS;
    if (by.x || by.y) to.set(name(t.key), { thing: t.key, by });
  }
  const compound = shifted(plain.compound, first);
  const low = (b: RoomBox) => b.y0 < floor - EPS;
  const full = low(compound) || [...to.values()].some(({ thing, by }) => !low(boxOf(thing)) && low(shifted(boxOf(thing), by)));
  return { to, first, second, compound, held: stays.length > 0, said: full ? [`The scheme now goes on below the ${isColumn(frame.paper) ? "column, over the frame under it" : `lower edge of the ${frameSaid(frame)}`}.`] : [] };
}

/**
 * `l` with what the row then runs into out of its way (./stepClear): another
 * scheme or free words gone on, in the frame as long as that has room, and
 * what the row lies over all the same said. Where an arrow would then be read
 * otherwise, whichever way they go, nothing gives way, and what is run into
 * is named.
 */
function* outOfTheWay(st: EditorState, place: StepPlace, put: PutIn, l: Laid, side: Side, moved: MovedOn, boxes: Boxes, frame: Slide | null): Pieces<Laid> {
  const { read } = moved;
  const mine = connected(read.sides, place.arrow.id);
  const its = [...read.over, ...read.things.map((t) => t.key).filter((k) => mine.has(name(k)) || l.to.has(name(k)))];
  const byName = new Map(read.things.map((t) => [name(t.key), t]));
  const boxOf = (t: Thing) => boxes(byName.get(name(t))!);
  const own = boxes({ key: { kind: "arrow", id: place.arrow.id }, box: lineBox(place.arrow) });
  const line = lineBox(place.straight);
  const [first, second] = side === "head" ? [own, line] : [line, own];
  const written = side === "head" ? l.first : l.second;
  const all = {
    was: [own, ...its.map(boxOf)],
    put: [shifted(first, l.first), shifted(second, l.second), { ...l.compound, y0: l.compound.y0 - (put.under ?? 0) }, ...read.over.map((t) => shifted(boxOf(t), written)), ...[...l.to.values()].map(({ thing, by }) => shifted(boxOf(thing), by))],
    went: { names: new Set(l.to.keys()), boxes: [own, ...[...l.to.values()].map(({ thing }) => boxOf(thing))] },
    mine,
    area: frame && areaOf(st, frame),
  };
  const saidOf = (over: readonly string[]) => (over.length ? [`The scheme now lies over ${over.length > 1 ? `${over.slice(0, -1).join(", ")} and ${over[over.length - 1]}` : over[0]}.`] : []);
  const parted = new Set(moved.parted.map((p) => p.arrow));
  for (const { given, over } of clearedFor(st, place, moved, all, boxes)) {
    if (!given.length) return over.length ? { ...l, said: [...l.said, ...saidOf(over)] } : l;
    const out: Laid = { ...l, to: new Map([...l.to, ...given.map(({ thing, by }) => [name(thing.key), { thing: thing.key, by }] as const)]) };
    yield;
    if (!(yield* readAsBefore(st, place, put, out, moved, parted))) continue;
    // (what gave way in a frame that has no room for it, and is not in it any more)
    const gone = given.some(({ thing, by }) => all.area && isIn(all.area, boxes(thing)) && !isIn(all.area, shifted(boxes(thing), by)));
    return { ...out, said: [...l.said, ...saidOf(over), ...(gone ? [`What made room for it now goes past the edge of the ${frameSaid(frame!)}.`] : [])] };
  }
  return l;
}

/** The arrows and compounds of the scheme of the arrow `id`, by name: joined to it by a compound at an arrow's side, one after another. */
function connected(sides: MovedOn["read"]["sides"], id: number): Set<string> {
  const out = new Set([`arrow ${id}`]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const [arrow, { tail, heads, above }] of sides) {
      const all = [`arrow ${arrow}`, ...[...tail, ...heads, ...above].map(name)];
      if (!all.some((n) => out.has(n)) || all.every((n) => out.has(n))) continue;
      for (const n of all) out.add(n);
      grown = true;
    }
  }
  return out;
}

/** Whether each arrow, everything gone as `l` says and the step put in, (those `but` aside) has on its sides what it had, but for the step (../chem/atomMap `headSides`). */
function* readAsBefore(st: EditorState, place: StepPlace, put: PutIn, l: Laid, { read }: MovedOn, but: ReadonlySet<number> = new Set()): Pieces<boolean> {
  const next = neighbours(st.model.bonds);
  const far = new Map<number, Pt>();
  for (const { thing, by } of l.to.values()) if (thing.kind === "structure") for (const id of structureOf(st.model.bonds, thing.id, next)) far.set(id, by);
  const goes = <T extends Pt & { id: number }>(kind: Thing["kind"], x: T): T => ({ ...x, ...sum(x, l.to.get(`${kind} ${x.id}`)?.by ?? STAYS) });
  const [id, by] = [(n: number) => -1 - n, { x: l.compound.x0 - put.box.x0, y: l.compound.y0 - put.box.y0 }];
  const model = {
    ...st.model,
    atoms: [...st.model.atoms.map((a) => (far.has(a.id) ? { ...a, ...sum(a, far.get(a.id)!) } : a)), ...put.atoms.map((a) => ({ ...a, id: id(a.id), ...sum(a, by) }))],
    bonds: [...st.model.bonds, ...put.bonds.map((b) => ({ ...b, id: id(b.id), a: id(b.a), b: id(b.b) }))],
  };
  const made: Arrow = { ...place.arrow, ...place.straight, id: -1, ...sum(place.straight, l.second) };
  const arrows = [...st.arrows.map((a) => (a.id === place.arrow.id ? { ...a, ...sum(a, l.first) } : goes("arrow", a))), made];
  const pluses = st.pluses.map((p) => goes("plus", p));
  const cycles = st.cycles.map((c) => goes("cycle", c));
  const step = put.atoms.map((a) => id(a.id));
  const keyOf = (ids: readonly number[]) => [...ids].sort((p, q) => p - q).join();
  const were = (some: readonly Thing[]) => some.flatMap((t) => [...structureOf(st.model.bonds, t.id, next)]);
  const has = (a: Arrow, tail: readonly number[], heads: readonly number[]) => {
    const now = headSides(model, a, pluses, arrows, cycles);
    return keyOf(now.reactants.flat()) === keyOf(tail) && keyOf(now.heads.flatMap((h) => h.products).flat()) === keyOf(heads);
  };
  const asBefore = (a: Arrow) => {
    if (a === made) return has(a, step, were(read.sides.get(place.arrow.id)!.heads));
    const s = read.sides.get(a.id);
    if (!s || but.has(a.id)) return true;
    return has(a, were([...s.tail, ...s.above]), a.id === place.arrow.id ? step : were(s.heads));
  };
  for (const a of arrows) {
    yield;
    if (!asBefore(a)) return false;
  }
  return true;
}
