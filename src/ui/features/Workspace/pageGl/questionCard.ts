/**
 * The card of what a step asks as WebGL draws it (docs/WORKFLOWS.md, *A
 * step that asks*; docs/WORKSPACE.md, *Drawn by WebGL*): its box, its head,
 * each row's words and its choices, shut or open on their answers, the chips
 * that go on to more, and the places that take the pointer. Pure, as
 * `cardFace` and `cardParts` are; the structures, a row's and those offered,
 * are drawn over it by the drawing's own layers (components/CardDrawing2D).
 */
import { COLORS, colourMix } from "../../../theme/colors";
import { POINTED_SHADE } from "../components/selectionShade";
import { answeredLaid, ANSWERS, answersLaid, ASKED, ASKED_W, CHOICE_AT, FOOT, lineWords, PROPOSED, proposedHigh, rowsLaid, soleAnswer, whyLines, type Offered, type ProposedShown, type RowNow } from "../workflow/askedCard";
import { FIGURE, type FigureLaid } from "../workflow/figureAsked";
import { CARD } from "./cardFace";
import type { Rect, Region } from "./hits";
import type { PageIcon } from "./icons";
import type { Shape } from "./shapes";
import { baselineIn, textWidth, wrapText, type PageText } from "./texts";
import { PAGE_PX } from "../utils/pageScale";
import { pagePx } from "./units";

/** The words its shut choices say. */
export const CHOOSE = "Choose...";
/** The chevron on them (pageGl/icons). */
export const CHOOSE_ICON = "chevron-down";

/** A row of it: its place among what came in, from 0, and what is open in it; `there` how present, `out` how far its answers are out, 0 to 1, and what they are; `onPage`, its structure can be shown on the page; `open`, how much taller its open answers make it now, in page px, where `more` is not that beside its figures and its block; `proposed`, what a conversation proposes for it, and `block`, how much of the row that takes now, in page px, under its answers; `line`, how much taller than on one line its answer makes its closed line now (workflow/askedCard `lineOver`). Of a PDF's compounds: the page's own figures over it, and how much of the row they take now, what it is called there, and `several`, structures asked about together, of which none is drawn in the row. */
export type QuestionRow = RowNow & { place: number; said: string; there: number; onPage: boolean; going?: boolean; out?: number; open?: number; offered?: Offered; proposed?: ProposedShown; block?: number; line?: number; figures?: { laid: readonly FigureLaid[]; high: number; called: readonly (string | undefined)[] }; named?: string; several?: true };
/** One answered: the answer it has, by its choice and as its line says it, and, `drawn`, that drawn beside its structure. */
export type AnsweredRow = QuestionRow & { answer: { choice: string; name: string; drawn: boolean } };

/** The card as it is told to be drawn: where its top left is on the page, how many wait of how many, its rows as they stand, how present each is. */
export type QuestionCardOf = {
  key: string;
  x: number;
  y: number;
  /** What is asked, at its head (workflow/asked `ASKED_AS`). */
  asks: string;
  waiting: number;
  of: number;
  /** How far its head is there, 0 to 1: gone where none waits. There, unless said. */
  head?: number;
  /** Its rows, those going among them. */
  rows: readonly QuestionRow[];
  /** How many rows it has room for now, eased as they come and go. */
  count: number;
  /** Of a card that folds up to its head (a set's rows to check): how far it is out from under it, 0 to 1, and how far the chips on to more are there. */
  folds?: { out: number; paged: number };
  /** How many wait of how many, where that is said otherwise than `waiting` of `of` to answer. */
  counted?: string;
  /** The row that answers all: how far it is there, how far its answers are out and how much taller they make it. */
  all: { there: number; more: number; out?: number; offered?: Offered };
  /** Its foot: how far each line is there, 0 to 1 - the answers proposed, so many, kept or discarded all at once; whom its questions may be handed to, that choice opening as a row's does, or whom they are handed to (`with`), how far that is said (`handed`). */
  foot?: { all: { there: number; n: number }; hand: { there: number; handed: number; with: string; more: number; out?: number; offered?: Offered } };
  /** Those answered, `n` of them, under one line at its foot: how far that is there, how far they are out of it, and their rows as those that wait are told - `paged`, how far the chips on to more of them are there, `earlier` and `later` how many. */
  answered?: { there: number; n: number; out: number; rows: readonly AnsweredRow[]; count: number; paged: number; earlier: number; later: number };
  earlier: number;
  later: number;
  /** How pointed at each part is, 0 to 1 and eased by the caller, by its name (`part`). */
  pointed: (part: string) => number;
  /** How far the drawing of an answer has come, 0 to 1 (there, unless said); `null`, it cannot be drawn and is told by its SMILES. */
  drawn?: (choice: string, row: string) => number | null;
  opacity?: number;
  /** On its way out: drawn as it last was, taking nothing. */
  going?: boolean;
};

