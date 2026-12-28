/**
 * A PDF page's figures (docs/PDF.md, *Taking things out*): where they lie,
 * worked out from what the page is made of as PDFium reads it - its words,
 * its paths, its pictures - each where it lies (`pdf_objects`, 20 bytes a
 * thing: what it is, and its box in points from the page's top left).
 *
 * A figure is where pictures and drawn paths lie together, near enough to
 * one another to be one; and the words over it and right beside it - its
 * labels - are its too. A reaction scheme is one figure: its arrows join
 * what lies beyond their ends, a "+" what lies either side of it, and the
 * words over and under an arrow and its compounds' numbers are its. A rule
 * across a column, or the page's own frame, is no figure.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { whenCalm } from "../core/calm";
import { textOf, type PageText } from "./text";

/** A box on a page, in points from its top left: left, top, right, bottom. */
export type Box = [number, number, number, number];

/** What a page is made of: each thing, what it is and where it lies - "plus", words that are a "+" alone. A form's things are listed, each where it lies, never the form. */
export type PageObject = { kind: "text" | "path" | "image" | "shading" | "plus"; box: Box };

/** By the reader's number for each: 5, a form, is listed no more. */
const KINDS = [undefined, "text", "path", "image", "shading", undefined, "plus"] as const;

/** A page's things, from what the reader answers: 20 bytes each (src-tauri/src/pdf.rs, `objects`). */
export function pageObjectsOf(buf: ArrayBuffer): PageObject[] {
  const v = new DataView(buf);
  const out: PageObject[] = [];
  for (let i = 0; i + 20 <= buf.byteLength; i += 20) {
    const kind = KINDS[v.getUint32(i, true)];
    if (!kind) continue;
    const box = [0, 1, 2, 3].map((k) => v.getFloat32(i + 4 + k * 4, true)) as Box;
    if (box.every(Number.isFinite)) out.push({ kind, box });
  }
  return out;
}

const had = new Map<string, Box[] | "asked">();

/** A page's figures, if they have been worked out - asked for, the first time, and `came` called once they have. */
export function figuresHad(sha256: string, page: number, came: () => void = () => {}, ahead?: { failed: () => void }): Box[] | null {
  const key = `${sha256}:${page}`;
  const h = had.get(key);
  if (h && h !== "asked") return h;
  if (!h) {
    had.set(key, "asked");
    figuresOn(sha256, page, !!ahead)
      .then(() => came())
      .catch(() => {
        had.delete(key);
        ahead?.failed();
      });
  } else if (!ahead) hurry.get(key)?.();
  return null;
}

/** Of the pages whose figures are read ahead, waiting for idle time: each one's wait, cut short where they are asked for meanwhile. */
const hurry = new Map<string, () => void>();

/**
 * A page's figures, worked out once and kept - read `ahead` of being asked
 * for (the column's, once a page is shown), worked out once the hands rest (lib/core/calm), unless
 * they are asked for meanwhile (a press, the pointer on a figure): never
 * kept waiting then.
 */
export async function figuresOn(sha256: string, page: number, ahead = false): Promise<Box[]> {
  const key = `${sha256}:${page}`;
  const h = had.get(key);
  if (h && h !== "asked") return h;
  const objects = isTauri() ? pageObjectsOf(await invoke<ArrayBuffer>("pdf_objects", { sha: sha256, page })) : [];
  // (its words, for what is told by what words say: a one-bond structure's label, a compound's caption)
  const text = isTauri() ? await textOf(sha256, page).catch(() => null) : null;
  // (read ahead, worked out once the hands rest - not while it is scrolled, zoomed or dragged: a page turned to is drawn first, never held up by this)
  if (ahead && isTauri())
    await new Promise<void>((done) => {
      hurry.set(key, done);
      whenCalm(done);
    }).finally(() => hurry.delete(key));
  const figures = figuresOf(objects, text ? (b) => wordsIn(text, b) : undefined);
  objectsKept.set(key, objects);
  had.set(key, figures);
  return figures;
}

