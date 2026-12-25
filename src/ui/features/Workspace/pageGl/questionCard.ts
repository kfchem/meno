/**
 * The card of what a step asks as WebGL draws it (docs/WORKFLOWS.md, *A
 * step that asks*; docs/WORKSPACE.md, *Drawn by WebGL*): its box, its head,
 * each row's words and its choices, shut or open on their answers, the chips
 * that go on to more, and the places that take the pointer. Pure, as
 * `cardFace` and `cardParts` are; the structures, a row's and those offered,
 * are drawn over it by the drawing's own layers (components/CardDrawing2D).
 */
import { COLORS, colourMix } from "../../../theme/colors";
import { ANSWERS, answersLaid, ASKED, ASKED_W, CHOICE_AT, rowsLaid, type Offered, type RowNow } from "../workflow/askedCard";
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

/** The card as it is told to be drawn: where its top left is on the page, how many wait of how many, its rows as they stand, how present each is. */
export type QuestionCardOf = {
  key: string;
  x: number;
  y: number;
  waiting: number;
  of: number;
  /** Its rows, those going among them: `there` how present, `out` how far its answers are out, 0 to 1, and what they are; `onPage`, its structure can be shown on the page. */
  rows: readonly (RowNow & { place: number; said: string; there: number; onPage: boolean; going?: boolean; out?: number; offered?: Offered })[];
  /** How many rows it has room for now, eased as they come and go. */
  count: number;
  /** The row that answers all: how far it is there, how far its answers are out and how much taller they make it. */
  all: { there: number; more: number; out?: number; offered?: Offered };
  earlier: number;
  later: number;
  /** How pointed at each part is, 0 to 1 and eased by the caller, by its name (`part`). */
  pointed: (part: string) => number;
  /** How far the drawing of an answer has come, 0 to 1 (there, unless said); `null`, it cannot be drawn and is told by its SMILES. */
  drawn?: (choice: string) => number | null;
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
  choices: Map<string, { x: number; y: number }>;
  answers: AnswerDrawn[];
};

export const structures = (n: number): string => `${n} structure${n === 1 ? "" : "s"}`;

