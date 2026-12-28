/**
 * The width a picture is asked for as it is exported (docs/FILE-IO.md, *Save
 * and Export*): as drawn, a journal's column, or one typed, in millimetres
 * or inches. A drawing wider than that is made smaller, all of it alike - its
 * bonds, letters and lines by one factor - and what they come to is said
 * before anything is written; a drawing as narrow or narrower is written at
 * its own size, never enlarged and never padded.
 */
import type { OptionValues } from "../options";

const MM_PER_INCH = 25.4;
const PX_PER_INCH = 96;

/** The width choices that are not a number of millimetres: as drawn, and the one typed (its words the option `typedWidth`). */
export const AS_DRAWN = "drawn";
export const TYPED = "typed";

/** A size in CSS pixels, in millimetres. */
export const mmOfPx = (px: number): number => (px / PX_PER_INCH) * MM_PER_INCH;

/** A number as it is said: to a tenth - under one, to a hundredth - with no nought at its end. */
const said = (v: number): string => String(Number(v.toFixed(v < 1 ? 2 : 1)));

/** A width typed - "120", "120 mm", "4.5 in", a comma as good as a point - as its number and unit; null where it reads as none, or as less than a millimetre. */
function typedParts(text: string): { value: number; unit: "mm" | "in" } | null {
  const m = /^\s*(\d+(?:[.,]\d*)?|[.,]\d+)\s*(mm|in|")?\s*$/i.exec(text);
  if (!m) return null;
  const value = Number(m[1].replace(",", "."));
  const unit = !m[2] || m[2].toLowerCase() === "mm" ? "mm" : "in";
  return value * (unit === "in" ? MM_PER_INCH : 1) >= 1 ? { value, unit } : null;
}

/** A width typed, in millimetres, to a thousandth: 3.5 in is 88.9 mm, wherever it is shown; null where it reads as none. */
export function readWidth(text: string): number | null {
  const w = typedParts(text);
  return w && Math.round(w.value * (w.unit === "in" ? MM_PER_INCH : 1) * 1000) / 1000;
}

/** A width typed, as the choice it becomes is called: "120 mm", "4.5 in"; null where it reads as none. */
export function widthName(text: string): string | null {
  const w = typedParts(text);
  return w && `${w.value} ${w.unit}`;
}

/** The width a writer's options ask for, in millimetres; null for the drawing's own. */
export function widthAsked(values: OptionValues): number | null {
  const v = String(values.width ?? AS_DRAWN);
  return v === AS_DRAWN ? null : readWidth(v === TYPED ? String(values.typedWidth ?? "") : v);
}

/** How many times its own size a drawing `drawnMm` wide is written, asked for `askedMm` wide: smaller where it is wider, else as it is. */
export const factorFor = (askedMm: number | null, drawnMm: number): number => (askedMm != null && askedMm < drawnMm ? askedMm / drawnMm : 1);

/** An SVG of the drawing (lib/chem/layout2d `createSVG`) `factor` times its size: the width and height it says, and nothing else of it, so that all in it is as much smaller. */
export function sizedSvg(svg: string, factor: number): string {
  if (factor === 1) return svg;
  return svg.replace(/<svg\b[^>]*>/, (head) => head.replace(/ (width|height)="([^"]+)"/g, (_, name: string, v: string) => ` ${name}="${Number(v) * factor}"`));
}

/**
 * An SVG as it is written to a file: its width and height, CSS pixels as they are made, in points, with the unit, as a column's are
 * (presenting/printPage) - a program that takes a bare number for something else than a pixel opens it as large all the same.
 */
export function svgInPoints(svg: string): string {
  return svg.replace(/<svg\b[^>]*>/, (head) => head.replace(/ (width|height)="([\d.e+-]+)"/g, (_, name: string, v: string) => ` ${name}="${Number(((Number(v) * 72) / PX_PER_INCH).toFixed(4))}pt"`));
}

/** A drawing as its picture draws it at its own size: how large, in CSS pixels, and the sizes on it in points - its style's bonds, letters and lines, null where it has none, and the smallest letters on it; `named`, the typefaces of its words that an SVG only names (utils/withLetters `typefacesNamed`). */
export type PictureDrawn = { width: number; height: number; bond: number | null; letters: number | null; smallest: number | null; line: number | null; named?: readonly string[] };

/** What is said of the typefaces an SVG only names (`PictureDrawn` `named`), before it is written; null where it carries the letters of all its words, or names one every reader has. */
export function namedSaid(typefaces: readonly string[]): string | null {
  if (!typefaces.length) return null;
  const [one, last] = [typefaces.length === 1, typefaces[typefaces.length - 1]];
  return `The SVG only names ${one ? last : `${typefaces.slice(0, -1).join(", ")} and ${last}`}: on a computer without ${one ? "it, its" : "them, their"} words are drawn in another typeface.`;
}

/**
 * What is said of a drawing's width before it is written: as drawn - and, where it is narrower than the width asked, that this is the most
 * it may be, since it is never enlarged - or made as wide as asked, with what its bonds, letters and lines come to.
 */
export function widthSaid(d: PictureDrawn, askedMm: number | null): string {
  const mm = mmOfPx(d.width);
  const k = factorFor(askedMm, mm);
  if (k === 1) return `As drawn: ${said(mm)} mm wide.${askedMm != null && said(askedMm) !== said(mm) ? ` ${said(askedMm)} mm is the most.` : ""}`;
  const sizes = [
    ...(d.bond != null ? [`bonds ${said(d.bond * k)} pt`] : []),
    ...(d.letters != null ? [`letters ${said(d.letters * k)} pt`] : []),
    // (words set smaller than the labels, a mark beside an atom: the first to be too small to read)
    ...(d.letters != null && d.smallest != null && said(d.smallest * k) !== said(d.letters * k) && d.smallest < d.letters ? [`the smallest ${said(d.smallest * k)} pt`] : []),
    ...(d.line != null ? [`lines ${said(d.line * k)} pt`] : []),
  ];
  return `${said(mm)} mm made ${said(mm * k)} mm${sizes.length ? `: ${sizes.join(", ")}` : ""}.`;
}

/**
 * Why a drawing cannot be a picture of pixels as wide as asked at `dpi`, and
 * what can be: the finest of the resolutions offered that fits at that width,
 * and how wide it may be at the one chosen. Null where it can. `fits`: the
 * resolution, no more than asked, that a picture so large in CSS pixels can
 * be drawn at.
 */
export function tooLargeSaid(d: Pick<PictureDrawn, "width" | "height">, askedMm: number | null, dpi: number, offered: readonly number[], fits: (width: number, height: number, dpi: number) => number): string | null {
  const mm = mmOfPx(d.width);
  const k = factorFor(askedMm, mm);
  const at = fits(d.width * k, d.height * k, dpi);
  if (at >= dpi) return null;
  const finest = Math.max(...offered.filter((r) => r <= at));
  // (as many pixels, so as much narrower as the resolution is finer; rounded down, to fit)
  const widest = Math.floor((mm * k * at) / dpi);
  return `Too large at ${dpi} dpi. ${Number.isFinite(finest) ? `${said(mm * k)} mm wide, it can be ${finest} dpi; at` : "At"} ${dpi} dpi, up to ${widest} mm wide.`;
}