/** The letters of a page whose middles lie in a box, in order, its words a blank apart - also where the PDF sets no blank, and the reader puts one between two words (it has no box). */
export function wordsIn(t: PageText, b: Box): string {
  const at = t.boxes;
  let out = "";
  let last = -1;
  for (let i = 0; i < t.codes.length; i++) {
    const [left, right] = [at[i * 4], at[i * 4 + 2]];
    const x = (left + right) / 2;
    const y = (at[i * 4 + 1] + at[i * 4 + 3]) / 2;
    if (!(right > left) || x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
    // (what lies between two letters and has no box: a blank the reader put there)
    if (last >= 0 && i > last + 1 && noBoxBetween(at, last, i)) out += " ";
    out += String.fromCodePoint(t.codes[i]);
    last = i;
  }
  return out.replace(/\s+/g, " ").trim();
}

/** Whether every letter between two of a page's has no box. */
function noBoxBetween(at: Float32Array, i: number, j: number): boolean {
  for (let k = i + 1; k < j; k++) if (at[k * 4 + 2] > at[k * 4]) return false;
  return true;
}

/** Whether words read as an atom's label, as a structure's labels are read - NH3+, OMe, CH3, never a number nor a word: told by
 * the editor (utils/figures `figureLabels`), none till then. */
let atomLabel: (text: string) => boolean = () => false;
export function setAtomLabel(test: (text: string) => boolean): void {
  atomLabel = test;
}

/**
 * What a line of words says, as a caption by a compound: "names" one, with more than its number ("13 (R = Me)", "Lactone A (13)"); its
 * "number" alone; "runs": running text; "ends": a title or a footnote; "more": anything else - a name, a yield. Told by the
 * editor (utils/pageStructures `captionSays`); till then no line is known to name one.
 */
export type LineSays = "names" | "number" | "runs" | "ends" | "more";
let lineSays: (line: string) => LineSays = () => "runs";
export function setLineSays(says: (line: string) => LineSays): void {
  lineSays = says;
}

/** What each page whose figures were worked out is made of, kept with them. */
const objectsKept = new Map<string, PageObject[]>();

/** What a page is made of - each thing's kind and box - once its figures have been worked out (`figuresHad`); else none. */
export function objectsHad(sha256: string, page: number): PageObject[] | null {
  return objectsKept.get(`${sha256}:${page}`) ?? null;
}

/** How near pictures and paths are to be one figure's, in points; how near words to be its labels; how large a figure is at the least, one way and the other. */
const JOIN_PT = 8;
const LABEL_PT = 6;
const LEAST_PT = 24;
const LEAST_THICK_PT = 4;
/** A part smaller than a figure is one where it is a bond long at the least (a small drawing's), of this many lines at the least, and its own labels take it to this size. */
const BOND_PT = 8;
const LEAST_LINES = 3;
const SMALL_PT = 18;
/** A thin thing - a rule - at most this thick, at least this long, is no part of a figure, in points; nor anything over most of the page. */
const RULE_THICK_PT = 1.5;
const RULE_LONG_PT = 150;
const MOST_OF_PAGE = 0.8;
/** A shape this much of the width of all on the page, or more - a panel's ground behind a column of words and a figure, across the page - is no part of a figure. */
const ACROSS_PAGE = 0.95;
const acrossPage = ({ kind, box: [x0, y0, x1, y1] }: PageObject, page: Box): boolean => kind === "path" && x1 - x0 >= ACROSS_PAGE * (page[2] - page[0]) && y1 - y0 > RULE_THICK_PT;

/**
 * The shapes left out of a page's `figures` as grounds across it, that meet none of them, each its box: one may be a drawing all the same -
 * a chain drawn in one line from edge to edge of the page - which only its reading tells (utils/pdfStructures `wideDrawings`).
 */
export function shapesAcross(objects: readonly PageObject[], figures: readonly Box[]): Box[] {
  if (!objects.length) return [];
  const page = objects.map((o) => o.box).reduce(union);
  return objects.filter((o) => acrossPage(o, page) && Math.min(o.box[2] - o.box[0], o.box[3] - o.box[1]) >= LEAST_THICK_PT && area(o.box) < MOST_OF_PAGE * area(page) && !figures.some((f) => meet(f, o.box))).map((o) => o.box);
}
/** How far apart a scanned page's strips may lie, in points, to be one picture of it. */
const SCAN_GAP_PT = 1;
/**
 * A reaction scheme's parts lie farther apart than a structure's: an arrow
 * - long and thin - joins what lies beyond its ends, level with it, this
 * far off at most; a "+" what lies either side of it; the words over and
 * under an arrow (its conditions) are the scheme's this far off; and a short
 * word - a compound's number, under it or over it - a little farther off
 * than other labels.
 */
const ARROW_REACH_PT = 36;
const ARROW_THICK_PT = 14;
const ARROW_LONG = 2.5;
/** An arrow's line: straight, level or upright, this long at the least, and thin for its length - no bond of a chain, drawn slanting and short. */
const ARROW_LINE_PT = 25;
const ARROW_LINE_THIN = 0.15;
const PLUS_PT = 14;
/** A one-bond structure's line is this many bonds long at most; a bond is drawn this many times as long as a label's letters are tall. */
const ONE_BOND_MOST = 1.5;
const BOND_PER_SIZE = 1.4;
/** The least a "+" drawn with lines is across, in points: no speck. */
const PLUS_LEAST_PT = 2.5;
const CONDITIONS_PT = 24;
const SHORT_WORD_PT = 40;
const NUMBER_PT = 14;
/** What is written under one compound - its number, its name, its yield - is this many lines at most, each the last one's height below it at most, under a compound this wide at most: more is a column's, a wider figure a scheme. */
const UNDER_LINES = 3;
const COMPOUND_WIDE_PT = 150;
/**
 * A caption that names a compound (`LineSays`) is that compound's whatever its width: its first line at most this many of its own lines
 * under it, naming it within this many lines (a name, then its number), a line's height between two lines at most. One over the compound
 * stands by itself, `NUMBER_PT` over it at most.
 */
const CAPTION_OFF = 3;
const CAPTION_NAMED_BY = 4;
/** And its column whole, however deep: down past the last line that names one by this many lines at most (its yield, its salt), this many heights between two lines where the lower names the next. */
const CAPTION_MORE = 2;
const CAPTION_APART = 1.5;
/** Words are level where more than this share of the lower one's height is shared: a subscript with its line. */
const LEVEL = 0.3;
/** Two lines begin, or end, at one edge within this, in points. */
const EDGE_PT = 2;
/**
 * A charge drawn by a word - a ring with its sign, or a sign set high - is
 * this large at most, and this near the word; a counter-ion so marked is
 * its structure's this far off at most, in points.
 */
const CHARGE_PT = 8;
const CHARGE_BY_PT = 3;
const ION_PT = 30;
/** A line of words wider than this share of the page - and than this, a page holding little else - is a column's, never a figure's label. */
const COLUMN_LINE = 0.3;
const COLUMN_LINE_PT = 150;

/**
 * Page furniture, which is no figure: a banner or a button - one shape round words, the words most of what lies in it ("Read
 * Online", "Metrics & More") - and anything within the page's header or footer band, no taller than a logo is: a journal's logo, its
 * cover thumbnail. The band is this share of the page's height, at the top and at the bottom - on a page holding as much as a page of
 * text does, at least FURNITURE_PAGE_PT high.
 */
const BANNER_WORDS = 0.25;
const FURNITURE_BAND = 0.05;
const FURNITURE_HIGH_PT = 40;
const FURNITURE_PAGE_PT = 400;

const grow = (b: Box, d: number): Box => [b[0] - d, b[1] - d, b[2] + d, b[3] + d];
const meet = (a: Box, b: Box) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const within = (a: Box, b: Box) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
const area = (b: Box) => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
const union = (a: Box, b: Box): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
/** Where two boxes overlap - none, an empty box. */
const overlap = (a: Box, b: Box): Box => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])];

