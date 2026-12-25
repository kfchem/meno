/**
 * A PDF's compounds as a set (docs/PDF.md, *A PDF's compounds as a set*):
 * one row for each structure its figures number (the maintainer's ruling),
 * with all of its numbers and every place the PDF draws it - its sources,
 * each a region of a page as a reference's text (lib/chem/reference). Worked
 * out from the PDF's index of its numbers (./compoundIndex) and what each
 * numbered structure reads as:
 *
 * - drawings that are the same structure by Meno's identity (the rule
 *   *Duplicates* goes by) are one row, their numbers and sources united -
 *   a compound drawn on two pages is one row with two sources; one whose
 *   identity is not worked out in full is a row of its own;
 * - a number set under two drawings that are not the same structure is on
 *   two rows, each of its sources there marked unsure: to check;
 * - a number whose caption cannot be told apart from another number's -
 *   "4a,b" on one line - has its source there marked unsure too, its
 *   picture the whole line (./pageStructures `CompoundLabel` `shared`);
 * - a family's generic drawing - one showing a variable group, R or Ar -
 *   gives a row for each number it stands for, the same drawing on each
 *   (the maintainer's ruling): each number set under it, or, for a number
 *   that stands for its family alone ("12" for 12a, 12b), each member the
 *   PDF's text names that has no drawing of its own, else the number
 *   itself - once every page has been read, as a compound's card shows it.
 *   Where the PDF states what a number's R is ("4a, R = Me"), its row is
 *   that structure, the group filled in and marked as one to check
 *   (./statedGroups) - a compound of its own, one row with any drawing of
 *   the same structure;
 * - a structure in a figure that is a picture is left out (numbers read
 *   from pictures are not taken yet), and one not read is said, not made
 *   a row.
 *
 * Pure: what each structure reads as, and its identity, are given.
 */
import { readRef, refText, type PdfRegion } from "../../../../lib/chem/reference";
import type { Box } from "../../../../lib/pdf/figures";
import type { CompoundSource, Model } from "../store/types";
import { marksBetween, wordAt, type PageText } from "../../../../lib/pdf/text";
import type { LabelPlace } from "./compoundIndex";
import { filledIn } from "./filledMarks";
import { mentionAt } from "./compoundMentions";
import { familyOf, isVariableLabel } from "./pageStructures";
import { STEREO_COLUMN, STEREO_NOT_WRITTEN } from "../workflow/structuresTable";

/** A structure numbered in a PDF, as it was read: its drawing (its middle at naught), its box on the page, and its identity - none where that is not worked out in full. */
export type StructureRead = { model: Model; box: Box; identity: string | null };

/** A member of a family the PDF's text names: its number and the region of the page that names it. */
export type Named = { label: string; at: PdfRegion };

/** One row of the set: what makes it one (`key`), the drawing it shows - its first source's - and its sources, in the PDF's order. */
export type CompoundRow = { key: string; model: Model; sources: CompoundSource[] };

/** What a set of a PDF's compounds holds, as far as its pages have been read: its rows, and the numbered structures that could not be read. */
export type CompoundRows = { rows: CompoundRow[]; unread: { label: string; page: number }[] };

/** A box as a reference holds one: each side to a hundredth of a point, as Meno writes a number. */
const boxOf = (b: Box | PdfRegion["box"]): [number, number, number, number] => b.map((v) => Math.round(v * 100) / 100) as [number, number, number, number];

/** A region of a PDF's page as a reference's text: `pdf:<SHA-256>/<page from 1>/l,t,r,b`. */
export const regionText = (pdf: string, page: number, box: Box | PdfRegion["box"]): string => refText({ pdf, page, box: boxOf(box) });

/** The region of a PDF's page a reference's text names, or none where it names none. */
export function regionOf(text: string | undefined): PdfRegion | null {
  const read = text ? readRef(text) : null;
  return read && "ref" in read && "pdf" in read.ref ? read.ref : null;
}

/** Whether a drawing shows a variable group (pageStructures `isVariableLabel`): a family's generic drawing. */
export const generic = (m: Model) => m.atoms.some((a) => isVariableLabel(a.el));

/**
 * A PDF's compounds as rows (see above): from every number of its index with the structure it is set by (`places`, in the PDF's order),
 * and each structure it draws with no number (`label` empty: its place its drawing's own),
 * what each structure reads as (`readOf`: none where it is not read), and, for a number that stands for its family alone, the members its
 * text names (`named`) - asked only once the whole PDF has been read (`whole`); and what a number's own structure is where its
 * drawing is its family's and the PDF states its groups (`filled`: none where it states none - "wait" where a page not read yet may).
 */
