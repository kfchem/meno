import * as ownMath from "../ownMath";
import { inkHull, type GlyphCommand, type GlyphPoint } from "./glyphHull";
import type { Kerning } from "./kerning";

/**
 * The typefaces a label can be set in, by what it is placed and cleared by:
 * how far each character advances the pen, and the convex outline of its
 * ink.
 *
 * A typeface's letters come from one or more sources, looked at in turn: a
 * table written ahead of time for the letters that matter most (Arial's and
 * IBM Plex Sans's ASCII, in `fonts/`), then the font file itself, read when
 * the typeface is first used. A character none of them has - a Japanese
 * one in a Latin typeface - comes from the fallbacks (IBM Plex Sans JP), and
 * a typeface Meno cannot read at all is set in the default, IBM Plex Sans:
 * the canvas draws it the same way, so the two never disagree.
 */

/** Metrics written ahead of time, for the printable ASCII characters. */
export type LabelFontMetrics = {
  family: string;
  unitsPerEm: number;
  /** The height of a capital letter, in font units. */
  capHeight: number;
  /** Advance widths of the characters from U+0020 (space) to U+007E (~). */
  advances: readonly number[];
  /**
   * The ink of each character as a convex polygon, anticlockwise: x, y, x,
   * y, ... A space has none.
   */
  hulls: Readonly<Record<string, readonly number[]>>;
  /** What a character outside the table is taken to be; a capital's box when unset. */
  fallbackAdvance?: number;
  fallbackHull?: readonly number[];
};

/** Where a typeface's letters come from, in ems, y up. */
export interface GlyphSource {
  /** Whether it has the character. */
  has(ch: string): boolean;
  advance(ch: string): number;
  hull(ch: string): GlyphPoint[];
  /** How much nearer (below 0) or farther a letter is drawn for coming after another, both its own, in ems; unset where that is not known, as of a table written ahead of time. */
  kern?(left: string, right: string): number;
  /** What a letter is drawn with, in ems, y down as font readers give it: nothing drawn for a space, or a letter the file holds only as a picture; unset for a table written ahead of time, which has none. */
  outline?(ch: string): readonly GlyphCommand[];
  /** The height of a capital letter. */
  readonly capHeight: number;
}

/** How letters are set other than upright and regular: bold, italic, or both - or in a `weight` of the typeface's by its number, which then stands over `bold`. */
export type Cut = { bold?: boolean; italic?: boolean; weight?: number };

/**
 * How an upright letter is drawn that stands in for a cut's, for want of
 * one of its own: how far it leans for an italic - to the right, for each
 * step up; about a sans-serif italic's slant - and how far out its ink is
 * thickened for a bold, in ems, as Markdown's strong words are.
 */
export const LEANED = ownMath.tan((12 * Math.PI) / 180);
export const THICKENED = 0.035;

/** A typeface, letter by letter, from wherever each letter comes from. */
export interface LabelFont {
  readonly family: string;
  readonly capHeight: number;
  /** Whether any of its sources, the fallbacks among them, has the character. */
  has(ch: string): boolean;
  advance(ch: string): number;
  /** Where the canvas draws each letter of a text set in one run, and its end: see `letterPlaces`. Unset until the typeface's file has been read. */
  places?(text: string): number[];
  hull(ch: string): GlyphPoint[];
  /** What a letter is drawn with on the canvas, in ems, y down: from the typeface's own file - the default typeface's, where it has none - or a fallback's; undefined where no file read has the letter. */
  outline(ch: string): readonly GlyphCommand[] | undefined;
  /** A text as it is drawn: each letter none of its sources has as `STAND_IN`, the marks and joiners that come with one left out - as it is measured. */
  shown(text: string): string;
  /** Its own letters for a cut, once their file has been read (`registerCut`); itself, where they have not been or it has none: its upright letters are then thickened, or leaned. */
  cut(as: Cut): LabelFont;
  /** Of a cut's letters alone: whether a letter is of the cut's own file - not the upright's, or a fallback's, for want of it there. */
  owns?(ch: string): boolean;
}