/** Boxes joined where they meet, `d` points apart at most, until none meet: each the box round its group. */
function joined(boxes: Box[], d: number): Box[] {
  let out = boxes.slice();
  for (let changed = true; changed; ) {
    changed = false;
    const next: Box[] = [];
    for (const b of out) {
      const k = next.findIndex((n) => meet(grow(n, d / 2), grow(b, d / 2)));
      if (k < 0) next.push(b);
      else {
        next[k] = union(next[k], b);
        changed = true;
      }
    }
    out = next;
  }
  return out;
}

/** Boxes joined where a label lies within `LABEL_PT` of each: the parts of one structure either side of it. */
function throughLabels(boxes: Box[], labels: readonly Box[]): Box[] {
  let out = boxes.slice();
  for (const l of labels) {
    const by = out.filter((b) => meet(grow(b, LABEL_PT), l));
    if (by.length < 2) continue;
    out = [...out.filter((b) => !by.includes(b)), by.reduce(union)];
  }
  return out;
}

/**
 * The figures on a page, from what it is made of: its pictures and paths,
 * joined where they lie within `JOIN_PT` of one another - not a rule nor
 * what covers most of the page, nor pictures that cover it together, as a
 * page scanned in strips is - each at least `LEAST_PT` one way and
 * `LEAST_THICK_PT` the other (a chain drawn flat is a figure, a word's
 * underline none), or holding a picture; and each widened to take the words over it or
 * right beside it, its labels, but not a column's lines of words beside it.
 */
