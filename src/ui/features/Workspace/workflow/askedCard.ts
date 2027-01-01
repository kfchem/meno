/**
 * The card of the questions a step left waiting (components/QuestionCard2D):
 * how large it is, which of its rows it shows and where each lies, apart
 * from how it is drawn (pageGl/questionCard), so that what is put on the
 * page keeps clear of it (workflow/place). Its lengths are in page pixels,
 * as a step's card's are (pageGl/cardFace).
 */
import type { AskedQuestion } from "../store/types";
import { wrapText } from "../pageGl/texts";
import { BETWEEN, CARD_W, GAP, PX } from "./look";

/** How many rows it shows at a time. */
export const ROWS_SHOWN = 3;

/** Its lengths, in page px: its head; the row that answers all; a row - its drawing, so wide, and what is open, then its choices closed; the chips that go on to more; its room above and below, and at its sides. */
export const ASKED = { head: 46, all: 48, row: 84, drawing: 46, drawingW: 104, choice: 24, more: 22, pad: 8, side: 12 } as const;
/** How far below its top a row's choices are: under its drawing; the row's that answers all, under its words. */
export const CHOICE_AT = { row: ASKED.drawing + 8, all: 20 } as const;
/** An open row's answers, two beside each other, in page px: a drawing's height (a pair's, over the width of both, `pair`, and of what a drawing is called under it, `called`), a line of words and the least height of words, their size and the room at their sides, the gap between. */
export const ANSWERS = { drawing: 72, line: 16, words: 24, size: 11, side: 4, gap: 4, called: 12, pair: 96 } as const;

/** How wide it is: wider than its step's card, short of the set the step gives beside it. */
export const ASKED_W = CARD_W + GAP - BETWEEN;
/** How far under its step's card it stands. */
export const ASKED_GAP = BETWEEN / 2;

/** Whether it offers one answer for all that wait: where more wait than it shows. */
export const answersAll = (waiting: number): boolean => waiting > ROWS_SHOWN;

/** What a conversation proposes for a row, as the card shows it under the row's choices: the answer, by its SMILES or its words - none, it left the question open - and why. */
export type ProposedShown = { choice?: string; name?: string; why?: string };
/** Its lengths, in page px: the gap over it, its room inside, how tall its answer is and how wide - a drawing's, beside Keep and Discard -, a line of its words and their size. */
export const PROPOSED = { gap: 4, side: 6, answer: 46, answerW: 112, line: 14, size: 11 } as const;
/** Why it is proposed, in lines as wide as the row. */
export const whyLines = (why: string | undefined): string[] => (why ? wrapText(why, PROPOSED.size, ASKED_W / PX - 2 * ASKED.side - 2 * PROPOSED.side).map((l) => l.text) : []);
/** How tall it is, the gap over it too, in page px. */
export const proposedHigh = (p: ProposedShown): number => PROPOSED.gap + 2 * PROPOSED.side + (p.choice != null ? PROPOSED.answer : PROPOSED.line) + whyLines(p.why).length * PROPOSED.line;

/** A line at the card's foot, in page px: the answers proposed, all at once; and the conversation its questions are handed to. */
export const FOOT = { line: 28, box: 24 } as const;

/** How tall it is with `waiting` questions, every row closed, in the page's units; `more`, what is proposed in the rows it shows and its foot - what is answered, folded - make it taller by, in page px. With none that waits, its foot alone. */
export function askedHigh(waiting: number, more = 0): number {
  const rows = Math.min(waiting, ROWS_SHOWN);
  return ((waiting ? ASKED.head : 0) + (answersAll(waiting) ? ASKED.all + ASKED.more : 0) + rows * ASKED.row + more + 2 * ASKED.pad) * PX;
}

/** The first row it shows, asked to show from `first`: never past the last ones, so that rows answered bring those before them back. */
export const firstShown = (first: number, waiting: number, shown: number = ROWS_SHOWN): number => Math.max(0, Math.min(first, waiting - shown));

/** Where the card of a set's rows to check stands, folded or not: its top left, right of the *To check* port `at` and under what that gives; and how tall it is folded, its head alone. In the page's units. */
export const checkCardAt = (at: { x: number; y: number }): { x: number; y: number } => ({ x: at.x + CHECK_OUT * PX, y: at.y - CHECK_OUT * PX });
export const CHECK_HIGH = ASKED.head * PX;
const CHECK_OUT = 8;

/** How tall each line of an open row's answers is, in page px: `pictures` drawings, then `words`, two beside each other. */
export function answerLines(pictures: number, words: readonly string[]): number[] {
  const wide = (ASKED_W / PX - 2 * ASKED.side - ANSWERS.gap) / 2 - 2 * ANSWERS.side;
  const each = [...Array.from({ length: pictures }, () => ANSWERS.drawing as number), ...words.map((w) => Math.max(ANSWERS.words, wrapText(w, ANSWERS.size, wide).length * ANSWERS.line))];
  return Array.from({ length: Math.ceil(each.length / 2) }, (_, i) => Math.max(each[2 * i], each[2 * i + 1] ?? 0));
}

