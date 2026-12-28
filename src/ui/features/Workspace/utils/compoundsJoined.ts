/**
 * The compounds of several PDFs as the rows of one set (docs/PDF.md, *A
 * paper and its supporting information*): each PDF's rows as they are on
 * their own (./compoundSet `rowsRead`), one row made of those that are one
 * compound:
 *
 * - the same structure by Meno's identity under the same number, in
 *   whichever PDFs, is one row with all its places; under other numbers it
 *   is a row for each PDF's, as a supporting information's own S12 is;
 * - a drawing with no number is on the row of that structure where there is
 *   one alone, else those of that structure are a row together;
 * - a number under two structures is on two rows, each to check, saying
 *   which PDF has the other;
 * - a structure on more than one row says so on each, to check: the same
 *   structure is also another number's;
 * - a number a PDF's text names and that it draws no structure for, set in
 *   another of them on one row alone, is on that row: where it is named -
 *   to check where that may be a page's own number, or a heading's.
 *
 * While pages are still to be read, a row that a page to come may join to
 * another's, or draw whole, waits: a row is given once, as it will stay.
 * The rows are the same whichever order the PDFs are in. Pure.
 */
import { lineAt, linesOf, marksBetween, setBold, wordAt, type PageText } from "../../../../lib/pdf/text";
import type { CompoundSource } from "../store/types";
import { mentionAt, type Mention } from "./compoundMentions";
import { doubtsSaid, placeKey, placesSaid, regionOf, regionText, rowNumbers, type CompoundRow, type Named, type RowRead } from "./compoundSet";
import { filledFrom } from "./filledMarks";

/** One of the PDFs: its name, its rows on their own as far as it is read, the numbers its text names (each `doubt`ful one may be a page's or a heading's), and whether its pages have been gone through. */
export type PdfRead = { sha256: string; name: string; rows: RowRead[]; numbers: readonly NumberNamed[]; gone: boolean };

/** A number a page's text names; `doubt`: it may be the page's own number, or a heading's. */
export type NumberNamed = Named & { doubt?: true };

/** A number as it is told from another: how a page spaces it, and which prime or dash it sets, aside - never its letters' case, nor an S before it. */
export const sameNumber = (label: string): string => label.replace(/\s+/g, "").replace(/[\u2032\u2019]/g, "'").replace(/[\u2010-\u2013\u2212]/g, "-");

const numbersOf = (sources: readonly CompoundSource[]) => new Set(sources.flatMap((s) => (s.label ? [sameNumber(s.label)] : [])));

/** What a row filled in says of the page it was filled in from, with its PDF named. */
const withPdf = (r: RowRead, name: string): RowRead =>
  !r.filledFor.size
    ? r
    : {
        ...r,
        model: { ...r.model, atoms: r.model.atoms.map((a) => (a.unsure ? { ...a, unsure: { ...a.unsure, said: a.unsure.said.map((w) => filledFrom(w, name)) } } : a)) },
        filledFor: new Map([...r.filledFor].map(([s, w]) => [s, w.replace(/\((p\. \d+)\)/g, (_m, page: string) => `(${name}, ${page})`)])),
      };

/** Rows of one structure, of one PDF or more, made one: every place once, in the PDFs' order - drawn as the first that draws it whole. */
function oneOf(rows: readonly RowRead[]): RowRead {
  if (rows.length === 1) return rows[0];
  const shown = rows.find((r) => !r.shownFilled) ?? rows[0];
  const places = new Map(rows.flatMap((r) => r.sources).map((s) => [placeKey(s), s]));
  return { key: shown.key, model: shown.model, sources: [...places.values()], shownFilled: rows.every((r) => r.shownFilled), filledFor: new Map(rows.flatMap((r) => [...r.filledFor])) };
}

/** The rows of one structure (in the PDFs' order) as those that are one compound: by a number they share, one row's through another's. */
function byNumber(rows: readonly RowRead[]): RowRead[][] {
  let parts: RowRead[][] = [];
  for (const r of rows) {
    const own = numbersOf(r.sources);
    const shares = (p: RowRead[]) => p.some((x) => [...numbersOf(x.sources)].some((n) => own.has(n)));
    parts = [...parts.filter((p) => !shares(p)), [...parts.filter(shares).flat(), r]];
  }
  const at = (p: RowRead[]) => Math.min(...p.map((r) => rows.indexOf(r)));
  return parts.map((p) => [...p].sort((a, b) => rows.indexOf(a) - rows.indexOf(b))).sort((a, b) => at(a) - at(b));
}