export function compoundRows(
  pdf: string,
  places: readonly { label: string; place: LabelPlace }[],
  readOf: (place: LabelPlace) => StructureRead | null,
  whole: boolean,
  named: (family: string) => readonly Named[] = () => [],
  filled: (place: LabelPlace, label: string) => StructureRead | "wait" | null = () => null,
): CompoundRows {
  const unread: CompoundRows["unread"] = [];
  // (each drawing once - one may carry several numbers - in the PDF's order, with its numbers in theirs)
  const drawings = new Map<string, { place: LabelPlace; read: StructureRead; labels: { label: string; place: LabelPlace }[] }>();
  // (the numbers drawn by a structure of their own - a picture's, or one not read, too: a family's generic drawing stands in for none of them)
  const drawnOwn = new Set<string>();
  for (const p of places) {
    if (p.place.picture) {
      drawnOwn.add(p.label);
      continue;
    }
    const id = `${p.place.page}:${p.place.figure.join(",")}:${p.place.key}`;
    const had = drawings.get(id);
    if (had) {
      had.labels.push(p);
      continue;
    }
    const read = readOf(p.place);
    if (!read) {
      // (one with no number not counted: what the head counts is numbered structures not read)
      if (!p.label) continue;
      unread.push({ label: p.label, page: p.place.page });
      if (!p.place.generic) drawnOwn.add(p.label);
      continue;
    }
    drawings.set(id, { place: p.place, read, labels: [p] });
  }
  for (const d of drawings.values()) if (!generic(d.read.model)) for (const l of d.labels) if (l.label) drawnOwn.add(l.label);
  const rows = new Map<string, CompoundRow>();
  // (the rows shown as a family's drawing filled in; and, by each source of such a drawing, what was filled in for it)
  const shownFilled = new Set<CompoundRow>();
  const filledFor = new Map<CompoundSource, string>();
  const add = (key: string, model: Model, source: CompoundSource, isFilled = false) => {
    const had = rows.get(key);
    const row = had ?? rows.set(key, { key, model, sources: [] }).get(key)!;
    if (isFilled) filledFor.set(source, model.atoms.flatMap((a) => a.unsure?.said.flatMap((w) => filledIn(w) ?? []) ?? []).filter((w, i, all) => all.indexOf(w) === i).join(", "));
    if (!had && isFilled) shownFilled.add(row);
    // (a structure the PDF draws whole somewhere is shown as it is drawn there, not as its family's drawing filled in)
    if (had && !isFilled && shownFilled.delete(row)) row.model = model;
    if (!row.sources.some((s) => s.at === source.at && s.label === source.label && s.named === source.named)) row.sources.push(source);
  };
  for (const d of drawings.values()) {
    const { place, read } = d;
    const at = regionText(pdf, place.page, read.box);
    // (one whose identity is not worked out in full: a row of its own, by where it is drawn - never taken for another)
    const base = read.identity ?? `drawn ${at}`;
    // (one with no number: its place alone - no caption, no number)
    const source = (l: { label: string; place: LabelPlace }): CompoundSource => (!l.label ? { at } : {
      at,
      caption: regionText(pdf, l.place.page, l.place.caption),
      label: l.label,
      ...(l.place.shared ? { unsure: `${l.label} shares its caption with another number` } : {}),
    });
    if (!generic(read.model)) {
      for (const l of d.labels) add(base, read.model, source(l));
      continue;
    }
    // (a family's generic drawing: a row for each number it stands for - its own structure, where the PDF states its groups, else the
    //  same drawing on each)
    const addMember = (l: { label: string; place: LabelPlace }, from: CompoundSource) => {
      const own = from.label ? filled(l.place, from.label) : null;
      if (own === "wait") return;
      add(own?.identity ?? (from.label ? `${base} #${from.label}` : base), own?.model ?? read.model, from, !!own);
    };
    for (const l of d.labels) {
      if (!l.place.generic) {
        addMember(l, source(l));
        continue;
      }
      // (a number standing for its family alone: each member the text names with no drawing of its own, else the number itself - only
      //  once every page is read, where a member's own drawing, or its name, may yet be)
      if (!whole) continue;
      const members = named(l.label).filter((m) => familyOf(m.label) === l.label && !drawnOwn.has(m.label));
      if (!members.length) addMember(l, source(l));
      const firstOf = new Map<string, Named>();
      for (const m of members) if (!firstOf.has(m.label)) firstOf.set(m.label, m);
      for (const m of firstOf.values()) addMember(l, { ...source(l), label: m.label, named: refText({ ...m.at, box: boxOf(m.at.box) }) });
    }
  }
  // (a number on two rows - set under two structures that are not the same: each of its sources there unsure)
  const all = [...rows.values()];
  // (a number whose groups were filled in, on the row of a structure drawn whole under other numbers alone: the tie is what was filled in - to check)
  for (const r of all) {
    if (shownFilled.has(r)) continue;
    const drawnAs = new Set(r.sources.flatMap((s) => (s.label && !filledFor.has(s) ? [s.label] : [])));
    r.sources = r.sources.map((s) => (filledFor.has(s) && !drawnAs.has(s.label!) ? { ...s, unsure: [s.unsure, `${s.label} with ${filledFor.get(s)}`].filter(Boolean).join("; ") } : s));
  }
  const rowsOf = new Map<string, CompoundRow[]>();
  for (const r of all) for (const s of r.sources) if (s.label) rowsOf.set(s.label, [...new Set([...(rowsOf.get(s.label) ?? []), r])]);
  for (const r of all)
    r.sources = r.sources.map((s) => {
      const others = s.label ? rowsOf.get(s.label)!.filter((o) => o !== r) : [];
      if (!others.length) return s;
      const pages = [...new Set(others.flatMap((o) => o.sources.filter((x) => x.label === s.label).map((x) => sourcePage(x))))].filter((p): p is number => p != null);
      const also = `${s.label} also numbers a different structure${pages.length ? ` (${pagesSaid(pages)})` : ""}`;
      return { ...s, unsure: s.unsure ? `${s.unsure}; ${also}` : also };
    });
  return { rows: all, unread };
}

