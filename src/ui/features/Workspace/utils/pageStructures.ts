/**
 * The structures a PDF's page is picked by (docs/PDF.md, *Structures picked
 * from a PDF*): each figure drawn with lines read as a scheme is (./figures
 * `schemeDrawn`), and every structure in it - one of its atoms and the
 * atoms bonded to it, on and on - taken as one: where it lies on the page,
 * its bonds and its own labels, so that the pointer finds it as it finds a
 * word; and what it reads as, ready to be put down, or why it is not read
 * whole. An arrow, a "+" and words are never a structure's: they are no
 * atom of it.
 */
import type { Box, FigureDrawn, FigureLetter } from "../../../../lib/figure/drawn";
import { setLineSays, type LineSays, type PageObject } from "../../../../lib/pdf/figures";
import type { FigureRead } from "../../../../lib/figure/read";
import type { GlyphShape } from "../../../../lib/figure/glyphs";
import type { Model } from "../store/types";
import { readDrawnLabel } from "../../../../lib/figure/structure";
import { abbreviationStructure } from "../../../../lib/chem/abbreviations";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { atomAs, figureLabels, modelOf, overBondedWhy, schemeDrawn, type FigureResult, type Unread } from "./figures";

type Point = { x: number; y: number };

/** One structure drawn on a page: where it lies - its bonds, its atoms and its labels, in the page's points from its top left - how near the pointer must come to take it, and what it reads as, or why not. */
export type PageStructure = {
  /** Which it is on its page: its figure's place among the page's figures, and its own among that figure's. */
  key: string;
  bonds: [Point, Point][];
  atoms: Point[];
  labels: Box[];
  /** A box round all of it. */
  box: Box;
  /** Its bonds' open ends: atoms of one bond, with no label - where a label not read would be set. */
  ends: Point[];
  /** How near the pointer must come to a bond or a label to take it: a third of a bond as the figure draws one. */
  reach: number;
  /** What it reads as - its middle at naught, a bond as long as Meno draws one - or why it is not read whole. */
  read: FigureResult | Unread;
};

/** How near the pointer must come to a structure's bond or label to take it, in bonds as drawn: a third - closer than to the next structure, or a "+" between them. */
const REACH = 1 / 3;

/** Something on the page outside a structure's own figure - words, or lines - and what its words say, where they are words. */
export type Beside = { box: Box; text?: string; kind?: PageObject["kind"] };

/** How far a segment lies from a box: naught where it crosses it. */
function segmentToBox(a: Point, b: Point, box: Box): number {
  const [x0, y0, x1, y1] = box;
  const inside = (p: Point) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  if (inside(a) || inside(b)) return 0;
  const corners: Point[] = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  const cross = (p: Point, q: Point, r: Point, t: Point) => {
    const d = (u: Point, v: Point, w: Point) => (v.x - u.x) * (w.y - u.y) - (v.y - u.y) * (w.x - u.x);
    return d(p, q, r) * d(p, q, t) < 0 && d(r, t, p) * d(r, t, q) < 0;
  };
  if (corners.some((c, k) => cross(a, b, c, corners[(k + 1) % 4]))) return 0;
  return Math.min(toBox(a, box), toBox(b, box), ...corners.map((c) => toSegment(c, a, b)));
}

/** How far a box lies from another: naught where they meet. */
const boxToBox = (p: Box, q: Box) => Math.hypot(Math.max(q[0] - p[2], 0, p[0] - q[2]), Math.max(q[1] - p[3], 0, p[1] - q[3]));

/**
 * A figure that is a picture drawn too small to read (lib/figure/tracedRead): one structure refused, lit along the picture's lines
 * as traced (`lines`, in the page's points) and saying why where it is pressed, as any structure refused does. Its lines are too
 * small to aim at, a third of their own bond: it is taken anywhere over them (their box, as a label's is), and reached and lit as a
 * structure drawn with a bond of `least` at the least - the least a picture is read at, in the page's points.
 */
export function pictureUnread(lines: readonly [Point, Point][], figure: number, why: string, least = 0): PageStructure {
  const ends = lines.flat();
  const lengths = lines.map(([a, b]) => dist(a, b)).sort((p, q) => p - q);
  const box: Box = [Math.min(...ends.map((p) => p.x)), Math.min(...ends.map((p) => p.y)), Math.max(...ends.map((p) => p.x)), Math.max(...ends.map((p) => p.y))];
  return {
    key: `${figure}:0`,
    bonds: lines.map(([a, b]): [Point, Point] => [a, b]),
    atoms: [],
    labels: [box],
    box,
    ends: [],
    reach: REACH * Math.max(lengths[Math.floor(lengths.length / 2)] ?? 0, least),
    read: { none: why },
  };
}

/** How much further than its reach a press takes a structure: within half a bond of its bonds, atoms and labels, before words beside it - a scheme's conditions, a line of text - are pressed. */
export const PRESS_WIDENED = 1.5;

/** What else a figure has drawn that is no structure's - its arrows, "+" signs and words - where the pointer finds nothing to take. */
export type PageMarks = { segments: [Point, Point][]; points: Point[]; boxes: Box[] };

/** How far from a structure a lone labelled atom - an ion beside it, Na+ by an acetate - may be and still be its, in bonds as drawn. */
const LONE_JOINS = 1.6;
/**
 * How far an ion set in a row with a structure - level with the atom of it nearest the ion, or with its middle, as Meno lays a
 * salt's pieces out in a row, each centred on it (lib/layout/engine) - may be, in bonds: a salt's counter-ion, NMe4+ Br-.
 */
const ION_ROW = 3;
/** The paper Meno sets between the ink of one piece of a drawing and the next's, in bonds (lib/layout/engine): a salt's ion, as far again past ION_ROW, is still said not taken where it is not. */
const PIECE_GAP = 1.5;

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);

/** How far a point lies from a segment. */
export function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** How far a point lies from a box: naught inside it. */
function toBox(p: Point, [x0, y0, x1, y1]: Box): number {
  return Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y, 0, p.y - y1));
}

