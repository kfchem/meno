/**
 * A step's card, shut, as WebGL draws it (docs/WORKSPACE.md, *Drawn by
 * WebGL*): who does it with the icon of what it does, what it does and how,
 * its state in words and an icon - a log's last line under them, a thin bar
 * of how far its jobs are - at every zoom, scaled with the page; its inputs' names beside it, where it takes more
 * than one. Laid out in page pixels as its HTML laid itself out
 * (workflow/StepCard), so that the one opened over it - HTML still - takes
 * its place unseen.
 */
import { colourHex, colourMix, COLORS, rgbOf } from "../../../theme/colors";
import { EXIT_NAME_RISE } from "../workflow/exitNames";
import { CARD_H, CARD_W, INPUT_NAME_OUT, PORT_STEP, portDown, PX } from "../workflow/look";
import type { CardOnWay, CardSaid, PartWay } from "./cardWay";
import type { Region } from "./hits";
import type { PageIcon } from "./icons";
import type { PageTipAt } from "./PagePlaced";
import type { Shape } from "./shapes";
import { baselineIn, fitted, textWidth, wrapText, type PageText } from "./texts";
import { pagePx } from "./units";
import { countsOnly, LEFT_WITH, reasonCut } from "../../../../lib/whyCounted";

/** Its lengths, in page px, as its HTML has them: its width and least height; its room inside (px-3 pt-2 pb-2.5), its icon column and the gap after it; its lines; the bar; the big icons, shut small. */
export const CARD = {
  w: CARD_W / PX,
  h: CARD_H / PX,
  hair: 1,
  side: 12,
  top: 8,
  bottom: 10,
  icon: 16,
  gap: 8,
  whoLine: 20,
  line: 16,
  stateTop: 6,
  stateIcon: 14,
  bar: 3,
  barTop: 6,
  radius: 12,
  big: 28,
  bigState: 24,
  bigGap: 12,
  shadow: { blurPx: 2, offsetYPx: 1, alpha: 0.05 },
} as const;

/** How wide its words' column is, in page px: beside its icons, inside its padding and hair. */
export const WORDS_COL = CARD.w - 2 * CARD.hair - 2 * CARD.side - CARD.icon - CARD.gap;

/** A state's tone: quiet (grey), Meno's colour (done, running), or attention (failed, refused). */
export type CardTone = "quiet" | "base" | "attention";
export const TONE: Record<CardTone, string> = { quiet: COLORS.quiet, base: COLORS.base, attention: COLORS.attention };

/** A colour's channels as shares (0..1), as a card's eased values take them: a share a whole unit of time, so that a change of colour takes one. */
export const shares = (hex: string): [number, number, number] => rgbOf(hex).map((v) => v / 255) as [number, number, number];
/** The colour of channels given as shares. */
export const ofShares = (r: number, g: number, b: number) => colourHex(r * 255, g * 255, b * 255);
/** A card's edge, `chosen` of the way (0..1) from its hairline to the accent. */
export const edgeColour = (chosen: number) => colourMix(COLORS.hairline, COLORS.base, chosen);

/** What a card says, shut, and how it stands (Workflow2D, from what StepCard is told). */
export type CardFaceOf = {
  key: string;
  /** Its top left on the page (the step's `x`, `y`). */
  x: number;
  y: number;
  /** The icon of what it does (workflow/icons `StepIcon`). */
  icon: string;
  who: string;
  /** What it does and how. */
  summary: string;
  /** Its state: its icon (pageGl/icons: running, done, waiting, failed, stopped) - turning while it runs - its words and their tone. */
  state: { icon?: string; turning?: boolean; text: string; tone: CardTone; clock?: { since: number; words: string } };
  /** What its log says last, while it runs. */
  said?: string;
  /** What it says is Meno's own words, not a line of a program's log: set in the card's own face, not a monospaced one. */
  saidInWords?: true;
  /** How far its jobs are, as a share, while it runs. */
  progress?: number;
  /** Its state's colour as it eases from one tone to the next (Workflow2D): its tone's, where none is given. */
  toneColour?: string;
  /** Its edge's colour as it eases as the card is chosen or let go (Workflow2D): the accent where chosen, the hairline else, where none is given. */
  lineColour?: string;
  /** What its run said by name, in the tip as its state is pointed at. */
  named?: string;
  selected: boolean;
  /** Its inputs' names, beside their ports, where it takes more than one. */
  inputs: readonly string[];
  /** Where each of those ports stands (workflow/kinds `inputPlace`): down its left, one under another, where not given. */
  inputPlaces?: readonly { k: number; right: boolean }[];
  /** How much further out each of those names ends, in page px, past the count of the wires into it (workflow/look `countRoom`), as it eases: none where not given. */
  inputRooms?: readonly number[];
  /** How tall it is at least, in page px: as its kind's ports make it (workflow/kinds `cardHighOf`) - `CARD.h` where none is given. */
  high?: number;
  /** Its words going over to others, and its height with them (./cardWay): none, where it is as it is to be. */
  way?: CardOnWay;
  opacity?: number;
  z?: number;
};

