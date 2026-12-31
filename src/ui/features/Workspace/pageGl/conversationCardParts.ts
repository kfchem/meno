/**
 * A conversation's card as WebGL draws it (docs/WORKSPACE.md, *Drawn by
 * WebGL*): its box against its frame's right edge, the part of what was said
 * that its scroll offset shows (`cardWindow`), its chips, and the places
 * that take the pointer. Pure, as `cardFace` is: the page lays out nothing here.
 */
import { COLORS, colourMix } from "../../../theme/colors";
import type { Rect, Region } from "./hits";
import { CARD, cardRect, cardWindow, historyHeight, scrollMax, type CardLayout } from "./conversationCard";
import type { CardWords } from "./cardWords";
import { SCROLL_CHIP, thumbOf, TRACK } from "./conversationScroll";
import type { PageIcon } from "./icons";
import type { Shape } from "./shapes";
import { lineOf, textWidth, type PageText } from "./texts";
import { PAGE_PX } from "../utils/pageScale";
import { pagePx } from "./units";

/** The ground under a run of inline code, in page px: what it reaches past its letters at each end, in from its line's top and foot, and its corners. */
export const CODE = { pad: 2, inset: 2, radius: 3 } as const;

/** The room a line, a box or a chip fades over at the view's edge where there is more beyond it: one line of the card's, so that it goes as it is scrolled out, never cut in two. */
export const EDGE_FADE = CARD.line;

/** How present - 0 to 1 - what lies `y` to `y + h` in a view `view` tall is, where more lies beyond the edge `earlier` (above) and `later` (below): none touching one, all of it one `EDGE_FADE` in. */
export function edgeFade(y: number, h: number, view: number, earlier: boolean, later: boolean): number {
  const room = Math.min(earlier ? y : Infinity, later ? view - (y + h) : Infinity);
  return Math.min(1, Math.max(0, room / EDGE_FADE));
}

/** How wide a card is for a frame, in page px: `CARD.w`, or what the frame leaves where that is less; none where the frame leaves no room (`cardRect`). Its words are laid out at this width. */
export function cardWidth(frame: Rect): number | null {
  const rect = cardRect(frame);
  return rect ? (rect.x1 - rect.x0) / PAGE_PX : null;
}

/** How tall a card's history view is for a frame, in page px - the card's height less its ask area's (`askPx`, as tall as the field has grown): none where the frame leaves no room (`cardRect`). */
export function cardView(frame: Rect, askPx: number = CARD.ask): number | null {
  const rect = cardRect(frame);
  return rect ? historyHeight((rect.y1 - rect.y0) / PAGE_PX, askPx) : null;
}

/** What a card is told to be drawn: its key, its frame, what was said as laid out and how far it is scrolled, what it holds. */
export type CardOf = {
  key: string;
  frame: Rect;
  layout: CardLayout;
  /** Its scroll offset, in page px; clamped as it is drawn. */
  offset: number;
  /** How tall its ask area is, in page px (pageGl/askField `askArea`): the card's least where it is left out - as tall as its field is present (`field`). */
  ask?: number;
  /** How present its ask field is, 0..1: eased away while a session outside Meno is joined to it (conversation/outside `askFieldShown`), the hairline over its room with it. */
  field?: number;
  /**
   * How present its scroll's parts are, each 0 to 1 and eased by the caller: its track's thumb, as it is pointed at (0 at rest, 1 pointed
   * at or dragged), its *Earlier* and *Latest* chips - and whether *Latest* carries a dot, for what is new below.
   */
  scroll?: { track: number; earlier: number; latest: number; dot?: boolean; /** Its thumb, where there comes to be more than fits, or no longer is. */ there?: number };
  /** Its words as they come, go and change (./cardWords), and the time: left out, all is as it is laid. */
  words?: CardWords;
  now?: number;
  opacity?: number;
  z?: number;
  /** How selected it is, 0 to 1 and eased by the caller: its line goes from a hairline's colour to that of what is picked. */
  selected?: number;
};

/** A card as drawn: its parts, where it lies, and how far it is scrolled as drawn (`cardWindow`): None of them where its frame leaves no room. */
export type ConversationCardDrawn = {
  shapes: Shape[];
  texts: PageText[];
  icons: PageIcon[];
  regions: Region[];
  rect: Rect | null;
  offset: number;
  max: number;
  /** How tall its history's view is, and how long its track, in page px: what a drag along the track is measured against. */
  view: number;
  trackPx: number;
};

