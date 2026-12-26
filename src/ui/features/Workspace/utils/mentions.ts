import { marksOf, stylesOf, untied, wordsSet } from "../../../../lib/chem/captions";
import { mentionSays, mentionsIn, mentionsRead, mentionsWritten, numberRuns, runHolds, runParts, type Mention } from "../../../../lib/chem/compoundMentions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf, type StyleChoice } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Caption, Model } from "../store/types";
import { saysNumber } from "./numberLook";
import { atomsNamed, hasMentions, mentionsRenumbered, namesAtoms, tiedCaptionsOf, tiedOpened, writtenPlace } from "./tiedCaptions";

/**
 * Compounds' numbers in words, tied by the chemist (docs/EDITOR-2D.md,
 * *Numbers in words*): letters of any words on the page that are a
 * compound's number (lib/chem/captions `WordsStyle.of`) read as its number
 * does, as each edit leaves the page - numbered again, its number typed
 * over - in that edit's own step. A number the chemist did not tie is never
 * tied, nor changed.
 */

type Page = { model: Pick<Model, "atoms" | "bonds">; captions?: Caption[]; style?: StyleChoice };
type Numbered = Caption & { of: { atom: number } };

/** The words on the page that are a compound's number. */
export const numbersOn = (page: Pick<Page, "captions">): Numbered[] => (page.captions ?? []).filter((c): c is Numbered => !!c.number && !!c.of && "atom" in c.of);

/** The words that are the number of the compound the atom `atom` names: those that name it so too, or the one number of its structure - of two structures bonded into one, each its own. */
export function numberAt(page: Pick<Page, "captions" | "model">, atom: number): Numbered | undefined {
  const numbers = numbersOn(page);
  const own = numbers.find((c) => c.of.atom === atom);
  if (own || !numbers.length) return own;
  const all = tiedCaptionsOf(page, atom).filter((c) => c.number);
  return all.length === 1 ? (all[0] as Numbered) : undefined;
}

/**
 * The atom that names a compound once the one that did, `atom` of `before`,
 * is gone: what its number names it by now, or - drawn twice - its other
 * drawing's number does. None where the compound, or its number, is gone.
 */
function namedNow(next: Page, before: Page | undefined, atom: number, there: ReadonlySet<number>): number | undefined {
  if (there.has(atom)) return atom;
  const was = before && numberAt(before, atom);
  if (!before || !was) return undefined;
  const numbers = numbersOn(next);
  const twin = numbersOn(before).filter((c) => c.text === was.text).map((c) => c.id);
  return (numbers.find((c) => c.id === was.id) ?? numbers.find((c) => twin.includes(c.id)))?.of.atom;
}

