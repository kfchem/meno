/**
 * A measurement's value on a molecule in 3D as Meno draws it - on the canvas
 * and in a picture of it alike (docs/WORKSPACE.md, *Measurements*): a white
 * chip with the page's hairline round it and its number in the app's
 * typeface, as large as the page draws it; where it stands about its point;
 * and how values of different molecules that run into one another are
 * parted. Pure: what draws it is ./valueChips.
 */
import { COLORS } from "../../../theme/colors";
import { valueSpots, type LabelBox, type SpotAbout, type StickUnder, type ValueAt } from "../utils/molecule3d";
import type { Box } from "./shapes";
import { baselineIn, textWidth, type PageText } from "./texts";
import { pagePx } from "./units";

/**
 * The chip, in page pixels, as its HTML had it (`px-1.5 border text-[11px]
 * leading-[18px] rounded-full bg-white/90 shadow-sm`): its words' size and
 * line, its room either side of them, its line round it, how opaque its fill
 * is, and its two soft shadows (Tailwind's shadow-sm: 3 px blurred and 1 px
 * down, and under it one a pixel smaller all round, 2 px blurred and 1 px
 * down, each black at a tenth); its line lit, while it is pointed at or
 * typed in, over Tailwind's `transition-colors` - 150 ms, its ease.
 */
export const VALUE_CHIP = {
  size: 11,
  line: 18,
  side: 6,
  border: 1,
  fill: 0.9,
  shadows: [
    { blurPx: 3, offsetYPx: 1, alpha: 0.1, spreadPx: 0 },
    { blurPx: 2, offsetYPx: 1, alpha: 0.1, spreadPx: -1 },
  ],
  litSeconds: 0.15,
  litEase: [0.4, 0, 0.2, 1] as [number, number, number, number],
} as const;

/** How far past its box a chip's shadows reach, in the page's units: what a picture of it takes in round it. */
export function valueChipReach(): number {
  return pagePx(Math.max(...VALUE_CHIP.shadows.map((s) => s.blurPx + Math.abs(s.offsetYPx) + s.spreadPx)));
}

/** How wide and high a chip saying `text` is, in page pixels: its words, its room either side, its line round it. */
export function valueChipSize(text: string): { w: number; h: number } {
  return { w: textWidth(text, VALUE_CHIP.size) + 2 * (VALUE_CHIP.side + VALUE_CHIP.border), h: VALUE_CHIP.line + 2 * VALUE_CHIP.border };
}

/**
 * A value's chip where it stands: its middle at `x`, `y` (the page's units,
 * y up), saying `text`; as opaque as `opacity`; its line `lit` of the way
 * from the hairline to the highlight's blue.
 */
export type ValueChip = { key: string; x: number; y: number; text: string; opacity?: number; lit?: number };