export function figuresOf(objects: readonly PageObject[], wordsIn?: (box: Box) => string): Box[] {
  const all = objects.map((o) => o.box);
  const page: Box = all.length ? all.reduce(union) : [0, 0, 0, 0];
  const pageArea = Math.max(1, (page[2] - page[0]) * (page[3] - page[1]));
  // (a page scanned in pieces - strips, or tiles - is no more a figure than a page scanned whole)
  const images = objects.filter((o) => o.kind === "image").map((o) => o.box);
  const scans = joined(images, SCAN_GAP_PT).filter((g) => images.filter((b) => within(b, g)).reduce((sum, b) => sum + area(b), 0) >= MOST_OF_PAGE * pageArea);
  // (a banner or a button: one shape round words - they are most of what lies in it)
  const texts = objects.filter((o) => o.kind === "text").map((o) => o.box);
  const banner = (o: PageObject) => {
    const inside = texts.filter((t) => within(t, grow(o.box, 0.5)));
    return o.kind === "path" && inside.length > 0 && inside.reduce((sum, t) => sum + area(t), 0) >= BANNER_WORDS * area(o.box);
  };
  const drawn = objects.filter((o) => {
    if (o.kind === "text" || o.kind === "plus") return false;
    if (banner(o)) return false;
    if (o.kind === "image" && scans.some((g) => within(o.box, g))) return false;
    const [x0, y0, x1, y1] = o.box;
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 && h <= 0) return false;
    if (Math.min(w, h) <= RULE_THICK_PT && Math.max(w, h) >= RULE_LONG_PT) return false;
    if (acrossPage(o, page)) return false;
    return w * h < MOST_OF_PAGE * pageArea;
  });
  const pictures = drawn.filter((o) => o.kind === "image").map((o) => o.box);
  // (a structure's parts either side of a label - an acetyl past an NH, a group past an O - one, joined
  // through the word between them, before the small are left out)
  const labels = objects.filter((o) => o.kind === "text" && o.box[2] - o.box[0] <= SHORT_WORD_PT).map((o) => o.box);
  const running = objects.filter((o) => o.kind === "text" && o.box[2] - o.box[0] > SHORT_WORD_PT).map((o) => o.box);
  const pieces = throughLabels(
    joined(
      drawn.map((o) => o.box),
      JOIN_PT,
    ),
    labels,
  );
  // (a small structure - an acetate, an ammonium drawn small - is one too: a bond long at the least, of a few lines,
  // its own labels taking it to 18 points; a bullet, an arrow or an icon in a line of words is none)
  // (or one line with an atom's label at an end of it, along it - CH3NH3+, H3C-OH - its line however thin, but a bond and a half
  // long at most, a bond as long as its label's letters are tall and half again: a word's underline has its word over it, and a
  // rule with a word or a number at its end - "Date ____", "____ 12", a leader - has no atom's label there)
  const endLabelled = (g: Box) => {
    const level = g[2] - g[0] >= g[3] - g[1];
    return labels.some((l) => {
      if (!wordsIn || !meet(grow(g, LABEL_PT), l) || Math.max(g[2] - g[0], g[3] - g[1]) > ONE_BOND_MOST * BOND_PER_SIZE * (l[3] - l[1]) || !atomLabel(wordsIn(l).replace(/\s+/g, ""))) return false;
      const [mid, lo, hi] = level ? [(l[0] + l[2]) / 2, g[0], g[2]] : [(l[1] + l[3]) / 2, g[1], g[3]];
      const across = level ? Math.min(l[3], g[3] + 1) - Math.max(l[1], g[1] - 1) : Math.min(l[2], g[2] + 1) - Math.max(l[0], g[0] - 1);
      return (mid < lo || mid > hi) && across > 0;
    });
  };
  const small = (g: Box) => {
    const [w, h] = [g[2] - g[0], g[3] - g[1]];
    const labelled = endLabelled(g);
    if (Math.max(w, h) < BOND_PT || (Math.min(w, h) < LEAST_THICK_PT && !labelled)) return false;
    if (drawn.filter((o) => within(o.box, grow(g, 0.5))).length < (labelled ? 1 : LEAST_LINES)) return false;
    // (set in a line of running words - longer than a label, level with it and right beside it - an icon's, not a structure's)
    const level = (t: Box) => Math.min(t[3], g[3]) - Math.max(t[1], g[1]) > 0.5 * Math.min(t[3] - t[1], h);
    if (running.some((t) => meet(grow(g, LABEL_PT), t) && level(t))) return false;
    const b = labels.reduce((acc, l) => (meet(grow(g, LABEL_PT), l) ? union(acc, l) : acc), g);
    return Math.max(b[2] - b[0], b[3] - b[1]) >= SMALL_PT;
  };
  const parts = pieces.filter((g) => {
    const [w, h] = [g[2] - g[0], g[3] - g[1]];
    return (Math.max(w, h) >= LEAST_PT && Math.min(w, h) >= LEAST_THICK_PT) || pictures.some((p) => meet(p, g)) || small(g);
  });
  // (charges drawn apart from any part - a ring with its sign, or a sign set high - too small to be parts themselves)
  const charges = [...pieces.filter((g) => !parts.includes(g)), ...objects.filter((o) => o.kind === "plus").map((o) => o.box)].filter((g) => Math.max(g[2] - g[0], g[3] - g[1]) <= CHARGE_PT);
  const pageW = Math.max(1, page[2] - page[0]);
  const words = objects.filter((o) => (o.kind === "text" || o.kind === "plus") && o.box[2] - o.box[0] <= Math.max(COLUMN_LINE * pageW, COLUMN_LINE_PT)).map((o) => o.box);
  // (a "+" written, or drawn with lines - one filled cross, or a stroke each way - square, no part, by no word: a charge drawn
  // with lines is as small, but by its label; and a "+" is a scheme's only with a part either side of it, level with it)
  const drawnPluses = pieces.filter((g) => {
    const [w, h] = [g[2] - g[0], g[3] - g[1]];
    return !parts.includes(g) && Math.min(w, h) >= 0.75 * Math.max(w, h) && Math.max(w, h) >= PLUS_LEAST_PT && Math.max(w, h) <= PLUS_PT && !words.some((t) => meet(grow(g, CHARGE_BY_PT), t));
  });
  const pluses = [...objects.filter((o) => o.kind === "plus").map((o) => o.box), ...drawnPluses];
  // a scheme's parts joined: each arrow - long and thin, holding a straight line - to what lies beyond its ends, each "+" to what lies either side of it
  const lines = drawn.map((o) => o.box).filter((b) => {
    const [w, h] = [b[2] - b[0], b[3] - b[1]];
    return Math.max(w, h) >= ARROW_LINE_PT && Math.min(w, h) <= ARROW_LINE_THIN * Math.max(w, h);
  });
  const arrows = parts.filter((g) => arrowLike(g) && lines.some((l) => l[0] >= g[0] - 0.5 && l[1] >= g[1] - 0.5 && l[2] <= g[2] + 0.5 && l[3] <= g[3] + 0.5));
  // (a rule - a journal's under a scheme, between columns - no word is taken across: `between`)
  const ruled = objects
    .filter((o) => o.kind === "path")
    .map((o) => o.box)
    .filter(([x0, y0, x1, y1]) => Math.min(x1 - x0, y1 - y0) <= RULE_THICK_PT && Math.max(x1 - x0, y1 - y0) >= RULE_LONG_PT);
  // (each compound measured with the labels right beside it - an OH at the end nearest the arrow - an arrow as it is, its line thin)
  const withLabels = parts.map((g) =>
    arrows.includes(g) ? g : words.reduce((b, w) => (meet(grow(g, LABEL_PT), w) && w[2] - w[0] < Math.max(SHORT_WORD_PT, 0.6 * (g[2] - g[0])) && !ruled.some((r) => between(r, g, w)) ? union(b, w) : b), g),
  );
  const groups = schemesOf(withLabels, arrows, pluses);
  // (the compounds, each by itself, a scheme's too: a caption is one compound's; and the page's lines of words, read only where asked)
  const compounds = withLabels.filter((_, i) => !arrows.includes(parts[i]));
  const rows = wordsIn && compounds.length ? rowsOf(texts) : [];
  const said = new Map<Box, LineSays>();
  const says = (r: Box): LineSays => said.get(r) ?? (said.set(r, lineSays(wordsIn!(r))), said.get(r)!);
  const runs = (r: Box) => says(r) === "runs" || says(r) === "ends";
  const captions = compounds.flatMap((c) => {
    const box = rows.length ? captionBy(c, compounds, rows, ruled, Math.max(COLUMN_LINE * pageW, COLUMN_LINE_PT), says) : null;
    return box ? [{ of: c, box }] : [];
  });
  // (its labels: words over it, or beside it - none as wide as most of it, as a column's line is; a short word,
  // a compound's number, a little farther off; the words over and under its arrows, a line or two of them)
  const labelOf = (g: Box, b: Box, w: Box) => {
    const wide = w[2] - w[0];
    if (wide >= 0.6 * (b[2] - b[0]) && wide >= SHORT_WORD_PT) return false;
    if (meet(grow(b, LABEL_PT), w)) return true;
    // (a number under a compound, or over it - along it, not beside it, where its neighbour's label may stand)
    const mid = (w[0] + w[2]) / 2;
    if (wide <= SHORT_WORD_PT && mid >= g[0] && mid <= g[2] && meet(grow(g, NUMBER_PT), w)) return true;
    return arrows.some((a) => meet(a, g) && conditionOf(a, w));
  };
  // (each pass judged against the box as it stood before it - a line of labels at a time, two at most: taken word by word, each
  // against the box the words before it had widened, a column's lines under a scheme were taken in one after another, to the
  // page's foot; and none across a rule between it and the figure - the rule a journal sets under a scheme, the column beyond it)
  const middleIn = (w: Box, f: Box) => figureAt([f], (w[0] + w[2]) / 2, (w[1] + w[3]) / 2) != null;
  const labelled = groups.map((g) => {
    let b = g;
    for (let pass = 0; pass < 2; pass++) {
      const was = b;
      b = words.reduce((acc, w) => (labelOf(g, was, w) && !ruled.some((r) => between(r, g, w)) ? union(acc, w) : acc), b);
    }
    // (what is written under one compound, whole: a third line of it, or one wider than a short word a little way off)
    const under = writtenUnder(g, words);
    if (!under || ruled.some((r) => between(r, g, under))) return b;
    // (nor a line nearer the next compound under it than this one, nor running text, a title or a footnote, where words are known)
    if (compounds.some((c) => c[1] >= under[3] && Math.min(c[2], under[2]) > Math.max(c[0], under[0]) && c[1] - under[3] < under[1] - g[3])) return b;
    return rows.some((r) => middleIn(r, under) && runs(r)) ? b : union(b, under);
  });
  // (and each of its compounds' captions that says it is one, however wide it is - but one that is another figure's label already, and
  // one that would widen the figure's box over a line of running text beside it)
  const captioned = labelled.map((was, k) =>
    captions.reduce((b, c) => {
      if (!within(c.of, groups[k]) || within(c.box, b) || labelled.some((f, j) => j !== k && middleIn(c.box, f))) return b;
      const wider = union(b, c.box);
      return rows.some((r) => (middleIn(r, wider) || (meet(grow(r, -0.5), wider) && !meet(r, b))) && !middleIn(r, b) && !within(r, c.box) && runs(r)) ? b : wider;
    }, was),
  );
  // (none that is a page scanned after all - most of the page, most of it
  // picture, and the page's words within it: its picture in strips further
  // apart than a scan is told by, the words read over them widening it.
  // Boxed, it was the whole page, again at every click on it. A figure drawn
  // with lines as large, on a page cut close round it, is still one)
  const inText = objects.filter((o) => o.kind === "text").map((o) => o.box);
  const scanned = (f: Box) =>
    area(f) >= MOST_OF_PAGE * pageArea &&
    images.reduce((sum, b) => sum + area(overlap(b, f)), 0) >= MOST_OF_PAGE * area(f) &&
    inText.filter((w) => within(w, f)).length >= MOST_OF_PAGE * inText.length;
  // (and none in the header or footer band, as small as a logo)
  const [pageTop, pageHigh] = [page[1], page[3] - page[1]];
  const furniture = (f: Box) =>
    pageHigh >= FURNITURE_PAGE_PT && f[3] - f[1] <= FURNITURE_HIGH_PT && (f[3] <= pageTop + FURNITURE_BAND * pageHigh || f[1] >= pageTop + (1 - FURNITURE_BAND) * pageHigh);
  return joined(withIons(captioned, labels, charges), 0).filter((f) => !scanned(f) && !furniture(f));
}