/** The box round points and boxes. */
function boxRound(points: readonly Point[], boxes: readonly Box[]): Box {
  const xs = [...points.map((p) => p.x), ...boxes.flatMap((b) => [b[0], b[2]])];
  const ys = [...points.map((p) => p.y), ...boxes.flatMap((b) => [b[1], b[3]])];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** An atom's charge as a figure read has it: its label's, and one drawn by it in a ring. */
function chargeOf(a: FigureRead["atoms"][number]): number {
  const label = a.label ? readDrawnLabel(a.label, figureLabels) : null;
  return (label?.read ? (label.charge ?? 0) : 0) + (a.marked ?? 0);
}

/**
 * The sign of the charge a word is written with, read as a label or not: a label's charge, where it reads with one; else, a word
 * written as an ion - a capital, letters and digits, a + or - at its end (Bu4N+, a group's name Meno does not know, an OTf- read
 * as its group) - its sign; else naught.
 */
function writtenSign(text: string): number {
  const t = text.trim();
  const label = readDrawnLabel(t, figureLabels);
  if (label.read && label.charge) return Math.sign(label.charge);
  const m = /^[A-Z][A-Za-z0-9]*([+\-\u2212])$/.exec(t);
  return m ? (m[1] === "+" ? 1 : -1) : 0;
}

/** Whether segments p-q and r-s cross. */
function crosses(p: Point, q: Point, r: Point, s: Point): boolean {
  const side = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
  return side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0;
}

/** What of a scheme lies between its structures, in the figure read's own points: its arrows' pieces, and its "+" signs. */
export type Apart = { segments: readonly [Point, Point][]; pluses: readonly Point[] };

/** Whether nothing of a scheme lies between two points: no arrow's piece across the way, no "+" within half a bond of it. */
function clearBetween(apart: Apart, bond: number, p: Point, q: Point): boolean {
  return !apart.segments.some(([r, s]) => crosses(p, q, r, s)) && !apart.pluses.some((c) => toSegment(c, p, q) < 0.5 * bond);
}

/**
 * The atoms of a figure read, in its structures: each atom's structure's place, by atom - none that is one line with no label,
 * nor a lone labelled atom by no structure. A lone labelled atom is the structure's it lies by, within LONE_JOINS bonds (an ion
 * level with the atom nearest it, ION_ROW), with no arrow nor "+" between them (`apart`): an ion (Na+, Cl-) where the ions so
 * by it make it neutral - the structure carrying
 * their charge the other way, an ammonium's Cl-, a carboxylate's Na+ - and else its own: never a neutral molecule's, nor
 * across a scheme. Each with the ions of the other charge as near as ION_ROW bonds it did not take, where it is charged still
 * (`missed`, their labels): a counter-ion of it, perhaps, not read as one.
 */
function structuresIn(f: FigureRead, apart: Apart = { segments: [], pluses: [] }): { ids: number[]; missed: string[] }[] {
  const up = f.atoms.map((_, i) => i);
  const top = (i: number): number => (up[i] === i ? i : (up[i] = top(up[i])));
  for (const b of f.bonds) up[top(b.a)] = top(b.b);
  const bonded = new Set(f.bonds.flatMap((b) => [b.a, b.b]));
  const groups = new Map<number, number[]>();
  f.atoms.forEach((_, i) => {
    if (!bonded.has(i)) return;
    const r = top(i);
    groups.set(r, [...(groups.get(r) ?? []), i]);
  });
  const found = [...groups.values()];
  // (nothing of the scheme between two points: no arrow's piece across the way, no "+" within half a bond of it)
  const clear = (p: Point, q: Point) => clearBetween(apart, f.bond, p, q);
  // (each lone labelled atom by the structure nearest it, the way clear; those by each, nearest first)
  const by = new Map<number[], { i: number; d: number }[]>();
  const alone: number[] = [];
  // (the box round the figure's bonds: a lone label within it, or as near a structure as it may be its, may be an ion of its
  // own; one further out - a word of a caption or a table, "Na+" - is words, as any other is)
  const xs = [...bonded].map((i) => f.atoms[i].x);
  const ys = [...bonded].map((i) => f.atoms[i].y);
  const lengths = f.bonds.map((b) => dist(f.atoms[b.a], f.atoms[b.b])).sort((p, q) => p - q);
  const between = lengths.length ? lengths[Math.floor(lengths.length / 2)] : f.bond;
  const drawn = (p: Point) => xs.length > 0 && p.x >= Math.min(...xs) && p.x <= Math.max(...xs) && p.y >= Math.min(...ys) && p.y <= Math.max(...ys);
  f.atoms.forEach((a, i) => {
    if (bonded.has(i) || !a.label) return;
    let best: number[] | null = null;
    let near = Infinity;
    let candidate = drawn(a);
    // (an ion set level with the atom nearest it, a salt's counter-ion in a row with it, as far as ION_ROW bonds - bonds from atom
    // to atom, as all of them drawn short to labels are longer than their lines)
    const ion = chargeOf(a) !== 0;
    for (const g of found) {
      const j = g.reduce((m, k) => (dist(a, f.atoms[k]) < dist(a, f.atoms[m]) ? k : m), g[0]);
      const d = dist(a, f.atoms[j]);
      const ys = g.map((k) => f.atoms[k].y);
      const level = (y: number) => Math.abs(a.y - y) <= 0.5 * f.bond;
      // (in a row, as far as ION_ROW bonds of paper from the ink of its label to the ink of the atom's - as Meno sets a salt's
      // pieces apart, ink to ink - else LONE_JOINS from atom to atom)
      const row = ion && (level(f.atoms[j].y) || level((Math.min(...ys) + Math.max(...ys)) / 2));
      const inkOf = (k: number): Box => f.atoms[k].box ?? [f.atoms[k].x, f.atoms[k].y, f.atoms[k].x, f.atoms[k].y];
      if (row ? boxToBox(inkOf(i), inkOf(j)) > ION_ROW * Math.max(f.bond, between) : d > LONE_JOINS * f.bond) continue;
      candidate = true;
      if (d < near && clear(a, f.atoms[j])) [best, near] = [g, d];
    }
    if (best) by.set(best, [...(by.get(best) ?? []), { i, d: near }]);
    else if (candidate) alone.push(i);
  });
  // (taken nearest first while each brings its charge the structure's way back to naught - neutral, or none taken)
  for (const [g, near] of by) {
    let left = g.reduce((t, i) => t + chargeOf(f.atoms[i]), 0);
    const taken: number[] = [];
    for (const { i } of near.sort((p, q) => p.d - q.d)) {
      const c = chargeOf(f.atoms[i]);
      // (a label with no charge - a lone metal - its, as it lies by it)
      if (!c) g.push(i);
      else if (Math.sign(c) === -Math.sign(left) && Math.abs(c) <= Math.abs(left)) {
        taken.push(i);
        left += c;
      } else alone.push(i);
    }
    if (left === 0) g.push(...taken);
    else alone.push(...taken);
  }
  // (a structure charged still, by an ion of the other charge none took - as near as ION_ROW and PIECE_GAP bonds, atom to
  // atom, level or not - with no arrow nor "+" between, which says the two are apart: what is not known to be its
  // counter-ion is not known not to be)
  const taken = new Set(found.flat());
  const missed = new Map<number[], string[]>();
  for (const g of found) {
    const left = g.reduce((t, i) => t + chargeOf(f.atoms[i]), 0);
    if (!left) continue;
    const near = f.atoms.flatMap((a, i) => {
      if (taken.has(i) || bonded.has(i) || !a.label || Math.sign(chargeOf(a) || writtenSign(a.label)) !== -Math.sign(left)) return [];
      const j = g.reduce((m, k) => (dist(a, f.atoms[k]) < dist(a, f.atoms[m]) ? k : m), g[0]);
      return dist(a, f.atoms[j]) <= (ION_ROW + PIECE_GAP) * Math.max(f.bond, between) && clear(a, f.atoms[j]) ? [a.label] : [];
    });
    if (near.length) missed.set(g, near);
  }
  // (an ion by a structure taken by none is its own; any other lone label is words, not a structure: a "DP4+" in a figure, a lone H)
  for (const i of alone) if (chargeOf(f.atoms[i])) found.push([i]);
  // (nor is one line with no label at either end: a chart's tick, a table's rule, a bracket's piece - no structure is that)
  const bondsOf = (g: number[]) => f.bonds.filter((b) => g.includes(b.a)).length;
  return found.filter((g) => bondsOf(g) > 1 || g.some((i) => f.atoms[i].label)).map((g) => ({ ids: g.sort((p, q) => p - q), missed: missed.get(g) ?? [] }));
}

/** Letters of `left` - those no atom of the figure took - that lie within a structure: in its box, and within a bond of one of its bonds. */
function lettersWithin<L extends Pick<FigureLetter, "c" | "box">>(left: readonly L[], bonds: readonly [Point, Point][], box: Box, reach: number): L[] {
  return left.filter((l) => {
    const mid = { x: (l.box[0] + l.box[2]) / 2, y: (l.box[1] + l.box[3]) / 2 };
    return toBox(mid, box) === 0 && bonds.some(([a, b]) => toSegment(mid, a, b) < reach);
  });
}

/** The most heavy atoms a structure read in part may have and still be refused, as before (the maintainer, 2026-10-24): a piece that small, a part of it not read, is most likely a cut-off bit of a drawing, or none. */
const SMALL_PART = 3;

/** How many heavy atoms a structure read has: each element's atom but H, and each group's named by a label (OTBS) as many as it holds. */
function heavyAtoms(model: Model): number {
  return model.atoms.reduce((n, a) => n + (a.el === "H" ? 0 : isElementSymbol(a.el) ? 1 : (abbreviationStructure(a.el)?.atoms.filter((g) => g.el !== "H").length ?? 1)), 0);
}

/**
 * A structure taken though part of it is not read (the maintainer, 2026-10-24: what is read is taken, the rest marked for
 * the chemist to put right): the atom of it nearest `at`, on the page, marked unsure - saying what lies there - as each part
 * read unsure is, so its note counts it. One of SMALL_PART heavy atoms or fewer is refused still, `refused` saying why.
 */
function markedNear(st: PageStructure, at: Point, said: string, refused: string): PageStructure {
  if ("none" in st.read) return st;
  const model = st.read.model;
  if (heavyAtoms(model) <= SMALL_PART) return { ...st, read: { none: refused } };
  const k = st.atoms.reduce((m, p, i) => (i < model.atoms.length && dist(p, at) < dist(st.atoms[m], at) ? i : m), 0);
  const atoms = model.atoms.map((a, i) => (i === k ? { ...a, unsure: { said: [...(a.unsure?.said ?? []), said], as: atomAs(a, model.bonds) } } : a));
  return { ...st, read: { model: { ...model, atoms } } };
}

/**
 * The structures of one figure of a page, drawn as `given` within it (in the
 * page's points): each where it lies on the page, and what it reads as - or
 * why not, where part of it is not read (letters lying within it that no
 * atom took, or words or lines of the page outside its figure, `beside`,
 * lying within a bond of it). A figure that reads as too much for a
 * structure (a chart, a spectrum) has none.
 */
export function structuresOf(given: FigureDrawn, figure: number, sha256: string, page: number, beside: readonly Beside[], known?: readonly GlyphShape[]): PageStructure[] {
  return figureOn(given, figure, sha256, page, beside, known).structures;
}

/** Whether a box's middle lies within another: what of a page is a figure's own - its labels, though their boxes pass its edge - and not what is set between two figures, most of it outside. */
export function centreWithin(b: Box, f: Box): boolean {
  const cx = (b[0] + b[2]) / 2;
  const cy = (b[1] + b[3]) / 2;
  return cx >= f[0] && cx <= f[2] && cy >= f[1] && cy <= f[3];
}

/** What a page is made of, as `pageStructuresOf` is given it: each thing's kind and box (lib/pdf/figures `PageObject`), and the words a box of it holds, where words are known. */
export type PageMade = { objects: readonly PageObject[]; wordsIn?: (box: Box) => string; boldIn?: (box: Box) => boolean; blanksIn?: (box: Box) => Blanks };

/**
 * Every structure on a page: each figure of it (`figures`, as lib/pdf/figures
 * finds them) drawn as `drawnOf` gives it, read with all on the page that
 * lies outside that figure beside it - so a structure the figures cut in two
 * is refused, never read in half - and what else each figure has drawn.
 */
export function pageStructuresOf(
  made: PageMade,
  figures: readonly Box[],
  drawnOf: (k: number) => FigureDrawn | null,
  sha256: string,
  page: number,
  known?: readonly GlyphShape[],
  tracedOf: (k: number) => FigureRead | null = () => null,
): { structures: PageStructure[]; marks: PageMarks[]; labels: CompoundLabel[] } {
  const structures: PageStructure[] = [];
  const marks: PageMarks[] = [];
  const labels: CompoundLabel[] = [];
  figures.forEach((box, k) => {
    const drawn = drawnOf(k);
    if (!drawn) return;
    // (all of the page whose middle is not within this figure - its own labels' boxes, a letter's full height, may pass its edge a
    // little; a label set between two figures, reaching into both, is neither's - its words named, where they are known)
    // (a "+" written between a scheme's compounds is none of that: no line of a structure cut in two)
    const beside = made.objects.filter((o) => o.kind !== "plus" && !centreWithin(o.box, box)).map((o): Beside => ({ box: o.box, kind: o.kind, ...(o.kind === "text" && made.wordsIn ? { text: made.wordsIn(o.box) } : {}) }));
    const read = figureOn(drawn, k, sha256, page, beside, known, tracedOf(k));
    // (and the words of the page within this figure that are none of a structure's labels, at one of its open ends: a label
    // its figure's drawing did not hold, the structure refused - a compound's number aside)
    const own = made.objects.filter((o) => o.kind === "text" && centreWithin(o.box, box));
    const checked = read.structures.map((st) => endWordsChecked(st, own, made.wordsIn));
    structures.push(...checked);
    marks.push(read.marks);
    // (the compounds' numbers by them: of the words the figure's drawing holds, and the page's own words within it)
    const ownWords = made.wordsIn ? wordsJoined(own.map((o) => ({ text: made.wordsIn!(o.box), box: o.box, ...(made.boldIn ? { bold: made.boldIn(o.box) } : {}), ...(made.blanksIn ? { blanks: made.blanksIn(o.box) } : {}) })), read.words) : [];
    labels.push(...compoundLabelsOf(checked, [...read.words, ...ownWords], read.marks));
  });
  return { structures, marks, labels };
}

/** A box turned back to where it lies on the page. */
const boxBack = (b: Box, back: (p: Point) => Point): Box => {
  const [p, q] = [back({ x: b[0], y: b[1] }), back({ x: b[2], y: b[3] })];
  return [Math.min(p.x, q.x), Math.min(p.y, q.y), Math.max(p.x, q.x), Math.max(p.y, q.y)];
};

/** One figure of a page: its structures (`structuresOf`), and what else it has drawn - its arrows, "+" signs and words - where the pointer takes none. */
export function figureOn(
  given: FigureDrawn,
  figure: number,
  sha256: string,
  page: number,
  beside: readonly Beside[],
  known?: readonly GlyphShape[],
  traced?: FigureRead | null,
): { structures: PageStructure[]; marks: PageMarks; words: PageWord[] } {
  // (a figure that is a picture, traced and read (lib/figure/tracedRead): its structures as a drawing's are, checked alike; no arrows read)
  if (traced) {
    const same = (p: Point) => p;
    return {
      structures: structuresHere(traced, same, figure, sha256, page, []).map((st) => besideChecked(atEndChecked(st, traced, [], same), beside, traced.bond)),
      marks: { segments: [], points: [], boxes: [] },
      words: [],
    };
  }
  const { back, read } = schemeDrawn(given, known);
  if (read.tooMany) return { structures: [], marks: { segments: [], points: [], boxes: [] }, words: [] };
  const marks: PageMarks = {
    segments: read.arrows.flatMap((a) => {
      const path = [a.tail, ...a.corners, a.point].map(back);
      return path.slice(1).map((p, i): [Point, Point] => [path[i], p]);
    }),
    points: read.pluses.map(back),
    boxes: read.words.map((w) => boxBack(w.box, back)),
  };
  // (what was drawn as words, by the letters of each: words lying within a structure are part of it not read)
  const words = read.words.map((w) => ({ c: w.text, box: w.box }));
  const apart: Apart = {
    segments: read.arrows.flatMap((a) => {
      const path = [a.tail, ...a.corners, a.point];
      return path.slice(1).map((p, i): [Point, Point] => [path[i], p]);
    }),
    pluses: read.pluses,
  };
  return {
    structures: structuresHere(read.figure, back, figure, sha256, page, words, apart).map((st) => besideChecked(atEndChecked(st, read.figure, read.words, back), beside, read.figure.bond)),
    marks,
    words: read.words.map((w) => ({
      text: w.text,
      box: boxBack(w.box, back),
      ...(w.marks.length ? { marks: w.marks } : {}),
      ...(w.align ? { align: w.align } : {}),
      ...(w.lines ? { lines: w.lines.map((b) => boxBack(b, back)) } : {}),
    })),
  };
}

/** The structures of a figure read - each refused where letters of the figure no atom took, or words it read, lie within it. */
function structuresHere(f: FigureRead, back: (p: Point) => Point, figure: number, sha256: string, page: number, words: readonly Pick<FigureLetter, "c" | "box">[], apart?: Apart): PageStructure[] {
  return structuresIn(f, apart).map(({ ids, missed: notTaken }, k): PageStructure => {
    const at = new Map(ids.map((i, j) => [i, j]));
    const atoms = ids.map((i) => back(f.atoms[i]));
    const mine = f.bonds.filter((b) => at.has(b.a));
    const bonds = mine.map((b): [Point, Point] => [back(f.atoms[b.a]), back(f.atoms[b.b])]);
    const labels = ids.flatMap((i): Box[] => {
      const b = f.atoms[i].box;
      return f.atoms[i].label && b ? [boxBack(b, back)] : [];
    });
    const box = boxRound(atoms, labels);
    const reach = f.bond * REACH;
    const degree = new Map<number, number>();
    for (const b of mine) for (const e of [b.a, b.b]) degree.set(e, (degree.get(e) ?? 0) + 1);
    const ends = ids.filter((i) => degree.get(i) === 1 && !f.atoms[i].label).map((i) => back(f.atoms[i]));
    // (its own reading: its atoms and bonds alone, its middle at naught, each atom tied to where it lies on the page)
    // (charged still, an ion of the other charge by it not taken - read as an atom of no structure's, or left a word: each
    // charged atom of it unsure, saying so)
    const left = ids.reduce((t, i) => t + chargeOf(f.atoms[i]), 0);
    const ionWords = left
      ? words.flatMap((w) => {
          const mid = { x: (w.box[0] + w.box[2]) / 2, y: (w.box[1] + w.box[3]) / 2 };
          const j = ids.reduce((m, k) => (toBox(f.atoms[k], w.box) < toBox(f.atoms[m], w.box) ? k : m), ids[0]);
          const near = toBox(f.atoms[j], w.box) <= (ION_ROW + PIECE_GAP) * f.bond && (!apart || clearBetween(apart, f.bond, f.atoms[j], mid));
          // (written as an ion, read as a label or not - a cation's name with its group repeated, Bu4N+ - for what is said: what
          // is taken stays what reads)
          return writtenSign(w.c) === -Math.sign(left) && near ? [w.c.trim()] : [];
        })
      : [];
    const missed = [...notTaken, ...ionWords];
    const said = missed.length ? `${missed.map((l) => `"${l}"`).join(", ")} beside it ${missed.length > 1 ? "are" : "is"} not taken with it: ${missed.length > 1 ? "counter-ions" : "a counter-ion"} of it, perhaps.` : null;
    const own = ids.map((i) => (said && chargeOf(f.atoms[i]) ? { ...f.atoms[i], unsure: [...(f.atoms[i].unsure ?? []), said] } : f.atoms[i]));
    const part: FigureRead = { atoms: own, bonds: mine.map((b) => ({ ...b, a: at.get(b.a)!, b: at.get(b.b)! })), bond: f.bond, left: { letters: [] } };
    const mid = { x: (Math.min(...part.atoms.map((a) => a.x)) + Math.max(...part.atoms.map((a) => a.x))) / 2, y: (Math.min(...part.atoms.map((a) => a.y)) + Math.max(...part.atoms.map((a) => a.y))) / 2 };
    // (letters within it no atom took: it taken still, the atom nearest them unsure, saying so)
    const within = lettersWithin([...f.left.letters, ...words].map((l) => ({ c: l.c, box: boxBack(l.box, back), on: l.box })), bonds, box, f.bond);
    if (within.length) {
      const at = { x: (within[0].on[0] + within[0].on[2]) / 2, y: (within[0].on[1] + within[0].on[3]) / 2 };
      const j = part.atoms.reduce((m, a, i) => (dist(a, at) < dist(part.atoms[m], at) ? i : m), 0);
      const said = `"${within.map((l) => l.c).join("")}" lies within it, not read as part of it.`;
      part.atoms[j] = { ...part.atoms[j], unsure: [...(part.atoms[j].unsure ?? []), said] };
    }
    const line = lineOfWords(part);
    const read: Model | null = line ? null : modelOf(part, (x, y) => ({ sha256, page, ...back({ x, y }), bond: f.bond }), mid);
    // (but a piece as small as SMALL_PART heavy atoms, letters within it not read: refused, as before)
    const small = read && within.length && heavyAtoms(read) <= SMALL_PART ? `Part of this structure could not be read ("${within.map((l) => l.c).join("")}"), so none of it is taken.` : null;
    // (an atom with more bonds than it takes: none of it taken, and why - a bold front bond read as a triple bond)
    const broken = read ? overBondedWhy(read) : null;
    const model = small || broken ? null : read;
    return {
      key: `${figure}:${k}`,
      bonds,
      atoms,
      labels,
      box,
      ends,
      reach,
      read: model ? { model } : { none: small ?? broken ?? `It is a line of words (${line}), not a structure drawn, so none of it is taken.` },
    };
  });
}

/**
 * Whether a structure read is a line of words - "R2 = SPh", "PG = Boc", "t-BuNH2·BH3" - its signs read as bonds: every atom a
 * label, all on one line, each bond level - and an "=" read as a double bond with a label at an end that names no element nor
 * group (R2, PG, Ar, X), or a label that reads as nothing (an italic t) or is a legend's term (a lone small letter, a bare
 * number: "n = 1"). Its labels, in order along the line, where it is one;
 * else null. A molecule written so - O=C=O, Me3Si-C≡C-SiMe3, Ph-N=N-Ph, Cl-Hg-Cl - is none.
 */
function lineOfWords(f: FigureRead): string | null {
  if (f.atoms.length < 2) return null;
  const level = (p: number, q: number) => Math.abs(p - q) <= 0.2 * f.bond;
  if (!f.atoms.every((a) => level(a.y, f.atoms[0].y)) || !f.bonds.every((b) => level(f.atoms[b.a].y, f.atoms[b.b].y))) return null;
  const named = () => [...f.atoms].sort((p, q) => p.x - q.x).flatMap((a) => (a.label ? [`"${a.label}"`] : [])).join(", ");
  // (a legend's term - a lone small letter, a bare number - its "=" read as a bond to whatever stands beside it: "n = 1", its 1
  //  a compound's number, its = a double bond to nothing)
  if (f.atoms.some((a) => a.label && /^([a-z]|\d+)$/.test(a.label))) return named();
  if (f.atoms.some((a) => !a.label)) return null;
  const read = f.atoms.map((a) => readDrawnLabel(a.label!, figureLabels));
  // (an element, or a group Meno knows the structure of: not R2, PG - the names of a kind of group - nor Ar by an "=", the aryl
  // group's name there, argon taking no double bond)
  const chemical = (i: number) => read[i].read && f.atoms[i].label !== "Ar" && (isElementSymbol(read[i].el) || abbreviationStructure(read[i].el) != null);
  const odd = read.some((r) => !r.read) || f.bonds.some((b) => b.order > 1 && (!chemical(b.a) || !chemical(b.b)));
  return odd ? named() : null;
}

/** A compound's number as a figure sets one under or beside its structure: 12, 3a, (4b), 7' - words of a figure that are no part of a structure. */
export const COMPOUND_NUMBER = { test: (text: string): boolean => labelText(text) != null };
/** A number: 12, 3a, 7' - or a supporting information's, S3 (a figure takes one only set bold: `numbersIn`). */
const NUMBER = /^S?\d{1,3}[a-z]{0,2}['\u2032]*$/;
/**
 * Whether a compound's number, as `labelText` writes it, is a supporting information's: S3, ent-S5. A figure sets a page's number so
 * (S14), and an excited state's, plain; a compound's it sets bold.
 */
const SUPPORTING = /^(?:.*-)?S\d/;
/** A Roman numeral of two letters or more, II to XXXIX, with its letter: IV, XIIa - a lone I, V or X is an element's symbol or a variable's name. */
const ROMAN = /^(?=[IVX]{2})X{0,3}(IX|IV|V?I{0,3})[a-z]?$/;
/** An amount or an ordinal set with no space, never a compound's number: 5ml, 10mg, 3eq, 2nd. (A 2h may be either: `mayBeHours`.) */
const AMOUNT = /^\d+(?:ml|mg|kg|cm|mm|nm|pm|eq|st|nd|rd|th)$/;
/**
 * Whether a number set plainly may be hours with no space, "2h", as well as the eighth compound of its family: it is taken for the compound's
 * only where `text` - its figure's words, its page's - names another of the family, a 2a or a 2g.
 */
export function mayBeHours(label: string, text: string): boolean {
  const family = /^(\d{1,3})h$/.exec(label);
  return !!family && !new RegExp(`(?<![\\p{L}\\p{N}.])${family[1]}[a-gi-z](?![\\p{L}\\p{N}])`, "u").test(text);
}
/** The mark of an enantiomer, a racemate or a sign of rotation before a number, with its dash: ent-21, rac-3, (+)-12, (-)-12, (\u00b1)-5. */
const MARK = /^(ent|rac|\([+\-\u2212\u2013\u00b1]\))[-\u2010\u2013]/;

/** Whether a word's box begins, or ends, with a blank, which what it says leaves out: "alcohol " before a "12" of its own. */
export type Blanks = { before: boolean; after: boolean };
/** A word on a page: what it says, and where it lies, in the page's points from its top left - and, where its font says, whether it is set bold. */
export type PageWord = { text: string; box: Box; bold?: boolean; marks?: readonly { from: number; to: number; bold?: boolean }[]; align?: "left"; lines?: readonly Box[]; blanks?: Blanks };

/**
 * A compound's number set by a structure (docs/PDF.md, *A compound's number*): what it says, as `labelText` writes it; where it lies;
 * the structure's key; and the region of the caption it was read from (`captionRegion`), which the number's card shows with the
 * structure - every label Meno reads carries one; where none is given, the number's own box stands for it. `generic`: the drawing
 * may stand for its family's every member too (`standsForFamily`) - "12" alone under a drawing with an R group, for 12a, 12b...
 * `shared`: its caption's region names another number with it, and cannot be cut to show it alone (`namesAnother`) - "4a,b". `drawn`: where
 * its structure is drawn, said as a page's numbers are given to its PDF's index (./pdfStructures).
 */
export type CompoundLabel = { label: string; box: Box; key: string; caption?: Box; drawn?: Box; generic?: true; shared?: true };

/** How much wider than its structure a caption's line may be and be shown whole: past it, a sentence - only the part about the number. */
export const CAPTION_WIDE = 3;

/**
 * The region of a caption a number was read from, as its card shows it: `words` are the boxes of the words read on the number's line
 * (every word read with it as one line); `structure` is its structure's box. The whole line, where it is no wider than `CAPTION_WIDE`
 * times the structure's breadth; past that (a sentence with a bold number in it) only the words from the gap between words nearest
 * outside the left of the structure's box joined with the number's to the nearest such gap on the right - never an edge through a
 * word - the number's own word always whole. A number whose middle lies inside its structure's box: its own word alone.
 */
export function captionRegion(number: Box, words: readonly Box[], structure: Box): Box {
  const round = (bs: readonly Box[]): Box => [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])), Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
  // (the number's own word: the words it lies across)
  const own = words.filter((w) => w[0] < number[2] && w[2] > number[0]);
  if (centreWithin(number, structure)) return round([number, ...own]);
  const row = round([number, ...words]);
  if (row[2] - row[0] <= CAPTION_WIDE * Math.max(structure[2] - structure[0], 1)) return row;
  const from = Math.min(structure[0], number[0]);
  const to = Math.max(structure[2], number[2]);
  const sorted = [...words].sort((p, q) => p[0] - q[0]);
  // (a gap outside the left: the word before it ends at or before `from` - the next word's left edge is the cut; nearest such)
  let left = row[0];
  let right = row[2];
  for (let i = 0; i + 1 < sorted.length; i++) if (sorted[i][2] <= from) left = Math.max(left, sorted[i + 1][0]);
  for (let i = sorted.length - 1; i > 0; i--) if (sorted[i][0] >= to) right = Math.min(right, sorted[i - 1][2]);
  left = Math.min(left, number[0], ...own.map((w) => w[0]));
  right = Math.max(right, number[2], ...own.map((w) => w[2]));
  return round([number, ...words.filter((w) => w[0] >= left - 1e-6 && w[2] <= right + 1e-6)]);
}