/**
 * What a letter no typeface of Meno's has - an emoji - is drawn as, and
 * measured as: a white square. The text renderer would look for it on the
 * network otherwise, which the window may not reach, and leave the whole
 * text it is in undrawn. Only once a typeface that has the square is read;
 * until then, a letter not yet known is a capital's box. One that is an em
 * wide wherever it is had is measured so (`EM_WIDE`).
 */
export const STAND_IN = "\u25A1";
/**
 * A letter that the typefaces which have it set about an em wide: a Chinese,
 * a Japanese or a Korean one, the full-width forms of others - not the
 * half-width ones - and an emoji; no mark that comes with one, such as the
 * voicing marks of kana typed apart. It is measured so where none of Meno's
 * has it - its file not read yet, or not to be had - as every written form
 * leaves it to the reader's own typefaces, and would be cut off in less
 * room; only the canvas draws a stand-in there, a narrower one in some
 * typefaces.
 */
const EM_WIDE = /^(?![\uFF61-\uFFDC\p{M}])[\p{Script=Han}\p{Script=Hangul}\u3000-\u30FF\u31F0-\u31FF\uFF01-\uFF60\uFFE0-\uFFE6\p{Emoji_Presentation}]$/u;
/** A mark, or a format character - a variation selector, a joiner - that comes with a letter: none of its own, where its letter is a stand-in. Nor is half a letter of two code units one, left by a cut through it: nothing is drawn for that. */
const WITH_A_LETTER = /^[\p{Mn}\p{Me}\p{Cf}\p{Cs}]$/u;

function isTableChar(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return code >= 0x20 && code <= 0x7e;
}

/** How far a character advances the pen, in ems, by a table. */
export function advanceIn(font: LabelFontMetrics, ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  const units = isTableChar(ch)
    ? font.advances[code - 0x20]
    : outsideAdvance(font);
  return units / font.unitsPerEm;
}

/**
 * The convex outline of a character's ink by a table, in ems from its
 * origin on the baseline, y up; empty for a space.
 */
export function inkHullIn(font: LabelFontMetrics, ch: string): GlyphPoint[] {
  if (ch === " ") return [];
  const flat = isTableChar(ch) ? (font.hulls[ch] ?? []) : outsideHull(font);
  const out: GlyphPoint[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    out.push({
      x: flat[i] / font.unitsPerEm,
      y: flat[i + 1] / font.unitsPerEm,
    });
  }
  return out;
}

/** A character outside the table: as the font says, or as wide as an H. */
function outsideAdvance(font: LabelFontMetrics): number {
  return font.fallbackAdvance ?? font.advances["H".charCodeAt(0) - 0x20];
}

/** A character outside the table: as the font says, or a capital's box. */
function outsideHull(font: LabelFontMetrics): readonly number[] {
  if (font.fallbackHull) return font.fallbackHull;
  const w = outsideAdvance(font);
  const side = w * 0.07;
  return [side, 0, w - side, 0, w - side, font.capHeight, side, font.capHeight];
}

/** A table as a source: it has the printable ASCII characters. */
export function tableGlyphs(font: LabelFontMetrics): GlyphSource {
  return {
    capHeight: font.capHeight / font.unitsPerEm,
    has: (ch) =>
      isTableChar(ch) && (ch === " " || font.hulls[ch] !== undefined),
    advance: (ch) => advanceIn(font, ch),
    hull: (ch) => inkHullIn(font, ch),
  };
}

/** A font file as a font reader gives it: the little of it a label needs. */
export type ReadFont = {
  unitsPerEm: number;
  tables: { os2?: { sCapHeight?: number } };
  charToGlyphIndex(ch: string): number;
  charToGlyph(ch: string): {
    advanceWidth?: number;
    getPath(
      x: number,
      y: number,
      fontSize: number,
    ): { commands: GlyphCommand[] };
  };
};