/**
 * Figures with their counter-ions: a short word with a charge drawn by it
 * (Na with a "+" in a ring, Br with a "-"), set apart from a structure,
 * as a structure's ions are - its, within `ION_PT` of it, or of the ion
 * before it in a row of them (three K+). A short word with no charge by
 * it, a compound's number beside it, is not taken so far off.
 */
function withIons(figures: Box[], words: readonly Box[], charges: readonly Box[]): Box[] {
  const ions = words.flatMap((w) => {
    const by = charges.filter((c) => meet(grow(w, CHARGE_BY_PT), c));
    return by.length ? [by.reduce(union, w)] : [];
  });
  const out = figures.slice();
  const left = ions.filter((ion) => !out.some((f) => within(ion, grow(f, 0.5))));
  for (let more = true; more; ) {
    more = false;
    for (let i = left.length - 1; i >= 0; i--) {
      const near = out.map((f, k) => ({ k, gap: gapOf(f, left[i]) })).filter((n) => n.gap <= ION_PT).sort((a, b) => a.gap - b.gap)[0];
      if (!near) continue;
      out[near.k] = union(out[near.k], left[i]);
      left.splice(i, 1);
      more = true;
    }
  }
  return out;
}

/**
 * What is written under a compound `g`, as one box: the lines of words from `NUMBER_PT` under it down, each no wider than the compound
 * and within its width, `UNDER_LINES` at most. None where there are more, or where one runs on past the compound to a side: a column's.
 */
