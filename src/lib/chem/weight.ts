import type { LayoutOptions } from "./layout2d";

/**
 * How heavy a line is, besides the regular: an arrow's (./reactionArrow), and a bond's where a part of a drawing is given one
 * (`Bond.weight`). A look, never chemistry: what a bold bond says - toward the viewer - no weight says, and no molfile, SMILES or
 * name has it (docs/EDITOR-2D.md, *Weight*).
 */
export type LineWeight = "thin" | "thick";
export const LINE_WEIGHTS: readonly LineWeight[] = ["thin", "thick"];

/** A label set bold (`Atom.weight`); unset, regular. */
export type LabelWeight = "bold";

/** A thin and a thick line's width, as a share of the regular one's: as a shape's thin and thick lines are of its regular one (./shapes `WEIGHT_PT`). */
export const WEIGHT_SHARE: Record<LineWeight, number> = { thin: 0.6, thick: 2 };

/** How far a bold letter's ink stands out past the regular one's, in ems: the outline the page draws a bold label with (the canvas's textBatch `BOLD`). */
export const BOLD_GROWS = 0.035;

/** Whether `v` is a line's weight as a file gives one. */
export const isLineWeight = (v: unknown): v is LineWeight => (LINE_WEIGHTS as readonly unknown[]).includes(v);

/** How wide a bold bond is, in the options' units: the style's own width, or two thirds of a wedge's broad end. */
const boldWidth = (opts: LayoutOptions) => opts.boldWidthPx ?? (opts.wedgeWidthPx * 2) / 3;

/**
 * How wide a line of weight `weight` is in a style, as a share of its regular line. A thick one is twice as wide - but never nearer a
 * bold bond's width than a regular line's, halfway between the two at the most, so that it is not taken for one in a style whose bold
 * bond is slight - and never thinner than a regular line.
 */
export function lineShare(opts: LayoutOptions, weight: LineWeight | undefined): number {
  if (!weight) return 1;
  if (weight === "thin") return WEIGHT_SHARE.thin;
  const halfway = (1 + boldWidth(opts) / opts.lineWidthPx) / 2;
  return Math.max(1, Math.min(WEIGHT_SHARE.thick, halfway));
}
