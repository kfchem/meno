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
import { downAndAcross } from "./downAndAcross";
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

/**
 * A row before its doubts are said (`doubtsSaid`): whether what it shows is a family's drawing with its groups filled in
 * (`shownFilled`), and, by each source of such a drawing, what was filled in for it (`filledFor`).
 */
export type RowRead = CompoundRow & { shownFilled: boolean; filledFor: ReadonlyMap<CompoundSource, string> };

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
  const { rows, unread } = rowsRead(pdf, places, readOf, whole, named, filled);
  return { rows: doubtsSaid(rows, (at) => pagesSaid(rowPages(at))), unread };
}

/** A PDF's compounds as rows (`compoundRows`), their doubts not said yet: for the rows of several PDFs, joined first (./compoundsJoined). */
export function rowsRead(
  pdf: string,
  places: readonly { label: string; place: LabelPlace }[],
  readOf: (place: LabelPlace) => StructureRead | null,
  whole: boolean,
  named: (family: string) => readonly Named[] = () => [],
  filled: (place: LabelPlace, label: string) => StructureRead | "wait" | null = () => null,
): { rows: RowRead[]; unread: CompoundRows["unread"] } {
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
  const all = [...rows.values()].map((r) => ({ ...r, shownFilled: shownFilled.has(r), filledFor: new Map(r.sources.flatMap((x) => (filledFor.has(x) ? [[x, filledFor.get(x)!] as const] : []))) }));
  return { rows: all, unread };
}

/** What a source says of a number that is on another row too, after the number. */
const ALSO_NUMBERS = "also numbers a different structure";
/** Whether a source's number is on another row, and it is not said yet which has it. */
export const numberDoubted = (s: CompoundSource): boolean => !!s.label && !s.checked && !!s.unsure?.includes(`${s.label} ${ALSO_NUMBERS}`);

/**
 * Rows with why each is to check said on its sources: a number whose groups were filled in, on the row of a structure drawn whole under
 * other numbers alone; and a number on two rows, the places the other row has it given in words (`said`). `held`: the sources of rows
 * not worked out now, each with the row they are on where that is one of these - a number there counts, their own doubts as they were.
 */