/** How far a row's choices reach below their closed row, all of them open, in page px. */
export const answersHigh = (lines: readonly number[]): number => lines.reduce((sum, h) => sum + ANSWERS.gap + h, 0);

/** An open row's answers, as they are offered: those to be drawn - each called as `called` says, a stereoisomer nothing; `wide`, one to a line - then those in words; `of`, what is asked, which says what one drawn and called nothing is (asked `drawnNamed`). */
export type Offered = { of?: AskedQuestion["kind"]; pictures: readonly string[]; words: readonly (readonly [choice: string, name: string])[]; called?: readonly string[]; wide?: boolean };
/** The one answer a question offers, in words, where it has no other: its row's line is that answer, pressed at once - nothing to choose among. */
export const soleAnswer = (o: Offered | undefined): readonly [choice: string, name: string] | undefined => (o && !o.pictures.length && o.words.length === 1 ? o.words[0] : undefined);
/** What the closed line of one answered says, whole, on the lines it needs - a map's changes of bonds -, clear of the chevron at its end; and how much taller than on one line that makes its row, in page px. */
export const lineWords = (text: string): string[] => wrapText(text, ANSWERS.size, ASKED_W / PX - 2 * ASKED.side - 28).map((l) => l.text);
export const lineOver = (text: string): number => (lineWords(text).length - 1) * ANSWERS.line;
/** What one drawn is called, on the lines it needs where it has a line of the card to itself - a map's changes of bonds, whole -, else on one. */
const calledOn = (o: Offered, i: number): string[] => {
  const called = o.called?.[i];
  if (called == null) return [];
  return o.wide ? wrapText(called, ANSWERS.size - 1, ASKED_W / PX - 2 * ASKED.side - 2 * ANSWERS.side).map((l) => l.text) : [called];
};
/** How tall each line of them is. */
export const linesOf = (o: Offered): number[] => [...(o.wide ? o.pictures.map((_, i) => ANSWERS.pair + Math.max(0, calledOn(o, i).length - 1) * ANSWERS.called) : []), ...answerLines(o.wide ? 0 : o.pictures.length, o.words.map(([, name]) => name))];

/** Where each answer's box lies, all of them open, in the order they are offered: right of the choices' left edge and below their closed row, in page px. */
export function answersLaid(o: Offered): { choice: string; name?: string; called?: string[]; x: number; top: number; w: number; h: number }[] {
  const lines = linesOf(o);
  const w = (ASKED_W / PX - 2 * ASKED.side - ANSWERS.gap) / 2;
  const each = [...o.pictures.map((choice, i) => ({ choice, ...(o.called ? { called: calledOn(o, i) } : {}) })), ...o.words.map(([choice, name]) => ({ choice, name }))];
  const alone = o.wide ? o.pictures.length : 0;
  return each.map((a, i) => {
    const [line, right] = i < alone ? [i, 0] : [alone + Math.floor((i - alone) / 2), (i - alone) % 2];
    return { ...a, x: right * (w + ANSWERS.gap), top: ANSWERS.gap + answersHigh(lines.slice(0, line)), w: i < alone ? 2 * w + ANSWERS.gap : w, h: lines[line] };
  });
}

/** A row where it is now: its place among those shown - between two while it goes from one to the other - and how much taller its open answers make it, in page px. */
export type RowNow = { key: string; slot: number; more: number };

/** Where rows lie now, down from `from`: each under what is open in those above it, one on its way past another moved by as much of it as it has passed. */
function stacked(now: readonly RowNow[], from: number): Map<string, number> {
  const above = (r: RowNow) => now.reduce((sum, o) => (o === r ? sum : sum + o.more * Math.min(1, Math.max(0, r.slot - o.slot))), 0);
  return new Map(now.map((r) => [r.key, from + r.slot * ASKED.row + above(r)]));
}

/**
 * Where the card's rows lie now, in page px down from its top, and how tall
 * it is: `rows` of them counted, `all` how far the row that answers all is
 * there (0 to 1) and `allMore` how much taller its open answers make it.
 * `foot`: how tall the lines under them all are now. `head`: how far its
 * head is there, gone where none waits. `out`: how far it is out from under
 * its head, one that folds up to that.
 */
export function rowsLaid(now: readonly RowNow[], rows: number, all: number, allMore: number, foot = 0, head = 1, out = 1): { tops: Map<string, number>; high: number } {
  const from = head * ASKED.head + out * ASKED.pad + all * ASKED.all + allMore;
  return {
    tops: stacked(now, from),
    high: from + rows * ASKED.row + now.reduce((sum, r) => sum + r.more, 0) + all * ASKED.more + foot + out * ASKED.pad,
  };
}

/** Those answered, under their one line at the card's foot, `top` page px down: where each row lies, how tall they are all out - `rows` of them counted, `paged`, how far the chips on to more are there -, and how tall now, `out` of the way, 0 to 1. */
export function answeredLaid(now: readonly RowNow[], rows: number, paged: number, top: number, out: number): { tops: Map<string, number>; whole: number; high: number } {
  const whole = rows * ASKED.row + now.reduce((sum, r) => sum + r.more, 0) + paged * ASKED.more;
  return { tops: stacked(now, top + FOOT.line), whole, high: out * whole };
}
