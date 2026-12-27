import type { Frame } from "../workflow/entries";
import { NAME_DOWN, TAB_INSET } from "../workflow/look";
import { COLORS, colourMix } from "../../../theme/colors";
import { EASE, EASE_LEAVE, eased } from "../../../theme/motion";
import type { CursorName } from "../../../theme/cursors";
import type { PageIcon } from "./icons";
import { fitted, textWidth, type PageText } from "./texts";
import type { Region, Side } from "./hits";
import type { Shape } from "./shapes";
import { pagePx } from "./units";
import { frameSignShapes, lineUnder, type FrameSign } from "./frameSign";
import { FADE_MS, presentAt, presenceAt, type Present } from "./presence";

/**
 * A frame on the page with a tab along its top, as a set's is drawn
 * (workflow/SetFrame): what a conversation sees (docs/CONVERSATIONS.md),
 * and - later - a set and a closed card. `tabOnly`: its tab alone, a box of
 * its own, where it has no frame (a conversation of the whole page). Its
 * line's colour by `tone`; its tab's words its `icon`, `name`, `status` and
 * - in Meno's warning colour, with the warning icon - `warn`. `edges`: its sides and corners
 * take the pointer, to size it. `opacity`: as present as the caller fades
 * it (DURATION, EASE). `outward`: what lies inside it may be sent away
 * from this computer - a conversation's scope - its line dashed, in Meno's
 * colour, never a set's hairline (the maintainer, 2026-11-07).
 */
export type FrameTab = {
  key: string;
  box: Frame;
  tabOnly?: true;
  tone: "rest" | "hover" | "chosen";
  /** What lies inside it may be sent away from this computer: its own line, not a set's. */
  outward?: true;
  /** A Repeat's frame round the steps it runs pass by pass (workflow/repeat): dashed, quiet - neither a set's hairline nor a conversation's. */
  loop?: true;
  /** How far its tone has come, eased (0 at rest, 1 pointed at, 2 chosen): an outward line's weight follows it. */
  level?: number;
  /** A set's or a Repeat's line as far as each look has come, each eased on its own, 0..1: pointed at, and chosen - so that letting go of a chosen frame fades straight to rest (or to pointed at, if the pointer is on it), never by way of the other. */
  look?: { pointed: number; chosen: number };
  tab: { icon: string; name?: string; status?: string; warn?: string };
  /** How present its tab's icon and status are, 0..1, fading in over those they replace (`was`): 1 where nothing changed (`tabSaidOf`). */
  tabIn?: number;
  /** Its tab's icon and status as they were, each fading out where the new ones fade in - crossed, never swapped at once (`tabSaidOf`). */
  was?: readonly { icon: string; status?: string; opacity: number }[];
  /** Its name alone, with no icon before it: a set's tab. */
  nameOnly?: true;
  edges?: true;
  opacity?: number;
  /** Going - fading out, as it last was: drawn, never taken hold of. */
  noHits?: true;
  /** What letting go would do while the pointer is held, as far as each has come (./frameSign): its edge and wash, or its edge dashed. */
  sign?: FrameSign;
};

/** Meno's colours as its HTML has them (theme/colors, docs/LOOK.md *Colours*): the line at rest, under the pointer and chosen; the words; the warning. */
export const FRAME_COLORS = { line: COLORS.hairline, hover: COLORS.quiet, chosen: COLORS.base, words: COLORS.ink, quiet: COLORS.quiet, warn: COLORS.attention, fill: COLORS.background } as const;

/** A frame's corners, its line, and its tab's words and icons, in page pixels: as a set's (rounded-xl, the hair line, text-[11px], h-3.5, gap-1.5). */
export const FRAME_PX = { radius: 12, line: 1, words: 11, icon: 14, gap: 6, edge: 8 } as const;

/** An outward frame's line (`FrameTab.outward`): dashed in Meno's colour - a little heavier pointed at, heavier chosen - in page px. */
export const OUTWARD_LINE = { color: COLORS.base, rest: 1, hover: 1.5, chosen: 2, dashed: { onPx: 6, offPx: 4 } } as const;

/** A Repeat's frame's line (`FrameTab.loop`): dashed, quiet at rest, Meno's colour chosen - longer dashes than an outward frame's, in page px. */
export const LOOP_LINE = { rest: 1, hover: 1.25, chosen: 1.5, dashed: { onPx: 10, offPx: 5 } } as const;

/** A tone's level: 0 at rest, 1 pointed at, 2 chosen - what `FrameTab.level` eases between, so a line's colour and weight are mixed, not switched. */
export const LEVEL = { rest: 0, hover: 1, chosen: 2 } as const;

