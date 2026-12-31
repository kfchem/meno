/**
 * Words on the page changed by no hand where they lie - an undo, a redo, a conversation, a menu, a compound numbered again (docs/LOOK.md,
 * *Motion*): what they say, their size, a colour, bold letters, how they lie. They go over by the rule words of a talk do from slide to
 * slide (presenting/wordsBetween), all in one time, `DURATION.base`, by the same share in every frame: letters both have stand where they
 * stand or go to their new place, size and colour, the rest go as what is new comes; none through the line of the arrow they stand by.
 * Another change on the way goes on from what is drawn. The words are the new ones at once in the document, and at rest are drawn by
 * themselves again (Captions2D). Words written by hand are there as they are typed, and are drawn anew once kept: they come by none of this.
 */
import { useCallback, useRef, useState } from "react";
import { wordsLabelSet, type Words, type WordsMark } from "../../../../lib/chem/captions";
import { MOST_EASED, cellsOf } from "../../../../lib/chem/tableWords";
import { sameTexts, type LabelSet, type LayoutOptions, type TextItem } from "../../../../lib/chem/layout2d";
import type { Arrow } from "../store/types";
import { DURATION, evenly } from "../../../theme/motion";
import { useEditor } from "../store";
import { lettersFrom, lettersOnward, lettersPast, wordsBetween, type Letters } from "../presenting/wordsBetween";
import { useDrawnClock } from "./drawnLayoutContext";
import { usePageSeen } from "./pageSeen";
import { pressHeld } from "./pressHeld";
import { linesPast, type Room } from "./wordsOnWay";

type Pt = { x: number; y: number };
type Laid = Words & { arrow?: number };

const lookOf = ({ from, to, bold, italic, color, script, font }: WordsMark) => (bold || italic || color || script || font ? [[from, to, bold, italic, color, script, font]] : []);
/** Whether two words are written and set the same, wherever they lie and whatever their lines break by: nothing of what their letters are tied to. */
const saidTheSame = (a: Words, b: Words): boolean =>
  a === b || (a.text === b.text && a.size === b.size && (a.align ?? "center") === (b.align ?? "center") && (a.marks === b.marks || JSON.stringify((a.marks ?? []).flatMap(lookOf)) === JSON.stringify((b.marks ?? []).flatMap(lookOf))));
/** Whether two tables have as many rows and columns, or neither is one: rows and columns put in or taken out go by their own way (Captions2D `useCellsOver`). */
const asManyCells = (a: Words, b: Words): boolean => {
  if (!a.grid || !b.grid) return !a.grid && !b.grid;
  const [p, q] = [cellsOf(a.text), cellsOf(b.text)];
  return p.length === q.length && p[0]?.length === q[0]?.length;
};

/** Words as they were last drawn by themselves: what they say, their texts and the place on the page those are about - and, on a way or not, the room they were last drawn in, about their middle `mid`. */
export type WordsStood = { c: Laid; items: readonly TextItem[]; base: Pt; room: Room; mid: Pt };
/** Letters `u` of the way to being the words `c`, about the middle of those. */
type Drawn = { n: number; c: Laid; letters: readonly Letters[]; u: number };
/** Words on their way: `since`, the clock's time as they set out; not yet - their letters still being set -, `before` is drawn, or, none, the words as they stood. */
type Way = Omit<Drawn, "u"> & { since: number | null; before: Drawn | null; room: Room; /** All of it gone: only the words' own letters still to be there. */ over: boolean; /** The typefaces' letters they were measured by. */ fonts: unknown };

/** Letters as they are drawn on a way (`LettersOnWay`): the way's number, `off` from the words' middle; `since`, the clock's time as they set out; before that not seen, but those kept standing as far on as they were (`at`). */
export type AnewLetters = { n: number; letters: readonly Letters[]; off: Pt; since: number | null; at: number | null; ready: () => void; over: () => void };
/** How the words are drawn on their way: by which letters. */
export type WordsAnew = {
  letters: readonly AnewLetters[];
  /** None of them seen yet, the words still drawn by themselves: as they stood. */
  stood: WordsStood | null;
  /** The room they are drawn in, on its way to their own. */
  room: (own: Room) => Room;
};

const SAME = 1e-9;
const rests = (l: Letters) => l.way === "stays" && l.from == null && Math.abs(l.a.x - l.b.x) + Math.abs(l.a.y - l.b.y) + Math.abs(l.a.size - l.b.size) < SAME && l.colors[0] === l.colors[1];
const nothing = () => {};
const HERE: Pt = { x: 0, y: 0 };

/** How far on a way is, 0 to 1, `ms` after it was set out on. */
export const wayGone = (ms: number): number => evenly(ms / (DURATION.base * 1000));

/** The letters of the words `a`, drawn whole, on their way to being `b`, about the middle of those: word by word, or, of more than are eased each on its own, line by line. */
function wayOf(a: Laid, b: Laid, opts: LayoutOptions, set: LabelSet, by: "words" | "letters" = "words"): Letters[] {
  const all = wordsBetween(a, b, opts, set, by);
  return lettersFrom(all.length <= MOST_EASED ? all : wordsBetween(a, b, opts, set, "lines"), { x: a.x - b.x, y: a.y - b.y });
}

