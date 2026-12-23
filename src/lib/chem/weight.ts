import type { LayoutOptions } from "./layout2d";

/**
 * How heavy a part of a drawing is drawn, for emphasis (docs/EDITOR-2D.md, *Weight*): a bond's line in a width of its own (`Bond.weight`), an
 * atom's label bold (`Atom.weight`). A look, never chemistry: what a bold bond says - toward the viewer - no width says, however wide,
 * and no molfile, SMILES or name has one.
 *
 * A bond's width is kept as a share of the style's line, so that it stays as much heavier or lighter in another style, and larger with a
 * structure shown larger. It is typed and said in points, the style's line being so many wide.
 */

/** A label set bold (`Atom.weight`); unset, regular. */
export type LabelWeight = "bold";

/** How far a bold letter's ink stands out past the regular one's, in ems: the outline the page draws a bold label with (the canvas's textBatch `BOLD`). */
export const BOLD_GROWS = 0.035;

/** The widths a bond's line can be given, in points: from the thinnest line a style can have, still seen, to the widest bold bond one can have (./styleFields `lineThickness`, `boldThickness`). */
export const BOND_WIDTH_PT = { least: 0.1, most: 8 } as const;

/** The shares of a style's line a file may hold: from the least width in a style of the thickest line to the most in one of the thinnest. */
const SHARE_LEAST = BOND_WIDTH_PT.least / 3;
const SHARE_MOST = BOND_WIDTH_PT.most / 0.1;

/** Whether `v` is a bond's weight as a file gives one. */
export const isLineShare = (v: unknown): v is number => typeof v === "number" && v >= SHARE_LEAST * 0.999 && v <= SHARE_MOST * 1.001;

/** A width as it is said and typed, in points: to three places. */
export const saidPt = (pt: number): number => Math.round(pt * 1000) / 1000;

/**
 * The share of the style's line, `linePt` points wide, that a bond typed `pt` points wide is kept with - to six places, more than give
 * the number typed back; none (null) where that is the style's own width.
 */
export function shareTyped(pt: number, linePt: number): number | null {
  return saidPt(pt) === saidPt(linePt) ? null : Math.round((pt / linePt) * 1e6) / 1e6;
}

/** The width in points of a line of `share` of the style's, as it is said. */
export const widthSaid = (share: number | undefined, linePt: number): number => saidPt((share ?? 1) * linePt);

/** How wide a line is, as a share of the style's, once kept within the widths a bond can be given - in a style whose line is thicker or thinner than the one it was typed in. */
export function lineShare(opts: LayoutOptions, share: number | undefined): number {
  if (share == null) return 1;
  if (!opts.pointPx) return share;
  const inPt = opts.pointPx / opts.lineWidthPx;
  return Math.min(Math.max(share, BOND_WIDTH_PT.least * inPt), Math.max(1, BOND_WIDTH_PT.most * inPt));
}

/** How wide a bold bond is drawn, in `opts`' units: as the style says, or two thirds of a wedge's broad end. */
export const boldWidth = (opts: LayoutOptions): number => opts.boldWidthPx ?? (opts.wedgeWidthPx * 2) / 3;