/** Two sRGB colours `k` of the way from `a` to `b`, as CSS goes over from one to the other. */
function mixed(a: string, b: string, k: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * Math.min(1, Math.max(0, k))));
  return `#${out.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * A chip as the page's WebGL draws it (./shapes, ./texts): its shadows -
 * the smaller first, under it - then its box, and its words on the middle of
 * its line, Plex Regular in the page's ink.
 */
export function valueChipDrawn(c: ValueChip): { boxes: Box[]; text: PageText } {
  const { w, h } = valueChipSize(c.text);
  const P = pagePx;
  const opacity = c.opacity ?? 1;
  const lit = c.lit ?? 0;
  const [outer, inner] = VALUE_CHIP.shadows;
  const grown = (px: number) => ({ x0: c.x - P(w / 2 + px), y0: c.y - P(h / 2 + px), x1: c.x + P(w / 2 + px), y1: c.y + P(h / 2 + px) });
  const boxes: Box[] = [
    { kind: "box", key: `${c.key}:under`, ...grown(inner.spreadPx), radiusPx: h / 2 + inner.spreadPx, shadow: inner, opacity },
    {
      kind: "box",
      key: c.key,
      ...grown(0),
      radiusPx: h / 2,
      fill: COLORS.background,
      fillAlpha: VALUE_CHIP.fill,
      line: { widthPx: VALUE_CHIP.border, color: lit > 0 ? mixed(COLORS.hairline, COLORS.highlight, lit) : COLORS.hairline },
      shadow: outer,
      opacity,
    },
  ];
  const top = c.y + P(h / 2);
  const text: PageText = { key: c.key, x: c.x, y: top - P(VALUE_CHIP.border + baselineIn(VALUE_CHIP.line, VALUE_CHIP.size)), anchor: "middle", text: c.text, sizePx: VALUE_CHIP.size, color: COLORS.ink, opacity };
  return { boxes, text };
}

/**
 * A value about to be placed (`valueSpots`), on the screen's way round - y
 * down: its point `o`; its own atoms where they are seen (`own`); its chip,
 * saying `text`, `page` of the screen's units to a page pixel; the way off its
 * point it goes where it must - square to a distance's line, out from an
 * angle's atoms - and where it stood last about its point, `was`; and the
 * stick its point is on, which it stands beside (`stick`).
 */
export function valueAt(o: { x: number; y: number }, own: readonly { x: number; y: number }[], text: string, page: number, was?: SpotAbout, stick?: StickUnder | null): ValueAt {
  const { w, h } = valueChipSize(text);
  const way =
    own.length === 2
      ? { x: own[0].y - own[1].y, y: own[1].x - own[0].x }
      : own.length
        ? { x: o.x - own.reduce((t, q) => t + q.x, 0) / own.length, y: o.y - own.reduce((t, q) => t + q.y, 0) / own.length }
        : { x: 0, y: 0 };
  return { o, half: { x: (w / 2) * page, y: (h / 2) * page }, way: Math.hypot(way.x, way.y) > 1e-9 ? way : { x: 0, y: -1 }, ...(was ? { was } : {}), ...(stick ? { stick } : {}) };
}

/** Where each of `values` is put: its point and its spot about it (`valueSpots`), its middle. */
export function valuesPlaced(values: readonly ValueAt[], page: number): { spot: SpotAbout; at: { x: number; y: number } }[] {
  return valueSpots(values, page).map((spot, k) => ({ spot, at: { x: values[k].o.x + spot.r * Math.cos(spot.a), y: values[k].o.y + spot.r * Math.sin(spot.a) } }));
}

/** How far apart two values of different molecules are kept, in page pixels; and how many passes parting them takes at the most. */
export const VALUES_APART_PX = 2;
const PARTING_PASSES = 8;

/**
 * How far each of the values `boxes` (on the screen's way round, y down) is
 * moved up or down, where they run into one another - the values of every
 * molecule on the page, or in a picture, together: each pair overlapping
 * moved apart, half the overlap each way and `apart` more, a few passes
 * over, those higher first. Worked out afresh from where each is put, so a
 * value that no longer overlaps goes back.
 */
export function partedValues(boxes: readonly LabelBox[], apart: number): number[] {
  const order = boxes.map((b, i) => ({ i, left: b.x - b.hx, right: b.x + b.hx, top: b.y - b.hy, bottom: b.y + b.hy, dy: 0 }));
  order.sort((a, b) => a.top + a.bottom - (b.top + b.bottom));
  for (let pass = 0; pass < PARTING_PASSES; pass++) {
    let moved = false;
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const a = order[i];
        const b = order[j];
        if (a.right <= b.left || b.right <= a.left) continue;
        const over = a.bottom + a.dy + apart - (b.top + b.dy);
        if (over <= 0 || b.bottom + b.dy + apart <= a.top + a.dy) continue;
        a.dy -= over / 2;
        b.dy += over / 2;
        moved = true;
      }
    }
    if (!moved) break;
  }
  const out = new Array<number>(boxes.length).fill(0);
  for (const b of order) out[b.i] = b.dy;
  return out;
}