/** Rows of one structure (`parts`) that stay apart, each to check: that the same structure is on the others too, under which numbers and where. */
function alsoSaid(parts: readonly RowRead[], names: Readonly<Record<string, string>>): RowRead[] {
  if (parts.length < 2) return [...parts];
  return parts.map((r) => {
    // (by their numbers, whichever order the PDFs are in; one with none last)
    const others = parts.filter((o) => o !== r).map((o) => ({ number: rowNumbers(o.sources).join(", "), at: placesSaid(o.sources, names) }));
    others.sort((p, q) => (!p.number || !q.number ? Number(!p.number) - Number(!q.number) : p.number.localeCompare(q.number, "en", { numeric: true })));
    const also = others.map((o) => `${o.number || "drawn with no number"} (${o.at})`);
    const why = `the same structure is also ${also.join(" and ")}`;
    // (each place anew, what was filled in for it with it)
    const now = new Map(r.sources.map((s) => [s, { ...s, unsure: s.unsure ? `${s.unsure}; ${why}` : why }]));
    return { ...r, sources: r.sources.map((s) => now.get(s)!), filledFor: new Map([...r.filledFor].map(([s, w]) => [now.get(s) ?? s, w])) };
  });
}

/**
 * The rows of a set of several PDFs' compounds (see above), from each PDF's (`of`, in their order). `held`: the sources of each row the
 * set holds already - of a PDF not among these, no longer on the page or not read yet, a number there still counts as set there. Rows
 * wait for the pages still to be read, or - `waits` false - are given as they stand.
 */
export function rowsJoined(of: readonly PdfRead[], held: readonly (readonly CompoundSource[])[] = [], waits = true): CompoundRow[] {
  const names = Object.fromEntries(of.map((p) => [p.sha256, p.name]));
  const gone = of.every((p) => p.gone);
  const groups = new Map<string, RowRead[]>();
  for (const p of of) for (const r of p.rows) groups.set(r.key, [...(groups.get(r.key) ?? []), withPdf(r, p.name)]);
  const waiting = new Set<string>();
  const rows: RowRead[] = [];
  for (const [key, group] of groups) {
    const parts = byNumber(group);
    if (!gone && waits) {
      // (more than one, which a number or a drawing on a page to come may make one; or none drawn whole yet)
      if (parts.length > 1 || group.every((r) => r.shownFilled)) waiting.add(key);
      rows.push(...alsoSaid(parts.map(oneOf), names));
      continue;
    }
    const numbered = parts.filter((p) => numbersOf(p.flatMap((r) => r.sources)).size);
    const others = parts.filter((p) => !numbered.includes(p)).flat();
    if (numbered.length <= 1) rows.push(oneOf(group));
    else rows.push(...alsoSaid([...numbered.map(oneOf), ...(others.length ? [oneOf(others)] : [])], names));
  }
  // (what the set holds of the PDFs not read here, each with the row it is on)
  const read = new Set(of.map((p) => p.sha256));
  const apart = held.flatMap((sources) => {
    const left = sources.filter((s) => !read.has(regionOf(s.at)?.pdf ?? ""));
    const own = new Set(sources.map(placeKey));
    return left.length ? [{ sources: left, row: rows.find((r) => r.sources.some((s) => own.has(placeKey(s)))) ?? null }] : [];
  });
  if (gone) {
    const has = rows.map((r) => numbersOf(r.sources));
    of.forEach((p) => {
      const drawn = new Set(p.rows.flatMap((r) => [...numbersOf(r.sources)]));
      const seen = new Set<string>();
      // (where it is surely named before where it may be a page's or a heading's number)
      for (const n of [...p.numbers.filter((x) => !x.doubt), ...p.numbers.filter((x) => x.doubt)]) {
        const number = sameNumber(n.label);
        if (drawn.has(number) || seen.has(number)) continue;
        seen.add(number);
        const on = rows.filter((_r, k) => has[k].has(number));
        // (on two rows, or on one that is not read here: which is meant is not known)
        if (on.length !== 1 || apart.some((h) => h.row !== on[0] && numbersOf(h.sources).has(number))) continue;
        const at = regionText(n.at.pdf, n.at.page, n.at.box);
        const label = on[0].sources.find((s) => s.label && sameNumber(s.label) === number)!.label!;
        rows[rows.indexOf(on[0])] = { ...on[0], sources: [...on[0].sources, { at, label, named: at, ...(n.doubt ? { unsure: `${label} may be a page's or a heading's number there (${placesSaid([{ at }], names)})` } : {}) }] };
      }
    });
    // (the rows given places anew: those held on them found again by where they are)
    for (const h of apart) if (h.row && !rows.includes(h.row)) h.row = rows.find((r) => r.sources[0] === h.row!.sources[0]) ?? null;
  }
  return doubtsSaid(rows, (at) => placesSaid(at, names), apart).filter((r) => !waiting.has(r.key));
}

/**
 * The letter of a number whose letter stands apart from it, "12 a": the letter, where both are set bold and what follows them is not;
 * "" where there is none, or it is the text's own word (12 bold, "a" plain); null where it cannot be told which.
 */
