import { mentionSays, mentionsWritten, namedIn, numberParts, numberRuns, runHolds, runParts, type Mention, type Named } from "../../../../lib/chem/compoundMentions";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { marksOf, stylesOf, untied, wordsSet, type WordsStyle } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { numbersRead } from "../../../../lib/chem/numbersRead";
import { stepNumbered } from "../../../../lib/chem/reactionScheme";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Caption } from "../store/types";
import { compoundsNumbered, sameCompound, schemeArrows, structuresNumbered, type Numbered, type Page } from "./compoundNumbers";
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
/**
 * Letters that keep what they read as: a compound's atom, or "lost", theirs
 * deleted. Numbers read together (3a-c) are one: `its`, each of them, in
 * order; `maybe`, the first one's, or "lost" where any of them has lost its.
 */
type Left = { caption: number; from: number; to: number; letters: string; maybe: number | "lost"; its: Named[] };

/** The letters in words that keep what they read as, while they are still a number that stands by itself. */
export function lettersLeft(captions: readonly Caption[] | undefined): Left[] {
  return (captions ?? []).flatMap((c) => {
    if (!c.marks?.some((m) => m.maybe != null && m.maybe !== "words")) return [];
    const left = namedIn(c.text, stylesOf(c.text.length, c.marks)).filter(
      (l) => !l.tied && /^(\d+[a-z]{0,2}|[a-z]{1,2})['\u2032]*$/.test(c.text.slice(l.from, l.to)) && !/\d$/.test(c.text.slice(0, l.from)) && !/^\d/.test(c.text.slice(l.to)),
    );
    return numberRuns(c.text, left).map((run) => {
      const its = run.map((i) => left[i]);
      const [from, to] = [its[0].from, its[its.length - 1].to];
      return { caption: c.id, from, to, letters: c.text.slice(from, to), maybe: its.some((l) => l.of === "lost") ? ("lost" as const) : its[0].of, its };
    });
  });
}

/** Whether letters left read together could be written as their compounds' numbers are now: 3a-c, but not once 3c is 7 (lib/chem/compoundMentions `runHolds`), nor with one of its compounds gone. */
function leftHolds(page: Doc, l: Left): boolean {
  const text = page.captions!.find((c) => c.id === l.caption)!.text;
  return l.maybe !== "lost" && runHolds(runParts(text, l.its, l.its.map((_, i) => i), (m) => numberAt(page, m.of as number)?.text.trim() ?? null));
}

/** The atom that names each number of the compounds `of`, first drawn first; none for one that two compounds on the page have. `pdf`: by the numbers that PDF has them by, those put down from it alone (`Caption.paper`). */
function numbersOf(page: Doc, of: Numbered, pdf?: string): Map<string, number> {
  const mine = new Set(structuresNumbered(page, of).flat());
  const under = numbersOn(page).concat((page.captions ?? []).filter((c): c is ReturnType<typeof numbersOn>[number] => !c.number && !!c.of && "atom" in c.of && saysNumber(c.text) && !numberAt(page, c.of.atom)));
  const out = new Map<string, number | null>();
  for (const c of under) {
    const text = pdf == null ? c.text.trim() : c.paper?.sha256 === pdf ? c.paper.label : "";
    if (!numberParts(text)) continue;
    const had = out.get(text);
    if (had === undefined) out.set(text, mine.has(c.of.atom) ? c.of.atom : null);
    else if (had != null && (!mine.has(c.of.atom) || !sameCompound(page.model, had, c.of.atom))) out.set(text, null);
  }
  return new Map([...out].flatMap(([text, atom]) => (atom != null ? [[text, atom] as const] : [])));
}

/** Every number in the page's words that could name a compound of `of`, not tied: as its letters read, or - left as it was by a numbering before - as they read then. */
export function numbersFound(page: Doc, of: Numbered): NumberInWords[] {
  const numbers = numbersOf(page, of);
  if (!numbers.size) return [];
  // (words from a PDF: by that PDF's numbers, whatever the page's are)
  const byPdf = new Map<string, Map<string, number>>();
  const numbersFor = (c: Caption) => (c.from ? (byPdf.get(c.from.sha256) ?? byPdf.set(c.from.sha256, numbersOf(page, of, c.from.sha256)).get(c.from.sha256)!) : numbers);
  const now = (m: Mention) => numberAt(page, m.of)?.text.trim() ?? null;
  const mine = new Set(structuresNumbered(page, of).flat());
  const left = lettersLeft(page.captions).filter((l) => l.its.every((m) => typeof m.of === "number" && mine.has(m.of)) && leftHolds(page, l));
  return (page.captions ?? []).flatMap((c) => {
    // (a compound's own number, and what is typed under a structure as its number)
    if (c.number || (c.of && "atom" in c.of && saysNumber(c.text))) return [];
    const kept = left.filter((l) => l.caption === c.id).flatMap((l) => l.its.map(({ from, to, of: atom, suffix }): Mention => ({ from, to, of: atom as number, ...(suffix ? { suffix } : {}) })));
    if (!kept.length && !/\d/.test(c.text)) return [];
    const its = numbersFor(c);
    const inWords = numbersRead(c.text, stylesOf(c.text.length, c.marks), (n) => its.get(n) ?? null, !!c.grid).map(({ number: _number, ...m }): Mention => m);
    // (read together, and by a PDF's numbers: only what this page's say as well)
    const read = !c.from ? inWords : numberRuns(c.text, inWords).flatMap((run) => (runHolds(runParts(c.text, inWords, run, now)) ? run.map((i) => inWords[i]) : []));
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
    (s, i) => ({ ...(untied(s) ?? {}), of: found[i].of, ...(found[i].suffix ? { shows: "suffix" as const } : {}) }),
    (c) => {
      const written = mentionsWritten(c.text, stylesOf(c.text.length, c.marks), (m, letters) => mentionSays(m, numberAt(doc, m.of)?.text ?? "") || letters);
      if (!written) return c;
      const to = { ...c, text: written.text, marks: marksOf(written.styles) };
      return { ...to, ...placeWritten(doc, c, to) };
    },
  );
}

/** `doc` with the letters `at` said to be words: not read as a compound's number again. */
export const saidWords = <D extends Doc>(doc: D, at: readonly { caption: number; from: number; to: number; its?: readonly { from: number; to: number }[] }[]): D =>
  lettersSet(doc, at.flatMap((l) => (l.its ?? [l]).map(({ from, to }) => ({ caption: l.caption, from, to }))), (s) => ({ ...(untied(s) ?? {}), maybe: "words" }));

/**
 * `doc` with its compounds numbered (utils/compoundNumbers
 * `compoundsNumbered`), the numbers in words that read as theirs and are not
 * tied left as they are, each keeping what it read as. The one place a
 * scheme is numbered again: whatever comes to number it - a step put in -
 * goes through it (`apart`: the copy that step puts in, a compound of its own).
 */
export function numberedAnew<D extends Doc>(doc: D, of: Numbered, from: number, apart?: ReadonlySet<number>): D {
  const next = compoundsNumbered(doc, of, from, apart);
  if (next === doc) return doc;
  const all = numbersFound(doc, of);
  // (of those read together, all or none)
  const found = (doc.captions ?? []).flatMap((c) => {
    const its = all.filter((m) => m.caption === c.id);
    return numberRuns(c.text, its).flatMap((run) => (run.some((i) => numberAt(doc, its[i].of)?.text !== numberAt(next, its[i].of)?.text) ? run.map((i) => its[i]) : []));
  });
  return lettersSet(next, found, (s, i) => ({ ...(s ?? {}), maybe: found[i].of }));
}

/** What a scheme's mark says of the numbers in words left behind: how many, and which. */
export function leftSaid(left: readonly Left[]): string[] {
  const said = (its: readonly Left[]) => [...new Set(its.map((l) => l.letters))].sort((a, b) => a.localeCompare(b, "en", { numeric: true })).join(", ");
  const [stale, lost] = [left.filter((l) => l.maybe !== "lost"), left.filter((l) => l.maybe === "lost")];
  const many = (n: number, one: string, more: string) => (n === 1 ? `1 number in words ${one}` : `${n} numbers in words ${more}`);
  return [
    ...(stale.length ? [`${many(stale.flatMap((l) => l.its).length, "was left as it was", "were left as they were")}: ${said(stale)}`] : []),
    ...(lost.length ? [`${many(lost.flatMap((l) => l.its.filter((m) => m.of === "lost")).length, "has lost its compound", "have lost their compound")}: ${said(lost)}`] : []),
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
    const text = page.captions!.find((c) => c.id === l.caption)!.text;
    const other = (m: Named) => {
      const now = numberAt(page, m.of as number)?.text;
      return now != null && mentionSays(m, now) !== text.slice(m.from, m.to);
    };
    return l.maybe === "lost" || l.its.some(other) || !leftHolds(page, l);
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