/** A font file as a source: every character it has, worked out when first asked for - and, with the file's kerning (./kerning), how its letters stand together. */
export function readGlyphs(font: ReadFont, kerning?: Kerning): GlyphSource {
  const upem = font.unitsPerEm;
  const cache = new Map<string, { advance: number; hull: GlyphPoint[]; outline: readonly GlyphCommand[] }>();
  const glyph = (ch: string) => {
    let g = cache.get(ch);
    if (!g) {
      const found = font.charToGlyph(ch);
      const outline = ch.trim() === "" ? [] : found.getPath(0, 0, 1).commands;
      g = {
        advance: (found.advanceWidth ?? 0) / upem,
        hull: outline.length ? inkHull(outline) : [],
        outline,
      };
      cache.set(ch, g);
    }
    return g;
  };
  return {
    capHeight: (font.tables.os2?.sCapHeight ?? upem * 0.7) / upem,
    has: (ch) => font.charToGlyphIndex(ch) > 0,
    advance: (ch) => glyph(ch).advance,
    hull: (ch) => glyph(ch).hull,
    outline: (ch) => glyph(ch).outline,
    ...(kerning ? { kern: (left: string, right: string) => kerning(font.charToGlyphIndex(left), font.charToGlyphIndex(right)) / upem } : {}),
  };
}

/** The typeface a label falls back to when its own is not to be had. */
export const DEFAULT_LABEL_FAMILY = "IBM Plex Sans";

const families = new Map<string, GlyphSource[]>();
/** The letters of typefaces' own bold, italic and bold italic, by `cutKey`. */
const cuts = new Map<string, GlyphSource>();
let fallbacks: GlyphSource[] = [];
const fonts = new Map<string, LabelFont>();

const key = (family: string) => family.trim().toLowerCase();
const cutKey = (family: string, as: Cut) => `${key(family)}|${cutCode(family, as)}`;

/** How heavy a regular and a bold face are, as fonts and CSS number weights (OpenType's usWeightClass: 1 to 1000). */
export const REGULAR = 400;
export const BOLD = 700;
/** From which weight on letters are bold ones: where a typeface has none such, they are made up by thickening, as CSS has it. */
const HEAVY = 600;

/** The weights a typeface's upright letters come in, lightest first, by its name. */
const weights = new Map<string, readonly number[]>([[key(DEFAULT_LABEL_FAMILY), [400, 500, 600, 700]]]);

/** Hands in the weights `family` has: a face of its own each. */
export function registerWeights(family: string, has: readonly number[]): void {
  if (!has.length) return;
  weights.set(key(family), [...new Set(has)].sort((a, b) => a - b));
  fonts.clear();
}

/** The weights known of `family`, or of the default typeface where it is drawn in that; undefined while it is not known. */
const knownWeights = (family: string | undefined) => weights.get(key(family ?? DEFAULT_LABEL_FAMILY)) ?? (hasLabelFont(family ?? DEFAULT_LABEL_FAMILY) ? undefined : weights.get(key(DEFAULT_LABEL_FAMILY)));

/** Whether the bold of `family` is made up, its regular letters thickened: it comes in one weight alone, and that is no bold one. */
export function boldMadeUp(family: string | undefined): boolean {
  const has = knownWeights(family);
  return has?.length === 1 && has[0] < HEAVY;
}

/** The weights letters of `family` can be set in, lightest first: its own, and a bold made up where it has one weight alone (`boldMadeUp`). Regular and bold while it is not known. */
export function weightsOf(family: string | undefined): readonly number[] {
  const has = knownWeights(family) ?? [REGULAR, BOLD];
  return boldMadeUp(family) ? [has[0], BOLD] : has;
}

/** Of the weights `has`, the one letters asked for in `wanted` are set in: the nearest as CSS Fonts 4 finds it (5.2, font-weight) - from 400 to 500 those up to 500 first, then lighter, then heavier ones; below, lighter ones first; above, heavier ones. */
export function nearestWeight(has: readonly number[], wanted: number): number {
  const up = has.filter((w) => w >= wanted);
  const down = has.filter((w) => w < wanted).reverse();
  const first = wanted < 400 ? [...(has.includes(wanted) ? [wanted] : []), ...down, ...up] : wanted <= 500 ? [...up.filter((w) => w <= 500), ...down, ...up] : [...up, ...down];
  return first[0] ?? REGULAR;
}

