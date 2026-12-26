/**
 * What the longer row runs into as one more step is put into a scheme
 * (docs/EDITOR-2D.md, *A step put in*, *What it runs into*): another scheme,
 * or words of no scheme, gives way with all that is its own
 * (lib/chem/schemeClear); a table, a picture, a card or a document stays, and
 * is named. What the row lay over already stays as it was, unsaid.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { anyOver, givenWay } from "../../../../lib/chem/schemeClear";
import { LEAST_GAP, type RoomBox, type RowThing } from "../../../../lib/chem/schemeRoom";
import { cardRect } from "../pageGl/conversationCard";
import type { EditorState } from "../store/types";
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
  const page = { ...st, style: st.docStyle } as unknown as Parameters<typeof thingBoxes>[0];
  return [
    ...thingBoxes({ ...page, model: { atoms: [], bonds: [] } } as never, (kind) => kind === "pdf" || kind === "text").map(({ kind, box }) => ({ box, called: kind === "pdf" ? "a PDF" : "a sheet of text" })),
    ...st.steps.map((s) => ({ box: stepBox(s), called: "a card" })),
    ...st.conversations.flatMap((c) => {
      const box = c.wholePage ? null : cardRect(c);
      return box ? [{ box, called: "a card" }] : [];
    }),
  ];
}

/** The things `free` - none of them of the row, or gone with it - in the groups that go as one; `mine`, the names of what is of the row's own scheme. */
function standings(st: EditorState, free: readonly Standing[], held: Standings["stays"], mine: ReadonlySet<string>, { read }: MovedOn, boxes: (t: Standing) => RoomBox): Standings {
  const stays = [...held];
  const drawn: Standing[] = [];
  for (const t of free) {
    const called = t.key.kind === "picture" ? "a picture" : t.key.kind === "caption" && st.captions.some((c) => c.id === t.key.id && c.grid) ? "a table" : mine.has(nameOf(t.key)) ? "another row of it" : null;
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

/** What the page's row, put in its new place, does to what stands there: how far each thing that gives way goes, and what it lies over all the same. */
export type Cleared = { given: { thing: Standing; by: { x: number; y: number } }[]; over: string[] };

/**
 * What gives way to the row, all that is of it `put` where it goes: in the
 * boxes `was` before, all of its scheme. `went`, the names and boxes of what
 * goes of it, `mine` the names of its whole scheme; `kept` where nothing may
 * give way: what is run into is only named.
 */
export function clearedFor(st: EditorState, { arrow, row }: StepPlace, moved: MovedOn, { was, put, went, mine }: { was: readonly RoomBox[]; put: readonly RoomBox[]; went: { names: ReadonlySet<string>; boxes: readonly RoomBox[] }; mine: ReadonlySet<string> }, boxes: (t: Standing) => RoomBox, kept = false): Cleared {
  const { read } = moved;
  const over = new Set(read.over.map(nameOf));
  const middle = { x: arrow.x, y: arrow.y };
  // (what holds the arrow - a frame, a picture behind the scheme - and what is on another slide is not in its way)
  const free = read.things.filter((t) => !went.names.has(nameOf(t.key)) && !over.has(nameOf(t.key)) && !within(t.box, middle) && !read.elsewhere(t.box));
  const held = documents(st);
  // (most steps run into nothing: nothing more is read of the page then)
  const near = (b: RoomBox) => anyOver([{ x0: b.x0 - NEAR, x1: b.x1 + NEAR, y0: b.y0 - NEAR, y1: b.y1 + NEAR }], put);
  if (!free.some((t) => near(t.box) && anyOver([boxes(t)], put)) && !held.some((s) => near(s.box))) return { given: [], over: [] };
  const { gives, stays } = standings(st, free, held, mine, moved, boxes);
  const there = stays.filter((s) => !within(s.box, middle) && !read.elsewhere(s.box) && !anyOver([s.box], s.own ? went.boxes : was));
  const groups = gives.map((g) => ({ ...g, boxes: g.things.map(boxes) })).filter((g) => !anyOver(g.boxes, was));
  const upright = Math.abs(row.u.y) > Math.abs(row.u.x);
  const off = kept ? groups.map(() => 0) : givenWay(put, groups.map((g) => g.boxes), { upright, line: upright ? middle.x : middle.y, gap: LEAST_GAP });
  const by = off.map((d) => (upright ? { x: d, y: 0 } : { x: 0, y: d }));
  const now = groups.map((g, k) => g.boxes.map((b) => ({ x0: b.x0 + by[k].x, x1: b.x1 + by[k].x, y0: b.y0 + by[k].y, y1: b.y1 + by[k].y })));
  const lies = there.filter((s) => anyOver([s.box], put) || groups.some((g, k) => off[k] !== 0 && anyOver([s.box], now[k]) && !anyOver([s.box], g.boxes)));
  return {
    given: groups.flatMap((g, k) => (off[k] ? g.things.map((thing) => ({ thing, by: by[k] })) : [])),
    over: [...new Set([...lies.map((s) => s.called), ...groups.flatMap((g, k) => (anyOver(now[k], put) ? [g.called] : []))])],
  };
}