/** `text` in at most `most` lines `maxPx` wide, the last cut with an ellipsis where more would follow (CSS's line-clamp); laid by `wrap`, words by default. */
export function clamped(text: string, sizePx: number, maxPx: number, most: number, wrap: (text: string, sizePx: number, maxPx: number) => string[] = wordLines): string[] {
  const lines = wrap(text, sizePx, maxPx);
  if (lines.length <= most) return lines.length ? lines : [""];
  const kept = lines.slice(0, most);
  kept[most - 1] = fitted(`${kept[most - 1]} ${lines.slice(most).join(" ")}`, sizePx, 400, maxPx);
  return kept;
}

/** How many lines a step's state has at the least room for: beside its log's last line and its bar, while it runs. */
export const STATE_LINES = 2;

/**
 * A step's state on its card: the whole line where two lines hold it; else, where all that failed failed for one reason, that reason
 * cut with an ellipsis to what two lines hold (lib/whyCounted `reasonCut`); else the same line with its whys in parentheses left out,
 * its counts only (`countsOnly`), on as many lines as it needs, `most` at most - so that a count, or a molecule named, is read on the
 * card. Its tip says it whole.
 */
export function stateLines(text: string, maxPx: number, most: number = STATE_LINES): string[] {
  const fits = (said: string) => partLines(said, 11, maxPx).length <= STATE_LINES;
  const cut = reasonCut(text, fits);
  return clamped(fits(cut) ? cut : countsOnly(cut), 11, maxPx, most, partLines);
}

/** Words in lines no wider than `maxPx`, broken after any space (texts `wrapText`). */
const wordLines = (text: string, sizePx: number, maxPx: number): string[] => wrapText(text, sizePx, maxPx).map((l) => l.text);

/**
 * A step's line in lines no wider than `maxPx`, broken only between its parts (joined by " · "; the dot at the end of
 * the line, or where it does not fit there, at the start of the next), so that a count stays with its words: "rest 1",
 * "2 of 3 entries kept", a time. A part wider than a line by itself runs on and breaks among its own words, as
 * `wordLines` lays it - or `inside` does. The words are those of `text`, nothing put in.
 */
export function partLines(text: string, sizePx: number, maxPx: number, inside: (text: string, sizePx: number, maxPx: number) => string[] = wordLines): string[] {
  const parts = text.split(" \u00b7 ");
  const lines: string[] = [];
  let line = "";
  parts.forEach((p, i) => {
    const part = i < parts.length - 1 ? `${p} \u00b7` : p;
    const on = line ? `${line} ${part}` : part;
    if (textWidth(on, sizePx) <= maxPx + 1e-6) return void (line = on);
    // (the part fits, its dot not: the dot starts the next line, as CSS lays a space's break)
    if (part !== p && textWidth(line ? `${line} ${p}` : p, sizePx) <= maxPx + 1e-6) {
      lines.push(line ? `${line} ${p}` : p);
      return void (line = "\u00b7");
    }
    // (a part that fits a line by itself starts the next; one wider than a line - or than a line with its dot - runs on where it is, broken among its words)
    const alone = line !== "\u00b7" && textWidth(part, sizePx) <= maxPx + 1e-6;
    const laid = alone ? [...(line ? [line] : []), part] : inside(on, sizePx, maxPx);
    lines.push(...laid.slice(0, -1));
    line = laid[laid.length - 1] ?? "";
  });
  if (line) lines.push(line);
  return lines;
}