/** The weight a label meant to stand out is set in, among others in `own`, one of the weights `has`: bold, where that is there and heavier than they are, or else the heaviest there is. */
export function emphasisedWeight(has: readonly number[], own: number): number {
  return own < BOLD && has.includes(BOLD) ? BOLD : Math.max(own, ...has);
}

/**
 * The weight letters of `family` are drawn in, where the style asks for
 * `own` (regular when unset): that, the nearest it has, or for letters that
 * are to stand out - `as` "bold" - `emphasisedWeight`'s. "regular" is a word
 * of its own in one case alone, where the style's weight is the heaviest
 * there is and nothing can stand out from it but what is set lighter.
 */
export function weightSet(family: string | undefined, own: number | undefined, as?: "regular" | "bold"): number {
  const has = weightsOf(family);
  const plain = nearestWeight(has, own ?? REGULAR);
  if (as === "bold") return emphasisedWeight(has, plain);
  return as === "regular" && plain === emphasisedWeight(has, plain) ? nearestWeight(has, REGULAR) : plain;
}

const NAMES: Readonly<Record<number, string>> = { 100: "Thin", 200: "ExtraLight", 300: "Light", 400: "Regular", 500: "Medium", 600: "SemiBold", 700: "Bold", 800: "ExtraBold", 900: "Black" };

/** What a weight is called, as OpenType names usWeightClass's hundreds - one between by its number - and a bold that is thickened letters said to be so. */
export const weightName = (weight: number, madeUp = false): string => (madeUp && weight === BOLD ? "Bold (thickened)" : (NAMES[weight] ?? `${weight}`));

/** The weight `as` asks for by its number, or by `bold`; undefined for the typeface's regular one. */
const askedWeight = (as: Cut): number | undefined => as.weight ?? (as.bold ? BOLD : undefined);

/** Whether letters set so are bold ones: thickened, where the typeface has no face of its own for them. */
export const isHeavy = (as: Cut): boolean => (askedWeight(as) ?? REGULAR) >= HEAVY;

/** What tells the cuts of `family` apart: "" for its regular upright letters, "bold", "italic", "bolditalic", and by the number for a weight between, "500italic". */
export function cutCode(family: string, as: Cut): string {
  const w = askedWeight(as);
  const weight = w === undefined || w === nearestWeight(weightsOf(family), REGULAR) ? "" : w === BOLD ? "bold" : `${w}`;
  return `${weight}${as.italic ? "italic" : ""}`;
}

/**
 * The weight a run of a label or of words on the page is drawn in, as a run
 * holds it: its own (`weight`), or the style's `labelWeight` - which a run in
 * a typeface of its own does not take - and heavier than that where it is
 * bold. Empty where `bold` says it all, so that what is drawn regular or
 * bold is told as it always was.
 */
export function runWeight(run: Cut & { family?: string }, set: { fontFamily?: string; labelWeight?: number }): { weight?: number } {
  if (run.weight !== undefined) return { weight: run.weight };
  const family = run.family ?? set.fontFamily;
  const w = weightSet(family, run.family ? undefined : set.labelWeight, run.bold ? "bold" : undefined);
  return w === (run.bold ? BOLD : nearestWeight(weightsOf(family), REGULAR)) ? {} : { weight: w };
}

/**
 * Adds a source of `family`'s letters - and of the same family under other
 * names given (Helvetica is set by Arial's table) - after those it has.
 */
export function registerGlyphs(
  family: string,
  source: GlyphSource,
  ...aliases: string[]
): void {
  for (const name of [family, ...aliases]) {
    const k = key(name);
    families.set(k, [...(families.get(k) ?? []), source]);
  }
  fonts.clear();
}

/** Hands in `family`'s own bold, italic or bold italic letters, from a file of their own: what its runs set so are measured by, and drawn from, from now on. */
export function registerCut(family: string, as: Cut, source: GlyphSource): void {
  cuts.set(cutKey(family, as), source);
  fonts.clear();
}

