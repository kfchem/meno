/**
 * A molecule's frames chip as WebGL draws it (docs/WORKSPACE.md, *Drawn by
 * WebGL*): its box and its line of words, in the sizes its HTML had - the
 * rest of it, opened, in `liveChip`.
 */
import type { SaidRun } from "../utils/chipSaid";
import { COLORS } from "../../../theme/colors";
import { SUB_DROP, SUB_SCALE, SUP_RISE } from "../../../../lib/chem/layout2d";
import type { SetRun } from "../utils/propertiesSaid";
import type { Rect, Region } from "./hits";
import type { Shape } from "./shapes";
import { baselineIn, fitted, textWidth, type PageText } from "./texts";
import { pagePx } from "./units";

/** Its words' size and line, its room either side and above and below them, its corners and line, and its shadow - its HTML's, in page px. */
export const CHIP = { size: 11, line: 18, side: 10, pad: 4, border: 1, radius: 16, shadow: { blurPx: 2, offsetYPx: 1, alpha: 0.05 } } as const;
/** How opaque it is shut, letting the page show through a little, and its fill: as its HTML was shut. */
export const CHIP_SHUT = { opacity: 0.75, fill: 0.85 } as const;

/**
 * The chip's look as CSS says it, for what stands under it in HTML - Make
 * again, Edited from - so that every chip is one style: its room, line, words,
 * hairline, fill, shadow and rest opacity as above, full once pointed at
 * (`CHIP`, `CHIP_SHUT`; chips.test pins them to each other, and its shadow
 * - `meno-chip-shadow` in App.css - to `CHIP.shadow`).
 */
export const CHIP_HTML =
  "w-max whitespace-nowrap rounded-full border border-gh-line bg-white/85 px-[9px] py-[4px] text-[11px] leading-[18px] text-gh-gray opacity-75 meno-chip-shadow transition-opacity duration-150 ease-meno hover:opacity-100";

/** Its runs as they are drawn - each cut to its most, after its room - and how wide they come to, in page px. */
export function chipLine(runs: readonly SaidRun[]): { runs: { text: string; tone: SaidRun["tone"]; from: number }[]; width: number } {
  let x = 0;
  const out = runs.map((r) => {
    x += r.gapPx ?? 0;
    const text = fitted(r.text, CHIP.size, 400, r.mostPx);
    const from = x;
    x += textWidth(text, CHIP.size);
    return { text, tone: r.tone, from };
  });
  return { runs: out, width: x };
}

/** A chip's plate - its fill, hairline, corners and shadow - over `box`: every chip's, the one under a molecule and the one of rows. */
export const chipPlate = (key: string, box: Rect, fill: number, opacity: number, z: number): Shape => ({
  kind: "box",
  key,
  ...box,
  radiusPx: CHIP.radius,
  fill: COLORS.background,
  fillAlpha: fill,
  line: { widthPx: CHIP.border, color: COLORS.hairline },
  shadow: CHIP.shadow,
  opacity,
  z,
});

/** The room between a row's name and its value, in page px. */
const ROW_GAP = 8;
/** A chip's row: its name, quiet, and its value - or, with no name, the value across the whole of it. */
export type ChipRow = { key: string; label: readonly SetRun[]; value: readonly SetRun[] };

const runSize = (r: SetRun) => CHIP.size * (r.set ? SUB_SCALE : 1);
const runsWide = (runs: readonly SetRun[]) => runs.reduce((w, r) => w + textWidth(r.text, runSize(r)), 0);

/** How wide the names of `rows` are, and the whole chip with its sides, and how tall it is, in page px. */
export function rowsMeasured(rows: readonly ChipRow[]): { labels: number; width: number; height: number } {
  const labels = rows.reduce((w, r) => Math.max(w, runsWide(r.label)), 0);
  const inner = rows.reduce((w, r) => Math.max(w, (r.label.length ? labels + ROW_GAP : 0) + runsWide(r.value)), 0);
  return { labels, width: inner + 2 * CHIP.side, height: 2 * (CHIP.border + CHIP.pad) + rows.length * CHIP.line };
}

/** A chip of rows hanging from `at`, the middle of its top, `size` as far as its width and height have come; each row a region of its own, by its key. */
export function rowsChip(key: string, rows: readonly ChipRow[], at: { x: number; y: number }, size: { width: number; height: number }, look: { opacity: number; fill: number }): { shapes: Shape[]; texts: PageText[]; regions: Region[]; box: Rect } {
  const P = pagePx;
  const { labels } = rowsMeasured(rows);
  const box = { x0: at.x - P(size.width) / 2, y0: at.y - P(size.height), x1: at.x + P(size.width) / 2, y1: at.y };
  const texts: PageText[] = [];
  const regions: Region[] = [{ key, part: "chip", rect: box, z: 0 }];
  const left = CHIP.side - size.width / 2;
  rows.forEach((r, i) => {
    const top = CHIP.border + CHIP.pad + i * CHIP.line;
    const line = at.y - P(top + baselineIn(CHIP.line, CHIP.size));
    const put = (what: string, runs: readonly SetRun[], from: number, color: string) => {
      let x = from;
      runs.forEach((run, k) => {
        const off = run.set === "low" ? -SUB_DROP : run.set === "high" ? SUP_RISE : 0;
        texts.push({ key: `${key}:${r.key}:${what}${k}`, x: at.x + P(x), y: line + P(off * CHIP.size), anchor: "start", text: run.text, sizePx: runSize(run), color, opacity: look.opacity, z: 1 });
        x += textWidth(run.text, runSize(run));
      });
    };
    put("l", r.label, left, COLORS.quiet);
    put("v", r.value, left + (r.label.length ? labels + ROW_GAP : 0), r.label.length ? COLORS.ink : COLORS.quiet);
    regions.push({ key, part: r.key, rect: { x0: box.x0, x1: box.x1, y0: at.y - P(top + CHIP.line), y1: at.y - P(top) }, z: 1 });
  });
  return { shapes: [chipPlate(key, box, look.fill, look.opacity, 0)], texts, regions, box };
}