function letterApart(t: PageText, m: Mention): string | null {
  const after = String.fromCodePoint(...t.codes.subarray(m.end, m.end + 4));
  const split = /\d$/.test(m.label) ? /^([ \u00a0]{1,2})([a-z])(?![\p{L}\p{N}])/u.exec(after) : null;
  if (!split) return "";
  const at = m.end + split[1].length;
  const bold = [setBold(t, m.end - 1, m.end), setBold(t, at, at + 1)];
  if (bold[0] !== bold[1]) return "";
  let next = at + 1;
  while (next < t.codes.length && !/[\p{L}\p{N}]/u.test(String.fromCodePoint(t.codes[next]))) next++;
  const goesOn = next < t.codes.length && setBold(t, ...wordAt(t, next));
  return bold[0] && !goesOn ? split[2] : null;
}

/** Whether a number is a journal's volume in a reference: just after a year ("2010, 12, 345"). */
const isVolume = (t: PageText, m: Mention) => /\b(?:19|20)\d\d[a-z]?,?\s*$/.test(before(t, m));

/** The letters of a page just before a number, and just after it. */
const before = (t: PageText, m: Mention) => String.fromCodePoint(...t.codes.subarray(Math.max(0, m.start - 16), m.start));
const after = (t: PageText, m: Mention) => String.fromCodePoint(...t.codes.subarray(m.end, m.end + 8));

/** The words whose number counts something else than a compound, however set: "Step 1", "General procedure 2", "Page 3". */
const COUNTS_ELSE = /(?:^|[^\p{L}])(?:steps?|entry|entries|procedures?|methods?|protocols?|parts?|sections?|chapters?|appendix|pages?|days?|runs?|experiments?|examples?|notes?|refs?|references?|vol|volumes?|nos?)\.?\s*$/iu;

/** Whether a number is a piece of another - "3.1", "7.26", "96:4", "1,3-" - a reference's in brackets, a page of so many, or counts something else (`COUNTS_ELSE`): no compound's. */
const isOther = (t: PageText, m: Mention) =>
  /\d[.,:/]$/.test(before(t, m)) || /^[.,:/]\d/.test(after(t, m)) || (/\[$/.test(before(t, m)) && /^\]/.test(after(t, m))) || /^\s+of\s+\d/.test(after(t, m)) || /\d\s+of\s+$/.test(before(t, m)) || COUNTS_ELSE.test(before(t, m));

/**
 * Whether a number may be a heading's - at its line's start, a point, a ")" or a bold word after it, "2. General" - or the page's own:
 * at either end of the page's topmost or lowest line. Not where a word before it names a compound: set so, it is one.
 */
function mayBeAnother(t: PageText, m: Mention): boolean {
  const [from, to] = lineAt(t, m.start);
  const said = (a: number, b: number) => String.fromCodePoint(...t.codes.subarray(a, b)).trim();
  const [first, last] = [!said(from, m.start), !said(m.end, to)];
  if (first && !last && (/^[.)]\s/.test(after(t, m)) || (/^\s+\p{L}/u.test(after(t, m)) && setBold(t, ...wordAt(t, m.end + /^\s+/.exec(after(t, m))![0].length))))) return true;
  if (!first && !last) return false;
  const lines = linesOf(t);
  const own = lines.find((l) => m.start >= l.start && m.start < l.end);
  if (!own || (/\p{L}\s+$/u.test(before(t, m)) && mentionAt({ ...t, bold: new Uint8Array(t.codes.length) }, m.start))) return false;
  const middle = (l: { y0: number; y1: number }) => (l.y0 + l.y1) / 2;
  return lines.every((l) => l === own || middle(l) > own.y0) || lines.every((l) => l === own || middle(l) < own.y1);
}

/** Every compound's number a page's text surely names (./compoundMentions `mentionAt`), "12 a" as 12a, each with the region of its first line - and those that may be a page's own number or a heading's, saying so. */
export function numbersNamed(pdf: string, page: number, t: PageText): NumberNamed[] {
  const out: NumberNamed[] = [];
  for (let i = 0; i < t.codes.length; ) {
    const [a, b] = wordAt(t, i);
    if (i < a || i >= b) {
      i++;
      continue;
    }
    const m = mentionAt(t, a);
    const letter = m && !isVolume(t, m) && !isOther(t, m) ? letterApart(t, m) : null;
    const box = m && letter != null ? marksBetween(t, m.start, letter ? m.end + 2 : m.end)[0] : null;
    if (m && box) out.push({ label: m.label + letter, at: { pdf, page, box }, ...(!letter && mayBeAnother(t, m) ? { doubt: true as const } : {}) });
    i = Math.max(b, m?.end ?? 0, i + 1);
  }
  return out;
}