/**
 * Words in lines no wider than `maxPx`, broken only after the commas of a list ("too many bonds, no electrons") or a
 * part's dot, so that each of its items stays whole; an item wider than a line by itself runs on and breaks among its
 * own words.
 */
export function listLines(text: string, sizePx: number, maxPx: number): string[] {
  const lines: string[] = [];
  let line = "";
  text.split(/(?<=[,\u00b7]) /).forEach((item) => {
    const on = line ? `${line} ${item}` : item;
    if (textWidth(on, sizePx) <= maxPx + 1e-6) return void (line = on);
    const laid = line && textWidth(item, sizePx) <= maxPx + 1e-6 ? [line, item] : wordLines(on, sizePx, maxPx);
    lines.push(...laid.slice(0, -1));
    line = laid[laid.length - 1] ?? "";
  });
  if (line) lines.push(line);
  return lines;
}

/** The most lines a step's setting takes on its shut card: past them - long numbers, a long text typed into an option - the last is cut with an ellipsis; opened, the card says it whole (`settingWhole`). */
export const SETTING_MOST = 4;

/**
 * What a step does and how, on its card (its setting): whole, on as many lines as it needs, broken as its state is -
 * between its parts (`partLines`), and inside a part only between the items of a list it names, never inside one, where
 * that part alone is wider than a line. A setting past `SETTING_MOST` lines is cut.
 */
export const settingLines = (text: string, maxPx: number): string[] => clamped(text, 11, maxPx, SETTING_MOST, (t, size, max) => partLines(t, size, max, listLines));

/** A step's setting on all the lines it needs, broken as `settingLines` breaks it: the opened card's. */
export const settingWhole = (text: string, maxPx: number): string[] => partLines(text, 11, maxPx, listLines);

/** How a card's words lie: each block's lines and the card's height, in page px (`cardFace`). */
export function cardLines(c: Pick<CardFaceOf, "summary" | "state" | "said" | "progress" | "high">): { summary: string[]; state: string[]; height: number; words: number } {
  const col = WORDS_COL;
  const summary = settingLines(c.summary, col);
  // (a card that has ended has no line of a log and no bar: their room is for the names of what was found - no taller than look `CARD_TALL` for it)
  const most = c.state.text.includes(LEFT_WITH) ? STATE_LINES + (c.said ? 0 : 1) + (c.progress != null ? 0 : 1) : STATE_LINES;
  const state = stateLines(c.state.text, col, most);
  const words = CARD.top + CARD.whoLine + summary.length * CARD.line + CARD.stateTop + state.length * CARD.line + (c.said ? CARD.line : 0) + (c.progress != null ? CARD.barTop + CARD.bar : 0) + CARD.bottom;
  // (its words in a grid at least as tall as a card, inside its hair of padding: as its HTML, StepCard)
  return { summary, state, height: Math.max(c.high ?? CARD.h, words) + 2 * CARD.hair, words };
}

/** A running step's line that says how long it has run (`CardState` `clock`): its words as they stand, since when, and what follows the time on that line. */
export type RunningClock = { text: PageText; since: number; rest: string };

/** A card as drawn: its box, words, icons and the places that take the pointer, and how tall it is; the tip, where its state is pointed at; and, while it runs, its line that goes on by the second, not among its words (./RunningClocks). */
export type CardDrawn = { shapes: Shape[]; texts: PageText[]; icons: PageIcon[]; regions: Region[]; heightPx: number; tip: PageTipAt | null; clock: RunningClock | null };

/**
 * The card `c`, shut: its box from its top left; its words in two columns -
 * the icons, and who does it, what and how, its state, the log's line and
 * the bar beside them; its inputs' names left of it. It takes the pointer over
 * its box, and over its state's words for their tip (`statePointed`).
 */
