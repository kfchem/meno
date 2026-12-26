import { numberParts, type Mention } from "../../../../lib/chem/compoundMentions";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { marksOf, stylesOf, untied, wordsSet, type WordsStyle } from "../../../../lib/chem/captions";
import { mentionsWritten } from "../../../../lib/chem/compoundMentions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { numbersRead } from "../../../../lib/chem/numbersRead";
import { stepNumbered } from "../../../../lib/chem/reactionScheme";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Caption } from "../store/types";
import { compoundNumbers, compoundsNumbered, schemeArrows, structuresNumbered, type Numbered, type Page } from "./compoundNumbers";
import { numberAt, numbersOn, placeWritten } from "./mentions";
import { saysNumber } from "./numberLook";
import type { NumberInWords } from "./numbersLit";

/**
 * Numbers in words that could name a compound of a scheme (docs/EDITOR-2D.md,
 * *Numbers in words read as compounds'*): found when the scheme's numbers are
 * asked for, offered to be tied, and never changed by themselves. Those left
 * as they were when the compounds were numbered again keep what they read as
 * (lib/chem/captions `WordsStyle.maybe`), so that they can still be tied
 * rightly, and are said in the scheme's one mark (`schemesLeft`). Nothing is
 * read, tied or marked by a file's opening.
 */

type Doc = Page & { captions?: Caption[]; nextCaptionId?: number };
/** Letters that keep what they read as: a compound's atom, or "lost", theirs deleted. */
type Left = { caption: number; from: number; to: number; letters: string; maybe: number | "lost" };