/** `next` with every tied number reading as its compound's does, as the edit from `before` left them. */
export function mentionsSettled<T extends Page>(next: T, before: Page | undefined): T {
  if (!next.captions?.some(namesAtoms)) return next;
  if (before && next.captions === before.captions && next.model === before.model) return next;
  const there = new Set(next.model.atoms.map((a) => a.id));
  const wordsWere = new Map((before?.captions ?? []).map((c) => [c.id, c]));
  let page: T = next;
  // (a number typed as a structure's own words before it was one - in a file - is its number once the chemist ties another to it)
  const own = new Set<number>();
  for (const c of next.captions)
    for (const m of mentionsIn(stylesOf(c.text.length, c.marks)))
      if (there.has(m.of) && !numberAt(next, m.of)) {
        const said = tiedCaptionsOf(next, m.of).find((w) => w.text.trim() === c.text.slice(m.from, m.to) && saysNumber(w.text));
        if (said) own.add(said.id);
      }
  if (own.size) page = { ...page, captions: page.captions!.map((c) => (own.has(c.id) ? { ...c, number: true as const } : c)) };
  let changed = own.size > 0;
  const captions = page.captions!.map((c) => {
    if (!namesAtoms(c)) return c;
    const was = wordsWere.get(c.id);
    const asWas = was && was.text === c.text && JSON.stringify(was.marks) === JSON.stringify(c.marks);
    const tiedWere = was ? mentionsIn(stylesOf(was.text.length, was.marks)).map((m) => `${m.of} ${was.text.slice(m.from, m.to)}`) : [];
    const says = (m: Mention, letters: string): string | null => {
      const of = namedNow(page, before, m.of, there);
      // (its compound gone: let go below)
      if (of == null) return letters;
      const now = numberAt(page, of);
      const wasNumber = before && numberAt(before, m.of);
      // (letters that are still the number they were tied as: words written over from elsewhere leave no tie on other letters)
      const alone = !/[\d.]$/.test(c.text.slice(0, m.from)) && !/^\d/.test(c.text.slice(m.to));
      const its = asWas || (alone && (tiedWere.includes(`${m.of} ${letters}`) || [now, wasNumber].some((n) => n && mentionSays(m, n.text) === letters)));
      if (!its) return null;
      return (now && mentionSays(m, now.text)) || letters;
    };
    // (those read together that would no longer say what they do - 3a-c, once 3c is 7 - stay as they are, all of them, keeping what they read as: said in the scheme's mark)
    const styles = stylesOf(c.text.length, c.marks);
    const its = mentionsIn(styles);
    const now = (m: Mention) => {
      const of = namedNow(page, before, m.of, there);
      return of == null ? "" : (numberAt(page, of)?.text.trim() ?? null);
    };
    const kept = (its.length > 1 ? numberRuns(c.text, its) : []).flatMap((run) => (run.length > 1 && run.every((i) => says(its[i], c.text.slice(its[i].from, its[i].to)) != null) && !runHolds(runParts(c.text, its, run, now)) ? run.map((i) => its[i]) : []));
    const left = styles.map((s, i) => {
      const m = kept.find((k) => i >= k.from && i < k.to);
      return m ? { ...untied(s), maybe: m.of } : s;
    });
    const written = mentionsWritten(c.text, left, says) ?? (kept.length ? { text: c.text, styles: left } : null);
    let to = c;
    if (written) {
      const { marks: _was, ...rest } = c;
      const marks = marksOf(written.styles);
      to = { ...rest, text: written.text, ...(marks.length ? { marks } : {}) };
      if (to.text !== c.text) to = { ...to, ...placeWritten(page, c, to) };
    }
    // (letters whose compound is gone are plain words, and keep that they were its: "lost")
    if (atomsNamed(to).some((id) => !there.has(id))) to = mentionsRenumbered(to, (id) => namedNow(page, before, id, there) ?? "lost");
    if (to !== c) changed = true;
    return to;
  });
  return changed ? { ...page, captions } : next;
}

/** Whether `now` is the words `was` with only compounds' numbers written anew: a number that is all of them, or those tied among them, every other letter the same. */
export function numbersAlone(was: Pick<Caption, "text" | "marks" | "number">, now: Pick<Caption, "text" | "marks" | "number">): boolean {
  if (was.text === now.text) return false;
  if (was.number && now.number) return true;
  const about = (c: typeof was) => {
    let at = 0;
    const out = mentionsIn(stylesOf(c.text.length, c.marks)).map((m) => {
      const before = c.text.slice(at, m.from);
      at = m.to;
      return before;
    });
    return JSON.stringify([...out, c.text.slice(at)]);
  };
  return about(was) === about(now);
}

/** A number in words copied without the compound it is tied to: the words, by their id in the copy, its letters, and the atom that names the compound on the page it is from. */
export type NumberLeft = Mention & { caption: number };

/** The numbers in the words `words` tied to compounds not named by the atoms `carried` with them. */
export const numbersLeftBy = (words: readonly Caption[], carried: ReadonlySet<number>): NumberLeft[] =>
  words.filter(hasMentions).flatMap((c) => {
    const its = mentionsIn(stylesOf(c.text.length, c.marks));
    // (of those read together - 3a-c - all or none)
    return numberRuns(c.text, its).flatMap((run) => (run.every((i) => carried.has(its[i].of)) ? [] : run.map((i) => ({ ...its[i], caption: c.id }))));
  });