/** How near a compound's number must lie to a structure to be its: a bond from the box round all of it - a number is set
 *  under a structure as a whole, centred on it, however its lowest bonds lie. */
const LABEL_REACH = 1;
/**
 * How near a compound's number set on a line with its yield ("21, 83%") must lie to its structure: two bonds - a scope table sets such
 * lines up to near that far below (2026-11-20). A bare number keeps `LABEL_REACH`: an NMR figure's atoms' locants, written beside their
 * shifts, lie as far.
 */
const YIELD_REACH = 2;
/**
 * The display items a chemistry paper numbers, by the words that name them, singular and plural: a scheme, a figure (fig.), a chart, a
 * table, an equation (eq). A number after one is that item's, never a compound's - in a figure ("Scheme 4") and in the text
 * ("Schemes 2 and 3", "Figures 1-3": ./compoundMentions).
 */
export const DISPLAY_ITEMS = "schemes?|figures?|figs?|charts?|tables?|equations?|eqs?";
/** What names the number after it a display item's or an entry's, not a compound's: "Table 1.", "Scheme 2", "Fig. 3", "entry 4". */
const CAPTION_NUMBER = new RegExp(`\\b(${DISPLAY_ITEMS}|entry|entries|steps?)\\.?\\s*$`, "i");
/** A line that sets a compound's number with its yield: after the number a comma, and a percentage later in the line ("21, 83%", "5, n = 1, 64%"). */
const WITH_YIELD = /^\s*,.*\d\s*%/;

/** How much shorter than the figure's other words a word may be and still be a compound's number set on its line: below, a superscript. */
const SUPERSCRIPT = 0.7;

/**
 * A compound's number as Meno writes it - its parentheses and spaces set aside, its primes as ', its mark's sign and dash as typed
 * ((-)-12 for a (\u2212)-12 set with a minus or an en dash, as a page's text and its figure may set it differently) - where words are one;
 * else none.
 */
export function labelText(text: string): string | null {
  let t = text.trim().replace(/^\(\s+/, "(").replace(/\s+\)$/, ")");
  // (its parentheses: not a sign of rotation's own, (+)-12)
  if (t.startsWith("(") && !MARK.test(t)) t = t.slice(1);
  if (t.endsWith(")")) t = t.slice(0, -1);
  const mark = MARK.exec(t);
  const rest = mark ? t.slice(mark[0].length) : t;
  if ((!NUMBER.test(rest) && !ROMAN.test(rest)) || AMOUNT.test(rest)) return null;
  return `${mark ? `${mark[1].replace(/[\u2212\u2013]/g, "-")}-` : ""}${rest.replace(/\u2032/g, "'")}`;
}

