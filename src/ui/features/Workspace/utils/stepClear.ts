/**
 * What the longer row runs into as one more step is put into a scheme
 * (docs/EDITOR-2D.md, *A step put in*, *What it runs into*): another scheme,
 * or words of no scheme, gives way with all that is its own
 * (lib/chem/schemeClear), past a table, a picture, a card or a document in
 * its way: these stay, and are named where the row lies over them. In a
 * slide, a print frame or a column it goes where that has room. What the row
 * lay over already stays as it was, unsaid.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { anyOver, givenWay } from "../../../../lib/chem/schemeClear";
import { LEAST_GAP, type RoomBox, type RowThing } from "../../../../lib/chem/schemeRoom";
import { cardRect } from "../pageGl/conversationFrame";
import type { EditorState } from "../store/types";
import { conversationRooms, nearestWithin } from "./conversationRooms";
import { stepBox } from "./frameAlone";
import { boxGap, BY_IT, middleOf, OVER_IT, within, type MovedOn, type StepPlace, type Thing } from "./stepGoing";
import { thingBoxes } from "./thingBoxes";

type Standing = RowThing<Thing>;
/** How far a structure's labels and words may reach past the box round its atoms. */
const NEAR = 3 * NOMINAL_BOND_LENGTH;
/** What stands on the page as the row grows: `gives`, what may give way, in the groups that go as one; `stays`, what does not, each by what it is called. */
type Standings = { gives: { things: Standing[]; called: string }[]; stays: { box: RoomBox; called: string; /** Of the row's own scheme. */ own?: boolean }[] };

const nameOf = (t: Thing) => `${t.kind} ${t.id}`;

/** The page's things that hold their place: its documents and cards, whole; the pictures and tables among `things` are added to them. */
function documents(st: EditorState): Standings["stays"] {
  const page = { model: { atoms: [], bonds: [] }, pdfs: st.pdfs, texts: st.texts, style: st.docStyle } as unknown as Parameters<typeof thingBoxes>[0];
  return [
    ...thingBoxes(page).map(({ kind, box }) => ({ box, called: kind === "pdf" ? "a PDF" : "a sheet of text" })),
    ...st.steps.map((s) => ({ box: stepBox(s), called: "a card" })),
    ...st.conversations.flatMap((c) => {
      const box = c.wholePage ? null : cardRect(c);
      return box ? [{ box, called: "a card" }] : [];
    }),
  ];
}

const isTable = (st: EditorState, t: Thing) => t.kind === "caption" && st.captions.some((c) => c.id === t.id && !!c.grid);

/**
 * Where a row of a scheme broken into rows may not come to lie: on a picture, a table, a document or a card, nor in a conversation's frame,
 * which nothing goes into by itself - but one that holds the `arrow`, what goes with the row (`went`, by name), and what is on another slide.
 */
export function keepsPlace(st: EditorState, { arrow }: StepPlace, { read }: MovedOn, went: ReadonlySet<string>, boxes: (t: Standing) => RoomBox): RoomBox[] {
  const middle = { x: arrow.x, y: arrow.y };
  const things = read.things.filter((t) => !went.has(nameOf(t.key)) && (t.key.kind === "picture" || isTable(st, t.key))).map(boxes);
  return [...[...documents(st).map((s) => s.box), ...things].filter((b) => !within(b, middle) && !read.elsewhere(b)), ...conversationRooms(st, middle)];
}