export function doubtsSaid(rows: readonly RowRead[], said: (places: readonly CompoundSource[]) => string, held: readonly { sources: readonly CompoundSource[]; row: RowRead | null }[] = []): CompoundRow[] {
  // (a number whose groups were filled in, on the row of a structure drawn whole under other numbers alone: the tie is what was filled in - to check)
  const all = rows.map((r) => {
    if (r.shownFilled) return { of: r, sources: r.sources };
    const drawnAs = new Set(r.sources.flatMap((s) => (s.label && !r.filledFor.has(s) ? [s.label] : [])));
    return { of: r, sources: r.sources.map((s) => (r.filledFor.has(s) && !drawnAs.has(s.label!) ? { ...s, unsure: [s.unsure, `${s.label} with ${r.filledFor.get(s)}`].filter(Boolean).join("; ") } : s)) };
  });
  // (a number on two rows - set under two structures that are not the same: each of its sources there unsure)
  const lists: { of: RowRead | null; sources: readonly CompoundSource[] }[] = [...all, ...held.map((h) => ({ of: h.row, sources: h.sources }))];
  const listsOf = new Map<string, typeof lists>();
  for (const l of lists) for (const n of new Set(l.sources.flatMap((s) => (s.label ? [s.label] : [])))) listsOf.set(n, [...(listsOf.get(n) ?? []), l]);
  return all.map(({ of, sources }) => ({
    key: of.key,
    model: of.model,
    sources: sources.map((s) => {
      const others = s.label ? listsOf.get(s.label)!.filter((l) => l.of !== of) : [];
      if (!others.length) return s;
      const at = said(others.flatMap((l) => l.sources.filter((x) => x.label === s.label)));
      const also = `${s.label} ${ALSO_NUMBERS}${at ? ` (${at})` : ""}`;
      return { ...s, unsure: s.unsure ? `${s.unsure}; ${also}` : also };
    }),
  }));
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

/** A row's places by its PDFs, by SHA-256, each once in the order of its sources: that PDF's sources, and their pages from 1. */
export function rowPdfs(sources: readonly CompoundSource[]): { pdf: string; sources: CompoundSource[]; pages: number[] }[] {
  const of = new Map<string, CompoundSource[]>();
  for (const s of sources) {
    const pdf = regionOf(s.at)?.pdf;
    if (pdf) of.set(pdf, [...(of.get(pdf) ?? []), s]);
  }
  return [...of].map(([pdf, own]) => ({ pdf, sources: own, pages: rowPages(own) }));
}

/** What a PDF is called where it is no longer on the page: only among others that are. */
export const PDF_GONE = "a PDF no longer on the page";

/** Places in several PDFs as a row says them, each PDF by its name (`names`, by SHA-256): "paper.pdf, p. 3; SI.pdf, p. 5 \u00b7 also p. 7". */
export const placesSaid = (sources: readonly CompoundSource[], names: Readonly<Record<string, string>>): string => rowPdfs(sources).map((p) => `${names[p.pdf] ?? PDF_GONE}, ${pagesSaid(p.pages)}`).join("; ");

/** Numbers as a reader orders them: by the numbers in them, then their letters - 2 before 10, 4a before 4b before 5. */
const naturally = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

/** A row's number as its rows are put in order by number: the first of its numbers in that order (`naturally`) - none where it has none. */
export function rowNumberKey(sources: readonly CompoundSource[]): string | null {
  const numbers = rowNumbers(sources);
  return numbers.length ? numbers.reduce((a, b) => (naturally(b, a) < 0 ? b : a)) : null;
}

/**
 * Where each of `rows`, by its sources, comes in the PDF's order: by the first of its places there - by page, then down and across it
 * (./downAndAcross) -, those of one place alike; none for one no source of which names a place. Of several PDFs (`pdfs`, in their order),
 * the first PDF's places before the next's.
 */
export function placesInPdf(rows: readonly (readonly CompoundSource[])[], pdfs: readonly string[] = []): (number | null)[] {
  const at = new Map<string, { pdf: number; page: number; box: Readonly<Box> }>();
  for (const s of rows.flat()) {
    const r = at.has(s.at) ? null : regionOf(s.at);
    if (r) at.set(s.at, { pdf: Math.max(0, pdfs.indexOf(r.pdf)), page: r.page, box: r.box });
  }
  const all = [...at.values()];
  const order = [...new Set(all.map((p) => p.pdf))].sort((a, b) => a - b).flatMap((k) => downAndAcross(all.filter((p) => p.pdf === k), (p) => p));
  const nth = new Map(order.map((p, k) => [p, k]));
  return rows.map((sources) => {
    const its = sources.flatMap((s) => (at.has(s.at) ? [nth.get(at.get(s.at)!)!] : []));
    return its.length ? Math.min(...its) : null;
  });
}

/** `rows`, by their sources, in the PDF's order (`placesInPdf`), each by its place among them - those of one place, a family's drawn once, by their numbers; one in no place last. */
export function inPdfOrder(rows: readonly (readonly CompoundSource[])[], pdfs: readonly string[] = []): number[] {
  const place = placesInPdf(rows, pdfs).map((p) => p ?? Infinity);
  const number = rows.map((r) => rowNumberKey(r) ?? "");
  return rows.map((_, k) => k).sort((a, b) => (place[a] !== place[b] ? (place[a] < place[b] ? -1 : 1) : naturally(number[a], number[b]) || a - b));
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
 * Of rows from several PDFs, each row's pages by its PDFs (`in`: each one's name and its pages): "3; 5", and a column more, "paper.pdf; SI.pdf".
 */
export function rowsCopied(rows: readonly { numbers: readonly string[]; smiles: string; left?: boolean; pages: readonly number[]; in?: readonly { pdf: string; pages: readonly number[] }[] }[]): string {
  const any = rows.some((r) => r.left);
  const several = rows.some((r) => r.in);
  const pages = (r: (typeof rows)[number]) => (several ? [(r.in ?? []).map((p) => p.pages.join(", ")).join("; "), (r.in ?? []).map((p) => p.pdf).join("; ")] : [r.pages.join(", ")]);
  const lines = rows.map((r) => [r.numbers.join(", "), r.smiles, ...(any ? [r.left ? STEREO_NOT_WRITTEN : ""] : []), ...pages(r)].join("\t"));
  return [["Number", "SMILES", ...(any ? [STEREO_COLUMN] : []), "Page", ...(several ? ["PDF"] : [])].join("\t"), ...lines].join("\n");
}

/** A source as one row's place: the region it is drawn in, its number - the one the PDF sets there, also where the chemist said it is another structure's (`was`) - and the member of its family it is - two alike are one place. */
export const placeKey = (s: CompoundSource): string => `${s.at}|${s.label ?? s.was ?? ""}|${s.named ?? ""}`;

/** Two lists of sources alike: the same places, numbers and marks, in the same order. */
export function sameSources(a: readonly CompoundSource[] | undefined, b: readonly CompoundSource[] | undefined): boolean {
  if (!a || !b) return a === b;
  return a.length === b.length && a.every((s, i) => s.at === b[i].at && s.caption === b[i].caption && s.label === b[i].label && s.named === b[i].named && s.unsure === b[i].unsure && s.checked === b[i].checked && s.was === b[i].was);
}