const NOTHING: ConversationCardDrawn = { shapes: [], texts: [], icons: [], regions: [], rect: null, offset: 0, max: 0, view: 0, trackPx: 0 };

/** The arrows on its *Earlier* and *Latest* chips (pageGl/icons). */
export const SCROLL_ICONS = { earlier: "scroll-earlier", latest: "scroll-latest" } as const;

/**
 * The card `c`: its box, lighter than a step's card and solid where its frame is dashed; what lies in its history's view at its offset - a
 * question's ground, lines of words, the chips for the changes waiting - each as present as `edgeFade` leaves it; its ask field's room at
 * its foot, set off by a hairline - none while a session outside Meno is joined (`field`). It takes the pointer over its box, and its chips over that.
 */
export function cardParts(c: CardOf): ConversationCardDrawn {
  const rect = cardRect(c.frame);
  if (!rect) return NOTHING;
  const P = pagePx;
  const o = c.opacity ?? 1;
  const z = c.z ?? 0;
  const widthPx = (rect.x1 - rect.x0) / PAGE_PX;
  const heightPx = (rect.y1 - rect.y0) / PAGE_PX;
  const askPx = c.ask ?? CARD.ask;
  const view = historyHeight(heightPx, askPx);
  const shapes: Shape[] = [{ kind: "box", key: `${c.key}:card`, ...rect, radiusPx: CARD.radius, fill: COLORS.background, line: { widthPx: 1, color: colourMix(COLORS.hairline, COLORS.highlight, c.selected ?? 0) }, opacity: o, z }];
  const texts: PageText[] = [];
  const icons: PageIcon[] = [];
  const regions: Region[] = [{ key: c.key, part: "card", rect, z, cursor: "default" }];
  /** A length from its top left, y down, in the page's units from its top left. */
  const at = (x: number, y: number) => ({ x: rect.x0 + P(x), y: rect.y1 - P(y) });
  // (each line, ground and chip in view: where it is drawn and how strong - as laid, all of it there, where nothing is on its way)
  const laid = () => {
    const x = cardWindow(c.layout, c.offset, view);
    const as = <T,>(of: string) => (t: T, i: number) => ({ ...t, key: `${c.key}:${of}:${i}`, strength: 1, id: i, held: undefined });
    return { ...x, height: c.layout.height, lines: x.lines.map(as("line")), boxes: x.boxes.map(as("ground")), chips: x.chips.map((k) => ({ ...k, does: k.key, key: `${c.key}:chip:${k.key}`, strength: 1, id: 0, held: undefined, gone: undefined })) };
  };
  const w = c.words ? c.words.window(c.now ?? 0, c.offset, view) : laid();
  // (where the scroll's chips lie, in page px from the card's top left, and how present they are: the words under one fade as it comes)
  const chipBox = (text: string, top: number) => {
    const wide = SCROLL_CHIP.padX + SCROLL_CHIP.icon + SCROLL_CHIP.gap + textWidth(text, SCROLL_CHIP.size) + SCROLL_CHIP.padX;
    return { left: (widthPx - wide) / 2, wide, top };
  };
  const chips = [
    { which: "earlier" as const, text: "Earlier", level: c.scroll?.earlier ?? 0, ...chipBox("Earlier", SCROLL_CHIP.from) },
    { which: "latest" as const, text: "Latest", level: c.scroll?.latest ?? 0, ...chipBox("Latest", view - SCROLL_CHIP.from - SCROLL_CHIP.h) },
  ];
  /** How much of a line - from `x` `width` wide, `y` from the top - a chip over it leaves: less as the chip is more there. */
  const underChip = (x: number, width: number, y: number, h: number) =>
    chips.reduce((left, k) => (x < k.left + k.wide && x + width > k.left && y < k.top + SCROLL_CHIP.h && y + h > k.top ? left * (1 - k.level) : left), 1);
  /** What is left of a thing at the view's edges, and under a chip (`under`); of one gone where it was in the view, all: that is in its strength. */
  const left = (t: { id: number; held?: true; y: number }, h: number, under = 1) => {
    if (t.held) return 1;
    const f = edgeFade(t.y, h, view, w.earlier, w.later) * under;
    c.words?.saw(t.id, f);
    return f;
  };
  for (const b of w.boxes) {
    const f = o * left(b, b.h) * b.strength;
    if (f > 0) shapes.push({ kind: "box", key: b.key, x0: rect.x0 + P(b.x), y0: rect.y1 - P(b.y + b.h), x1: rect.x0 + P(b.x + b.w), y1: rect.y1 - P(b.y), radiusPx: b.radius, fill: b.fill, opacity: f, z: z + 1 });
  }
  // (what shares a row - a list item's marker and its first line of words - is under a chip, or not, as one: the marker does not stay where its words go)
  const rows = new Map<string, { x0: number; x1: number }>();
  for (const l of w.lines) {
    const row = rows.get(`${l.block}:${l.y}`);
    rows.set(`${l.block}:${l.y}`, { x0: Math.min(row?.x0 ?? Infinity, l.x), x1: Math.max(row?.x1 ?? -Infinity, l.x + l.width) });
  }
  for (const l of w.lines) {
    const high = l.size === CARD.size ? CARD.line : CARD.quietLine;
    const row = rows.get(`${l.block}:${l.y}`)!;
    const f = o * left(l, high, underChip(row.x0, row.x1 - row.x0, l.y, high)) * l.strength;
    const p = at(l.x, l.baseline);
    // (words on their way are told of unseen as well: their letters are set by the time they are seen)
    if (f <= 0 && !c.words) continue;
    // (inline code on a ground of its own, as the words around it are not: Plex Mono beside Plex Sans is too like it to be told apart by its face alone)
    let across = l.x;
    for (const [k, r] of l.runs.entries()) {
      const wide = textWidth(r.text, l.size, r.weight ?? 400, r.mono);
      if (r.mono && f > 0) {
        const x0 = across - CODE.pad;
        const y0 = l.y + CODE.inset;
        shapes.push({ kind: "box", key: `${l.key.replace(/:line:/, ":code:")}:${k}`, x0: rect.x0 + P(x0), x1: rect.x0 + P(x0 + wide + 2 * CODE.pad), y1: rect.y1 - P(y0), y0: rect.y1 - P(y0 + high - 2 * CODE.inset), radiusPx: CODE.radius, fill: COLORS.ground, opacity: f, z: z + 1 });
      }
      across += wide;
    }
    texts.push(...lineOf(l.key, p.x, p.y, "start", l.runs, l.size, { opacity: f, z: z + 2 }));
  }
  for (const chip of w.chips) {
    const there = o * left(chip, chip.h);
    const f = there * chip.strength;
    if (f <= 0 && !c.words) continue;
    const x0 = rect.x0 + P(chip.x);
    const x1 = x0 + P(chip.w);
    const y1 = rect.y1 - P(chip.y);
    const y0 = y1 - P(chip.h);
    const keep = chip.does === "keep";
    shapes.push({ kind: "box", key: chip.key, x0, y0, x1, y1, radiusPx: chip.radius, fill: COLORS.background, line: { widthPx: 1, color: keep ? COLORS.base : COLORS.hairline }, opacity: f, z: z + 1 });
    texts.push(...lineOf(`${chip.key}:text`, (x0 + x1) / 2, (y0 + y1) / 2, "middle", [{ text: chip.text, color: keep ? COLORS.base : COLORS.quiet }], CARD.chip.size, { baseline: "middle", opacity: f, z: z + 2 }));
    // (one coming is pressed as one there; one going, not at all)
    if (there >= 0.5 && !chip.gone) regions.push({ key: c.key, part: chip.does, rect: { x0, y0, x1, y1 }, z: z + 1, cursor: "pointer" });
  }
  // (its track along its right edge, its thumb as thin as a hairline at rest and wider pointed at; and Earlier and Latest where there is more that way)
  const trackPx = Math.max(view - 2 * TRACK.ends, 0);
  // (where there comes to be more than fits, it comes; where all fits again, it goes from where it was)
  const more = scrollMax(c.layout.height, view) > 0;
  const there = c.scroll?.there ?? 1;
  const thumb = more ? thumbOf(trackPx, Math.max(w.height, view + 1), view, w.offset) : there > 0 ? (c.words?.thumb ?? null) : null;
  if (c.words) c.words.thumb = thumb;
  const level = c.scroll?.track ?? 0;
  if (thumb) {
    const edge = widthPx - TRACK.edge;
    const wide = TRACK.rest + (TRACK.pointed - TRACK.rest) * level;
    const top = TRACK.ends + thumb.top;
    const strip = { x0: rect.x0 + P(edge - TRACK.grab / 2 - wide / 2), x1: rect.x0 + P(edge + TRACK.grab / 2 - wide / 2) };
    shapes.push({ kind: "box", key: `${c.key}:track`, x0: rect.x0 + P(edge - wide), x1: rect.x0 + P(edge), y0: rect.y1 - P(TRACK.ends + trackPx), y1: rect.y1 - P(TRACK.ends), radiusPx: wide / 2, fill: COLORS.hairline, opacity: o * there * level * 0.6, z: z + 1 });
    shapes.push({ kind: "box", key: `${c.key}:thumb`, x0: rect.x0 + P(edge - wide), x1: rect.x0 + P(edge), y0: rect.y1 - P(top + thumb.len), y1: rect.y1 - P(top), radiusPx: wide / 2, fill: COLORS.quiet, opacity: o * there * (0.45 + 0.4 * level), z: z + 2 });
    // (the strip a hand takes - wider than the thumb - the thumb over it)
    if (more) regions.push({ key: c.key, part: "track", rect: { ...strip, y0: rect.y1 - P(TRACK.ends + trackPx), y1: rect.y1 - P(TRACK.ends) }, z: z + 1, cursor: "default" });
    if (more) regions.push({ key: c.key, part: "thumb", rect: { ...strip, y0: rect.y1 - P(top + thumb.len), y1: rect.y1 - P(top) }, z: z + 2, cursor: "grab" });
  }
  if (c.scroll) {
    const chip = (k: (typeof chips)[number], dot?: boolean) => {
      const { which, text, level, top, wide, left } = k;
      if (level <= 0) return;
      const f = o * level;
      const box = { x0: rect.x0 + P(left), x1: rect.x0 + P(left + wide), y1: rect.y1 - P(top), y0: rect.y1 - P(top + SCROLL_CHIP.h) };
      shapes.push({ kind: "box", key: `${c.key}:${which}`, ...box, radiusPx: SCROLL_CHIP.radius, fill: COLORS.background, line: { widthPx: 1, color: COLORS.hairline }, shadow: CARD.chipShadow, opacity: f, z: z + 3 });
      const mid = rect.y1 - P(top + SCROLL_CHIP.h / 2);
      icons.push({ key: `${c.key}:${which}:icon`, icon: SCROLL_ICONS[which], x: rect.x0 + P(left + SCROLL_CHIP.padX + SCROLL_CHIP.icon / 2), y: mid, sizePx: SCROLL_CHIP.icon, color: COLORS.quiet, opacity: f, z: z + 4 });
      texts.push(...lineOf(`${c.key}:${which}:text`, rect.x0 + P(left + SCROLL_CHIP.padX + SCROLL_CHIP.icon + SCROLL_CHIP.gap), mid, "start", [{ text, color: COLORS.quiet }], SCROLL_CHIP.size, { baseline: "middle", opacity: f, z: z + 4 }));
      if (dot) shapes.push({ kind: "box", key: `${c.key}:${which}:dot`, x0: box.x1 - P(SCROLL_CHIP.dot + 1), x1: box.x1 - P(1), y1: box.y1 - P(1), y0: box.y1 - P(SCROLL_CHIP.dot + 1), radiusPx: SCROLL_CHIP.dot / 2, fill: COLORS.base, opacity: f, z: z + 4 });
      if (level >= 0.5) regions.push({ key: c.key, part: which, rect: box, z: z + 3, cursor: "pointer" });
    };
    chip(chips[0]);
    chip(chips[1], c.scroll.dot);
  }
  // (its ask field's room at its foot: set off from the history by a hairline - the field itself is drawn over it)
  shapes.push({ kind: "box", key: `${c.key}:ask`, x0: rect.x0, x1: rect.x1, y0: rect.y0 + P(askPx), y1: rect.y0 + P(askPx) + P(1), radiusPx: 0, fill: COLORS.hairline, opacity: o * (c.field ?? 1), z: z + 1 });
  return { shapes, texts, icons, regions, rect, offset: w.offset, max: w.max, view, trackPx };
}