/** The things `free` - none of them of the row, or gone with it - in the groups that go as one; `mine`, the names of what is of the row's own scheme. */
function standings(st: EditorState, free: readonly Standing[], held: Standings["stays"], mine: ReadonlySet<string>, { read }: MovedOn, boxes: (t: Standing) => RoomBox): Standings {
  const stays = [...held];
  const drawn: Standing[] = [];
  for (const t of free) {
    const called = t.key.kind === "picture" ? "a picture" : isTable(st, t.key) ? "a table" : mine.has(nameOf(t.key)) ? "another row of it" : null;
    if (called) stays.push({ box: boxes(t), called, own: mine.has(nameOf(t.key)) });
    else drawn.push(t);
  }
  // (which group each is of: a scheme's arrows and compounds by the arrows' sides; then what is by them)
  const group = new Map(drawn.map((t) => [nameOf(t.key), nameOf(t.key)]));
  const join = (names: readonly string[]) => {
    const [first, ...rest] = names.flatMap((n) => group.get(n) ?? []);
    for (const [n, g] of group) if (rest.includes(g)) group.set(n, first);
  };
  const sided = new Set<string>();
  for (const [id, s] of read.sides) {
    const names = [`arrow ${id}`, ...[...s.tail, ...s.heads, ...s.above].map(nameOf)];
    names.forEach((n) => sided.add(n));
    join(names);
  }
  const scheme = drawn.filter((t) => sided.has(nameOf(t.key)) || t.key.kind === "arrow" || t.key.kind === "cycle");
  for (const c of scheme) if (c.key.kind === "cycle") join([c, ...scheme.filter((t) => t.key.kind === "structure" && boxGap(t.box, c.box) < NOMINAL_BOND_LENGTH)].map((t) => nameOf(t.key)));
  const others = read.things.filter((t) => sided.has(nameOf(t.key)));
  for (const t of drawn) {
    if (scheme.includes(t)) continue;
    const m = middleOf(t.box);
    const round = t.key.kind === "shape" ? others.filter((o) => within(t.box, middleOf(o.box))) : [];
    if (round.length) {
      // (one round some of the row's own scheme is met already by what it holds: it stays)
      if (round.every((o) => group.has(nameOf(o.key)))) join([...round, t].map((o) => nameOf(o.key)));
      continue;
    }
    const written = t.key.kind === "structure";
    const near = others.filter((o) => !written || (o.key.kind === "arrow" && ((m.x > o.box.x0 && m.x < o.box.x1) || (m.y > o.box.y0 && m.y < o.box.y1))));
    const by = near.map((o) => ({ o, off: boxGap(o.box, t.box) })).reduce<{ o: Standing; off: number } | null>((best, q) => (best && best.off <= q.off ? best : q), null);
    if (by && by.off < (written ? OVER_IT : BY_IT[t.key.kind === "plus" ? "plus" : "other"]) * NOMINAL_BOND_LENGTH && group.has(nameOf(by.o.key))) join([by.o, t].map((o) => nameOf(o.key)));
  }
  const gives = new Map<string, Standing[]>();
  for (const t of drawn) {
    const g = group.get(nameOf(t.key));
    if (g) gives.set(g, [...(gives.get(g) ?? []), t]);
  }
  const called = (things: readonly Standing[]) => (things.some((t) => t.key.kind === "arrow") ? "another scheme" : things.some((t) => t.key.kind === "structure") ? "a structure" : things.every((t) => t.key.kind === "caption") ? "words" : "a drawing");
  return { gives: [...gives.values()].map((things) => ({ things, called: called(things) })), stays };
}

type Pt = { x: number; y: number };
const shifted = (b: RoomBox, { x, y }: Pt): RoomBox => ({ x0: b.x0 + x, x1: b.x1 + x, y0: b.y0 + y, y1: b.y1 + y });
const round = (boxes: readonly RoomBox[]): RoomBox => ({ x0: Math.min(...boxes.map((b) => b.x0)), y0: Math.min(...boxes.map((b) => b.y0)), x1: Math.max(...boxes.map((b) => b.x1)), y1: Math.max(...boxes.map((b) => b.y1)) });
const EPS = 1e-6;
/** Whether `b` lies whole in `area`. */
export const isIn = (area: RoomBox, b: RoomBox) => b.x0 >= area.x0 - EPS && b.x1 <= area.x1 + EPS && b.y0 >= area.y0 - EPS && b.y1 <= area.y1 + EPS;

/**
 * How far each of `groups` may go for the row `put`, the way to be liked best
 * first: across the row, by no more than clears it (`givenWay`). Where one
 * would leave the `area` it was in by that, before it: what the row runs into
 * to the nearest place there that is clear, all else staying; then only what
 * would leave, to such a place. Clear is a bond from all there is, and of
 * the row's `scheme` from the whole of it - from each thing of it where there
 * is no such place.
 */