/** The family a face of `family`'s goes by on its own in programs that know a family by its name, a bold and an italic alone (the name table's name 1): "IBM Plex Sans Medm" for the Medium. By `cutCode` without the italic, which goes with it. */
const faceFamilies = new Map<string, string>([
  [`${key(DEFAULT_LABEL_FAMILY)}|500`, "IBM Plex Sans Medm"],
  [`${key(DEFAULT_LABEL_FAMILY)}|600`, "IBM Plex Sans SmBld"],
]);

/** Hands in the name 1 of the face of `family`'s that `as` is drawn from. */
export const registerFaceFamily = (family: string, as: Cut, name: string): void => void faceFamilies.set(cutKey(family, { ...as, italic: false }), name);

/** How a program that knows a family, a bold and an italic alone is told of letters of `family` set as `as`: a weight between by its face's own family, every other by the plain family and whether it is bold. */
export function familyAndBold(family: string, as: Cut): { family: string; bold: boolean } {
  const own = askedWeight(as) === undefined ? undefined : faceFamilies.get(cutKey(family, { ...as, italic: false }));
  return own && key(own) !== key(family) ? { family: own, bold: false } : { family, bold: isHeavy(as) };
}

/** Where a character no typeface of a label's has comes from, in turn. */
export function addFallbackGlyphs(source: GlyphSource): void {
  fallbacks = [...fallbacks, source];
  fonts.clear();
}

/** Whether Meno has anything of `family`'s own letters. */
export function hasLabelFont(family: string): boolean {
  return families.has(key(family));
}

/** Whether `family` is known to have a letter of its own: by its file, once read, or a table written ahead of time. */
export function hasLetter(family: string, ch: string): boolean {
  return !!families.get(key(family))?.some((s) => s.has(ch));
}

/** Whether `family`'s file has been read and has no such letter: it is then drawn in another typeface's. */
export function lacksLetter(family: string, ch: string): boolean {
  const own = families.get(key(family)) ?? [];
  // (what a table written ahead has not, the file may have)
  return own.some((s) => s.kern) && !own.some((s) => s.has(ch));
}

/**
 * `family`, letter by letter: its own sources first, then the fallbacks,
 * then the default typeface's; a character none of them has is taken as a
 * white square, once one of them has it (`STAND_IN`) - as a capital's box
 * until then - or, one of the wide ones, as an em (`EM_WIDE`).
 */
export function labelFont(family: string | undefined): LabelFont {
  const name = family ?? DEFAULT_LABEL_FAMILY;
  const k = key(name);
  const cached = fonts.get(k);
  if (cached) return cached;
  const own = families.get(k) ?? [];
  const drawn = own.length ? name : DEFAULT_LABEL_FAMILY;
  const upright = own.length ? own : (families.get(key(DEFAULT_LABEL_FAMILY)) ?? []);
  const made = new Map<GlyphSource, LabelFont>();
  const font = lettersOf(drawn, upright, (as) => {
    const source = as.bold || as.italic || as.weight !== undefined ? cuts.get(cutKey(drawn, as)) : undefined;
    if (!source) return font;
    let cut = made.get(source);
    if (!cut) made.set(source, (cut = lettersOf(drawn, upright, () => cut!, source)));
    return cut;
  });
  fonts.set(k, font);
  return font;
}