export function cardFace(c: CardFaceOf, statePointed = false): CardDrawn {
  const P = pagePx;
  const o = c.opacity ?? 1;
  const z = c.z ?? 0;
  const laid = cardLines(c);
  const h = c.way?.height ?? laid.height;
  const box = { x0: c.x, y0: c.y - P(h), x1: c.x + P(CARD.w), y1: c.y };
  const shapes: Shape[] = [
    { kind: "box", key: c.key, ...box, radiusPx: CARD.radius, fill: COLORS.background, line: { widthPx: CARD.hair, color: c.lineColour ?? (c.selected ? COLORS.base : COLORS.hairline) }, shadow: CARD.shadow, opacity: o, z },
  ];
  const texts: PageText[] = [];
  const icons: PageIcon[] = [];
  const left = CARD.hair + CARD.side;
  const textLeft = left + CARD.icon + CARD.gap;
  const col = CARD.w - textLeft - CARD.side - CARD.hair;
  /** Words at `x` page px from its left, their line's top `top` page px below its top. */
  const text = (key: string, x: number, top: number, line: number, t: string, size: number, color: string, more?: Partial<PageText>) => {
    if (t) texts.push({ key: `${c.key}:${key}`, x: c.x + P(x), y: c.y - P(top + baselineIn(line, size)), anchor: "start", text: t, sizePx: size, color, opacity: o, z: z + 1, ...more });
  };
  const icon = (key: string, name: string, x: number, midTop: number, size: number, color: string, opacity: number, spin?: boolean) =>
    icons.push({ key: `${c.key}:${key}`, icon: name, x: c.x + P(x), y: c.y - P(midTop), sizePx: size, color, opacity: o * opacity, z: z + 1, ...(spin ? { spin: 0.5 } : {}) });
  /** `s` as strong as the card, where less. */
  const faint = (s: number): Partial<PageText> => (s < 1 ? { opacity: o * s } : {});
  let y = CARD.hair + CARD.top;
  // who does it, with the icon of what it does
  icon("kind", c.icon, left + CARD.icon / 2, y + CARD.whoLine / 2, CARD.icon, COLORS.quiet, 1);
  text("who", textLeft, y, CARD.whoLine, c.who, 13, COLORS.ink, { weight: 500, maxWidthPx: col });
  y += CARD.whoLine;
  // what it does and how
  overLines(laid.summary, c.way?.summary, (w) => cardLines(w).summary, (key, l, i, s) => text(`summary:${key}${i}`, textLeft, y + i * CARD.line, CARD.line, l, 11, COLORS.quiet, faint(s)));
  const stateTop = c.way?.stateTop ?? y + laid.summary.length * CARD.line + CARD.stateTop;
  // its state: its icon, its words, what its log says last, and how far its jobs are
  const tone = c.toneColour ?? TONE[c.state.tone];
  const on = c.way?.state;
  overLines([c.state.icon ?? ""], on, (w) => [w.state.icon ?? ""], (key, name, _i, s, said) => name && icon(`state${key && `:${key.slice(0, -1)}`}`, name, left + CARD.icon / 2 - 1, stateTop + CARD.line / 2, CARD.stateIcon, tone, s, said && c.state.turning));
  overLines(laid.state, on, (w) => cardLines(w).state, (key, l, i, s) => text(`state:${key}${i}`, textLeft, stateTop + i * CARD.line, CARD.line, l, 11, tone, faint(s)));
  // (how long it has run, drawn apart from the page's other words, so that a second gone draws nothing else)
  const ticking = c.state.clock;
  const running = ticking && laid.state[0].startsWith(ticking.words) ? texts.findIndex((t) => t.key === `${c.key}:state:${keyed(on?.id)}0`) : -1;
  const clock = ticking && running >= 0 ? { text: texts.splice(running, 1)[0], since: ticking.since, rest: laid.state[0].slice(ticking.words.length) } : null;
  /** A log's line and the bar under a state `lines` lines long, `s` as strong as the card. */
  const under = (key: string, w: CardSaid, lines: number, s: number) => {
    let y = stateTop + lines * CARD.line;
    if (w.said) {
      text(`said${key && `:${key.slice(0, -1)}`}`, textLeft, y, CARD.line, w.said, 10, COLORS.quiet, { ...(w.saidInWords ? {} : { mono: true }), maxWidthPx: col, ...faint(s) });
      y += CARD.line;
    }
    if (w.progress != null) {
      const top = c.y - P(y + CARD.barTop);
      const bar = { x0: c.x + P(textLeft), y0: top - P(CARD.bar), y1: top };
      shapes.push({ kind: "box", key: `${c.key}:bar${key && `:${key.slice(0, -1)}`}`, ...bar, x1: bar.x0 + P(col), radiusPx: CARD.bar / 2, fill: COLORS.hairline, opacity: o * s, z: z + 1 });
      if (w.progress > 0) shapes.push({ kind: "box", key: `${c.key}:done${key && `:${key.slice(0, -1)}`}`, ...bar, x1: bar.x0 + P(col * Math.min(1, w.progress)), radiusPx: CARD.bar / 2, fill: COLORS.base, opacity: o * s, z: z + 2 });
    }
  };
  under(keyed(on?.id), c, laid.state.length, on?.now ?? 1);
  on?.was.forEach((w) => under(keyed(w.id), w.of, cardLines(w.of).state.length, w.strength));
  // its inputs' names, outside it: right of them 8 px off its left edge and the room of a count, half a port's step above each port - of
  //  one on its right side, left of it as far off that edge, as an exit's name stands (workflow/inputNames `inputNameAt`)
  if (c.inputs.length > 1)
    c.inputs.forEach((name, i) => {
      const { k, right } = c.inputPlaces?.[i] ?? { k: i, right: false };
      const out = P(INPUT_NAME_OUT + (c.inputRooms?.[i] ?? 0));
      texts.push({ key: `${c.key}:input:${i}`, ...(right ? { x: c.x + CARD_W + out, y: c.y - portDown(k) + P(EXIT_NAME_RISE) } : { x: c.x - out, y: c.y - (portDown(k) - PORT_STEP / 2) }), anchor: right ? "start" : "end", baseline: "middle", text: name, sizePx: 10, color: COLORS.quiet, opacity: o, z: z + 1 });
    });
  const stateRect = { x0: c.x + P(textLeft), x1: c.x + P(textLeft + col), y0: c.y - P(stateTop + laid.state.length * CARD.line), y1: c.y - P(stateTop) };
  const regions: Region[] = [{ key: c.key, part: "card", rect: box, z }];
  // (in the tip as they are pointed at: the state's words where the card has no room for all of them - or, going on by the second, none that stand still - and what its run named)
  const tipSaid = [ticking || spaced(laid.state.join(" ")) === spaced(c.state.text) ? "" : c.state.text, c.named].filter(Boolean).join("\n");
  if (tipSaid) regions.push({ key: c.key, part: "state", rect: stateRect, z: z + 1 });
  const tip = statePointed && tipSaid ? { key: `${c.key}:state`, text: tipSaid, x: (stateRect.x0 + stateRect.x1) / 2, y: (stateRect.y0 + stateRect.y1) / 2, w: stateRect.x1 - stateRect.x0, h: stateRect.y1 - stateRect.y0 } : null;
  return { shapes, texts, icons, regions, heightPx: h, tip, clock };
}