/** Every compound's number a page's text mentions (utils/compoundMentions `mentionAt`), each with the region of its first line: for a family's members, named. */
export function mentionedOn(pdf: string, page: number, t: PageText): Named[] {
  const out: Named[] = [];
  for (let i = 0; i < t.codes.length; ) {
    const [a, b] = wordAt(t, i);
    // (a letter between words: on to the next)
    if (i < a || i >= b) {
      i++;
      continue;
    }
    const m = mentionAt(t, a);
    const box = m ? marksBetween(t, m.start, m.end)[0] : null;
    if (m && box) out.push({ label: m.label, at: { pdf, page, box } });
    i = Math.max(b, m?.end ?? 0, i + 1);
  }
  return out;
}

/** The page a source is on, from 1 as a reader counts: none where its region does not read. */
export function sourcePage(s: CompoundSource): number | null {
  const r = regionOf(s.at);
  return r ? r.page + 1 : null;
}

/** A row's numbers, each once, in the order of its sources. */
export const rowNumbers = (sources: readonly CompoundSource[]): string[] => [...new Set(sources.flatMap((s) => (s.label ? [s.label] : [])))];

/** A row's pages, from 1, each once, in the order of its sources. */
export const rowPages = (sources: readonly CompoundSource[]): number[] => [...new Set(sources.flatMap((s) => sourcePage(s) ?? []))];

/** Numbers as a reader orders them: by the numbers in them, then their letters - 2 before 10, 4a before 4b before 5. */
const naturally = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/** A row's number as its rows are put in order by number: the first of its numbers in that order (`naturally`) - none where it has none. */
export function rowNumberKey(sources: readonly CompoundSource[]): string | null {
  const numbers = rowNumbers(sources);
  return numbers.length ? numbers.reduce((a, b) => (naturally(b, a) < 0 ? b : a)) : null;
}

/**
 * A row's place in its PDF as its rows are put in order by where they are
 * drawn: the first page that draws it, then where on that page - top down,
 * then left to right, to a tenth of a point - as one number to order by;
 * none where no source names a place.
 */
export function rowPlaceKey(sources: readonly CompoundSource[]): number | null {
  let first: number | null = null;
  for (const s of sources) {
    const r = regionOf(s.at);
    if (!r) continue;
    const tenth = (v: number) => Math.min(99_999, Math.max(0, Math.round(v * 10)));
    const key = (r.page + 1) * 1e10 + tenth(r.box[1]) * 1e5 + tenth(r.box[0]);
    if (first == null || key < first) first = key;
  }
  return first;
}

/** Pages as a row says them: "p. 3", "p. 3 · also p. 7, p. 12". */
export function pagesSaid(pages: readonly number[]): string {
  if (!pages.length) return "";
  return `p. ${pages[0]}${pages.length > 1 ? ` · also ${pages.slice(1).map((p) => `p. ${p}`).join(", ")}` : ""}`;
}

// (why a row is to be checked: utils/rowCheck, the one rule the table and the set's To check exit go by)
export { toCheck } from "./rowCheck";

/**
 * Rows copied as text (tab between columns, a line each): their numbers, their SMILES and their pages, under a line naming each - and,
 * where the drawing of any states stereo that its SMILES does not write (`left`), a column that says which, as the structures table has it.
 */
export function rowsCopied(rows: readonly { numbers: readonly string[]; smiles: string; left?: boolean; pages: readonly number[] }[]): string {
  const any = rows.some((r) => r.left);
  const lines = rows.map((r) => [r.numbers.join(", "), r.smiles, ...(any ? [r.left ? STEREO_NOT_WRITTEN : ""] : []), r.pages.join(", ")].join("\t"));
  return [["Number", "SMILES", ...(any ? [STEREO_COLUMN] : []), "Page"].join("\t"), ...lines].join("\n");
}

/** Two lists of sources alike: the same places, numbers and marks, in the same order. */
export function sameSources(a: readonly CompoundSource[] | undefined, b: readonly CompoundSource[] | undefined): boolean {
  if (!a || !b) return a === b;
  return a.length === b.length && a.every((s, i) => s.at === b[i].at && s.caption === b[i].caption && s.label === b[i].label && s.named === b[i].named && s.unsure === b[i].unsure);
}