/** A look's value (0..1, moving linearly toward `to`) as it is drawn: coming with `EASE`, going with `EASE_LEAVE` as a highlight does (docs/LOOK.md), so it arrives softly either way. */
export function lookShaped(x: number, to: 0 | 1): number {
  return to === 1 ? eased(EASE, x) : 1 - eased(EASE_LEAVE, 1 - x);
}

/** A frame's line as its tone has it, or as far as its level has come: a set's hairline, darker pointed at, Meno's colour chosen (each eased between); a Repeat's dashes; an outward one's dashes. */
export function frameLine(it: Pick<FrameTab, "tone" | "outward" | "level" | "loop" | "look">): { widthPx: number; color: string; dashed?: { onPx: number; offPx: number } } {
  if (it.loop) {
    if (!it.look) return { widthPx: LOOP_LINE[it.tone], color: it.tone === "chosen" ? FRAME_COLORS.chosen : FRAME_COLORS.quiet, dashed: LOOP_LINE.dashed };
    const { pointed, chosen } = it.look;
    const mix = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));
    return { widthPx: mix(mix(LOOP_LINE.rest, LOOP_LINE.hover, pointed), LOOP_LINE.chosen, chosen), color: colourMix(FRAME_COLORS.quiet, FRAME_COLORS.chosen, chosen), dashed: LOOP_LINE.dashed };
  }
  if (it.outward) {
    const level = it.level ?? LEVEL[it.tone];
    const widthPx = level <= 1 ? OUTWARD_LINE.rest + (OUTWARD_LINE.hover - OUTWARD_LINE.rest) * level : OUTWARD_LINE.hover + (OUTWARD_LINE.chosen - OUTWARD_LINE.hover) * (level - 1);
    return { widthPx, color: OUTWARD_LINE.color, dashed: OUTWARD_LINE.dashed };
  }
  if (it.look) return { widthPx: FRAME_PX.line, color: colourMix(colourMix(FRAME_COLORS.line, FRAME_COLORS.hover, it.look.pointed), FRAME_COLORS.chosen, it.look.chosen) };
  return { widthPx: FRAME_PX.line, color: it.tone === "chosen" ? FRAME_COLORS.chosen : it.tone === "hover" ? FRAME_COLORS.hover : FRAME_COLORS.line };
}

/** Its tab's band: along its frame's top, 2 * NAME_DOWN high. */
const BAND = 2 * NAME_DOWN;