/** An answer of an open row that is drawn: whose, its SMILES, where its drawing goes and how strong. */
export type AnswerDrawn = { key: string; row: string; choice: string; rect: Rect; opacity: number };

/** The name of the `i`th answer of `row` among what is pointed at (`QuestionCardOf.pointed`). */
export const answerPart = (row: string, i: number): string => `answer${i}:${row}`;

/** The card as drawn: its parts, where it lies, where each row's drawing goes and its choices are - "all", the row that answers all - their top left, in the page's units, and the answers drawn. */
export type QuestionCardDrawn = {
  shapes: Shape[];
  texts: PageText[];
  icons: PageIcon[];
  regions: Region[];
  rect: Rect;
  drawings: Map<string, Rect>;
  /** How strong each row's drawing is. */
  strong: Map<string, number>;
  /** Where each row of choices ends, its left: the unseen buttons laid from there (components/QuestionCard2D `ChoiceButtons`). */
  choices: Map<string, { x: number; y: number }>;
  answers: AnswerDrawn[];
  /** Where each row's figures go. */
  figures: Map<string, Rect[]>;
};

/** The head of a card that folds up to it, by the name of its part. */
export const HEAD = "head";

export const structures = (n: number): string => `${n} structure${n === 1 ? "" : "s"}`;

/** What of the card folds those answered away, and has them out: its part's name, and the beginning of their rows' (`key`), so that one answered and waiting again are two. */
export const ANSWERED = "answered";
export const answeredKey = (key: string): string => `${ANSWERED}-${key}`;
export const answeredSaid = (n: number): string => `${n} answered`;

/** How far over its choices a row's words end, in page px. */
const WORDS_GAP = 4;
/** How tall the foot is now, in page px. */
const footHigh = (f: QuestionCardOf["foot"]): number => (f ? f.all.there * FOOT.line + f.hand.there * FOOT.line + f.hand.more : 0);