export function* waysOut(put: readonly RoomBox[], groups: readonly (readonly RoomBox[])[], scheme: readonly RoomBox[], stays: readonly RoomBox[], area: RoomBox | null, { upright, line }: { upright: boolean; line: number }): Generator<Pt[]> {
  const pushed = givenWay(put, groups, { upright, line, gap: LEAST_GAP, stays: [...scheme, ...stays] }).map((d) => (upright ? { x: d, y: 0 } : { x: 0, y: d }));
  const whole = groups.map(round);
  const gone = area ? whole.flatMap((b, k) => (isIn(area, b) && !isIn(area, shifted(b, pushed[k])) ? [k] : [])) : [];
  if (area && gone.length) {
    const met = groups.flatMap((g, k) => (anyOver(g, put) ? [k] : []));
    /** Those of `going` put where there is room, the others gone as `from` says: null where one finds none. */
    const placed = (going: readonly number[], from: readonly Pt[], its: readonly RoomBox[]): Pt[] | null => {
      const by = [...from];
      const there = [...its, ...stays, ...whole.flatMap((b, k) => (going.includes(k) ? [] : [shifted(b, from[k])]))];
      for (const k of going) {
        const at = isIn(area, whole[k]) ? nearestWithin(area, [], there, LEAST_GAP, whole[k], { x: 0, y: 0 }) : null;
        if (!at) return null;
        by[k] = at;
        there.push(shifted(whole[k], at));
      }
      return by;
    };
    const its = [...put, ...scheme];
    for (const row of [[round(its)], its])
      for (const by of [placed(met, groups.map(() => ({ x: 0, y: 0 })), row), placed(gone, pushed, row)]) if (by) yield by;
  }
  yield pushed;
}

/** What the page's row, put in its new place, does to what stands there: how far each thing that gives way goes, and what it lies over all the same. */
export type Cleared = { given: { thing: Standing; by: Pt }[]; over: string[] };

/**
 * What gives way to the row, all that is of it `put` where it goes: in the
 * boxes `was` before, all of its scheme. `went`, the names and boxes of what
 * goes of it, `mine` the names of its whole scheme; `area`, what there is of
 * the frame it lies in. One way after another (`waysOut`), for the caller to
 * take the first that leaves every arrow read as it was; the last is that
 * nothing gives way, and what is run into is only named.
 */
export function* clearedFor(st: EditorState, { arrow, row }: StepPlace, moved: MovedOn, { was, put, went, mine, area }: { was: readonly RoomBox[]; put: readonly RoomBox[]; went: { names: ReadonlySet<string>; boxes: readonly RoomBox[] }; mine: ReadonlySet<string>; area: RoomBox | null }, boxes: (t: Standing) => RoomBox): Generator<Cleared> {
  const { read } = moved;
  const over = new Set(read.over.map(nameOf));
  const middle = { x: arrow.x, y: arrow.y };
  // (what holds the arrow - a frame, a picture behind the scheme - and what is on another slide is not in its way)
  const free = read.things.filter((t) => !went.names.has(nameOf(t.key)) && !over.has(nameOf(t.key)) && !within(t.box, middle) && !read.elsewhere(t.box));
  const held = documents(st);
  // (most steps run into nothing: nothing more is read of the page then)
  const near = (b: RoomBox) => anyOver([{ x0: b.x0 - NEAR, x1: b.x1 + NEAR, y0: b.y0 - NEAR, y1: b.y1 + NEAR }], put);
  if (!free.some((t) => near(t.box) && anyOver([boxes(t)], put)) && !held.some((s) => near(s.box))) return yield { given: [], over: [] };
  const { gives, stays } = standings(st, free, held, mine, moved, boxes);
  const about = stays.filter((s) => !within(s.box, middle) && !read.elsewhere(s.box));
  const there = about.filter((s) => !anyOver([s.box], s.own ? went.boxes : was));
  const all = gives.map((g) => ({ ...g, boxes: g.things.map(boxes) }));
  const met = (g: (typeof all)[number]) => anyOver(g.boxes, was);
  const groups = all.filter((g) => !met(g));
  // (what the row lay over already keeps its place too, and so does all there is in a conversation's frame, which nothing goes into by itself)
  const keeps = [...about.filter((s) => !s.own).map((s) => s.box), ...all.filter(met).flatMap((g) => g.boxes), ...conversationRooms(st, middle)];
  const upright = Math.abs(row.u.y) > Math.abs(row.u.x);
  const lies = there.filter((s) => anyOver([s.box], put)).map((s) => s.called);
  if (groups.some((g) => anyOver(g.boxes, put)))
    for (const by of waysOut(put, groups.map((g) => g.boxes), about.filter((s) => s.own).map((s) => s.box), keeps, area, { upright, line: upright ? middle.x : middle.y }))
      yield { given: groups.flatMap((g, k) => (by[k].x || by[k].y ? g.things.map((thing) => ({ thing, by: by[k] })) : [])), over: [...new Set(lies)] };
  yield { given: [], over: [...new Set([...lies, ...groups.flatMap((g) => (anyOver(g.boxes, put) ? [g.called] : []))])] };
}
