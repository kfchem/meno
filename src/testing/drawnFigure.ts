/**
 * Meno's own drawing of a structure as the lines and letters a page of a PDF gives (`FigureDrawn`), so that a test reads a figure made
 * from a structure it states, in any style and turned any way - never one from anywhere else.
 */
import type { FigureDrawn, FigureLetter, FigurePath, PathStep } from "../lib/figure/drawn";

/** How wide a sans serif's letters are set, in their size, near enough: what is not here is as wide as a digit. */
const WIDE: Record<string, number> = { M: 0.833, W: 0.944, m: 0.833, w: 0.722, i: 0.222, l: 0.222, I: 0.278, t: 0.278, f: 0.278, r: 0.333, "+": 0.584, "-": 0.333, "\u2212": 0.584, "(": 0.333, ")": 0.333, N: 0.722, H: 0.722, C: 0.722, D: 0.722, O: 0.778, S: 0.667, P: 0.667, F: 0.611, B: 0.667, T: 0.611, E: 0.667, A: 0.667, R: 0.722, L: 0.556, s: 0.5, c: 0.5 };
const wide = (c: string) => WIDE[c] ?? 0.556;

/** A letter set from a point on its baseline, `size` points high: the box of its ink, and of its place on the line. */
export function letterAt(c: string, x: number, y: number, size: number): FigureLetter {
  const w = wide(c) * size;
  const [side, tail] = [0.07 * size, /[gpqy]/.test(c)];
  const [top, foot] = c === "+" ? [0.5, 0.02] : /[-\u2212]/.test(c) ? [0.32, 0.24] : [/[acegmnopqrsuvwxyz]/.test(c) ? 0.53 : 0.72, tail ? -0.21 : 0];
  return { c, box: [x + side, y - top * size, x + w - side, y - foot * size], at: [x, y], size, loose: [x, y - 0.9 * size, x + w, y + 0.2 * size], dir: 0 };
}

/** A drawing Meno made as SVG, as the figure of a page: its paths and lines, each of its letters, in points. */
export function figureOfSvg(svg: string): FigureDrawn {
  const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
  const num = (tag: string, name: string) => Number(attr(tag, name) ?? 0);
  const view = /viewBox="([^"]*)"/.exec(svg)![1].split(/\s+/).map(Number);
  // (a pixel is three quarters of a point)
  const k = (num(svg.slice(0, svg.indexOf(">")), "width") / view[2]) * 0.75;
  const X = (x: number) => 100 + (x - view[0]) * k;
  const Y = (y: number) => 100 + (y - view[1]) * k;
  const ink = (c: string | undefined) => (!c || c === "none" ? null : c.length === 7 ? `${c}ff` : c);
  const paths: FigurePath[] = [];
  const letters: FigureLetter[] = [];
  for (const [, name, tag, text] of svg.matchAll(/<(path|line|text)\b([^>]*)>([^<]*)/g)) {
    const dash = !!attr(tag, "stroke-dasharray");
    if (name === "line") {
      paths.push({ fill: null, stroke: ink(attr(tag, "stroke")), width: num(tag, "stroke-width") * k, d: [["M", X(num(tag, "x1")), Y(num(tag, "y1"))], ["L", X(num(tag, "x2")), Y(num(tag, "y2"))]], dash });
    } else if (name === "path") {
      const way = attr(tag, "d")!;
      if (/[^MLZe\d\s.,-]/.test(way)) throw new Error(`a path this does not read: ${way}`);
      const steps = [...way.matchAll(/([MLZ])\s*(?:(-?[\d.e-]+)[\s,]+(-?[\d.e-]+))?/g)];
      const d = steps.map((s): PathStep => (s[1] === "Z" ? ["Z"] : [s[1] as "M" | "L", X(Number(s[2])), Y(Number(s[3]))]));
      paths.push({ fill: ink(attr(tag, "fill")), stroke: ink(attr(tag, "stroke")), width: num(tag, "stroke-width") * k || 1, d, dash });
    } else {
      const size = num(tag, "font-size") * k;
      const anchor = attr(tag, "text-anchor");
      let x = X(num(tag, "x")) - (anchor === "middle" ? 0.5 : anchor === "end" ? 1 : 0) * [...text].reduce((t, c) => t + wide(c) * size, 0);
      for (const c of text) {
        letters.push(letterAt(c, x, Y(num(tag, "y")), size));
        x += wide(c) * size;
      }
    }
  }
  return { paths, letters, pictures: [] };
}