export function questionCard(c: QuestionCardOf): QuestionCardDrawn {
  const P = pagePx;
  const o = c.opacity ?? 1;
  const wide = ASKED_W / PAGE_PX;
  const head = c.head ?? 1;
  const had = c.answered;
  // (those answered, the last of the foot: their line, and under it their rows, as far as they are out)
  const hadRows = had ? answeredLaid(had.rows, had.count, had.paged, 0, had.out).high : 0;
  const hadHigh = had ? had.there * (FOOT.line + hadRows) : 0;
  const { out: outNow, paged } = c.folds ?? { out: 1, paged: 0 };
  const { tops, high } = rowsLaid(c.rows, c.count, c.all.there, c.all.more, footHigh(c.foot) + hadHigh + paged * ASKED.more, head, outNow);
  const pad = outNow * ASKED.pad;
  const rect = { x0: c.x, y0: c.y - P(high), x1: c.x + ASKED_W, y1: c.y };
  const shapes: Shape[] = [{ kind: "box", key: `${c.key}:card`, ...rect, radiusPx: CARD.radius, fill: COLORS.background, line: { widthPx: CARD.hair, color: COLORS.hairline }, shadow: CARD.shadow, opacity: o }];
  const texts: PageText[] = [];
  const icons: PageIcon[] = [];
  const regions: Region[] = [{ key: c.key, part: "card", rect, cursor: "default" }];
  const drawings = new Map<string, Rect>();
  const strong = new Map<string, number>();
  const choices = new Map<string, { x: number; y: number }>();
  const answers: AnswerDrawn[] = [];
  const figures = new Map<string, Rect[]>();
  /** A box `w` by `h` page px whose top left is `x` right of and `top` below the card's. */
  const at = (x: number, top: number, w: number, h: number): Rect => ({ x0: c.x + P(x), x1: c.x + P(x + w), y1: c.y - P(top), y0: c.y - P(top + h) });
  const words = (key: string, x: number, top: number, line: number, text: string, sizePx: number, color: string, opacity: number, more?: Partial<PageText>) =>
    texts.push({ key: `${c.key}:${key}`, x: c.x + P(x), y: c.y - P(top + baselineIn(line, sizePx)), anchor: "start", text, sizePx, color, opacity, z: 2, ...more });
  const takes = (part: string, r: Rect, there = 1) => {
    if (there >= 0.5) regions.push({ key: c.key, part, rect: r, z: 1, cursor: "pointer" });
  };

  // its head, set off by a hairline: the warning's sign, what is asked, and how many are to answer
  const textLeft = ASKED.side + CARD.icon + CARD.gap;
  const headWide = wide - textLeft - ASKED.side - (c.folds ? 20 : 0);
  const h = o * Math.max(0, 2 * head - 1);
  if (head > 0) icons.push({ key: `${c.key}:sign`, icon: "warning", x: c.x + P(ASKED.side + CARD.icon / 2), y: c.y - P(ASKED.head / 2), sizePx: CARD.icon, color: COLORS.attention, opacity: h, z: 2 });
  if (head > 0) words("asks", textLeft, (ASKED.head - 36) / 2, CARD.whoLine, c.asks, 13, COLORS.ink, h, { weight: 500, maxWidthPx: headWide });
  if (head > 0) words("count", textLeft, (ASKED.head - 36) / 2 + CARD.whoLine, CARD.line, c.counted ?? `${c.waiting} of ${structures(c.of)} to answer`, 11, COLORS.quiet, h, { maxWidthPx: headWide });
  if (head > 0) shapes.push({ kind: "box", key: `${c.key}:rule`, ...at(0, head * ASKED.head - 1, wide, 1), radiusPx: 0, fill: COLORS.hairline, opacity: h * outNow, z: 1 });
  if (c.folds) {
    icons.push({ key: `${c.key}:${HEAD}:chevron`, icon: CHOOSE_ICON, x: c.x + P(wide - ASKED.side - 8 - 6), y: c.y - P(ASKED.head / 2), sizePx: 12, color: colourMix(COLORS.quiet, COLORS.ink, c.pointed(HEAD)), turn: Math.PI * outNow, opacity: h, z: 2 });
    takes(HEAD, at(0, 0, wide, ASKED.head), h);
  }

  /**
   * A row's choices: one line, its chevron at its end, darker at its edge as
   * it is pointed at or open; and under it the answers, as far as they are
   * out (`room` page px): each box as tall as there is room for, what it
   * holds coming over the second half of that and as strong as the row.
   * `chosen`: the one that is its answer now, as a chosen card is. `sole`:
   * its only answer's name, on the line itself, with nothing to open - a
   * button.
   */
  const choose = (row: string, top: number, opacity: number, room: number, { out = 0, offered, going, line = CHOOSE, over = 0, chosen, sole }: { out?: number; offered?: Offered; going?: boolean; line?: string; over?: number; chosen?: string; sole?: string }) => {
    const part = `choice:${row}`;
    const shut = ASKED.choice + over;
    const box = at(ASKED.side, top, wide - 2 * ASKED.side, shut);
    shapes.push({ kind: "box", key: `${c.key}:${part}`, ...box, radiusPx: 6, fill: COLORS.background, line: { widthPx: CARD.hair, color: colourMix(COLORS.hairline, COLORS.quiet, Math.max(out, c.pointed(part))) }, opacity, z: 1 });
    // (an answer whole, on the lines it needs, those after its first as the room for them comes)
    const lines = chosen != null ? lineWords(line) : [sole ?? line];
    const come = lines.length > 1 ? Math.min(1, over / ((lines.length - 1) * ANSWERS.line)) : 1;
    lines.forEach((text, k) => words(k ? `${part}:${k}` : part, ASKED.side + 8, top + (ASKED.choice - CARD.line) / 2 + k * ANSWERS.line * come, CARD.line, text, 11, chosen != null || sole != null ? COLORS.ink : COLORS.quiet, k ? opacity * come : opacity, { maxWidthPx: wide - 2 * ASKED.side - 8 - (sole != null ? 8 : 20) }));
    if (sole == null) icons.push({ key: `${c.key}:${part}:chevron`, icon: CHOOSE_ICON, x: box.x1 - P(8 + 6), y: (box.y0 + box.y1) / 2, sizePx: 12, color: COLORS.quiet, turn: Math.PI * out, opacity, z: 2 });
    choices.set(row, { x: box.x0, y: box.y0 });
    if (!going) takes(part, box, opacity);
    if (!offered || room <= 0) return;
    answersLaid(offered).forEach((a, i) => {
      const now = Math.min(a.h, room - a.top);
      if (now <= 0) return;
      const key = answerPart(row, i);
      const [x, down] = [ASKED.side + a.x, top + shut + a.top];
      const inside = opacity * Math.min(1, Math.max(0, (2 * now) / a.h - 1));
      shapes.push({ kind: "box", key: `${c.key}:${key}`, ...at(x, down, a.w, now), radiusPx: Math.min(6, now / 2), fill: a.choice === chosen ? COLORS.lightBase : colourMix(COLORS.background, COLORS.ground, c.pointed(key)), line: { widthPx: CARD.hair, color: COLORS.ink }, opacity, z: 1 });
      const come = a.name == null ? (c.drawn?.(a.choice, row) ?? (c.drawn ? null : 1)) : null;
      if (come != null) {
        const side = ANSWERS.side;
        const under = (a.called?.length ?? 0) * ANSWERS.called;
        answers.push({ key: `${row}:${a.choice}`, row, choice: a.choice, rect: at(x + side, down + side + (now - a.h) / 2, a.w - 2 * side, a.h - 2 * side - under), opacity: inside * come });
        a.called?.forEach((text, k) => words(`${key}:called${k ? `:${k}` : ""}`, x + a.w / 2, down + (now + a.h) / 2 - side - under + k * ANSWERS.called, ANSWERS.called, text, ANSWERS.size - 1, COLORS.quiet, inside, { anchor: "middle", maxWidthPx: a.w - 2 * side }));
        return;
      }
      const size = a.name == null ? ANSWERS.size - 1 : ANSWERS.size;
      const line = a.name == null ? ANSWERS.line - 4 : ANSWERS.line;
      const lines = wrapText(a.name ?? a.called?.join(" ") ?? a.choice, size, a.w - 2 * ANSWERS.side);
      const from = down + (now - lines.length * line) / 2;
      lines.forEach(({ text }, k) => words(`${key}:${k}`, x + a.w / 2, from + k * line, line, text, size, COLORS.ink, inside, { anchor: "middle" }));
    });
  };

  /** Words that are pressed, ending at `right` page px: darker as they are pointed at. Where they begin. */
  const press = (part: string, right: number, top: number, high: number, text: string, opacity: number): number => {
    const w = textWidth(text, 11, 500);
    words(part, right - w, top + (high - CARD.line) / 2, CARD.line, text, 11, colourMix(COLORS.quiet, COLORS.ink, c.pointed(part)), opacity, { weight: 500 });
    takes(part, at(right - w - 4, top, w + 8, high), opacity);
    return right - w;
  };
  /** What is proposed for a row, on the light a conversation's changes lie on, as far as it is there: the answer, Keep and Discard beside it, and why under it. */
  const propose = (row: string, top: number, p: ProposedShown, room: number, opacity: number, going?: boolean) => {
    const whole = proposedHigh(p) - PROPOSED.gap;
    const now = Math.min(whole, room - PROPOSED.gap);
    if (now <= 0) return;
    const from = top + PROPOSED.gap;
    const inside = opacity * Math.min(1, Math.max(0, (2 * now) / whole - 1));
    shapes.push({ kind: "box", key: `${c.key}:proposed:${row}`, ...at(ASKED.side, from, wide - 2 * ASKED.side, now), radiusPx: Math.min(6, now / 2), fill: POINTED_SHADE, opacity, z: 1 });
    const x = ASKED.side + PROPOSED.side;
    const inner = from + PROPOSED.side;
    const high = p.choice != null ? PROPOSED.answer : PROPOSED.line;
    if (p.choice == null) words(`proposed:${row}:open`, x, inner, PROPOSED.line, "Left open", PROPOSED.size, COLORS.ink, inside);
    else {
      const come = p.name == null ? (c.drawn ? c.drawn(p.choice, row) : 1) : null;
      if (come != null) answers.push({ key: `proposed:${row}:${p.choice}`, row, choice: p.choice, rect: at(x, inner, PROPOSED.answerW, PROPOSED.answer), opacity: inside * come });
      const keep = going ? null : press(`keep:${row}`, press(`discard:${row}`, wide - x, inner, high, "Discard", inside) - 12, inner, high, "Keep", inside);
      // (its words, over as many lines as they take beside Keep)
      if (come == null) {
        const lines = wrapText(p.name ?? p.choice, PROPOSED.size, Math.max(PROPOSED.answerW, (keep ?? 0) - 8 - x));
        lines.forEach(({ text }, k) => words(k ? `proposed:${row}:answer:${k}` : `proposed:${row}:answer`, x, inner + (high - lines.length * CARD.line) / 2 + k * CARD.line, CARD.line, text, PROPOSED.size, COLORS.ink, inside));
      }
    }
    whyLines(p.why).forEach((text, k) => words(`proposed:${row}:why:${k}`, x, inner + high + k * PROPOSED.line, PROPOSED.line, text, PROPOSED.size, COLORS.quiet, inside));
  };

  /** The chips on to the rows before those shown and after them, side by side in the middle, `of` naming their parts. */
  const others = (of: string, top: number, { earlier, later }: { earlier: number; later: number }, f: number) => {
    const more = [...(earlier > 0 ? [["earlier", `Earlier \u00b7 ${earlier} more`] as const] : []), ...(later > 0 ? [["later", `Later \u00b7 ${later} more`] as const] : [])];
    const widths = more.map(([, t]) => textWidth(t, 11));
    let x = (wide - widths.reduce((sum, w) => sum + w, 0) - 16 * (more.length - 1)) / 2;
    more.forEach(([name, t], i) => {
      const part = `${of}${name}`;
      words(part, x, top + (ASKED.more - CARD.line) / 2, CARD.line, t, 11, colourMix(COLORS.quiet, COLORS.ink, c.pointed(part)), f);
      takes(part, at(x - 4, top, widths[i] + 8, ASKED.more), f);
      x += widths[i] + 16;
    });
  };

  if (c.foot) {
    const { all, hand } = c.foot;
    let top = high - pad - hadHigh - footHigh(c.foot);
    if (all.there > 0) {
      // (gone by half way: the line under it comes up over where it was)
      const f = o * Math.max(0, 2 * all.there - 1);
      words("proposed", ASKED.side, top + (FOOT.box - CARD.line) / 2, CARD.line, `${all.n} answers proposed`, 11, COLORS.ink, f);
      press("keep:all", press("discard:all", wide - ASKED.side, top, FOOT.box, "Discard all", f) - 12, top, FOOT.box, "Keep all", f);
      top += all.there * FOOT.line;
    }
    if (hand.there > 0) {
      const f = o * hand.there;
      if (hand.handed < 1) choose("hand", top, f * (1 - hand.handed), hand.more, { ...hand, line: "Hand to a conversation", going: hand.handed > 0 });
      if (hand.handed > 0) {
        words("handed", ASKED.side, top + (FOOT.box - CARD.line) / 2, CARD.line, `With ${hand.with}`, 11, COLORS.quiet, f * hand.handed);
        press("back", wide - ASKED.side, top, FOOT.box, "Take back", f * hand.handed);
      }
    }
  }
  if (c.all.there > 0) {
    const top = head * ASKED.head + ASKED.pad;
    const f = o * c.all.there;
    words("all", ASKED.side, top, CHOICE_AT.all, `All ${c.waiting} not answered`, 11, COLORS.ink, f);
    choose("all", top + CHOICE_AT.all, f, c.all.more, c.all);
    // (and where more wait than it shows, the way to them at its foot)
    others("", high - pad - hadHigh - footHigh(c.foot) - ASKED.more, c, f);
  }
  if (paged > 0) others("", high - pad - hadHigh - footHigh(c.foot) - ASKED.more, c, o * paged * outNow);
  /** One row, `rowTop` page px down: the figures it is asked beside, its structure's place, what is said of it - or, answered with one that is drawn, that - and its choices. */
  const rowDrawn = (r: QuestionRow & Partial<AnsweredRow>, rowTop: number, f: number) => {
    const over = r.figures?.high ?? 0;
    const top = rowTop + over;
    if (r.figures) {
      figures.set(r.key, r.figures.laid.map((g) => at(ASKED.side + g.x, rowTop + g.top, g.w, g.h)));
      r.figures.laid.forEach((g, i) => {
        const called = r.figures!.called[i];
        if (called) words(`${r.key}:figure:${i}`, ASKED.side + g.x + g.w / 2, rowTop + g.top + g.h, FIGURE.called, called, ANSWERS.size - 1, COLORS.quiet, f, { anchor: "middle" });
      });
    }
    const drawing = at(ASKED.side, top + 4, ASKED.drawingW, ASKED.drawing);
    if (!r.several) drawings.set(r.key, drawing);
    strong.set(r.key, f);
    const x = r.several ? ASKED.side : ASKED.side + ASKED.drawingW + CARD.gap;
    const col = wide - x - ASKED.side;
    // (its number, then what is open in it, whole: on as many lines as that takes, closer where they are many)
    const { answer } = r;
    const said = answer?.drawn ? [] : wrapText(r.said, 11, col);
    // (none of them on the box under it, however many)
    const room = CHOICE_AT.row - WORDS_GAP;
    const line = Math.min(CARD.line, room / (said.length + 1));
    const deep = (said.length + 1) * line;
    const from = top + Math.min((CHOICE_AT.row - deep) / 2, room - deep);
    if (!r.going) regions.push({ key: c.key, part: `row:${r.key}`, rect: at(0, rowTop, wide, ASKED.row + r.more), z: 0.5, cursor: "default" });
    if (answer?.drawn) answers.push({ key: `${r.key}:is`, row: r.key, choice: answer.choice, rect: at(x + ANSWERS.line, top + 4, col - ANSWERS.line, ASKED.drawing), opacity: f * (c.drawn?.(answer.choice, r.key) ?? (c.drawn ? 0 : 1)) });
    words(`${r.key}:place`, x, from, line, r.named ?? String(r.place + 1), 11, COLORS.ink, f, { maxWidthPx: col });
    said.forEach(({ text }, k) => words(`${r.key}:said:${k}`, x, from + (k + 1) * line, line, text, 11, COLORS.quiet, f));
    if (r.onPage && !r.going && !r.several) takes(`show:${r.key}`, drawing, f);
    const block = r.block ?? 0;
    const longer = r.line ?? 0;
    const open = r.open ?? r.more - block - over - longer;
    choose(r.key, top + CHOICE_AT.row, f, open, { ...r, line: undefined, over: longer, ...(answer ? { line: answer.name, chosen: answer.choice } : { sole: soleAnswer(r.offered)?.[1] }) });
    if (r.proposed && block > 0) propose(r.key, top + CHOICE_AT.row + ASKED.choice + longer + open, r.proposed, block, f, r.going);
  };
  for (const r of c.rows) rowDrawn(r, tops.get(r.key)!, o * r.there);
  if (had && had.there > 0) {
    // (its line: how many, its chevron at its end; pressed, their rows come out under it, each once there is room for it)
    const top = high - pad - hadHigh;
    const f = o * Math.max(0, 2 * had.there - 1);
    const line = at(ASKED.side, top, wide - 2 * ASKED.side, FOOT.box);
    words(ANSWERED, ASKED.side, top + (FOOT.box - CARD.line) / 2, CARD.line, answeredSaid(had.n), 11, colourMix(COLORS.quiet, COLORS.ink, Math.max(had.out, c.pointed(ANSWERED))), f, { weight: 500 });
    icons.push({ key: `${c.key}:${ANSWERED}:chevron`, icon: CHOOSE_ICON, x: line.x1 - P(8 + 6), y: (line.y0 + line.y1) / 2, sizePx: 12, color: COLORS.quiet, turn: Math.PI * had.out, opacity: f, z: 2 });
    takes(ANSWERED, line, f);
    if (had.out > 0) {
      const laid = answeredLaid(had.rows, had.count, had.paged, top, had.out);
      const come = (from: number, tall: number) => f * Math.min(1, Math.max(0, (2 * (top + FOOT.line + laid.high - from)) / tall - 1));
      for (const r of had.rows) {
        const from = laid.tops.get(r.key)!;
        rowDrawn({ ...r, going: r.going || had.out < 1 }, from, r.there * come(from, ASKED.row + r.more));
      }
      const chips = top + FOOT.line + laid.whole - ASKED.more;
      if (had.paged > 0) others(`${ANSWERED}-`, chips, had, had.paged * come(chips, ASKED.more));
    }
  }
  return { shapes, texts, icons, regions: c.going ? [] : regions, rect, drawings, strong, choices, answers, figures };
}