function writtenUnder(g: Box, words: readonly Box[]): Box | null {
  if (g[2] - g[0] > COMPOUND_WIDE_PT) return null;
  const below = words.filter((w) => w[1] >= g[3] - 1 && w[0] < g[2] && w[2] > g[0]).sort((a, b) => a[1] - b[1]);
  const lines: Box[] = [];
  for (const w of below) {
    const last = lines[lines.length - 1];
    // (words side by side are one line)
    if (last && w[1] < (last[1] + last[3]) / 2) lines[lines.length - 1] = union(last, w);
    else if (w[1] - (last ? last[3] : g[3]) <= (last ? last[3] - last[1] : NUMBER_PT)) lines.push(w);
    else break;
  }
  if (!lines.length || lines.length > UNDER_LINES || lines.some((l) => l[0] < g[0] - LABEL_PT || l[2] > g[2] + LABEL_PT)) return null;
  return lines.reduce(union);
}

/** A page's words as its lines: words level with one another, a line's height apart at most, each line's box - the lines of two columns, or of two captions side by side, apart. */
function rowsOf(words: readonly Box[]): Box[] {
  // (looked up by where they lie down the page, in steps of a line)
  const STEP = 12;
  const at = new Map<number, Box[]>();
  const out: Box[] = [];
  for (const w of [...words].sort((p, q) => p[0] - q[0])) {
    const high = w[3] - w[1];
    if (w[2] <= w[0] || high <= 0) continue;
    const k = Math.floor((w[1] + w[3]) / 2 / STEP);
    const row = [k, k - 1, k + 1]
      .flatMap((n) => at.get(n) ?? [])
      .find((r) => {
        const tall = r[3] - r[1];
        return Math.min(r[3], w[3]) - Math.max(r[1], w[1]) > LEVEL * Math.min(tall, high) && w[0] - r[2] <= Math.max(tall, high);
      });
    if (row) [row[1], row[2], row[3]] = [Math.min(row[1], w[1]), Math.max(row[2], w[2]), Math.max(row[3], w[3])];
    else {
      const own: Box = [...w];
      out.push(own);
      at.set(k, [...(at.get(k) ?? []), own]);
    }
  }
  return out.sort((p, q) => p[1] - q[1] || p[0] - q[0]);
}

