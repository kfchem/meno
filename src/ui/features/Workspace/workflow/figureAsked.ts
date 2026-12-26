/**
 * The page's own figure beside a question about what was read from it
 * (docs/PDF.md, *Asked beside To check*): which part of the PDF's page is
 * shown, and how large, so that its letters are read on the card without
 * going to the page. Lengths on the card in page px; on the PDF, in points.
 * Pure.
 */
import type { Box } from "../../../../lib/pdf/figures";
import type { CompoundSource, FigureSpot } from "../store/types";
import { regionOf } from "../utils/compoundSet";

/** A structure as its PDF draws it: the page, the part of it that holds the structure and the number under it, how long its bonds are there, and the places in doubt - none, where all of it is meant. */
export type FigureAsked = { pdf: string; page: number; box: Box; bond: number; about: readonly (readonly [number, number])[]; called?: string };

/** How far a number may stand from its structure, in points, and still be shown with it. */
const CAPTION_NEAR = 40;
/** The paper kept round a number that reaches past its structure, in points. */
const CAPTION_MARGIN = 2;
/** A structure's box and its number's, as one. */
const withNumber = (s: Box, c: Box): Box => [
  c[0] < s[0] ? c[0] - CAPTION_MARGIN : s[0],
  c[1] < s[1] ? c[1] - CAPTION_MARGIN : s[1],
  c[2] > s[2] ? c[2] + CAPTION_MARGIN : s[2],
  c[3] > s[3] ? c[3] + CAPTION_MARGIN : s[3],
];
/** A figure's letters are so much of its bonds' length: 10 points of 14.4, as journals ask for them. */
const LETTERS_OF_BOND = 10 / 14.4;
/** How long a figure's bonds are taken to be where nothing says. */
const BOND = 14.4;

/** The figure a structure was read from: the place of its sources its atoms were read at (`seen`), else the first; `about`, the places in doubt. None where no source names a place. */
export function figureOf(sources: readonly CompoundSource[], seen: readonly FigureSpot[], about: readonly FigureSpot[] = [], called?: string): FigureAsked | null {
  const at = about[0] ?? seen[0];
  const places = sources.flatMap((s) => {
    const r = regionOf(s.at);
    return r ? [{ s, r }] : [];
  });
  const inside = ({ r }: (typeof places)[number]) => !!at && r.pdf === at.sha256 && r.page === at.page && at.x >= r.box[0] - 1 && at.x <= r.box[2] + 1 && at.y >= r.box[1] - 1 && at.y <= r.box[3] + 1;
  const from = places.find(inside) ?? places[0];
  if (!from) return null;
  const { r } = from;
  const own = r.box as Box;
  const c = regionOf(from.s.caption);
  const near = c && c.pdf === r.pdf && c.page === r.page && Math.max(c.box[0] - own[2], own[0] - c.box[2], c.box[1] - own[3], own[1] - c.box[3]) <= CAPTION_NEAR;
  return {
    pdf: r.pdf,
    page: r.page,
    box: near ? withNumber(own, c.box as Box) : own,
    bond: at?.bond || BOND,
    about: about.filter((p) => p.sha256 === r.pdf && p.page === r.page).map((p) => [p.x, p.y] as const),
    ...(called ? { called } : {}),
  };
}

/** How tall a figure's letters are on the card, in page px: no smaller than are read, and no larger than need be. */
export const LETTERS = { least: 8, most: 13 } as const;
/** How tall a figure is at most, the room between two, and the line that calls one something, in page px. */
export const FIGURE = { most: 132, gap: 6, called: 14 } as const;

/** One figure on the card: where, from the left and top of what holds them; the part of the page it shows; how tall its letters are. */
export type FigureLaid = { x: number; top: number; w: number; h: number; box: Box; letters: number };

/** A figure in a space `w` wide: all of it where its letters are read so - or where no place in it is meant -, else as much round the places in doubt as fits. */
function fitted(f: FigureAsked, w: number): Omit<FigureLaid, "x" | "top"> {
  const [wide, high] = [Math.max(1, f.box[2] - f.box[0]), Math.max(1, f.box[3] - f.box[1])];
  const letter = f.bond * LETTERS_OF_BOND;
  const whole = Math.min(LETTERS.most / letter, w / wide, FIGURE.most / high);
  const k = f.about.length ? Math.max(whole, LETTERS.least / letter) : whole;
  /** Along one side: what fits of `from` to `to`, its middle at the middle of what is meant, never past the figure. */
  const part = (from: number, to: number, room: number, i: 0 | 1): [number, number] => {
    if (to - from <= room) return [from, to];
    const at = f.about.map((p) => p[i]);
    const middle = (Math.min(...at) + Math.max(...at)) / 2;
    const start = Math.min(Math.max(middle - room / 2, from), to - room);
    return [start, start + room];
  };
  const [x0, x1] = part(f.box[0], f.box[2], w / k, 0);
  const [y0, y1] = part(f.box[1], f.box[3], FIGURE.most / k, 1);
  return { w: (x1 - x0) * k, h: (y1 - y0) * k, box: [x0, y0, x1, y1], letters: letter * k };
}

/** A question's figures in a card `w` page px wide inside: side by side, two to a line, where the letters of all are read so, else one under another; and how tall they are together, the room under them too. */
export function figuresLaid(figures: readonly FigureAsked[], w: number): { figures: FigureLaid[]; high: number } {
  if (!figures.length) return { figures: [], high: 0 };
  const half = (w - FIGURE.gap) / 2;
  const beside = figures.length > 1 ? figures.map((f) => fitted(f, half)) : [];
  const two = beside.length > 1 && beside.every((f) => f.letters >= LETTERS.least);
  const each = two ? beside : figures.map((f) => fitted(f, w));
  const [n, room] = two ? [2, half] : [1, w];
  const out: FigureLaid[] = [];
  let top = 0;
  for (let i = 0; i < each.length; i += n) {
    const line = each.slice(i, i + n);
    const high = Math.max(...line.map((f) => f.h));
    line.forEach((f, j) => out.push({ ...f, x: j * (room + FIGURE.gap) + (room - f.w) / 2, top: top + (high - f.h) / 2 }));
    top += high + (figures.some((f) => f.called) ? FIGURE.called : 0) + FIGURE.gap;
  }
  return { figures: out, high: top };
}