/** The letters in words that keep what they read as, while they are still a number that stands by itself. */
export function lettersLeft(captions: readonly Caption[] | undefined): Left[] {
  return (captions ?? []).flatMap((c) => {
    if (!c.marks?.some((m) => m.maybe != null && m.maybe !== "words")) return [];
    const out: Left[] = [];
    stylesOf(c.text.length, c.marks).forEach((s, i) => {
      if (s?.maybe == null || s.maybe === "words") return;
      const last = out[out.length - 1];
      if (last && last.to === i && last.maybe === s.maybe) last.to = i + 1;
      else out.push({ caption: c.id, from: i, to: i + 1, letters: "", maybe: s.maybe });
    });
    return out.map((l) => ({ ...l, letters: c.text.slice(l.from, l.to) })).filter((l) => /^(\d+[a-z]{0,2}|[a-z]{1,2})['\u2032]*$/.test(l.letters) && !/\d$/.test(c.text.slice(0, l.from)) && !/^\d/.test(c.text.slice(l.to)));
  });
}

/** The atom that names each number of the compounds `of`, first drawn first; none for one that two compounds on the page have. */
function numbersOf(page: Doc, of: Numbered): Map<string, number> {
  const mine = new Set(structuresNumbered(page, of).flat());
  const under = numbersOn(page).concat((page.captions ?? []).filter((c): c is ReturnType<typeof numbersOn>[number] => !c.number && !!c.of && "atom" in c.of && saysNumber(c.text) && !numberAt(page, c.of.atom)));
  // (one compound drawn twice has one place, however its numbers read)
  const placeOf = new Map(compoundNumbers(page, of).flatMap(({ ids, text }) => ids.map((id) => [id, text] as const)));
  const out = new Map<string, { atom: number; place: string | undefined } | null>();
  for (const c of under) {
    const [text, place] = [c.text.trim(), placeOf.get(c.of.atom)];
    if (!numberParts(text)) continue;
    const had = out.get(text);
    if (had === undefined) out.set(text, mine.has(c.of.atom) ? { atom: c.of.atom, place } : null);
    else if (had && (place == null || had.place !== place)) out.set(text, null);
  }
  return new Map([...out].flatMap(([text, at]) => (at ? [[text, at.atom] as const] : [])));
}

/** Every number in the page's words that could name a compound of `of`, not tied: as its letters read, or - left as it was by a numbering before - as they read then. */
export function numbersFound(page: Doc, of: Numbered): NumberInWords[] {
  const numbers = numbersOf(page, of);
  if (!numbers.size) return [];
  const inUse = (n: string) => numbers.get(n) ?? null;
  const mine = new Set(structuresNumbered(page, of).flat());
  const left = lettersLeft(page.captions).filter((l): l is Left & { maybe: number } => typeof l.maybe === "number" && mine.has(l.maybe));
  return (page.captions ?? []).flatMap((c) => {
    // (a compound's own number, and what is typed under a structure as its number)
    if (c.number || (c.of && "atom" in c.of && saysNumber(c.text))) return [];
    const kept = left.filter((l) => l.caption === c.id).map((l) => ({ from: l.from, to: l.to, of: l.maybe }));
    if (!kept.length && !/\d/.test(c.text)) return [];
    const read = numbersRead(c.text, stylesOf(c.text.length, c.marks), inUse, !!c.grid).map(({ from, to, of: atom }) => ({ from, to, of: atom }));
    return [...kept, ...read].sort((a, b) => a.from - b.from).map((m) => ({ ...m, caption: c.id }));
  });
}

/** `doc` with the letters `at` set as `set` gives; the same where there are none. */
function lettersSet<D extends Doc>(doc: D, at: readonly { caption: number; from: number; to: number }[], set: (s: WordsStyle | undefined, m: number) => WordsStyle | undefined, then: (c: Caption) => Caption = (c) => c): D {
  if (!at.length) return doc;
  return {
    ...doc,
    captions: doc.captions!.map((c) => {
      const its = at.flatMap((m, i) => (m.caption === c.id ? [{ ...m, i }] : []));
      if (!its.length) return c;
      const { marks: _was, ...rest } = c;
      const marks = marksOf(
        stylesOf(c.text.length, c.marks).map((s, k) => {
          const m = its.find((x) => k >= x.from && k < x.to);
          return m ? set(s, m.i) : s;
        }),
      );
      return then({ ...rest, ...(marks.length ? { marks } : {}) });
    }),
  };
}

/** `doc` with the numbers `found` tied to their compounds, each reading as its compound's does now. */
export function foundTied<D extends Doc>(doc: D, found: readonly NumberInWords[]): D {
  return lettersSet(
    doc,
    found,
    (s, i) => ({ ...(untied(s) ?? {}), of: found[i].of }),
    (c) => {
      const written = mentionsWritten(c.text, stylesOf(c.text.length, c.marks), (m: Mention, letters) => (m.suffix ? letters : (numberAt(doc, m.of)?.text.trim() ?? letters)));
      if (!written) return c;
      const to = { ...c, text: written.text, marks: marksOf(written.styles) };
      return { ...to, ...placeWritten(doc, c, to) };
    },
  );
}

/** `doc` with the letters `at` said to be words: not read as a compound's number again. */
export const saidWords = <D extends Doc>(doc: D, at: readonly { caption: number; from: number; to: number }[]): D => lettersSet(doc, at, (s) => ({ ...(untied(s) ?? {}), maybe: "words" }));

/**
 * `doc` with its compounds numbered (utils/compoundNumbers
 * `compoundsNumbered`), the numbers in words that read as theirs and are not
 * tied left as they are, each keeping what it read as. The one place a
 * scheme is numbered again: whatever comes to number it - a step put in -
 * goes through it.
 */
export function numberedAnew<D extends Doc>(doc: D, of: Numbered, from: number): D {
  const next = compoundsNumbered(doc, of, from);
  if (next === doc) return doc;
  const found = numbersFound(doc, of).filter((m) => numberAt(doc, m.of)?.text !== numberAt(next, m.of)?.text);
  return lettersSet(next, found, (s, i) => ({ ...(s ?? {}), maybe: found[i].of }));
}

/** What a scheme's mark says of the numbers in words left behind: how many, and which. */
export function leftSaid(left: readonly Left[]): string[] {
  const said = (its: readonly Left[]) => [...new Set(its.map((l) => l.letters))].sort((a, b) => a.localeCompare(b, "en", { numeric: true })).join(", ");
  const [stale, lost] = [left.filter((l) => l.maybe !== "lost"), left.filter((l) => l.maybe === "lost")];
  const many = (n: number, one: string, more: string) => (n === 1 ? `1 number in words ${one}` : `${n} numbers in words ${more}`);
  return [
    ...(stale.length ? [`${many(stale.length, "was left as it was", "were left as they were")}: ${said(stale)}`] : []),
    ...(lost.length ? [`${many(lost.length, "has lost its compound", "have lost their compound")}: ${said(lost)}`] : []),
  ];
}

/** A scheme with numbers in words left behind: its arrow that comes first, what is left, and what is its: its arrows, its atoms. */
export type SchemeLeft = { arrow: number; left: Left[]; arrows: number[]; atoms: ReadonlySet<number> };

/**
 * The numbers in words left behind, by the scheme they are said at: that of
 * their compound; one whose compound is gone, the scheme nearest its words.
 * Letters that read as their compound's number again are none. Nothing is
 * worked out on a page with no such letters.
 */
export function schemesLeft(page: Doc): SchemeLeft[] {
  const left = lettersLeft(page.captions).filter((l) => {
    const now = l.maybe === "lost" ? undefined : numberAt(page, l.maybe)?.text.trim();
    return l.maybe === "lost" || (now != null && now !== l.letters);
  });
  if (!left.length) return [];
  const schemes: SchemeLeft[] = [];
  for (const a of page.arrows)
    if (stepNumbered(a) && !schemes.some((s) => s.arrows.includes(a.id))) {
      const arrows = schemeArrows(page, a.id, new Set());
      if (arrows.length) schemes.push({ arrow: a.id, left: [], arrows, atoms: new Set(structuresNumbered(page, arrows).flat()) });
    }
  const away = (s: SchemeLeft, l: Left) => {
    const c = page.captions!.find((x) => x.id === l.caption)!;
    return Math.min(...page.arrows.filter((a) => s.arrows.includes(a.id)).map((a) => Math.hypot(a.x - c.x, a.y - c.y)));
  };
  for (const l of left) {
    const its = l.maybe === "lost" ? [...schemes].sort((a, b) => away(a, l) - away(b, l))[0] : schemes.find((s) => s.atoms.has(l.maybe as number));
    its?.left.push(l);
  }
  return schemes.filter((s) => s.left.length);
}

/** The top right corner of a scheme's box: its compounds, their words and its arrows' among them. */
export function schemeCorner(page: Doc, s: Pick<SchemeLeft, "arrows" | "atoms">): { x: number; y: number } {
  const opts = editorLayoutOptions(styleOf(page.style ?? DEFAULT_STYLE_CHOICE));
  const set = labelSetOf(opts);
  const edge = NOMINAL_BOND_LENGTH / 4;
  let [x, y] = [-Infinity, -Infinity];
  const take = (px: number, py: number) => ([x, y] = [Math.max(x, px), Math.max(y, py)]);
  for (const a of page.model.atoms) if (s.atoms.has(a.id)) take(a.x + edge, a.y + edge);
  for (const a of page.arrows) if (s.arrows.includes(a.id)) take(a.x + (Math.abs(Math.cos(a.angle)) * a.length) / 2, a.y + (Math.abs(Math.sin(a.angle)) * a.length) / 2 + edge);
  for (const c of page.captions ?? [])
    if ((c.of && "atom" in c.of && s.atoms.has(c.of.atom)) || (c.arrow != null && s.arrows.includes(c.arrow))) {
      const { halfW, halfH } = wordsSet(c, opts, set);
      take(c.x + halfW, c.y + halfH);
    }
  return { x, y };
}