/**
 * The caption of a compound `g`, of a figure's `compounds`, that names it, as one box: the lines of words under it, from the nearest down
 * its column whole, or the one line over it - by what they say (`says`) and where they stand, whatever their width and their number. A line
 * is the compound's where the two lie across each other by half the narrower, and it reaches under no other compound's middle. The column
 * ends before a line set apart from it, one nearer the next compound under it than the line above, one across a rule, and running text, a
 * title or a footnote. None where the lines are the head of a paragraph, or a table's: a line level with one and close to it, under no
 * other compound, that names none.
 */
function captionBy(g: Box, compounds: readonly Box[], rows: readonly Box[], ruled: readonly Box[], columnWide: number, says: (r: Box) => LineSays): Box | null {
  const tall = (r: Box) => r[3] - r[1];
  const wide = (r: Box) => r[2] - r[0];
  const across = (r: Box, c: Box) => Math.min(r[2], c[2]) - Math.max(r[0], c[0]);
  const its = (r: Box, c: Box) => across(r, c) >= 0.5 * Math.min(wide(r), wide(c));
  const level = (r: Box, q: Box) => Math.min(r[3], q[3]) - Math.max(r[1], q[1]) > LEVEL * Math.min(tall(r), tall(q));
  const others = compounds.filter((c) => c !== g);
  const elsewhere = (r: Box) => !its(r, g) && others.some((c) => its(r, c));
  // (a paragraph's line: as wide as a column's, one next to it from the same edge to the same edge)
  const ofParagraph = (r: Box) =>
    wide(r) >= columnWide && rows.some((q) => q !== r && Math.abs(q[0] - r[0]) <= EDGE_PT && Math.abs(q[2] - r[2]) <= EDGE_PT && Math.max(q[1] - r[3], r[1] - q[3]) <= tall(r));
  const standsBy = (r: Box) =>
    // (under - or over - no other compound's middle: a line set across two is neither's)
    !others.some((c) => level(c, g) && r[0] < (c[0] + c[2]) / 2 && r[2] > (c[0] + c[2]) / 2) &&
    !ofParagraph(r) &&
    // (no table's: nothing level with it within the compound's breadth or close by, but a caption beside it - this compound's or another's - or a page's column of text)
    !rows.some((q) => q !== r && level(q, r) && wide(q) < columnWide && !elsewhere(q) && (across(q, g) > 0 || Math.max(q[0] - r[2], r[0] - q[2]) <= SHORT_WORD_PT) && says(q) !== "names");
  const under = rows.filter((r) => r[1] >= g[3] - 1 && its(r, g));
  const taken: Box[] = [];
  let named = 0;
  let name = false;
  for (const r of under) {
    const last = taken[taken.length - 1];
    const off = r[1] - (last ?? g)[3];
    if (off > (last ? CAPTION_APART * tall(last) : CAPTION_OFF * tall(r)) || !standsBy(r) || ruled.some((q) => between(q, g, r))) break;
    if (others.some((c) => meet(c, r) || (c[1] >= r[3] && across(c, r) > 0 && c[1] - r[3] < off))) break;
    const line = says(r);
    // (a little room in a column, before a line that names the next)
    if (last && off > tall(last) && line !== "names") break;
    if (line === "runs" || line === "ends") {
      // (the head of a paragraph: its lines from one left edge, the last of what was taken as long as this)
      if (last && line === "runs" && Math.abs(last[0] - r[0]) <= EDGE_PT && last[2] >= r[2] - 0.1 * wide(r)) return null;
      break;
    }
    taken.push(r);
    name ||= line === "more";
    // (a number alone only after a name over it: numbers alone, one under another, are a table's)
    if (line === "names" || (line === "number" && (name || named))) named = taken.length;
    else if (taken.length - named > (named ? CAPTION_MORE : CAPTION_NAMED_BY - 1)) {
      taken.pop();
      break;
    }
  }
  if (named) return taken.reduce(union);
  // (over it: one line that names it, no line close over that one, no other compound nearer it)
  const over = rows.filter((r) => r[3] <= g[1] + 1 && its(r, g)).pop();
  if (!over || g[1] - over[3] > NUMBER_PT || !standsBy(over) || ruled.some((q) => between(q, g, over)) || says(over) !== "names") return null;
  if (rows.some((r) => r !== over && across(r, over) > 0 && r[3] <= over[1] + 1 && over[1] - r[3] <= tall(over))) return null;
  return others.some((c) => c[3] <= over[1] + 1 && across(c, over) > 0 && over[1] - c[3] < g[1] - over[3]) ? null : over;
}