/**
 * `words`, copied from `page` and to be pasted on it, with the numbers
 * `left` in them tied to their compounds again, each as its compound's reads
 * now. Letters where the compound, or its number, is gone: an atom's id is
 * never another's (docs/REFERENCES.md, *Ids*).
 */
export function tiedAgain(words: Caption[], left: readonly NumberLeft[], page: Pick<Page, "captions" | "model">): Caption[] {
  return words.map((c) => {
    const here = left.filter((m) => m.caption === c.id && m.to <= c.text.length);
    const now = (m: Mention) => numberAt(page, m.of)?.text.trim() ?? "";
    const its = numberRuns(c.text, here).flatMap((run) => {
      const all = run.flatMap((i) => {
        const says = mentionSays(here[i], now(here[i]));
        return says ? [{ m: here[i], says }] : [];
      });
      // (those read together: all of them, where they still say what they did)
      return run.length === 1 || (all.length === run.length && runHolds(runParts(c.text, here, run, now))) ? all : [];
    });
    if (!its.length) return c;
    const styles = stylesOf(c.text.length, c.marks).map((s, i) => {
      const m = its.find((x) => i >= x.m.from && i < x.m.to)?.m;
      return m ? { ...s, of: m.of, ...(m.suffix ? { shows: "suffix" as const } : {}) } : s;
    });
    const written = mentionsWritten(c.text, styles, (m, letters) => its.find((x) => x.m.of === m.of && !!x.m.suffix === !!m.suffix)?.says ?? letters);
    return { ...c, text: written?.text ?? c.text, marks: marksOf(written?.styles ?? styles) };
  });
}

/** Where words stand once written anew: about their middle, as edited words do - a table its top left corner kept, a box its top, a structure's words their side of it. */
export function placeWritten(page: Page, was: Caption, now: Caption): { x: number; y: number } {
  const opts = editorLayoutOptions(styleOf(page.style ?? DEFAULT_STYLE_CHOICE));
  const [a, b] = [was, now].map((c) => wordsSet(c, opts, labelSetOf(opts)));
  if (was.grid) return { x: was.x - a.halfW + b.halfW, y: was.y + a.halfH - b.halfH };
  if (was.width && was.arrow == null) return { x: was.x, y: was.y + a.halfH - b.halfH };
  const opened = was.of ? tiedOpened(page, was, opts) : null;
  return opened ? writtenPlace(opened, { w: b.halfW, h: b.halfH }) : { x: was.x, y: was.y };
}

/** What the menu of letters being written offers of the compounds they name: them tied, or let go; or, a number no compound has, one of the page's to stand there instead. None where they say no number. */
export type NumberRow = { name: string; run: () => void } | { name: string; pick: { name: string; run: () => void }[] };

type Letters = { menuNumber(): { at: number; letters: string; tied: boolean } | null; tie(mentions: readonly Mention[], letters?: string): void };

export function numberRow(page: Page, ed: Letters): NumberRow | null {
  const now = ed.menuNumber();
  if (!now) return null;
  if (now.tied) return { name: "Not a compound number", run: () => ed.tie([]) };
  const atoms = new Map<string, number>();
  // (the first drawn of a compound drawn twice; then a number a structure has as its own words, not said to be its number yet)
  for (const c of [...numbersOn(page), ...(page.captions ?? [])]) if (c.of && "atom" in c.of && saysNumber(c.text) && !atoms.has(c.text.trim()) && (c.number || !numberAt(page, c.of.atom))) atoms.set(c.text.trim(), c.of.atom);
  const read = mentionsRead(now.letters, (n) => atoms.get(n) ?? null);
  if (read) {
    const names = read.map((r) => r.number);
    const said = names.length === 1 ? `Number of compound ${names[0]}` : `Numbers of compounds ${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    return { name: said, run: () => ed.tie(read.map(({ mention: m }) => ({ ...m, from: m.from + now.at, to: m.to + now.at }))) };
  }
  if (!atoms.size || !saysNumber(now.letters)) return null;
  const pick = [...atoms].sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })).map(([name, of]) => ({ name, run: () => ed.tie([{ from: now.at, to: now.at + name.length, of }], name) }));
  return { name: "Compound number", pick };
}