/** What stands in the key of a part's words for which of the card's they are (./cardWay `PartWay`): nothing, for those it said first. */
const keyed = (id: number | undefined) => (id ? `${id}:` : "");

/**
 * A part's lines, those of what it was going with them (`on`): `draw` is given each with what stands for it in its key (`keyed`), its
 * place among the lines, how strong it is and whether it is said now. A line the same in both, in the same place, is drawn once, whole.
 */
function overLines(lines: readonly string[], on: PartWay | undefined, linesOf: (w: CardSaid) => readonly string[], draw: (key: string, line: string, i: number, strength: number, said: boolean) => unknown): void {
  const was = (on?.was ?? []).map((w) => ({ key: keyed(w.id), lines: linesOf(w.of), strength: w.strength }));
  // (one that stays, by the key it was drawn by: the strongest of those that say it)
  const stays = lines.map((l, i) => was.filter((w) => w.lines[i] === l).sort((a, b) => b.strength - a.strength)[0]);
  lines.forEach((l, i) => draw(stays[i] && stays[i].strength > (on?.now ?? 1) ? stays[i].key : keyed(on?.id), l, i, Math.min(1, (on?.now ?? 1) + was.reduce((s, w) => s + (w.lines[i] === l ? w.strength : 0), 0)), true));
  for (const w of was) w.lines.forEach((l, i) => l !== lines[i] && draw(w.key, l, i, w.strength, false));
}

/** Words with each run of spaces as one, as lines broken at them are put together again. */
const spaced = (text: string) => text.replace(/\s+/g, " ").trim();