/** The letters of `family`, whose `upright` sources those are - or, given `own`, of a cut of it, a letter that lacks taken from the upright ones. */
function lettersOf(family: string, upright: readonly GlyphSource[], cut: LabelFont["cut"], own?: GlyphSource): LabelFont {
  const chain = [...(own ? [own] : []), ...upright, ...fallbacks];
  const first = chain[0];
  if (!first) throw new Error("no label typeface registered");
  const pick = (ch: string) => chain.find((s) => s.has(ch)) ?? first;
  const has = (ch: string) => chain.some((s) => s.has(ch));
  // (a letter as it is drawn: itself, the stand-in, or nothing)
  const standing = has(STAND_IN);
  const as = (ch: string) => (!standing || !ch.trim() || has(ch) ? ch : WITH_A_LETTER.test(ch) ? "" : STAND_IN);
  // (a wide letter none has: its em, and a capital's box as wide)
  const emWide = (ch: string) => ch >= "\u1100" && EM_WIDE.test(ch) && !has(ch);
  const EM_BOX: GlyphPoint[] = [[0, 0], [1, 0], [1, first.capHeight], [0, first.capHeight]].map(([x, y]) => ({ x, y }));
  // (the files a letter is drawn from, in turn: the typeface's own, a fallback's for one it lacks)
  const file = upright.find((s) => s.kern);
  const home = own ?? file;
  const files = [...(own ? [own] : []), ...(file ? [file] : []), ...fallbacks];
  // (a typeface with no file to be had is drawn from the default one's, where the letters are drawn: ui/fonts/typefaces)
  const drawing = file ? files : [...(families.get(key(DEFAULT_LABEL_FAMILY)) ?? []), ...files];
  const drawnFrom = (ch: string) => files.find((s) => s.has(ch));
  // (as the text renderer sets a run: each letter from the first file that has it, white space from the file of the
  // letter before it - a Japanese word's from the Japanese one - and letters of one file, next to one another, kerned)
  const places = (text: string) => {
    const out = [0];
    let at = 0;
    let before = "";
    let from: GlyphSource | undefined;
    for (const ch of text) {
      const c = as(ch);
      if (c) {
        const white = !c.trim();
        const source = white && before ? from : drawnFrom(c);
        if (before && source === from) {
          at += source?.kern?.(before, c) ?? 0;
          out[out.length - 1] = at;
        }
        at += white && source !== home && source?.has(c) ? source.advance(c) : emWide(ch) ? 1 : pick(c).advance(c);
        before = c;
        from = source;
      }
      out.push(at);
    }
    return out;
  };
  return {
    family,
    capHeight: first.capHeight,
    has,
    advance: (ch) => {
      if (emWide(ch)) return 1;
      const c = as(ch);
      return c ? pick(c).advance(c) : 0;
    },
    hull: (ch) => {
      if (emWide(ch)) return EM_BOX;
      const c = as(ch);
      return c ? pick(c).hull(c) : [];
    },
    outline: (ch) => drawing.find((s) => s.outline && s.has(ch))?.outline?.(ch),
    shown: (text) => (standing ? [...text].map(as).join("") : text),
    ...(home?.kern ? { places } : {}),
    cut,
    ...(own ? { owns: (ch: string) => own.has(ch) } : {}),
  };
}

/**
 * Where each letter of a text set in one run stands, and where the run ends,
 * in ems of its size from its start: as the canvas draws them, kerned, once
 * the typeface's file has been read - one bare advance after another until
 * then. The one measure every form of a run is set by, and how wide the run
 * is for what is set after it (`placeLabel`).
 */
export function letterPlaces(font: Pick<LabelFont, "advance" | "places">, text: string): number[] {
  if (font.places) return font.places(text);
  const out = [0];
  for (const ch of text) out.push(out[out.length - 1] + font.advance(ch));
  return out;
}

/** Letters of a text set in a cut, next to one another and drawn alike: where the first stands, in ems from the text's start, and whether they are the cut's own - or upright ones, to be thickened or leaned, for want of its own. */
export type CutPart = { text: string; at: number; own: boolean };

/** A text set in a cut's letters (`LabelFont.cut`) as it is drawn: by what each letter is drawn from, white space and marks with the letter before them. */
export function cutParts(font: Pick<LabelFont, "advance" | "places" | "shown" | "owns">, text: string): CutPart[] {
  const shown = font.shown(text);
  const at = letterPlaces(font, shown);
  const out: CutPart[] = [];
  let i = 0;
  for (const ch of shown) {
    const last = out[out.length - 1];
    const own = last && /^[\s\p{M}]$/u.test(ch) ? last.own : !!font.owns?.(ch);
    if (last?.own === own) last.text += ch;
    else out.push({ text: ch, at: at[i], own });
    i++;
  }
  return out;
}