/**
 * The way the words `c` are on, or null where they are drawn by themselves. `fonts`, another as the letters of a typeface come in: measured anew. `stood`, how they were last drawn so; `atOnce`, not whole on the
 * page yet: no way begun. `drawn` is told which of their texts are, `own` those they have now, and `rests` asked each time they are given: they
 * are drawn by themselves again once their own are, the way over. `follows`: the room they take is seen, and asked in every frame.
 */
export function useWordsAnew(c: Laid, stood: { readonly current: WordsStood | null }, atOnce: boolean, opts: LayoutOptions, set: LabelSet, fonts: unknown, follows: boolean, arrows: { readonly current: { now: readonly Arrow[]; was: readonly Arrow[] } }): { anew: WordsAnew | null; drawn: (items: readonly TextItem[], own: readonly TextItem[]) => void; rests: (own: readonly TextItem[]) => void } {
  const seen = usePageSeen();
  const pageKey = useEditor((s) => s.pageKey);
  const [now, setNow] = useState({ c, pageKey });
  // (each way by a number of its own, so that its letters are set by themselves)
  const count = useRef(0);
  const [way, setWay] = useState<Way | null>(null);
  const [, setFrame] = useState(0);
  const step = useCallback(() => setFrame((n) => n + 1), []);
  const clock = useDrawnClock(follows && way?.since != null && !way.over, step);
  const uOf = (w: Way) => (w.since == null ? 0 : wayGone(clock.now() - w.since));
  // (their texts as they were last drawn by themselves, seen or not)
  const last = useRef<readonly TextItem[]>([]);
  /** The letters from what is drawn - `from` on a way, or the words as they stood - to `c`, those of `was` last. */
  const lettersTo = (drawn: Drawn | null, from: Laid, arrow: number | undefined): Letters[] => {
    const own = wordsLabelSet(c, set);
    const letters = drawn ? lettersOnward(drawn.letters, drawn.u, wayOf(drawn.c, c, opts, set, "letters"), { x: drawn.c.x - c.x, y: drawn.c.y - c.y }, own, opts.labelColor ?? "black") : wayOf(from, c, opts, set);
    return arrow == null ? letters : lettersPast(letters, linesPast([arrows.current.was, arrows.current.now].map((all) => all.find((a) => a.id === arrow)), c), own);
  };
  let on = way;
  if (now.c !== c || now.pageKey !== pageKey) {
    const was = now.c;
    setNow({ c, pageKey });
    if (now.pageKey !== pageKey || c.font !== was.font || !asManyCells(was, c)) on = null;
    else if (!saidTheSame(was, c)) {
      const from = stood.current;
      const drawn: Drawn | null = on && (on.since == null ? on.before : { n: on.n, c: on.c, letters: on.letters, u: uOf(on) });
      const letters = from && !atOnce && seen() && !pressHeld() ? lettersTo(drawn, from.c, c.arrow ?? was.arrow) : [];
      const goes = letters.length <= 2 * MOST_EASED && !letters.every(rests);
      on = goes && from ? { n: (count.current += 1), c, letters, since: null, before: drawn, over: false, fonts, room: { ...from.room, x: from.room.x + from.mid.x - c.x, y: from.room.y + from.mid.y - c.y } } : null;
    }
  }
  // (the bold of a typeface read since, as wide as it is: not set out yet)
  if (on && on.since == null && on.fonts !== fonts && stood.current) on = { ...on, c, fonts, letters: lettersTo(on.before, stood.current.c, c.arrow) };
  if (on !== way) setWay(on);
  const u = on ? uOf(on) : 1;
  const restsAt = (own: readonly TextItem[]) => {
    if (on?.over && sameTexts(last.current, own)) setWay((w) => (w?.n === on.n ? null : w));
  };
  const drawn = (items: readonly TextItem[], own: readonly TextItem[]) => {
    last.current = items;
    restsAt(own);
  };
  if (!on) return { anew: null, drawn, rests: restsAt };
  const { n, since, before, room } = on;
  const ready = () => setWay((w) => (w?.n === n && w.since == null ? { ...w, since: clock.now(), before: null } : w));
  const ended = () => setWay((w) => (w?.n === n && !w.over ? { ...w, over: true } : w));
  const between = (a: number, b: number) => (u >= 1 ? b : a + (b - a) * u);
  return {
    anew: {
      letters: [
        ...(before ? [{ n: before.n, letters: before.letters, off: { x: before.c.x - c.x, y: before.c.y - c.y }, since: null, at: before.u, ready: nothing, over: nothing }] : []),
        // (words moved on their way, by what they belong to: their letters with them)
        { n, letters: on.letters, off: HERE, since, at: null, ready, over: ended },
      ],
      stood: since == null && !before ? stood.current : null,
      room: (own) => ({ x: between(room.x, own.x), y: between(room.y, own.y), halfW: between(room.halfW, own.halfW), halfH: between(room.halfH, own.halfH) }),
    },
    drawn,
    rests: restsAt,
  };
}