export function questionCard(c: QuestionCardOf): QuestionCardDrawn {
  const P = pagePx;
  const o = c.opacity ?? 1;
  const wide = ASKED_W / PAGE_PX;
  const { tops, high } = rowsLaid(c.rows, c.count, c.all.there, c.all.more);
  const rect = { x0: c.x, y0: c.y - P(high), x1: c.x + ASKED_W, y1: c.y };
  const shapes: Shape[] = [{ kind: "box", key: `${c.key}:card`, ...rect, radiusPx: CARD.radius, fill: COLORS.background, line: { widthPx: CARD.hair, color: COLORS.hairline }, shadow: CARD.shadow, opacity: o }];
  const texts: PageText[] = [];
  const icons: PageIcon[] = [];
  const regions: Region[] = [{ key: c.key, part: "card", rect, cursor: "default" }];
  const drawings = new Map<string, Rect>();
  const choices = new Map<string, { x: number; y: number }>();
  const answers: AnswerDrawn[] = [];
  /** A box `w` by `h` page px whose top left is `x` right of and `top` below the card's. */
  const at = (x: number, top: number, w: number, h: number): Rect => ({ x0: c.x + P(x), x1: c.x + P(x + w), y1: c.y - P(top), y0: c.y - P(top + h) });
  const words = (key: string, x: number, top: number, line: number, text: string, sizePx: number, color: string, opacity: number, more?: Partial<PageText>) =>
    texts.push({ key: `${c.key}:${key}`, x: c.x + P(x), y: c.y - P(top + baselineIn(line, sizePx)), anchor: "start", text, sizePx, color, opacity, z: 2, ...more });
  const takes = (part: string, r: Rect, there = 1) => {
    if (there >= 0.5) regions.push({ key: c.key, part, rect: r, z: 1, cursor: "pointer" });
  };

  // its head, set off by a hairline: the warning's sign, what is asked, and how many are to answer
  const textLeft = ASKED.side + CARD.icon + CARD.gap;
  const headWide = wide - textLeft - ASKED.side;
  icons.push({ key: `${c.key}:sign`, icon: "warning", x: c.x + P(ASKED.side + CARD.icon / 2), y: c.y - P(ASKED.head / 2), sizePx: CARD.icon, color: COLORS.attention, opacity: o, z: 2 });
  words("asks", textLeft, (ASKED.head - 36) / 2, CARD.whoLine, "Which stereoisomer?", 13, COLORS.ink, o, { weight: 500, maxWidthPx: headWide });
  words("count", textLeft, (ASKED.head - 36) / 2 + CARD.whoLine, CARD.line, `${c.waiting} of ${structures(c.of)} to answer`, 11, COLORS.quiet, o, { maxWidthPx: headWide });
  shapes.push({ kind: "box", key: `${c.key}:rule`, ...at(0, ASKED.head - 1, wide, 1), radiusPx: 0, fill: COLORS.hairline, opacity: o, z: 1 });

  /**
   * A row's choices: one line, its chevron at its end, darker at its edge as
   * it is pointed at or open; and under it the answers, as far as they are
   * out (`room` page px): each box as tall as there is room for, what it
   * holds coming over the second half of that and as strong as the row.
   */
  const choose = (row: string, top: number, opacity: number, room: number, { out = 0, offered, going }: { out?: number; offered?: Offered; going?: boolean }) => {
    const part = `choice:${row}`;
    const box = at(ASKED.side, top, wide - 2 * ASKED.side, ASKED.choice);
    shapes.push({ kind: "box", key: `${c.key}:${part}`, ...box, radiusPx: 6, fill: COLORS.background, line: { widthPx: CARD.hair, color: colourMix(COLORS.hairline, COLORS.quiet, Math.max(out, c.pointed(part))) }, opacity, z: 1 });
    words(part, ASKED.side + 8, top + (ASKED.choice - CARD.line) / 2, CARD.line, CHOOSE, 11, COLORS.quiet, opacity);
    icons.push({ key: `${c.key}:${part}:chevron`, icon: CHOOSE_ICON, x: box.x1 - P(8 + 6), y: (box.y0 + box.y1) / 2, sizePx: 12, color: COLORS.quiet, turn: Math.PI * out, opacity, z: 2 });
    choices.set(row, { x: box.x0, y: box.y1 });
    if (!going) takes(part, box, opacity);
    if (!offered || room <= 0) return;
    answersLaid(offered).forEach((a, i) => {
      const now = Math.min(a.h, room - a.top);
      if (now <= 0) return;
      const key = answerPart(row, i);
      const [x, down] = [ASKED.side + a.x, top + ASKED.choice + a.top];
      const inside = opacity * Math.min(1, Math.max(0, (2 * now) / a.h - 1));
      shapes.push({ kind: "box", key: `${c.key}:${key}`, ...at(x, down, a.w, now), radiusPx: Math.min(6, now / 2), fill: colourMix(COLORS.background, COLORS.ground, c.pointed(key)), line: { widthPx: CARD.hair, color: COLORS.ink }, opacity, z: 1 });
      const come = a.name == null ? (c.drawn?.(a.choice) ?? (c.drawn ? null : 1)) : null;
      if (come != null) {
        const side = ANSWERS.side;
        answers.push({ key: `${row}:${a.choice}`, row, choice: a.choice, rect: at(x + side, down + side + (now - a.h) / 2, a.w - 2 * side, a.h - 2 * side), opacity: inside * come });
        return;
      }
      const size = a.name == null ? ANSWERS.size - 1 : ANSWERS.size;
      const line = a.name == null ? ANSWERS.line - 4 : ANSWERS.line;
      const lines = wrapText(a.name ?? a.choice, size, a.w - 2 * ANSWERS.side);
      const from = down + (now - lines.length * line) / 2;
      lines.forEach(({ text }, k) => words(`${key}:${k}`, x + a.w / 2, from + k * line, line, text, size, COLORS.ink, inside, { anchor: "middle" }));
    });
  };

  if (c.all.there > 0) {
    const top = ASKED.head + ASKED.pad;
    const f = o * c.all.there;
    words("all", ASKED.side, top, CHOICE_AT.all, `All ${c.waiting} not answered`, 11, COLORS.ink, f);
    choose("all", top + CHOICE_AT.all, f, c.all.more, c.all);
    // (and where more wait than it shows, the way to them at its foot)
    const more = [...(c.earlier > 0 ? [["earlier", `Earlier \u00b7 ${c.earlier} more`] as const] : []), ...(c.later > 0 ? [["later", `Later \u00b7 ${c.later} more`] as const] : [])];
    const widths = more.map(([, t]) => textWidth(t, 11));
    let x = (wide - widths.reduce((sum, w) => sum + w, 0) - 16 * (more.length - 1)) / 2;
    const foot = high - ASKED.pad - ASKED.more;
    more.forEach(([part, t], i) => {
      words(part, x, foot + (ASKED.more - CARD.line) / 2, CARD.line, t, 11, colourMix(COLORS.quiet, COLORS.ink, c.pointed(part)), f);
      takes(part, at(x - 4, foot, widths[i] + 8, ASKED.more), f);
      x += widths[i] + 16;
    });
  }
  for (const r of c.rows) {
    const top = tops.get(r.key)!;
    const f = o * r.there;
    const drawing = at(ASKED.side, top + 4, ASKED.drawingW, ASKED.drawing);
    drawings.set(r.key, drawing);
    const x = ASKED.side + ASKED.drawingW + CARD.gap;
    const col = wide - x - ASKED.side;
    // (its number, then what is open in it, whole: on as many lines as that takes, closer where they are many)
    const said = wrapText(r.said, 11, col);
    const line = Math.min(CARD.line, CHOICE_AT.row / (said.length + 1));
    const from = top + (CHOICE_AT.row - (said.length + 1) * line) / 2;
    if (!r.going) regions.push({ key: c.key, part: `row:${r.key}`, rect: at(0, top, wide, ASKED.row + r.more), z: 0.5, cursor: "default" });
    words(`${r.key}:place`, x, from, line, String(r.place + 1), 11, COLORS.ink, f, { maxWidthPx: col });
    said.forEach(({ text }, k) => words(`${r.key}:said:${k}`, x, from + (k + 1) * line, line, text, 11, COLORS.quiet, f));
    if (r.onPage && !r.going) takes(`show:${r.key}`, drawing, f);
    choose(r.key, top + CHOICE_AT.row, f, r.more, r);
  }
  return { shapes, texts, icons, regions: c.going ? [] : regions, rect, drawings, choices, answers };
}
