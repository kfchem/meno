import { breaksOf, CAPTION_LINE, captionPlaces, stylesOf, wordsLabelSet, wordsLineEms, type CaptionPlaces } from "../../../../lib/chem/captions";
import { mentionsIn, type Mention } from "../../../../lib/chem/compoundMentions";
import type { LabelSet } from "../../../../lib/chem/layout2d";
import { tablePlaces } from "../../../../lib/chem/tableWords";
import { isNotStatedText } from "../../../../lib/chem/ligandsNotStated";
import { partOf } from "../chem/structuresIn";
import { structureInputOf } from "../chem/identityOf";
import { identityKnown } from "../chem/identityOff";
import type { Bond, Caption, Model } from "../store/types";
import { numberAt, numbersOn } from "./mentions";
import { hasMentions, neighbours, structureOf } from "./tiedCaptions";

/**
 * What belongs together of compounds and their numbers in words, seen while
 * one of them is chosen (docs/EDITOR-2D.md, *Numbers in words*): a compound's
 * numbers in words while it is selected whole, or its number is selected or
 * under the pointer; a compound, while a number in words tied to it is under
 * the pointer, has the caret, or is in words selected. Read off the page and
 * the view: nothing of it is kept, nor in a picture.
 */

/** A tied number in the words `caption` on the page. */
export type NumberInWords = Mention & { caption: number };

/** What is chosen, or under the pointer: atoms and words selected, the words and the tied number under the pointer, the compounds whose numbers the caret is in. */
export type Chosen = { atoms: ReadonlySet<number>; captions: ReadonlySet<number>; hovered: number | null; pointed: NumberInWords | null; written: readonly number[]; offered?: readonly NumberInWords[] };

/** The letters lit in each of the words that have any - by the words' id, where they begin and end, written "3-5 8-10": the same while they are the same - and the drawings lit, their atoms and bonds. */
export type NumbersLit = { letters: ReadonlyMap<number, string>; atoms: ReadonlySet<number>; bonds: ReadonlySet<number> };

const NOTHING: NumbersLit = { letters: new Map(), atoms: new Set(), bonds: new Set() };

// (a caption and a drawing's bonds are never written into: read once each, however many frames a drag of something else is)
const mentionsOf = new WeakMap<Caption, Mention[]>();
type Joined = { next: Map<number, number[]>; same: Map<string, boolean> };
const joined = new WeakMap<readonly Bond[], Joined>();

/** The tied numbers of `c`, in order. */
export function numbersIn(c: Caption): readonly Mention[] {
  if (!hasMentions(c)) return [];
  let found = mentionsOf.get(c);
  if (!found) mentionsOf.set(c, (found = mentionsIn(stylesOf(c.text.length, c.marks))));
  return found;
}

/** `n`, where the words it is in still have it among `captions`, in the same letters; else null. */
export function numberThere(n: NumberInWords, captions: readonly Caption[]): NumberInWords | null {
  const c = captions.find((x) => x.id === n.caption);
  return c && numbersIn(c).some((m) => m.from === n.from && m.to === n.to && m.of === n.of) ? n : null;
}

type Page = { model: Model; captions?: Caption[] };

/** The drawing `page` read for this: its structures by an atom of each, and whether two of them are one compound drawn twice - of the same atoms, and then the same identity, as they are numbered (utils/compoundNumbers) - worked out once while neither is changed, off the drawing thread (chem/identityOff): two not yet known to be one are not lit together until their answers land. */
function structuresOf({ model }: Page) {
  let j = joined.get(model.bonds);
  if (!j) joined.set(model.bonds, (j = { next: neighbours(model.bonds), same: new Map() }));
  const { next, same } = j;
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const piece = (atom: number): Set<number> => (byId.has(atom) ? structureOf(model.bonds, atom, next) : new Set());
  const madeOf = (ids: ReadonlySet<number>) => [...ids].map((id) => `${byId.get(id)?.el}${byId.get(id)?.charge ?? ""}`).sort().join();
  // (null: the same as no other; undefined: not known yet)
  const identityOf = (ids: Set<number>): string | null | undefined => {
    const { input, unread } = structureInputOf(partOf(model, ids));
    if (unread.length) return null;
    const found = identityKnown(input);
    return found && (found.complete && !isNotStatedText(found.text) ? found.text : null);
  };
  const alike = (a: number, b: number): boolean => {
    const [p, q] = [piece(a), piece(b)];
    const made = madeOf(p);
    if (p.has(b) || p.size !== q.size || made !== madeOf(q)) return false;
    const key = `${a} ${b} ${made}`;
    let is = same.get(key);
    if (is == null) {
      const [one, other] = [identityOf(p), identityOf(q)];
      is = one != null && one === other;
      if (one !== undefined && other !== undefined) same.set(key, is);
    }
    return is;
  };
  return { piece, alike };
}