/** A family's member as `labelText` writes it: its mark, its number, one or two letters, its primes. */
const MEMBER = /^((?:ent|rac|\([+\-\u00b1]\))-)?(S?\d{1,3})([a-z]{1,2})('*)$/;

/**
 * A number's family, as `labelText` writes it: the number with the one or two letters after its digits taken off, its mark and its
 * primes kept - "12c" -> "12", "3ab" -> "3", "ent-12c" -> "ent-12", "12c'" -> "12'", "S4b" -> "S4". None for a number with no such
 * letter ("12", "12'") or a Roman numeral ("IVa").
 */
export function familyOf(label: string): string | null {
  const m = MEMBER.exec(label);
  return m ? `${m[1] ?? ""}${m[2]}${m[4]}` : null;
}

/**
 * A compound's number set at the head of a line with its yield, where the line is one word - its number and yield in one weight:
 * "21, 83%, 1:1 d.r." - the number before the line's first comma, as `labelText` writes it; else none. What follows the comma is a
 * word ("2, Pd(OAc)2", "5a, E") or a yield or a ratio ("21, 83%", "2b, <1%", "10, 96:4 e.r."): where it begins with a digit that is
 * neither - a list ("2, 4, 5", "6', 8a', 11'"), a locant's name ("1, 3-dichlorobenzene"), a size or a heat ("10, 20 nm", "10, 80 °C")
 * - none (found in review).
 */
export function leadingLabel(text: string): string | null {
  return leading(text)?.label ?? null;
}

/** `leadingLabel`, and how many of the line's characters it takes from the line's start - its number's own part of the line's box. */
function leading(text: string): { label: string; chars: number } | null {
  const m = /^(\s*)([^,\s]+),\s+(.*)$/s.exec(text);
  const label = m ? labelText(m[2]) : null;
  if (!label || !m) return null;
  // (what follows begins with a digit: a yield or a ratio, or no number with its yield)
  if (/^[<>~≤≥]?\s*\d/.test(m[3]) && !YIELD_OR_RATIO.test(m[3])) return null;
  return { label, chars: m[1].length + m[2].length };
}

/** What may follow a compound's number on its line, where it begins with a digit: a yield (83%, <1%) or a ratio (96:4, 1.3:1). */
const YIELD_OR_RATIO = /^[<>~≤≥]?\s*\d+(\.\d+)?\s*(%|:\s*\d)/;

/** A title's line: a display item's or an entry's name and its number at its head - "Scheme 3. Synthesis of 12", "Table 1", "entry 4". */
const TITLE = new RegExp(`^(${DISPLAY_ITEMS}|entry|entries|steps?)\\.?\\s*[S\\d]`, "i");
/** A title that says what is done, its number the product's wherever that is drawn: "Synthesis of X (6)", "Total synthesis of X (6)", "Conversion of 4 to X (6)". */
const MADE_TITLE = /^(?:\p{L}+\s+){0,2}(?:synthes[ie]s|preparations?|formations?|conversions?|reductions?|oxidations?|routes?|access|approach(?:es)?|transformations?|isolations?)\s+(?:of|to|towards?|from|into)\b/iu;
/** How many words a name before a number in parentheses may be - "alkaloid (12)", "methyl ester (4b)" - more, and it is a sentence. */
const NAME_WORDS = 4;

/** How a caption's line sets its number: the line alone, spaced characters, its head, after a name, or a bold run mid-line. */
type CaptionShape = "alone" | "spaced" | "head" | "named" | "bold-run";

/**
 * One line of a figure's words read as a structure's caption: the compound's number it sets, as `labelText` writes it, and the
 * characters it takes - else none. Taken: the number alone, "12", "(12)", "ent-12", "(±)-12", "IV"; spaced single characters, two or
 * three, digits then at most one letter - "1 2", "1 2 a"; the number heading the line before a comma, a semicolon, a parenthesis, a
 * colon, a centred dot or a variable's "X =" - "12 (R = H)", "12, 85%", "12: R = Me", "12 R = Me", "12 · HCl"; else the number with
 * its yield, a variable or a name after a space, spaced tokens of up to two characters, or after a method's letter (`captionSpaced`:
 * "12 85%", "12 R1 -", "12 Lactone A", "1 2a", "B 12, 80%"); the number in parentheses after a name of at most four words -
 * "alkaloid (12)". None in a title's line ("Scheme 3. ...", "Table 1", "entry 4"), a
 * list or a size after the comma ("2, 3", "10, 20 nm"), a yield alone ("85%"), two numbers ("12 (13)"), or a sentence ending in one in
 * parentheses (more than four words before it, a display item's name right before it, or a comma).
 */
export function captionOf(raw: string): { label: string; from: number; to: number; shape: Exclude<CaptionShape, "bold-run"> } | null {
  const lead = raw.length - raw.trimStart().length;
  const s = raw.trim();
  if (!s || TITLE.test(s) || MADE_TITLE.test(s)) return null;
  const whole = labelText(s);
  if (whole) return { label: whole, from: lead, to: lead + s.length, shape: "alone" };
  // (single characters set apart: "1 2" for 12, "1 2 a" for 12a - whether they are set tight enough to be one is the figure's to say)
  const tokens = s.split(/\s+/);
  if (tokens.length >= 2 && tokens.length <= 3 && /^\d( \d)*( [a-z])?$/.test(tokens.join(" "))) {
    const spaced = labelText(tokens.join(""));
    if (spaced) return { label: spaced, from: lead, to: lead + s.length, shape: "spaced" };
  }
  // (the number heading the line, what follows it a compound's: its R group, its yield, its salt)
  const m = /^(\S+?)(?=$|,|;|\s*\(|\s*:|\s*·|\s+[A-Z][\w'′]{0,3}\s*=|\s+[a-z]\s*=)/.exec(s);
  const head = m ? labelText(m[1]) : null;
  if (m && head) {
    const after = s.slice(m[1].length);
    const comma = /^\s*[,;]\s*(.*)$/.exec(after);
    // (a digit after the comma that is no yield nor ratio: a list, a size, a heat; a number of the shape in parentheses: two numbers;
    //  a digit after the colon: a ratio, "1:1 d.r.")
    const list = comma && /^[<>~≤≥]?\s*\d/.test(comma[1]) && !YIELD_OR_RATIO.test(comma[1]);
    const paren = /^\s*\(\s*(\S+?)\s*\)/.exec(after);
    const twoNumbers = paren && labelText(paren[1]) && !/=/.test(paren[1]);
    if (!list && !twoNumbers && !/^\s*%/.test(after) && !/^\s*:\s*\d/.test(after)) return { label: head, from: lead, to: lead + m[1].length, shape: "head" };
  }
  const more = captionSpaced(s, lead);
  if (more) return more;
  // (a name, then its number in parentheses)
  const p = /\(\s*([^()\s]+?)\s*\)\s*[.,;]?$/.exec(s);
  if (p) {
    const before = s.slice(0, p.index);
    const named = labelText(p[1]);
    if (named && /\p{L}{3,}/u.test(before) && !CAPTION_NUMBER.test(before) && before.trim().split(/\s+/).length <= NAME_WORDS && !/[,;]\s*$/.test(before))
      return { label: named, from: lead + p.index, to: lead + s.length, shape: "named" };
  }
  return null;
}

/** A yield after the number and a space, no comma between: "12 85%", "12 92 ee", "12 yield 85%", "12 Yield 80% (75%)". */
const YIELD_AFTER_SPACE = /^(yield\s*)?[<>~]?\d{1,3}(\.\d)?\s*(%|ee\b|yield)/i;
/** A variable after the number and a space, its value cut off or its "=" set as a colon or a dash: "12 R", "12 R1 -", "12 X: Br". */
const VARIABLE_AFTER_SPACE = /^(R|X|Y|Z|Ar)[\d'′]{0,2}\s*([=:\-–−]|$)/;
/** A capitalised word of four letters or more after the number and a space: "12 Lactone A". */
const NAME_AFTER_SPACE = /^[A-Z][a-z]{3,}/;
/** A display item's or an entry's word after the number: "12 Scheme 2" is no caption. */
const ITEM_AFTER = new RegExp(`^(${DISPLAY_ITEMS}|entry|entries|steps?)\\b`, "i");
/** A method's or a condition's single capital letter before the number, then a comma and the yield: "B 12, 80%" - not L, a ligand's: "L 4, 80%". */
const LETTER_BEFORE = /^([A-KM-Z])(\s+)(\S+?),\s*(.*)$/s;

/**
 * The shapes of a caption `captionOf` reads where the number heads its line with no comma, colon or parenthesis after it, tried after
 * the head before those: the number, a space, then its yield ("12 85%", "12 92 ee"), a variable whose value is cut off or set with a
 * colon or a dash ("12 R", "12 R1 -", "12 X: Br"), or a capitalised name of at most `NAME_WORDS` words in all ("12 Lactone A") - no
 * display item's word nor an entry's ("12 Scheme 2"); two or three tokens of at most two characters, at least one of one character,
 * the first beginning with a digit and none a lone letter, that together are one number ("1 2a" for 12a, "1 01" for 101 - never
 * "12 h", "1 23 45"); or a single capital letter, a space, the number, a comma and its yield or ratio ("B 12, 80%": a method's letter),
 * the number's characters only. Whether spaced characters are set tight enough to be one is the figure's to say.
 */
function captionSpaced(s: string, lead: number): { label: string; from: number; to: number; shape: "head" | "spaced" } | null {
  const h = /^(\S+?)\s+(.*)$/s.exec(s);
  const head = h ? labelText(h[1]) : null;
  if (h && head) {
    const rest = h[2];
    const taken = { label: head, from: lead, to: lead + h[1].length, shape: "head" as const };
    if (YIELD_AFTER_SPACE.test(rest) || VARIABLE_AFTER_SPACE.test(rest)) return taken;
    if (NAME_AFTER_SPACE.test(rest) && !ITEM_AFTER.test(rest) && rest.split(/\s+/).length <= NAME_WORDS) return taken;
  }
  const tokens = s.split(/\s+/);
  if (tokens.length >= 2 && tokens.length <= 3 && tokens.every((t) => t.length <= 2) && tokens.some((t) => t.length === 1) && /^\d/.test(tokens[0]) && !tokens.some((t) => /^[a-z]$/.test(t))) {
    const spaced = labelText(tokens.join(""));
    if (spaced) return { label: spaced, from: lead, to: lead + s.length, shape: "spaced" };
  }
  const q = LETTER_BEFORE.exec(s);
  const letter = q ? labelText(q[3]) : null;
  if (q && letter && YIELD_OR_RATIO.test(q[4])) {
    const from = lead + q[1].length + q[2].length;
    return { label: letter, from, to: from + q[3].length, shape: "head" };
  }
  return null;
}

/** A footnote's line: its mark, then a word that begins it - "a Weighed when dry", "[b] By NMR", "* Major isomer". */
const FOOTNOTE = /^(?:\[[a-z]\]|\(?[a-z]\)|[a-z]|[*\u2020\u2021\u00a7])\s*\p{Lu}\p{Ll}+/u;
/** What heads a table's column of numbers. */
const COLUMN_HEAD = /^(?:entry|entries|no\.?|compds?\.?|compounds?|substrates?|products?)$/i;
/** This many words of small letters on a line, and it is running text: a caption says a number, a name, an R group, a yield. */
const RUNNING_WORDS = 5;

/** What a line of a page's words says as a caption (lib/pdf/figures `LineSays`): told by `captionOf`, but for running text, a title and a footnote. */
export function captionSays(line: string): LineSays {
  const s = line.trim();
  if (!s || TITLE.test(s) || MADE_TITLE.test(s) || FOOTNOTE.test(s) || COLUMN_HEAD.test(s)) return "ends";
  if ((s.match(/(?<![\p{L}\p{N}-])\p{Ll}{2,}(?![\p{L}\p{N}-])/gu) ?? []).length >= RUNNING_WORDS) return "runs";
  const c = captionOf(s);
  return !c ? "more" : c.shape === "alone" || c.shape === "spaced" ? "number" : "names";
}
setLineSays(captionSays);

/** How far below its structure's box a caption's line may begin, in the structure's bonds. */
const CAPTION_BELOW = 2.5;
/** How far up into the box's foot a caption below may reach - a group hanging below the structure's middle - in bonds. */
const CAPTION_INTO = 0.3;
/** How far past either side of its structure's breadth a caption's middle may lie below it, in bonds. */
const CAPTION_SIDE = 0.5;
/** How far from its structure's box a caption beside or above it may lie, in bonds. */
const CAPTION_NEAR = 1;
/** Which lines of a word under a structure may be its caption: the first two - a name, then its number. */
const CAPTION_LINES = 2;
/** And a number alone on its line after a name of up to this many lines. */
const NAME_LINES = 3;
/** Spaced characters are one number only set this tight: no wider than this many heights per character of the number they make. */
const SPACED_TIGHT = 0.8;
/** Words on a caption's line within this many of its heights are read with it, as one line. */
const SAME_LINE_GAP = 1;
/** A line between a structure and a caption under it blocks it where at least this share of the figure's usual line high. */
const BETWEEN_LINE = 0.85;
/** A number inside its structure's box is a locant where shorter than this share of the caption the structure won below it. */
const LOCANT_SMALLER = 0.85;
/** A structure read of fewer bonds than this takes no caption: a piece read apart from its structure. */
const LEAST_BONDS = 3;

/** How far a caption set inside its structure's box keeps from the structure's ink, in bonds. */
const INSIDE_CLEAR = 0.6;

/**
 * Whether a number lies where a caption is set inside its structure's box - beside a group hanging below the structure, in the room it
 * leaves: its middle inside the box and below the box's middle, its whole line at least `INSIDE_CLEAR` bonds from the structure's ink,
 * and no bond of the structure reaching lower than the number's foot across the line's breadth. `b` is the structure's bond.
 */
function insideCaption(st: PageStructure, o: Occurrence, b: number): boolean {
  const [x0, y0, x1, y1] = st.box;
  const mx = (o.box[0] + o.box[2]) / 2;
  const my = (o.box[1] + o.box[3]) / 2;
  if (mx < x0 || mx > x1 || my < y0 || my > y1 || my <= (y0 + y1) / 2) return false;
  if (inkTo(st, o.line.box) < INSIDE_CLEAR * b) return false;
  return !st.bonds.some(([p, q]) => Math.max(p.y, q.y) > o.box[3] && Math.max(p.x, q.x) >= o.line.box[0] && Math.min(p.x, q.x) <= o.line.box[2]);
}

/** How far a box lies from a structure's ink - its bonds, its atoms and its labels. */
function inkTo(st: PageStructure, b: Box): number {
  return Math.min(Infinity, ...st.bonds.map(([p, q]) => segmentToBox(p, q, b)), ...st.atoms.map((a) => toBox(a, b)), ...st.labels.map((l) => boxToBox(l, b)));
}

/** How far apart a word's glyphs may be set and be one word, and how far apart their middles may be and be one line: fractions of a glyph's height. */
const GLYPHS_APART = 0.2;
const LINE_SAME = 0.3;

/**
 * A figure's own words on its page as words: letters set apart - a PDF may
 * set each glyph as a thing of its own - joined where they stand on one line
 * with no more than a fifth of their height between them, and none where the
 * figure's drawing holds words there already (its own read first). Never one
 * set bold onto one set plain: a compound's number set bold with its yield
 * plain on its line ("21, 83%") is a word of its own.
 */
export function wordsJoined(own: readonly PageWord[], drawn: readonly PageWord[]): PageWord[] {
  // (left to right, each glyph onto a word of its line that ends just before it)
  const free = own.filter((o) => o.text.trim() && !drawn.some((d) => boxToBox(d.box, o.box) === 0)).sort((p, q) => p.box[0] - q.box[0] || p.box[1] - q.box[1]);
  const out: PageWord[] = [];
  for (const w of free) {
    const h = w.box[3] - w.box[1];
    const mid = (w.box[1] + w.box[3]) / 2;
    const word = out.find(
      (o) => (o.bold ?? w.bold) === (w.bold ?? o.bold) && Math.abs((o.box[1] + o.box[3]) / 2 - mid) <= LINE_SAME * h && w.box[0] - o.box[2] <= GLYPHS_APART * h && w.box[0] - o.box[2] >= -GLYPHS_APART * h,
    );
    if (word) {
      word.text += w.text;
      if (w.blanks) word.blanks = { before: word.blanks?.before ?? false, after: w.blanks.after };
      word.box = [word.box[0], Math.min(word.box[1], w.box[1]), Math.max(word.box[2], w.box[2]), Math.max(word.box[3], w.box[3])];
    } else out.push({ text: w.text, box: [...w.box] as Box, ...(w.bold != null ? { bold: w.bold } : {}), ...(w.blanks ? { blanks: w.blanks } : {}) });
  }
  return out;
}

/**
 * The compounds' numbers of a figure: each word of a compound number's
 * shape (`COMPOUND_NUMBER`) that lies within a bond of a structure - of the
 * box round all of it - under or over it, its middle within the structure's
 * breadth, or beside it, within its height - and is the nearest structure's,
 * no arrow nor "+" nearer it. A structure not read takes none; a word much shorter than the
 * figure's others (a superscript, a footnote's mark) is none; nor is a second number with its yield on a line under the same
 * structure, after the first's: another compound's. A structure read that reads the word as an atom's label is passed over.
 * Then, from each structure's side, the caption set under, beside or over it (`captionsWon`): a structure with no number takes the
 * one it won, and a plain number inside its box that is smaller than that caption - an atom's locant - is none (`withCaptions`).
 *
 * And one plain number alone by a structure, where every other of the figure's structures' numbers is set bold, is a position of it.
 */
export function compoundLabelsOf(structures: readonly PageStructure[], given: readonly PageWord[], marks: PageMarks): CompoundLabel[] {
  const labels = numbersOf(structures, given, marks);
  for (const l of labels) {
    const w = given.find((x) => centreWithin(l.box, x.box));
    const st = structures.find((x) => x.key === l.key);
    if (!w || !st || !maybePosition(l.label, w, st)) continue;
    const others = numbersOf(structures, given.filter((x) => x !== w), marks);
    if (others.length && others.every((o) => boldAt(o.box, given))) return others;
  }
  return labels;
}

/** Whether a word by a structure may be one of its positions, by itself: a plain number alone, no higher than the structure has atoms. */
const maybePosition = (label: string, w: PageWord, st: PageStructure): boolean => /^\d+'*$/.test(label) && labelText(w.text) === label && !boldAt(w.box, [w]) && parseInt(label, 10) <= st.atoms.length;

/** Whether a number's line, of a figure's words, sets it bold - all of the line, or a run of it. */
const boldAt = (box: Box, words: readonly PageWord[]): boolean => words.some((w) => centreWithin(box, w.box) && linesOf(w).some((l) => centreWithin(box, l.box) && l.bold.some(Boolean)));

/** The numbers of a figure's structures, each by itself (`compoundLabelsOf`). */
function numbersOf(structures: readonly PageStructure[], given: readonly PageWord[], marks: PageMarks): CompoundLabel[] {
  const rows = tableRows(given);
  const pieces = piecesBeside(structures);
  const locants = locantRows(structures, given);
  const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0);
  // (the figure's usual word, and its usual line - a word's lines' own boxes, a word of one line its box: each measured by its kind -
  //  of its words that are words: not a structure's atom's label set as the page's own letters, the OH of a structure, larger than
  //  the words under it - with one line of words under it the label would set the usual height, and its number seem a superscript)
  const said = given.filter((w) => !structures.some((st) => st.labels.some((l) => centreWithin(w.box, l))));
  const measured = said.length ? said : given;
  const usual = median(measured.map((w) => w.box[3] - w.box[1]));
  const usualLine = median(measured.flatMap((w) => (w.lines ?? [w.box]).map((b) => b[3] - b[1])));
  const out: (CompoundLabel & { withYield: boolean })[] = [];
  // (a number set much smaller than the figure's words - a superscript, a subscript, a footnote's mark - is none: by its own line's height)
  const words = given.filter((w, i) => !pieceOfName(w, given, i) && !rows.has(w) && !locants.has(w));
  const allSaid = given.map((w) => w.text).join("\n");
  // (a line whose number may be hours, set plainly: "2h", "2h, 85%" - but not one that says what its R is, "2h, R = Cl")
  const hours = (l: WordLine): boolean => {
    const head = leading(l.text);
    const c = captionOf(l.text) ?? (head && { label: head.label, from: 0, to: head.chars });
    return !!c && mayBeHours(c.label, allSaid) && !l.bold.slice(c.from, c.to).every(Boolean) && !l.text.includes("=");
  };
  for (const found of words.flatMap((w) => numbersIn(w, hours).filter((n) => n.box[3] - n.box[1] >= SUPERSCRIPT * (w.lines ? usualLine : usual)))) {
    const { label, box } = found;
    const w = { box };
    const mid = { x: (w.box[0] + w.box[2]) / 2, y: (w.box[1] + w.box[3]) / 2 };
    // (the nearest box; where two are as near - the word within both, a ring's within a macrocycle's - the one whose ink is nearer)
    let best: PageStructure | null = null;
    let near = Infinity;
    let ink = Infinity;
    // (a structure read that reads the word as an atom's label - a number an arrow's tail ends at, read as an atom bonded to the arrow -
    //  holds it as its drawing, not as its number: the word is the nearest other's. One not read holds it as before: none)
    const holds = (st: PageStructure) => pieces.has(st) || (!("none" in st.read) && st.labels.some((l) => mid.x >= l[0] && mid.x <= l[2] && mid.y >= l[1] && mid.y <= l[3]));
    for (const st of structures) {
      if (holds(st)) continue;
      const d = boxToBox(st.box, w.box);
      if (d > near) continue;
      const i: number = inkTo(st, w.box);
      if (d < near || i < ink) [best, near, ink] = [st, d, i];
    }
    // (a number set with its yield lies under its own structure: one over the nearest and under another within reach is the other's -
    //  a scope table's row of numbers, set under one row of structures and a little nearer the next row's tops)
    if (found.withYield && best && w.box[3] <= best.box[1]) {
      const above = structures
        .filter((st) => st !== best && !("none" in st.read) && !holds(st) && w.box[1] >= st.box[3] && mid.x >= st.box[0] && mid.x <= st.box[2])
        .filter((st) => boxToBox(st.box, w.box) <= YIELD_REACH * (st.reach / REACH))
        .sort((p, q) => boxToBox(p.box, w.box) - boxToBox(q.box, w.box))[0];
      if (above) [best, near] = [above, boxToBox(above.box, w.box)];
    }
    if (!best || "none" in best.read || near > (found.withYield ? YIELD_REACH : LABEL_REACH) * (best.reach / REACH)) continue;
    // (a formula's subscript - the 2 of an NH2, the 3 of a CH3 - is set against its label's right side, smaller than it and low on it:
    //  no compound's number is)
    if (structures.some((st) => subscriptOf(st.labels, box))) continue;
    const under = mid.x >= best.box[0] && mid.x <= best.box[2];
    const level = mid.y >= best.box[1] && mid.y <= best.box[3];
    if (!under && !level) continue;
    // (an arrow or a "+" nearer: a scheme's conditions, "2", or a step's number - none of the structure's)
    const other = Math.min(Infinity, ...marks.segments.map(([p, q]) => segmentToBox(p, q, w.box)), ...marks.points.map((q) => toBox(q, w.box)));
    if (other < near) continue;
    out.push({ label, box: w.box, key: best.key, withYield: found.withYield });
  }
  // (a structure's line names one compound with its yield: a number with its own yield after it on the line is a second compound's -
  //  one made beside it or brought back, "8, 72%  S3, 90%" - not the structure's, as within one word: numbersIn)
  const sameLine = (p: Box, q: Box) => Math.abs((p[1] + p[3]) / 2 - (q[1] + q[3]) / 2) <= LINE_SAME * Math.max(p[3] - p[1], q[3] - q[1]);
  const second = (l: (typeof out)[number]) => l.withYield && out.some((m) => m !== l && m.withYield && m.key === l.key && m.box[0] < l.box[0] && sameLine(m.box, l.box));
  const kept: CompoundLabel[] = [];
  for (const l of out) if (!second(l) && !kept.some((k) => k.key === l.key && k.label === l.label)) kept.push({ label: l.label, box: l.box, key: l.key });
  // (then from the structures' side: every line of the figure's words that are no atom's label, and the caption each structure wins)
  const atomWord = (w: PageWord) => structures.some((st) => st.labels.some((l) => centreWithin(w.box, l)));
  const lines = words.flatMap((w, wi) => linesOf(w, wi));
  const captionLines = lines.filter((l) => !atomWord(words[l.word]));
  const won = captionsWon(structures, captionLines, marks, usual, usualLine, pieces, hours);
  // (each number's caption its own line alone - one taken from a column under its structure's won caption too, "4b, R = Cl" without
  //  "4a, R = Me" over it: the picture of the caption that gave it the number, and no other number's, the maintainer's ruling)
  return withCaptions(structures, kept, won, lines).map((l) => {
    const { region, shared } = captionOfLabel(l, structures, lines, captionLines);
    const c = { ...l, caption: region, ...(shared ? { shared: true as const } : {}) };
    const st = structures.find((x) => x.key === l.key);
    return st && standsForFamily(l, st, words) ? { ...c, generic: true as const } : c;
  });
}

/**
 * Whether a word that is a number is a piece of a name set in another weight or face, its other letters a word of their own beside it: the
 * 4 of a ligand's "L4", the 24 of "24l", the 1 of "1-dodecanethiol" - on one line, no more than `GLYPHS_APART` of its height apart and no
 * blank between, in the box of either: the 12 of "alcohol 12" is a word.
 */
function pieceOfName(w: PageWord, words: readonly PageWord[], i: number): boolean {
  if (!labelText(w.text)) return false;
  const h = w.box[3] - w.box[1];
  const mid = (w.box[1] + w.box[3]) / 2;
  return words.some((o, j) => {
    if (j === i || Math.abs((o.box[1] + o.box[3]) / 2 - mid) > LINE_SAME * Math.max(h, o.box[3] - o.box[1])) return false;
    const [before, after] = [w.box[0] - o.box[2], o.box[0] - w.box[2]];
    const touches = (gap: number, left: PageWord, right: PageWord) => Math.abs(gap) <= GLYPHS_APART * h && !left.blanks?.after && !right.blanks?.before;
    return (touches(before, o, w) && /\p{L}$/u.test(o.text)) || (touches(after, w, o) && /^[-\u2010\u2011]?\p{L}/u.test(o.text));
  });
}

/** How many plain numbers on one line are a row, and how many of them by one structure make them its positions'. */
const ROW_OF = 3;
const ROW_BY_ONE = 2;

/**
 * Numbers that are a structure's positions, by how many of them are its: of a row of `ROW_OF` plain numbers or more on one line - a
 * spectrum's positions or its axis under the structure - those of a row `ROW_BY_ONE` or more of which lie across one structure's breadth
 * (each compound of a row of structures has one number, under its own); and plain numbers inside a structure's box, `ROW_BY_ONE` or more.
 */
function locantRows(structures: readonly PageStructure[], words: readonly PageWord[]): Set<PageWord> {
  const plain = words.filter((w) => labelText(w.text) && !w.bold && !(w.marks ?? []).some((m) => m.bold));
  const middle = (w: PageWord) => ({ x: (w.box[0] + w.box[2]) / 2, y: (w.box[1] + w.box[3]) / 2, h: w.box[3] - w.box[1] });
  const out = new Set<PageWord>();
  for (const w of plain) {
    const { y, h } = middle(w);
    const row = plain.filter((o) => Math.abs(middle(o).y - y) <= LINE_SAME * h);
    if (row.length >= ROW_OF && structures.some((st) => row.filter((o) => !centreWithin(o.box, st.box) && middle(o).x >= st.box[0] && middle(o).x <= st.box[2] && boxToBox(o.box, st.box) <= (CAPTION_BELOW * st.reach) / REACH).length >= ROW_BY_ONE)) out.add(w);
  }
  for (const st of structures) {
    const inside = plain.filter((w) => centreWithin(w.box, st.box) && !st.labels.some((l) => centreWithin(w.box, l)));
    if (inside.length >= ROW_BY_ONE) for (const w of inside) out.add(w);
  }
  return out;
}

/** How near a piece lies to the structure it is a piece of, in its bonds, and how many times its bonds that structure has at the least. */
const PIECE_NEAR = 1.2;
const PIECE_OF = 2;

/**
 * The structures that are pieces of another, read apart from it - a bond between them not read, or a counter-ion set close: an atom or a
 * label within `PIECE_NEAR` bonds of one of `PIECE_OF` times its bonds or more. A number by one is never its own alone: it is the whole's, or
 * nobody's.
 */
function piecesBeside(structures: readonly PageStructure[]): Set<PageStructure> {
  const parts = (st: PageStructure): Box[] => [...st.atoms.map((a): Box => [a.x, a.y, a.x, a.y]), ...st.labels];
  return new Set(
    structures.filter((st) => {
      const reach = PIECE_NEAR * (st.reach / REACH);
      return structures.some((o) => o !== st && o.bonds.length >= PIECE_OF * Math.max(1, st.bonds.length) && boxToBox(o.box, st.box) <= reach && parts(st).some((p) => inkTo(o, p) <= reach));
    }),
  );
}

/**
 * A table's rows, by their numbers: words that are 1, 2, 3..., set plain in a column from 1 on, two rows or more, each with two words or
 * more apart from it on its line to the right and no variable's "=" among them. They number the table's entries, no structure over it.
 */
function tableRows(words: readonly PageWord[]): Set<PageWord> {
  const rest = (w: PageWord) => words.filter((o) => o !== w && o.box[0] > w.box[2] && Math.abs(o.box[1] + o.box[3] - w.box[1] - w.box[3]) <= 2 * LINE_SAME * (w.box[3] - w.box[1]));
  const row = (w: PageWord) => !w.bold && !(w.marks ?? []).some((m) => m.bold) && rest(w).length >= 2 && !rest(w).some((o) => o.text.includes("="));
  const out = new Set<PageWord>();
  for (const one of words) {
    if (one.text.trim() !== "1" || !row(one)) continue;
    const column = [one];
    for (;;) {
      const last = column[column.length - 1];
      const h = last.box[3] - last.box[1];
      const next = words.find((w) => w.text.trim() === String(column.length + 1) && row(w) && w.box[1] > last.box[1] && w.box[1] - last.box[3] <= 2 * h && Math.abs((w.box[0] + w.box[2] - last.box[0] - last.box[2]) / 2) <= h);
      if (!next) break;
      column.push(next);
    }
    if (column.length >= 2) for (const w of column) out.add(w);
  }
  return out;
}

/** An atom's label that is a variable group: R, Ar, X, Y or Z alone with at most two digits or primes after it (R, R1, R', Ar2); or one holding a capital R no lower-case letter follows (OR, NR2, CO2R - never Rh, Br). */
const VARIABLE_ALONE = /^(R|Ar|X|Y|Z)[\d'\u2032]{0,2}$/;
const VARIABLE_IN = /R(?![a-z])/;
export function isVariableLabel(label: string): boolean {
  return VARIABLE_ALONE.test(label) || VARIABLE_IN.test(label);
}

/** How near another word may stand on a number's line, in the number's heights, and still make it no number alone. */
const ALONE_GAP = 1;

/**
 * Whether a structure's number may stand for its family (docs/PDF.md, *A compound's number*): the number has no letter of a member
 * ("12", "S4", "ent-12", "12'"); its structure is read and shows a variable group (an atom whose label is one: `isVariableLabel`); the
 * number's middle lies outside the structure's box - one inside is too often an atom's locant; and it stands alone on its line - the
 * line of the word holding it reads as that number and nothing else (spaced characters "1 2" read joined; "(12)" too), and no other
 * word's middle lies within 0.3 of the number's height of its middle with a gap under `ALONE_GAP` of its heights to either side.
 * "12" under the drawing: yes; "12 R = Me", "12, 85%", "12 (trace)", "B 12": no - such a line names one member, not the family.
 */
function standsForFamily(l: CompoundLabel, st: PageStructure, words: readonly PageWord[]): boolean {
  if (familyOf(l.label.replace(/('*)$/, "a$1")) !== l.label) return false;
  if ("none" in st.read || !(st.read.model.atoms ?? []).some((a) => isVariableLabel(a.el))) return false;
  if (centreWithin(l.box, st.box)) return false;
  const at = l.box;
  const h = at[3] - at[1];
  const my = (at[1] + at[3]) / 2;
  const holds = (w: PageWord) => w.box[0] <= at[0] + 0.5 && w.box[1] <= at[1] + 0.5 && w.box[2] >= at[2] - 0.5 && w.box[3] >= at[3] - 0.5;
  for (const w of words) {
    if (holds(w)) {
      // (its own word's line holding the number reads as that number alone)
      for (const line of linesOf(w)) {
        if (my < line.box[1] - 0.5 || my > line.box[3] + 0.5) continue;
        const text = /^(\S\s+)+\S$/.test(line.text.trim()) ? line.text.replace(/\s+/g, "") : line.text;
        if (labelText(text) !== l.label) return false;
      }
      continue;
    }
    if (Math.abs((w.box[1] + w.box[3]) / 2 - my) > LINE_SAME * h) continue;
    const right = w.box[0] - at[2];
    const left = at[0] - w.box[2];
    if ((right >= 0 && right <= ALONE_GAP * h) || (left >= 0 && left <= ALONE_GAP * h)) return false;
  }
  return true;
}

/**
 * The caption region of a label (`captionRegion`): the line of the figure's words it lies in - the narrowest holding its middle - with
 * the lines of other words set on it, each within `SAME_LINE_GAP` of its height of the last and its middle within 0.3 of it, as a
 * caption's line is read with them; their words by the spaces between. Where it lies in no line, its own box. And whether that region
 * names another number with it (`namesAnother`).
 */
function captionOfLabel(l: CompoundLabel, structures: readonly PageStructure[], lines: readonly WordLine[], captionLines: readonly WordLine[]): { region: Box; shared: boolean } {
  const st = structures.find((s) => s.key === l.key);
  const mx = (l.box[0] + l.box[2]) / 2;
  const my = (l.box[1] + l.box[3]) / 2;
  const own = lines.filter((w) => mx >= w.box[0] - 0.01 && mx <= w.box[2] + 0.01 && my >= w.box[1] - 0.01 && my <= w.box[3] + 0.01).sort((p, q) => p.box[2] - p.box[0] - (q.box[2] - q.box[0]))[0];
  if (!st || !own) return { region: l.box, shared: false };
  const row = [own];
  for (let grew = true; grew; ) {
    grew = false;
    for (const c of captionLines) {
      if (row.includes(c) || c.word === own.word) continue;
      const near = row.some((r) => {
        const h = r.box[3] - r.box[1];
        return Math.abs((c.box[1] + c.box[3]) / 2 - (r.box[1] + r.box[3]) / 2) <= LINE_SAME * h && Math.max(c.box[0] - r.box[2], r.box[0] - c.box[2]) <= SAME_LINE_GAP * h;
      });
      if (near) {
        row.push(c);
        grew = true;
      }
    }
  }
  const words = row.flatMap((r) => [...r.text.matchAll(/\S+/g)].map((m) => ({ text: m[0], box: r.place(m.index ?? 0, (m.index ?? 0) + m[0].length) })));
  const region = captionRegion(
    l.box,
    words.map((w) => w.box),
    st.box,
  );
  return { region, shared: namesAnother(l, words, region) };
}

/** What a word of a caption says, its brackets and stops round it set aside: "(4b)," says "4b". */
const bare = (text: string) => text.replace(/^[([]+|[)\],;:.]+$/g, "");
/** Another number, or a member's letters alone, joined to a number in one word: the "b" of "4a,b", the "4b" of "4a/4b", the "3" of "1-3". */
const JOINED = /^(?:S?\d{1,3}[a-z]{0,2}|[a-z]{1,2})'*$/;

/**
 * Whether the region of a number's caption names another number with it, so that it cannot be cut to show that number alone: the
 * number's own word joins another to it - "4a,b", "4a/b", "4a-c", "4a,4b" (`JOINED`; not "4a,R" nor "12·HCl") - or another word in the
 * region is a member of its family ("4a, 4b"). A row it numbers is then to be checked, its picture the whole region.
 */
function namesAnother(l: CompoundLabel, words: readonly { text: string; box: Box }[], region: Box): boolean {
  const overlaps = (p: Box, q: Box) => p[0] < q[2] && p[2] > q[0] && p[1] < q[3] && p[3] > q[1];
  // (its own words: those it lies over by half the narrower's width, not one it touches as the type is set close)
  const across = (w: Box) => Math.min(w[2], l.box[2]) - Math.max(w[0], l.box[0]) > 0.5 * Math.min(w[2] - w[0], l.box[2] - l.box[0]);
  const own = words.filter((w) => overlaps(w.box, l.box) && across(w.box));
  const parts = bare(own.map((w) => w.text).join("")).split(/[,/&+\u2013\u2014-]+/).filter(Boolean);
  if (parts.length > 1 && parts.some((p) => JOINED.test(p) && labelText(p) !== l.label)) return true;
  const family = familyOf(l.label);
  if (!family) return false;
  return words.some((w) => {
    if (own.includes(w) || !overlaps(w.box, region)) return false;
    const other = labelText(bare(w.text));
    return other != null && other !== l.label && familyOf(other) === family;
  });
}

/** How far a box lies from a figure's arrows and "+" signs. */
const markTo = (marks: PageMarks, b: Box) => Math.min(Infinity, ...marks.segments.map(([p, q]) => segmentToBox(p, q, b)), ...marks.points.map((q) => toBox(q, b)));

/** A compound's number set on a figure's line - where it lies, the line, and how the line sets it - as a structure's caption may be. */
type Occurrence = { label: string; box: Box; line: WordLine; shape: CaptionShape };
/** A structure's wish for an occurrence in one of its places, and what it costs: the lower, the likelier its caption. */
type Wish = { key: string; read: boolean; occurrence: Occurrence; cost: number; column?: Occurrence[] };

/**
 * The caption each structure of a figure wins (docs/PDF.md, *A compound's number*). Each line of the figure's words that are no atom's
 * label is read loosely (`captionOf`; where that takes nothing, a bold run as `numbersIn` reads one); a number shorter than the
 * figure's usual word, or line, is a script; spaced characters set wide are separate numbers; and a line is read with the words set on
 * it beside it, which must give the same number. Each structure wishes for the numbers in its places - below it, from a little into its
 * box's foot down to `CAPTION_BELOW` bonds, its middle within the structure's breadth widened `CAPTION_SIDE`, a word's first or second
 * line, no other structure nor a line of words of the usual size between; else level beside it, within a bond; else above it, within a
 * bond; else inside its box, in the lower half, clear of its ink (`insideCaption`, ranked as below) - never one an arrow or a "+" lies
 * nearer. The wishes are granted cheapest first over the whole figure, one number to a structure
 * and one structure to a number; a structure not read may win one, and then takes nothing: its caption is nobody's.
 */
function captionsWon(structures: readonly PageStructure[], lines: readonly WordLine[], marks: PageMarks, usual: number, usualLine: number, pieces: ReadonlySet<PageStructure>, none: (l: WordLine) => boolean): Map<string, Wish> {
  const occurrences: Occurrence[] = [];
  for (const l of lines) {
    if (none(l)) continue;
    const c = captionOf(l.text);
    if (c) {
      // (a supporting information's number only set bold: SUPPORTING)
      if (SUPPORTING.test(c.label) && !l.bold.slice(c.from, c.to).every(Boolean)) continue;
      occurrences.push({ label: c.label, box: l.place(c.from, c.to), line: l, shape: c.shape });
    } else for (const n of numbersOnLine(l)) occurrences.push({ label: n.label, box: n.box, line: l, shape: "bold-run" });
  }
  // (a line read with the words set on it beside it - middles within 0.3 of its height, gaps within SAME_LINE_GAP heights - as one: it
  //  must give the same number, "see compound (1); then" none)
  const sameNumber = (o: Occurrence): boolean => {
    const h = o.line.box[3] - o.line.box[1];
    const mid = (o.line.box[1] + o.line.box[3]) / 2;
    // (another structure's caption, set less than a line's height beside it, is a line of its own: each begins with its number and says
    //  more, "10 R = Me" by "11 R = Et")
    const headed = (l: WordLine) => captionOf(l.text)?.shape === "head";
    const near = lines.filter((l) => l.word !== o.line.word && !(o.shape === "head" && headed(l)) && Math.abs((l.box[1] + l.box[3]) / 2 - mid) <= LINE_SAME * h && Math.max(l.box[0] - o.line.box[2], o.line.box[0] - l.box[2]) <= SAME_LINE_GAP * h);
    if (!near.length) return true;
    const row = [...near, o.line].sort((p, q) => p.box[0] - q.box[0]).map((l) => l.text.trim()).join(" ");
    return captionOf(row)?.label === o.label;
  };
  const fit = occurrences.filter((o) => {
    // (a script by its height, against the smaller of the usual word and the usual line: in a figure of words of several lines the usual
    //  word is taller than any one line, and a number of one line as tall as those lines is no script)
    if (o.box[3] - o.box[1] < SUPERSCRIPT * Math.min(usual, usualLine)) return false;
    // (a formula's subscript against a label's side, as today's reading)
    if (structures.some((st) => subscriptOf(st.labels, o.box))) return false;
    // (spaced characters: the line's width per character of the number they make, its primes not counted)
    const h = o.line.box[3] - o.line.box[1];
    if (o.shape === "spaced" && (o.line.box[2] - o.line.box[0]) / h / o.label.replace(/'/g, "").length > SPACED_TIGHT) return false;
    return sameNumber(o);
  });
  const wishes: Wish[] = [];
  for (const st of structures) {
    const read = !("none" in st.read);
    if ((read && st.bonds.length < LEAST_BONDS) || pieces.has(st)) continue;
    const b = st.reach / REACH;
    const [x0, y0, x1, y1] = st.box;
    const cx = (x0 + x1) / 2;
    for (const o of fit) {
      // (a line longer than its structure is wide, set about its middle: the number at its head or its end lies out to the side, the line
      //  under the structure - its middle within a bond of the structure's)
      const lx = (o.line.box[0] + o.line.box[2]) / 2;
      const long = (o.shape === "head" || o.shape === "named") && o.line.box[0] <= x0 && o.line.box[2] >= x1 && Math.abs(lx - cx) <= b;
      const ox = long ? lx : (o.box[0] + o.box[2]) / 2;
      const oy = (o.box[1] + o.box[3]) / 2;
      const d = boxToBox(st.box, o.box);
      let rank: number;
      if (o.box[1] >= y1 - CAPTION_INTO * b && o.box[1] <= y1 + CAPTION_BELOW * b && ox >= x0 - CAPTION_SIDE * b && ox <= x1 + CAPTION_SIDE * b) {
        if (o.line.k >= CAPTION_LINES && !(o.shape === "alone" && o.line.k < o.line.n && o.line.k <= NAME_LINES)) continue;
        // (down to the number: no line of another word of the usual size between - a bold run is set apart by its weight - nor another structure)
        const between = lines.some((l) => l.word !== o.line.word && l.box[3] <= o.box[1] + 0.1 && l.box[1] >= y1 && l.box[3] - l.box[1] >= BETWEEN_LINE * usualLine && (l.box[0] + l.box[2]) / 2 >= x0 && (l.box[0] + l.box[2]) / 2 <= x1);
        if (between && o.shape !== "bold-run") continue;
        if (structures.some((s2) => s2 !== st && s2.box[1] >= y1 - 0.1 && s2.box[3] <= o.box[1] + CAPTION_INTO * b && [ox, (o.box[0] + o.box[2]) / 2].some((x) => s2.box[0] < x && s2.box[2] > x))) continue;
        rank = 0;
      } else if (oy >= y0 && oy <= y1 && d <= CAPTION_NEAR * b && !centreWithin(o.box, st.box)) rank = 1;
      else if (o.box[3] <= y0 + CAPTION_INTO * b && o.box[3] >= y0 - CAPTION_NEAR * b && ox >= x0 && ox <= x1) rank = 2;
      // (inside the box, in its lower half beside a hanging group: clear of the structure's ink, no bond of it lower across the line)
      else if (insideCaption(st, o, b)) rank = 0;
      else continue;
      // (an arrow or a "+" nearer: a scheme's conditions, a step's number)
      if (markTo(marks, o.box) < d) continue;
      wishes.push({ key: st.key, read, occurrence: o, cost: 10 * rank + d / b + Math.abs(ox - cx) / (x1 - x0 + b) });
    }
  }
  // (cheapest first; at equal cost the structure whose key sorts first - a figure's structures are keyed in their reading order)
  wishes.sort((p, q) => p.cost - q.cost || (p.key < q.key ? -1 : p.key > q.key ? 1 : 0));
  const taken = new Set<string>();
  const used = new Set<Occurrence>();
  const won = new Map<string, Wish>();
  for (const w of wishes) {
    if (taken.has(w.key) || used.has(w.occurrence)) continue;
    taken.add(w.key);
    used.add(w.occurrence);
    if (w.read) won.set(w.key, w);
  }
  // (one drawing with an R group standing for several compounds: the numbers set in a column under its caption, each its own line)
  for (const w of won.values()) {
    const column = columnBelow(w.occurrence, fit, used, marks);
    if (column.length) w.column = column;
  }
  return won;
}

/** How far below the last caption of a column the next may begin, and how far its left edge may stand from the last's: in its heights. */
const COLUMN_GAP = 1;
const COLUMN_LEFT = 1;
/** How much a column's captions' heights may differ: a share of the last's. */
const COLUMN_SIZE = 0.25;

/**
 * A column of captions under one structure's won caption (one drawing with an R group, its compounds' numbers listed under it, "12 R =
 * Me", "13 R = Et"): from the won caption down, each next occurrence not granted nor taken (`used`, which it adds to), not a bold run,
 * its top from 0.3 of the last's height above the last's foot to `COLUMN_GAP` heights below it, its left edge within `COLUMN_LEFT`
 * heights of the last's, its height within `COLUMN_SIZE` of the last's, and no arrow nor "+" nearer it than the lesser of its distance
 * to the last caption and a height, and the mark's to the last caption. In order, top down.
 */
function columnBelow(won: Occurrence, fit: readonly Occurrence[], used: Set<Occurrence>, marks: PageMarks): Occurrence[] {
  const column: Occurrence[] = [];
  let last = won;
  for (;;) {
    const h = last.box[3] - last.box[1];
    const next = fit.find(
      (o) =>
        !used.has(o) &&
        o.shape !== "bold-run" &&
        o.box[1] >= last.box[3] - 0.3 * h &&
        o.box[1] <= last.box[3] + COLUMN_GAP * h &&
        Math.abs(o.box[0] - last.box[0]) <= COLUMN_LEFT * h &&
        Math.abs(o.box[3] - o.box[1] - h) <= COLUMN_SIZE * h &&
        markTo(marks, o.box) >= Math.min(markTo(marks, last.box), boxToBox(o.box, last.box) + h),
    );
    if (!next) return column;
    used.add(next);
    column.push(next);
    last = next;
  }
}

/**
 * A figure's numbers read word by word (`kept`), weighed against the captions its structures won: a number inside its structure's box,
 * set plain, is an atom's locant - none - where the structure won another number below or beside it and the inside one is shorter than
 * `LOCANT_SMALLER` of it, or the won one's line is set (partly) bold; a bold number inside is kept, as one set under a hanging group is.
 * Then each structure with no number left takes the caption it won, unless the words give that same number to another structure; and
 * where a structure holds its won caption's number, it takes the numbers of the column under that caption (`columnBelow`) too, each
 * that no structure of the figure has.
 */
function withCaptions(structures: readonly PageStructure[], kept: readonly CompoundLabel[], won: ReadonlyMap<string, Wish>, lines: readonly WordLine[]): CompoundLabel[] {
  const middle = (b: Box) => ({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 });
  const within = (p: { x: number; y: number }, b: Box) => p.x >= b[0] && p.x <= b[2] && p.y >= b[1] && p.y <= b[3];
  const onBold = (b: Box) => lines.some((l) => within(middle(b), l.box) && l.bold.some(Boolean));
  const out: CompoundLabel[] = [];
  for (const t of kept) {
    const c = won.get(t.key);
    const st = structures.find((s) => s.key === t.key);
    if (c && st && c.occurrence.label !== t.label && within(middle(t.box), st.box) && !onBold(t.box)) {
      const smaller = t.box[3] - t.box[1] < LOCANT_SMALLER * (c.occurrence.box[3] - c.occurrence.box[1]);
      if (smaller || c.occurrence.line.bold.some(Boolean)) continue;
    }
    // (set bold, as positions sometimes are: a position's too where it lies by the structure's ink - not in the room beside a hanging
    //  group, where a caption is set - and the number it won stands under it, bold too)
    if (c && st && c.occurrence.label !== t.label && within(middle(t.box), st.box) && c.occurrence.line.bold.some(Boolean) && c.occurrence.box[1] >= st.box[3] - CAPTION_INTO * (st.reach / REACH) && !insideCaption(st, { ...c.occurrence, label: t.label, box: t.box, line: { ...c.occurrence.line, box: t.box } }, st.reach / REACH)) continue;
    out.push(t);
  }
  const numbered = new Set(out.map((l) => l.key));
  for (const [key, w] of won) {
    if (numbered.has(key)) continue;
    const o = w.occurrence;
    if (out.some((l) => l.key !== key && l.label === o.label && Math.hypot(l.box[0] - o.box[0], l.box[1] - o.box[1]) <= o.box[3] - o.box[1])) continue;
    out.push({ label: o.label, box: o.box, key });
  }
  // (a column's numbers, each to the structure whose won caption heads it - where it holds that number - unless a structure of the
  //  figure has that number already: one drawing then stands for each)
  for (const [key, w] of won) {
    if (!w.column || !out.some((l) => l.key === key && l.label === w.occurrence.label)) continue;
    for (const o of w.column) if (!out.some((l) => l.label === o.label)) out.push({ label: o.label, box: o.box, key });
  }
  return out;
}

/**
 * Whether a box is a label's subscript or superscript: within the label's box past its first letter (a label's box may hold its own
 * scripts - the 1 of an R1 - and a wide 2 begins further left in it than a narrow 1) or within a fifth of its own height past its right
 * side; shorter than the label (under four fifths of its height), its foot at or below the label's middle and no lower than its own
 * height past the label's foot.
 */
function subscriptOf(labels: readonly Box[], b: Box): boolean {
  const h = b[3] - b[1];
  return labels.some((l) => {
    const lh = l[3] - l[1];
    return h < 0.8 * lh && b[0] - l[0] >= 0.5 * h && b[0] - l[2] <= 0.2 * h && b[3] >= (l[1] + l[3]) / 2 && b[3] <= l[3] + h;
  });
}

/**
 * The compounds' numbers a word of a figure sets: the word, where it is one number; else, line by line, each run set bold that is one
 * (a scope table's number, bold, after words or mid-line, its yield plain), or - none bold - the number heading the line before its first
 * comma (`leadingLabel`); a supporting information's (S3) only where set bold. Each where it lies: its line's share of the word's box, as many lines, and its characters' share of the line -
 * the line set about the word's middle, or flush left where it is - and whether its yield follows it ("21, 83%"). `none`: a line that sets none.
 */
export function numbersIn(w: PageWord, none: (l: WordLine) => boolean = () => false): { label: string; box: Box; withYield: boolean }[] {
  const whole = labelText(w.text);
  if (whole && linesOf(w).some(none)) return [];
  if (whole) return SUPPORTING.test(whole) && !(w.bold === true || (w.marks ?? []).some((m) => m.bold && m.from <= 0 && m.to >= w.text.length)) ? [] : [{ label: whole, box: w.box, withYield: false }];
  return linesOf(w).flatMap((l) => (none(l) ? [] : numbersOnLine(l)));
}

/**
 * A line of a figure's word: what it says, its place among the word's lines (`k` of `n`), where it lies - its own box where the
 * figure's rows give one, else its share of the word's: as many lines, its characters' share of the longest, set about the word's middle
 * or flush left where it is - and which of its characters are set bold.
 */
type WordLine = { text: string; k: number; n: number; box: Box; bold: boolean[]; word: number; place: (from: number, to: number) => Box };

/** A word's lines (`WordLine`); `word` is the word's place among its figure's. */
function linesOf(w: PageWord, word = 0): WordLine[] {
  const lines = w.text.split("\n");
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const [x0, y0, x1, y1] = w.box;
  const lineHeight = (y1 - y0) / lines.length;
  const bold = (i: number) => (w.marks ?? []).some((m) => m.bold && m.from <= i && i < m.to) || (w.bold === true && !w.marks);
  const own = w.lines && w.lines.length === lines.length ? w.lines : null;
  let at = 0;
  return lines.map((line, k) => {
    const width = own ? own[k][2] - own[k][0] : ((x1 - x0) * line.length) / longest;
    const left = own ? own[k][0] : w.align === "left" ? x0 : x0 + (x1 - x0 - width) / 2;
    const [top, foot] = own ? [own[k][1], own[k][3]] : [y0 + k * lineHeight, y0 + (k + 1) * lineHeight];
    const place = (from: number, to: number): Box => [left + (width * from) / (line.length || 1), top, left + (width * to) / (line.length || 1), foot];
    const out: WordLine = { text: line, k, n: lines.length, box: [left, top, left + width, foot], bold: [...line].map((_, i) => bold(at + i)), word, place };
    at += line.length + 1;
    return out;
  });
}

/**
 * Whether a number's characters of a line, set in a weight of their own, are a word's own and not a piece of one: no letter or digit just
 * before (the 4 of "L4") or just after (the 24 of "24l", its l set otherwise), nor a hyphen and a letter after (the 1 of
 * "1-dodecanethiol", a locant).
 */
const standsApart = (line: string, from: number, to: number): boolean => !/[\p{L}\p{N}]$/u.test(line.slice(0, from)) && !/^(?:[\p{L}\p{N}]|[-\u2010\u2011]\p{L})/u.test(line.slice(to));

/** The compound's number one line of a word sets, as `numbersIn` reads it: a bold run that is one, else the line alone, or its head. */
function numbersOnLine(l: WordLine): { label: string; box: Box; withYield: boolean }[] {
  const line = l.text;
  // (the runs set bold in the line, each that is one number - where the line has any bold and plain both)
  const runs: [number, number][] = [];
  for (let i = 0; i < line.length; i++) {
    if (!l.bold[i]) continue;
    const start = i;
    while (i < line.length && l.bold[i]) i++;
    runs.push([start, i]);
  }
  const mixed = runs.length > 0 && !(runs.length === 1 && runs[0][0] === 0 && runs[0][1] === line.length);
  // (the line's first such run only - a second is another compound, the one it was made from: "1 (41% from 11)", "16 R = Me + 17 R = H"
  //  - and none after a "from": "(81% from 4b and 5c)")
  const first = mixed ? runs.find(([a, b]) => labelText(line.slice(a, b)) && standsApart(line, a, b) && !/\bfrom\b/i.test(line.slice(0, a)) && !CAPTION_NUMBER.test(line.slice(0, a))) : undefined;
  if (first) return [{ label: labelText(line.slice(first[0], first[1]))!, box: l.place(first[0], first[1]), withYield: WITH_YIELD.test(line.slice(first[1])) }];
  // (a line that is a number alone, among others, is taken only set bold: a table's rows - an NMR table's locants by their shifts -
  //  set numbers alone in lines too)
  const alone = labelText(line);
  const head = alone ? (l.n === 1 || runs.length ? { label: alone, chars: line.length } : null) : leading(line);
  // (a supporting information's number only set bold: SUPPORTING)
  if (!head || (SUPPORTING.test(head.label) && !l.bold[0])) return [];
  return [{ label: head.label, box: l.place(0, head.chars), withYield: WITH_YIELD.test(line.slice(line.indexOf(",", head.chars) >= 0 ? head.chars : line.length)) }];
}
/** How near a bond's open end words of its figure may come before they are taken for a label not read: a bond. */
const AT_END = 1;

/**
 * A structure marked where words of its own figure - not its labels, nor a
 * compound's number - lie within a bond of the open end of one of its bonds
 * (an atom of one bond, with no label): a label too wide, too tall or too far
 * to be read as one, the rest of the structure perhaps past it - that end
 * unsure, saying so.
 */
function atEndChecked(st: PageStructure, f: FigureRead, words: readonly { text: string; box: Box }[], back: (p: Point) => Point): PageStructure {
  if ("none" in st.read) return st;
  const degree = new Map<number, number>();
  for (const b of f.bonds) for (const e of [b.a, b.b]) degree.set(e, (degree.get(e) ?? 0) + 1);
  const ends = f.atoms.flatMap((a, i) => (degree.get(i) === 1 && !a.label ? [a] : []));
  const mine = new Set(st.atoms.map((p) => `${p.x},${p.y}`));
  // (a word lying within it is said so already: not again at its end)
  const within = (w: { text: string; box: Box }) => lettersWithin([{ c: w.text, box: boxBack(w.box, back) }], st.bonds, st.box, f.bond).length > 0;
  const word = words.find((w) => !COMPOUND_NUMBER.test(w.text.trim()) && !within(w) && ends.some((a) => mine.has(`${back(a).x},${back(a).y}`) && toBox(a, w.box) <= AT_END * f.bond));
  if (!word) return st;
  const end = ends.find((a) => mine.has(`${back(a).x},${back(a).y}`) && toBox(a, word.box) <= AT_END * f.bond)!;
  return markedNear(st, back(end), `"${word.text.trim()}" lies at this end, not read as its label.`, `Part of this structure could not be read ("${word.text.trim()}" lies beside it), so none of it is taken.`);
}

/** A structure marked where a word of the page within its figure - none of its labels, no compound's number - lies within a bond of one of its open ends: that end unsure, saying so. */
function endWordsChecked(st: PageStructure, own: readonly PageObject[], wordsIn?: (box: Box) => string): PageStructure {
  if ("none" in st.read || !st.ends.length) return st;
  const bond = st.reach / REACH;
  const near = own.find((o) => {
    if (st.labels.some((l) => boxToBox(l, o.box) === 0)) return false;
    const text = wordsIn?.(o.box) ?? "";
    if (COMPOUND_NUMBER.test(text.trim())) return false;
    return st.ends.some((e) => toBox(e, o.box) <= AT_END * bond);
  });
  if (!near) return st;
  const text = wordsIn?.(near.box)?.trim();
  const end = st.ends.find((e) => toBox(e, near.box) <= AT_END * bond)!;
  return markedNear(st, end, text ? `"${text}" lies at this end, not read as its label.` : "Words at this end were not read as its label.", `Part of this structure could not be read (${text ? `"${text}" lies beside it` : "words beside it were not read"}), so none of it is taken.`);
}

/**
 * A structure marked where anything on the page outside its own figure -
 * words, or lines - lies within a bond of its atoms, its bonds or its
 * labels: the page's figures may have been cut through it there (a label
 * wider than a figure's word between its two halves), and the rest of it
 * be in another figure. Taken still, the atom nearest it unsure, saying so.
 * Lines whose box holds all of the structure - its bonds and its labels -
 * are none of that: a page's background, a frame round it, a coloured panel
 * behind it and its neighbours. Lines that cross into it still count.
 */
function besideChecked(st: PageStructure, beside: readonly Beside[], bond: number): PageStructure {
  if ("none" in st.read) return st;
  const behind = (b: Beside) => b.kind !== "text" && b.text == null && b.box[0] <= st.box[0] && b.box[1] <= st.box[1] && b.box[2] >= st.box[2] && b.box[3] >= st.box[3];
  const near = beside.find((b) => !behind(b) && boxToBox(b.box, st.box) <= bond && (st.atoms.some((a) => toBox(a, b.box) <= bond) || st.labels.some((l) => boxToBox(l, b.box) <= bond) || st.bonds.some(([a, c]) => segmentToBox(a, c, b.box) <= bond)));
  if (!near) return st;
  const at = { x: (near.box[0] + near.box[2]) / 2, y: (near.box[1] + near.box[3]) / 2 };
  const what = near.text?.trim() ? `"${near.text.trim()}" lies beside it` : "lines drawn beside it lie outside its figure";
  return markedNear(st, at, near.text?.trim() ? `"${near.text.trim()}" lies beside it, outside its figure: part of it may lie there.` : "Lines drawn beside it lie outside its figure: part of it may lie there.", `Part of this structure could not be read (${what}), so none of it is taken.`);
}

/**
 * The structure on a page the pointer is over, at `x`, `y` in the page's
 * points: the nearest whose bonds, atoms or labels lie within its reach -
 * so a point between two is the nearer's, never both - and none where an
 * arrow or a "+" of `marks` lies nearer still, or, pointed at, on its
 * words. `widened` takes its
 * reach further: a press takes a structure within half a bond of it, before
 * any words about it (`PRESS_WIDENED`).
 */
export function structureAt(structures: readonly PageStructure[], x: number, y: number, marks?: PageMarks, widened = 1): PageStructure | null {
  const p = { x, y };
  let best: PageStructure | null = null;
  let near = Infinity;
  for (const s of structures) {
    const reach = s.reach * widened;
    if (toBox(p, s.box) > reach) continue;
    const d = Math.min(...s.bonds.map(([a, b]) => toSegment(p, a, b)), ...s.labels.map((b) => toBox(p, b)), ...s.atoms.map((a) => dist(p, a)));
    if (d <= reach && d < near) [best, near] = [s, d];
  }
  // (nearer an arrow or a "+" than to it: on those, not on the structure - and on words, pointed at, the words'; a press within
  // its widened reach takes the structure before any words: a scheme's conditions set close by never take it from under it)
  if (best && marks) {
    const other = Math.min(Infinity, ...marks.segments.map(([a, b]) => toSegment(p, a, b)), ...marks.points.map((q) => dist(p, q)));
    if (other < near) return null;
    if (widened === 1 && marks.boxes.some((b) => toBox(p, b) === 0)) return null;
  }
  return best;
}