/** Whether a rule - level or upright - lies between a figure and a word: across the way from the one to the other, over all the span they share. */
function between(rule: Box, f: Box, w: Box): boolean {
  const level = rule[2] - rule[0] >= rule[3] - rule[1];
  const [lo, hi, a0, a1, b0, b1] = level ? [rule[0], rule[2], f[0], f[2], w[0], w[2]] : [rule[1], rule[3], f[1], f[3], w[1], w[3]];
  const [at, f0, f1, w0, w1] = level ? [(rule[1] + rule[3]) / 2, f[1], f[3], w[1], w[3]] : [(rule[0] + rule[2]) / 2, f[0], f[2], w[0], w[2]];
  const shared: [number, number] = [Math.max(a0, b0), Math.min(a1, b1)];
  if (shared[0] > shared[1] || lo > shared[0] || hi < shared[1]) return false;
  return (f1 <= at && w0 >= at) || (w1 <= at && f0 >= at);
}

/** How far apart two boxes lie: nothing where they meet. */
function gapOf(a: Box, b: Box): number {
  return Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
}

/** Whether a figure's part is an arrow's: long and thin, level or upright. */
function arrowLike(b: Box): boolean {
  const [w, h] = [b[2] - b[0], b[3] - b[1]];
  return (w >= ARROW_LONG * h && h <= ARROW_THICK_PT) || (h >= ARROW_LONG * w && w <= ARROW_THICK_PT);
}

/** Whether words lie over or under an arrow - beside it, standing upright - near it, and along it: its conditions. */
function conditionOf(a: Box, w: Box): boolean {
  const level = a[2] - a[0] >= a[3] - a[1];
  const [mid, lo, hi] = level ? [(w[0] + w[2]) / 2, a[0], a[2]] : [(w[1] + w[3]) / 2, a[1], a[3]];
  if (mid < lo || mid > hi) return false;
  const off = level ? Math.max(a[1] - w[3], w[1] - a[3]) : Math.max(a[0] - w[2], w[0] - a[2]);
  return off <= CONDITIONS_PT;
}

/** How far apart two boxes lie along a line, level (`x`) or upright, and whether they lie level with each other across it. */
function besideAlong(a: Box, b: Box, level: boolean): { gap: number; level: boolean } {
  const [a0, a1, b0, b1] = level ? [a[0], a[2], b[0], b[2]] : [a[1], a[3], b[1], b[3]];
  const [c0, c1, d0, d1] = level ? [a[1], a[3], b[1], b[3]] : [a[0], a[2], b[0], b[2]];
  const mid = (c0 + c1) / 2;
  return { gap: Math.max(b0 - a1, a0 - b1), level: mid >= d0 - ARROW_THICK_PT && mid <= d1 + ARROW_THICK_PT };
}

/** A figure's parts joined into schemes: each arrow with what lies beyond its ends, level with it; each "+" with what lies either side of it, its middle level with each. */
function schemesOf(parts: readonly Box[], arrows: readonly Box[], pluses: readonly Box[]): Box[] {
  const up = parts.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  const tie = (i: number, j: number) => {
    up[root(i)] = root(j);
  };
  for (const a of arrows) {
    const i = parts.indexOf(a);
    const level = a[2] - a[0] >= a[3] - a[1];
    parts.forEach((g, j) => {
      if (j === i) return;
      const s = besideAlong(a, g, level);
      if (s.level && s.gap <= ARROW_REACH_PT) tie(i, j);
    });
  }
  // (a "+" set between two parts: both sides of it one scheme)
  for (const w of pluses) {
    if (w[2] - w[0] > PLUS_PT || w[3] - w[1] > PLUS_PT) continue;
    const mid = (w[1] + w[3]) / 2;
    const near = parts.map((g, j) => ({ j, s: besideAlong(w, g, true) })).filter((n) => mid >= parts[n.j][1] && mid <= parts[n.j][3] && n.s.gap <= ARROW_REACH_PT && n.s.gap >= 0);
    const left = near.filter((n) => parts[n.j][2] <= w[0]);
    const right = near.filter((n) => parts[n.j][0] >= w[2]);
    if (left.length && right.length) for (const l of left) for (const r of right) tie(l.j, r.j);
  }
  const boxes = new Map<number, Box>();
  parts.forEach((g, i) => {
    const r = root(i);
    boxes.set(r, boxes.has(r) ? union(boxes.get(r)!, g) : g);
  });
  return [...boxes.values()];
}

/** The figure, if any, a point of a page lies in, in points from its top left. */
export function figureAt(figures: readonly Box[], x: number, y: number): Box | null {
  return figures.find(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1) ?? null;
}