const SIDES: readonly Side[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
/**
 * The pointer a frame's side or corner shows, Meno's own (theme/cursors), as
 * a shape's handles show: up and down at its top and bottom, sideways at its
 * sides, aslant at its corners as each points on the screen - and held
 * through the drag that sizes it.
 */
export const FRAME_CURSOR: Record<Side, CursorName> = { n: "updown", s: "updown", e: "sideways", w: "sideways", ne: "corner-up", sw: "corner-up", nw: "corner-down", se: "corner-down" };

/** How wide a tab's words are, in page pixels: its icon, and its name, status and warning, each after a gap. */
export function tabWidthPx(tab: FrameTab["tab"], nameOnly = false): number {
  const word = (t: string | undefined, weight: 400 | 500 = 400) => (t ? FRAME_PX.gap + textWidth(t, FRAME_PX.words, weight) : 0);
  // (no icon before its words: they start where the icon would)
  if (nameOnly) return word(tab.name, 500) - FRAME_PX.gap + word(tab.status) + (tab.warn ? FRAME_PX.gap + FRAME_PX.icon + 4 + textWidth(tab.warn, FRAME_PX.words) : 0);
  return FRAME_PX.icon + word(tab.name, 500) + word(tab.status) + (tab.warn ? FRAME_PX.gap + FRAME_PX.icon + 4 + textWidth(tab.warn, FRAME_PX.words) : 0);
}

/** The least of a name kept in its tab where the count after it is long too, in page pixels: a few letters. */
const NAME_LEAST_PX = 40;

/**
 * A tab's name and status kept inside its frame, `besidePx` of its line left to what stands at its right: the name shortened first, so
 * that the status - a set's count - is read as long as it can be, then the status. `whole`: all its words, for its tip, where any are cut.
 */
export function tabInside<T extends FrameTab["tab"]>(tab: T, box: Frame, besidePx = 0): { tab: T; whole?: string } {
  const room = (box.x1 - box.x0 - 2 * TAB_INSET) / pagePx(1) - besidePx;
  if (tabWidthPx(tab, true) <= room) return { tab };
  const wide = tab.name ? textWidth(tab.name, FRAME_PX.words, 500) : 0;
  const nameMost = tab.status ? Math.max(Math.min(wide, NAME_LEAST_PX), room - statusWidthPx(tab.status)) : room;
  const name = tab.name && fitted(tab.name, FRAME_PX.words, 500, nameMost);
  const left = room - (name ? textWidth(name, FRAME_PX.words, 500) + FRAME_PX.gap : 0);
  const status = tab.status && fitted(tab.status, FRAME_PX.words, 400, left);
  return { tab: { ...tab, ...(name ? { name } : {}), ...(status ? { status } : {}) }, whole: [tab.name, tab.status].filter(Boolean).join(" \u00b7 ") };
}

/** Where a frame's tab's words start - its left, and the middle of its band - in the page's units: a set's name starts there, and so does the field it is written anew in (pageGl/PageField). */
export function tabStart(box: Frame): { x: number; y: number } {
  return { x: box.x0 + TAB_INSET, y: box.y1 - BAND / 2 };
}

/**
 * The parts `items` are drawn and taken hold of by - boxes, words, icons
 * and the places that take the pointer. The frame's inside takes nothing: the page under it stays
 * the page's.
 */
export function frameTabParts(items: readonly FrameTab[]): { shapes: Shape[]; texts: PageText[]; icons: PageIcon[]; regions: Region[] } {
  const shapes: Shape[] = [];
  const texts: PageText[] = [];
  const icons: PageIcon[] = [];
  const regions: Region[] = [];
  for (const it of items) {
    const { x0, y0, x1, y1 } = it.box;
    const line = frameLine(it);
    const fade = it.opacity != null ? { opacity: it.opacity } : {};
    // (its icon and status as present as they are, over what they replace - each icon or status still the same not crossed with itself)
    const crossed = tabCrossed(it);
    const seen = (k: number) => (it.opacity != null || k !== 1 ? { opacity: (it.opacity ?? 1) * k } : {});
    const top = y1;
    const { x: left, y: mid } = tabStart(it.box);
    // (as wide as its status is, eased from what it said to what it says: a tab of its own - of the whole page - widens or narrows, never jumps)
    const tabRight = left + pagePx(tabWidthPx(it.tab, it.nameOnly) - statusWidthPx(it.tab.status) + crossed.statusPx) + TAB_INSET;
    // (its frame - or, of the whole page, its tab alone, a box of its own)
    if (it.tabOnly) shapes.push({ kind: "box", key: `${it.key}:tab`, x0, y0: top - BAND, x1: tabRight, y1: top, radiusPx: FRAME_PX.radius, fill: FRAME_COLORS.fill, line, z: 1, ...fade });
    else {
      shapes.push({ kind: "box", key: `${it.key}:frame`, x0, y0, x1, y1, radiusPx: FRAME_PX.radius, line, z: 0, opacity: (it.opacity ?? 1) * lineUnder(it.sign) });
      shapes.push(...frameSignShapes(it.key, it.box, FRAME_PX.radius, it.sign, it.opacity));
    }
    // (its tab's words: its icon, then its name, its status, its warning)
    let x = left;
    if (!it.nameOnly) {
      const iconColor = it.outward ? OUTWARD_LINE.color : FRAME_COLORS.quiet;
      icons.push({ key: `${it.key}:icon`, icon: it.tab.icon, x: x + pagePx(FRAME_PX.icon / 2), y: mid, sizePx: FRAME_PX.icon, color: iconColor, ...seen(crossed.iconIn) });
      for (const [icon, k] of crossed.icons) icons.push({ key: `${it.key}:was-icon:${icon}`, icon, x: x + pagePx(FRAME_PX.icon / 2), y: mid, sizePx: FRAME_PX.icon, color: iconColor, ...seen(k) });
      x += pagePx(FRAME_PX.icon);
    } else x -= pagePx(FRAME_PX.gap);
    {
      const words = (part: string, text: string | undefined, colour: string, weight: 400 | 500 = 400, k = 1) => {
        if (!text) return;
        x += pagePx(FRAME_PX.gap);
        texts.push({ key: `${it.key}:${part}`, x, y: mid, anchor: "start", baseline: "middle", text, sizePx: FRAME_PX.words, color: colour, weight, ...seen(k) });
        x += pagePx(textWidth(text, FRAME_PX.words, weight));
      };
      words("name", it.tab.name, FRAME_COLORS.words, 500);
      const from = x;
      words("status", it.tab.status, FRAME_COLORS.quiet, 400, crossed.statusIn);
      for (const [status, k] of crossed.statuses) texts.push({ key: `${it.key}:was-status:${status}`, x: from + pagePx(FRAME_PX.gap), y: mid, anchor: "start", baseline: "middle", text: status, sizePx: FRAME_PX.words, color: FRAME_COLORS.quiet, weight: 400, ...seen(k) });
      x = from + pagePx(crossed.statusPx);
      if (it.tab.warn) {
        x += pagePx(FRAME_PX.gap);
        icons.push({ key: `${it.key}:warn-icon`, icon: "warning", x: x + pagePx(FRAME_PX.icon / 2), y: mid, sizePx: FRAME_PX.icon, color: FRAME_COLORS.warn, ...fade });
        x += pagePx(FRAME_PX.icon + 4) - pagePx(FRAME_PX.gap);
        words("warn", it.tab.warn, FRAME_COLORS.warn);
      }
    }
    // (what takes the pointer: its tab - along the frame's whole top, or its own box - and, where it is sized, its edges)
    if (it.noHits) continue;
    regions.push({ key: it.key, part: "tab", rect: { x0, y0: top - BAND, x1: it.tabOnly ? tabRight : x1, y1: top }, z: 1, cursor: "default" });
    if (it.edges && !it.tabOnly) for (const side of SIDES) regions.push({ key: it.key, part: `edge:${side}`, band: { x0, y0, x1, y1, widthPx: FRAME_PX.edge, side }, z: 0, cursor: FRAME_CURSOR[side] });
  }
  return { shapes, texts, icons, regions };
}

/** How wide a tab's status takes, in page pixels: its gap and its words; none where it has none. */
const statusWidthPx = (status: string | undefined): number => (status ? FRAME_PX.gap + textWidth(status, FRAME_PX.words) : 0);

/**
 * A tab's icon and status crossed from what they were (`FrameTab.was`) to what they are (`tabIn`): how present its own icon and
 * status are - an old one the same as the new counted with it, never faded out under it - each other icon and status still
 * fading out, and how wide its status is as drawn: the widths of all, by how present each is.
 */
export function tabCrossed(it: Pick<FrameTab, "tab" | "tabIn" | "was">): { iconIn: number; statusIn: number; icons: Map<string, number>; statuses: Map<string, number>; statusPx: number } {
  const tabIn = it.tabIn ?? 1;
  const was = it.was ?? [];
  const icons = new Map<string, number>();
  const statuses = new Map<string, number>();
  let iconIn = tabIn;
  let statusIn = tabIn;
  for (const w of was) {
    if (w.icon === it.tab.icon) iconIn += w.opacity;
    else icons.set(w.icon, Math.min(1, (icons.get(w.icon) ?? 0) + w.opacity));
    if ((w.status ?? "") === (it.tab.status ?? "")) statusIn += w.opacity;
    else if (w.status) statuses.set(w.status, Math.min(1, (statuses.get(w.status) ?? 0) + w.opacity));
  }
  const all = tabIn + was.reduce((sum, w) => sum + w.opacity, 0);
  const statusPx = all > 0 ? (statusWidthPx(it.tab.status) * tabIn + was.reduce((sum, w) => sum + statusWidthPx(w.status) * w.opacity, 0)) / all : statusWidthPx(it.tab.status);
  return { iconIn: Math.min(1, iconIn), statusIn: Math.min(1, statusIn), icons, statuses, statusPx };
}

/** A frame's tab's icon and status, as one: what is crossed as a whole when either changes (`tabSaidAt`). */
export type TabSaid = { key: string; tab: string; icon: string; status?: string };

/**
 * Each frame's tab's icon and status present at `now` (./presence), from those before (`was`; none the first time, when all are
 * there already): one changed fades in over Meno's base time while the one it replaces fades out. A frame new to the page has its
 * words there at once - the frame fades in as a whole - and one gone has none crossed: it fades out as it last was.
 */
export function tabSaidAt(was: ReadonlyMap<string, Present<TabSaid>> | null, items: readonly Pick<FrameTab, "key" | "tab">[], now: number): Map<string, Present<TabSaid>> {
  const said = items.map((t) => ({ key: `${t.key}\n${t.tab.icon}\n${t.tab.status ?? ""}`, tab: t.key, icon: t.tab.icon, ...(t.tab.status ? { status: t.tab.status } : {}) }));
  const next = presentAt(was ?? new Map(), said, now, was == null);
  const before = new Set([...(was?.values() ?? [])].map((p) => p.item.tab));
  for (const p of next.values()) if (p.gone == null && p.born === now && !before.has(p.item.tab)) p.born = now - FADE_MS;
  return next;
}

/** A frame's tab's words as `tabSaidAt` has them at `now`: how present its own are, and those they replace, each still fading out - none for a frame going. */
export function tabSaidOf(present: ReadonlyMap<string, Present<TabSaid>>, tab: string, now: number): { tabIn: number; was: { icon: string; status?: string; opacity: number }[] } {
  let tabIn: number | null = null;
  const was: { icon: string; status?: string; opacity: number }[] = [];
  for (const p of present.values()) {
    if (p.item.tab !== tab) continue;
    if (p.gone == null) tabIn = presenceAt(p, now);
    else was.push({ icon: p.item.icon, ...(p.item.status ? { status: p.item.status } : {}), opacity: presenceAt(p, now) });
  }
  return tabIn == null ? { tabIn: 1, was: [] } : { tabIn, was };
}
