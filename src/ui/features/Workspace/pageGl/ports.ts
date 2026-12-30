/**
 * A workflow's ports as WebGL draws them (docs/WORKSPACE.md, *Drawn by
 * WebGL*; docs/WORKFLOWS.md, *How it looks*): a small ring on a set's or a
 * card's edge, 9 page pixels across - it grows and shrinks with the page,
 * never more than a sixth of what it is on, nor under 5 screen pixels where
 * the page is far (workflow/wireLanes `portSize`) - its line a control's; white
 * with a grey line, Meno's light colour as it is pointed at, filled with
 * Meno's colour where a wire being drawn may join it. Taken hold of over
 * 12 screen pixels about its middle, however small it is drawn.
 */
import { colourMix, COLORS } from "../../../theme/colors";
import { EXIT_NAME_RISE } from "../workflow/exitNames";
import { INPUT_NAME_OUT, PORT_PAGE_PX, PORT_SHARE, PORT_STEP, PX, COUNT_PX } from "../workflow/look";
import type { Region } from "./hits";
import type { Ring } from "./shapes";
import type { PageText } from "./texts";
import type { Control } from "./units";
import type { WireEnd } from "../store/types";

/** A port where it stands on the page; what it is on, how tall (page px); what it is called - for the page's tip and a screen reader, which say it from part 9 of drawing the page by WebGL: nothing reads it yet; whether it takes the pointer; whether its name is written beside it (cardFace, a card's of more than one input). */
export type PortAt = { key: string; x: number; y: number; ofPx?: number; label: string; noHits?: true; named?: true; right?: boolean };

/** The page pixels a port is drawn at, and the screen pixels it is taken hold of over. */
export const PORT_PX = { drawn: PORT_PAGE_PX, taken: 12 } as const;

/** A port's size as a control (pageGl/units `Control`): workflow/wireLanes `portSize`'s - in page pixels at every zoom, no least on the screen. */
export function portControl(ofPx?: number): Control {
  return { leastScreenPx: 0, onPagePx: PORT_PX.drawn, ...(ofPx != null && ofPx > 0 ? { leastOfPx: { of: ofPx, share: PORT_SHARE } } : {}) };
}

/**
 * A port's tone: 0 at rest, 1 pointed at, 2 lit - a wire being drawn may
 * join it - and between them as it eases; its fill and line at that tone.
 */
export function portColours(tone: number): { fill: string; line: string } {
  if (tone <= 1) return { fill: colourMix(COLORS.background, COLORS.lightBase, tone), line: colourMix(COLORS.quiet, COLORS.base, tone) };
  return { fill: colourMix(COLORS.lightBase, COLORS.base, tone - 1), line: COLORS.base };
}

/** A port drawn at `tone`, its ring and the place that takes the pointer (none where it takes none), Meno's own crosshair over it (theme/cursors). */
export function portParts(p: PortAt, tone: number, opacity = 1): { ring: Ring; region: Region | null } {
  const size = portControl(p.ofPx);
  const c = portColours(tone);
  return {
    ring: { kind: "ring", key: p.key, x: p.x, y: p.y, diameterPx: size.onPagePx, size, fill: c.fill, line: { widthPx: 1, color: c.line }, z: 5, opacity },
    region: p.noHits ? null : { key: p.key, part: "port", circle: { x: p.x, y: p.y, diameterPx: PORT_PX.taken, size }, z: 5, cursor: "crosshair" },
  };
}

/** How far up and to the left of a port's middle a count of the wires into it stands (page units: 6 page px), where they come in and no name is there. */
const COUNT_OFF = 6 * PX;

/**
 * How many wires come into a step's input, where two or more do
 * (docs/WORKFLOWS.md, *Several wires into one input*): a small count beside
 * its port, up and to the left where they come in, 9 page px, in the
 * port's line's colour at `tone`. Beside a named input it ends the name's
 * line, between the name and the card: the name stands that much further
 * out (cardFace, look `countRoom`), and every wire into the card comes in
 * level past both. A named input on the card's right side (`right`) has it
 * there, beside its name in the same order from the card. None for one wire
 * or none.
 */
export function portCount(p: PortAt, count: number, tone: number, opacity = 1): PageText | null {
  if (count < 2) return null;
  const at = p.named && p.right ? { x: p.x + INPUT_NAME_OUT * PX, y: p.y + EXIT_NAME_RISE * PX, baseline: "middle" as const } : p.named ? { x: p.x - INPUT_NAME_OUT * PX, y: p.y + PORT_STEP / 2, baseline: "middle" as const } : { x: p.x - COUNT_OFF, y: p.y + COUNT_OFF };
  return { key: `${p.key}:count`, ...at, anchor: p.named && p.right ? "start" : "end", text: String(count), sizePx: COUNT_PX, color: portColours(tone).line, weight: 500, z: 5, opacity };
}

/** What the page's tip says of an input several wires come into, pointed at: each set wired in, numbered in the order its entries are taken (flow `wiresInto`) - "1 Round 1 · 2 Round 2". */
export const sourcesSaid = (names: readonly string[]): string => names.map((n, k) => `${k + 1} ${n}`).join(" \u00b7 ");

/** A step's input's port's key. */
export const takeKey = (step: number, port: string): string => `port:take:${step}:${port}`;

/** The selection's port's key: what is selected, as an input. */
export const SELECTION_PORT = "port:selection";

/** A set's port's key: its own (`port:give:3`), or its *To check* (`port:give:3:check`, flow `TO_CHECK`). */
export const giveKey = (end: WireEnd): string => `port:give:${end.set}${end.exit ? `:${end.exit}` : ""}`;

/** What a port's key says it is: a step's input, one of its exits, a set's giving - its own port, or its *To check* - the selection's. */
export function portOfKey(key: string): { take: { step: number; port: string } } | { exit: { step: number; exit: string } } | { give: WireEnd } | { selection: true } | null {
  const [head, side, a, ...rest] = key.split(":");
  if (head !== "port") return null;
  if (side === "take" && a != null && rest.length) return { take: { step: Number(a), port: rest.join(":") } };
  if (side === "exit" && a != null && rest.length) return { exit: { step: Number(a), exit: rest.join(":") } };
  if (side === "give" && a != null) return { give: { set: Number(a), ...(rest[0] === "check" ? { exit: "check" as const } : {}) } };
  if (side === "selection") return { selection: true };
  return null;
}

/**
 * Where a wire let go lands: on a port the page's WebGL draws (`key`, found
 * by its shape) - an exit's taken as its set's giving - or else on one in
 * the page's HTML, an opened card's own (its `data-take` "step:port", its
 * `data-give-set`); none where neither is under the pointer.
 */
export function dropOn(
  key: string | null,
  html: { take?: string | null; give?: string | null },
  setOfExit: (exit: { step: number; exit: string }) => number | undefined,
): { take: { step: number; port: string } } | { give: WireEnd } | null {
  const of = key ? portOfKey(key) : null;
  if (of && "take" in of) return { take: of.take };
  if (of && "give" in of) return { give: of.give };
  if (of && "exit" in of) {
    const set = setOfExit(of.exit);
    if (set != null) return { give: { set } };
  }
  if (html.take) {
    const at = html.take.indexOf(":");
    if (at > 0) return { take: { step: Number(html.take.slice(0, at)), port: html.take.slice(at + 1) } };
  }
  if (html.give) return { give: { set: Number(html.give) } };
  return null;
}