/** What is lit on `page` as `by` says is chosen. */
export function numbersLit(page: Page, by: Chosen): NumbersLit {
  const { atoms, captions: selected, hovered, pointed, written, offered = [] } = by;
  if (!atoms.size && !selected.size && hovered == null && !pointed && !written.length && !offered.length) return NOTHING;
  const tied = (page.captions ?? []).filter(hasMentions);
  if (!tied.length && !written.length && !offered.length) return NOTHING;
  const { piece, alike } = structuresOf(page);
  const numbers = numbersOn(page);
  // (the compound the atom `of` names: its numbers' words, and the atom each of its drawings is named by)
  const compounds = new Map<number, { numbers: number[]; drawn: number[] }>();
  const compound = (of: number) => {
    let c = compounds.get(of);
    if (!c) {
      const its = numberAt(page, of);
      const twins = its ? numbers.filter((n) => n !== its && n.text.trim() === its.text.trim() && alike(its.of.atom, n.of.atom)) : [];
      compounds.set(of, (c = { numbers: [...(its ? [its] : []), ...twins].map((n) => n.id), drawn: [of, ...twins.map((n) => n.of.atom)] }));
    }
    return c;
  };
  const chosen = new Map<number, boolean>();
  const isChosen = (of: number): boolean => {
    let is = chosen.get(of);
    if (is == null) {
      const c = compound(of);
      is = c.numbers.some((id) => selected.has(id) || id === hovered) || c.drawn.some((a) => atoms.has(a) && [...piece(a)].every((x) => atoms.has(x)));
      chosen.set(of, is);
    }
    return is;
  };
  const letters = new Map<number, string>();
  const named = new Set(written);
  if (pointed) named.add(pointed.of);
  for (const c of tied) {
    const lit = numbersIn(c).filter((m) => {
      if (selected.has(c.id)) named.add(m.of);
      return isChosen(m.of) || (pointed?.caption === c.id && pointed.from === m.from && pointed.to === m.to);
    });
    if (lit.length) letters.set(c.id, lit.map((m) => `${m.from}-${m.to}`).join(" "));
  }
  for (const o of offered) {
    named.add(o.of);
    letters.set(o.caption, [letters.get(o.caption), `${o.from}-${o.to}`].filter(Boolean).join(" "));
  }
  if (!named.size) return letters.size ? { ...NOTHING, letters } : NOTHING;
  const lit = new Set([...named].flatMap((of) => compound(of).drawn.flatMap((a) => [...piece(a)])));
  return { letters, atoms: lit, bonds: new Set(page.model.bonds.filter((b) => lit.has(b.a) && lit.has(b.b)).map((b) => b.id)) };
}

/** Where the letters `lit` ("3-5 8-10") stand among words set as `places`, their type's size `fs`: a box on each line they are on. */
export function letterBoxes(places: CaptionPlaces, lit: string, fs: number): { from: number; to: number; x0: number; x1: number; y: number; h: number }[] {
  return lit.split(" ").filter(Boolean).flatMap((range) => {
    const [from, to] = range.split("-").map(Number);
    const [a, b] = [places.at[from], places.at[to]];
    if (!a || !b) return [];
    return Array.from({ length: b.line - a.line + 1 }, (_, i) => a.line + i).flatMap((line) => {
      const l = places.lines[line];
      const [x0, x1] = [line === a.line ? a.x : l.x0, line === b.line ? b.x : l.x1];
      return x1 > x0 ? [{ from, to, x0, x1, y: l.y, h: fs * CAPTION_LINE }] : [];
    });
  });
}

type Words = Pick<Caption, "text" | "marks" | "width" | "align" | "lines" | "grid" | "size" | "font"> & { breaks?: readonly number[]; apart?: Parameters<typeof captionPlaces>[10] };

/** Where each letter of words set about their middle stands from it: a table's in its cells, its half size `half`. */
export const placesAbout = (c: Words, fs: number, set: LabelSet, half: { w: number; h: number }): CaptionPlaces =>
  c.grid ? tablePlaces({ ...c, grid: c.grid }, fs, wordsLabelSet(c, set), { x: -half.w, y: half.h }) : captionPlaces(c.text, 0, 0, fs, wordsLabelSet(c, set), c.width, c.align, c.marks, wordsLineEms(c), breaksOf(c), c.apart);

/** How far from its letters a number in words is pointed at still, in ems. */
const NEAR = 0.25;

/** The tied number of `c` at (`x`, `y`) from the words' middle: the nearest across, where there are two; null for none. */
export function numberAtPoint(c: Caption, places: CaptionPlaces, fs: number, x: number, y: number): NumberInWords | null {
  const near = NEAR * fs;
  let best: { off: number; m: Mention } | null = null;
  for (const m of numbersIn(c))
    for (const b of letterBoxes(places, `${m.from}-${m.to}`, fs)) {
      const off = Math.max(b.x0 - x, x - b.x1, 0);
      if (off <= near && Math.abs(y - b.y) <= b.h / 2 && (!best || off < best.off)) best = { off, m };
    }
  return best && { ...best.m, caption: c.id };
}
