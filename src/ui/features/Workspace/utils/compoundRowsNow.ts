/**
 * A PDF's compounds as rows of a set, as Meno holds them now (docs/PDF.md, *A PDF's compounds as a set*): what the set the PDF's menu
 * makes is filled with (./compoundSetFill), and what a conversation puts by the numbers it names (conversation/compounds) - and where
 * such a set is made; and the reading of the PDF's pages for their numbers that the menu starts, which a conversation's call starts
 * too (`readCompounds`). Working out the rows reads nothing more of the PDF but, for a family's number once every page has been read,
 * its text.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { isNotStatedText } from "../../../../lib/chem/ligandsNotStated";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { textOf } from "../../../../lib/pdf/text";
import type { Box } from "../../../../lib/pdf/figures";
import type { WorkspaceDocument } from "../document";
import type { Model, PdfItem } from "../store/types";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import { structureInputOf } from "../workflow/entries";
import { GAP } from "../workflow/look";
import { figuresRead, hurryIndex, indexGoing, indexPdf, indexPlaces, indexProgress, indexWhole, type LabelPlace } from "./compoundIndex";
import { doubtsSaid, generic, mentionedOn, pagesSaid, regionOf, rowPages, rowsRead, type CompoundRows, type Named, type RowRead, type StructureRead } from "./compoundSet";
import { compoundPdfsOf, COMPOUND_SET_SIZE } from "./compoundSetPage";
import { numbersNamed, rowsJoined, sameNumber, type NumberNamed, type PdfRead } from "./compoundsJoined";
import { freeOutside } from "./freePlace";
import type { Box as PageBox } from "./extent";
import { pdfNamed } from "./pdfAnalysis";
import { familyOf } from "./compoundWords";
import { pdfPageLabels, pickedStructure, structuresKept } from "./pdfStructures";
import { statedInCaption, statedOn, withGroupsStated, type StatedAt } from "./statedGroups";
import { wordsInBox } from "./boxWords";

/** Where a set of PDF `p`'s compounds is made, its top left: to the PDF's right and level with its top, where that is clear of `taken` and of the conversations' frames `rooms` - else the clear room nearest. `w`: how wide a room it is to have. */
export function compoundSetPlace(taken: readonly PageBox[], p: PdfItem, rooms: readonly PageBox[] = [], w: number = COMPOUND_SET_SIZE.w): { x: number; y: number } {
  const room = pdfRoom(p);
  const { h } = COMPOUND_SET_SIZE;
  return freeOutside(taken, rooms, { x0: 0, x1: w, y0: -h, y1: 0 }, { x: room.x1 + GAP, y: room.y1 }, NOMINAL_BOND_LENGTH);
}

/**
 * A PDF's pages read for its compounds' numbers now, as its menu's *Compounds as a set* reads them (./compoundSetFill): named for the
 * corner's words while it is analyzed (./pdfAnalysis), gone through - the pages left, each page's figures read as the column reads them
 * (./pdfStructures `pdfPageLabels`) - and hurried, never waiting for the hands to rest (./compoundIndex `hurryIndex`). Done once every
 * page has been gone through, or the person stopped it; asked again then, it goes on with the pages left.
 */
export function readCompounds(sha256: string, name: string, pages: number): Promise<void> {
  pdfNamed(sha256, name);
  const done = indexPdf(sha256, pages, pdfPageLabels(sha256));
  hurryIndex(sha256);
  return done;
}

/** A structure numbered in a PDF as it was read, with its identity where that is worked out in full: none where it was not read. */
function readOf(sha256: string, place: LabelPlace): (StructureRead & { asked: ReturnType<typeof structureInputOf> }) | null {
  const s = pickedStructure(sha256, place);
  if (!s || !("model" in s.read)) return null;
  return asRead(s.read.model, s.box);
}

/** A structure with what its identity is asked by, not worked out yet. */
const asRead = (model: Model, box: Box): StructureRead & { asked: ReturnType<typeof structureInputOf> } => ({ model, box, identity: null, asked: structureInputOf(model) });

/** The structures a PDF draws with no number, in the figures read so far but a picture's: each with an empty number, its place its own drawing's. */
function unnumbered(sha256: string, numbered: readonly { place: LabelPlace }[]): { label: string; place: LabelPlace }[] {
  const id = (page: number, figure: Box, key: string) => `${page}:${figure.join(",")}:${key}`;
  const has = new Set(numbered.map(({ place }) => id(place.page, place.figure, place.key)));
  return figuresRead(sha256)
    .filter((f) => !f.picture)
    .flatMap((f) => (structuresKept(sha256, f.page, f.figure) ?? []).filter((s) => !has.has(id(f.page, f.figure, s.key))).map((s) => ({ label: "", place: { page: f.page, figure: f.figure, key: s.key, box: s.box, caption: s.box, drawn: s.box } })));
}

/** What a PDF's text says of its compounds: the numbers it names, those it surely names as another PDF may write them (./compoundsJoined `numbersNamed`), and those whose groups it states (./statedGroups), each with its page from 0. */
type Said = { named: Named[]; numbers: NumberNamed[]; stated: (StatedAt & { page: number })[] };

/** What each PDF's text says of its compounds, page by page, as they are read: kept for the session. */
const saidKept = new Map<string, Said>();
async function saidIn(sha256: string, pages: number, whole: boolean): Promise<Said> {
  const had = saidKept.get(sha256);
  if (had) return had;
  const all: Said = { named: [], numbers: [], stated: [] };
  for (let page = 0; page < pages; page++) {
    const t = await textOf(sha256, page).catch(() => null);
    if (!t) continue;
    all.named.push(...mentionedOn(sha256, page, t));
    all.numbers.push(...numbersNamed(sha256, page, t));
    all.stated.push(...statedOn(t).map((s) => ({ ...s, page })));
  }
  // (a number a table alone names, with its groups: named there too)
  all.named.push(...all.stated.map((s) => ({ label: s.label, at: { pdf: sha256, page: s.page, box: s.box } })));
  if (whole) saidKept.set(sha256, all);
  return all;
}

/**
 * A family's generic drawing as number `label`'s own structure: with the groups the PDF states for it - its caption's line first, else what
 * the rest of the PDF says (`said`), where all of it that fills the drawing says the same. None where nothing does.
 */
function filledFor(model: Model, label: string, line: { text: string; page: number } | null, said: Said | null): Model | null {
  const own = line && withGroupsStated(model, statedInCaption(line.text, label), line.page + 1);
  if (own) return own;
  const made = (said?.stated ?? []).filter((s) => s.label === label).flatMap((s) => withGroupsStated(model, s.groups, s.page + 1) ?? []);
  const groups = (m: Model) => m.atoms.map((a) => a.el).join("|");
  return made.length && made.every((m) => groups(m) === groups(made[0])) ? made[0] : null;
}

/**
 * A PDF's compounds as rows (./compoundSet `compoundRows`), as Meno holds them now - nothing more of the PDF read for them but, for a
 * family's generic drawing, its text: what its numbers' groups are (./statedGroups), by the number's own line at once, else by the rest
 * of the text once every page has been gone through - its row waiting till then - and, for a number that stands for its family alone,
 * the members the text names. Every structure numbered, then every other one its figures read draw - none of a picture's, as none of its
 * numbers is taken - each as it was read, its identity asked of the worker.
 */
export async function compoundRowsNow(sha256: string, pages: number): Promise<CompoundRows> {
  const { rows, unread } = await compoundsRead(sha256, pages);
  return { rows: aloneSaid(rows), unread };
}

/** One PDF's rows with why each is to check said, by its pages alone. */
export const aloneSaid = (rows: readonly RowRead[]): CompoundRows["rows"] => doubtsSaid(rows, (at) => pagesSaid(rowPages(at)));

/** What a PDF gives a set, on its own or with others: its rows (`compoundRowsNow`) with their doubts not said yet, what could not be read, and whether its pages have been gone through - and, `others` to be joined with it, the numbers its text names once they have been. */
export type CompoundsRead = Omit<PdfRead, "name" | "sha256"> & { unread: CompoundRows["unread"] };

/**
 * PDF `pdf`'s compounds as the set `id` they go in has them: on its own - or, that set filled from other PDFs too, joined with those
 * (./compoundsJoined), each as Meno holds it now, none read for this and no row waiting. Only the rows it has a place on.
 */
export async function compoundRowsIn(doc: Pick<WorkspaceDocument, "sets" | "pdfs">, id: number | null, pdf: PdfItem): Promise<CompoundRows> {
  const set = id != null ? (doc.sets ?? []).find((b) => b.id === id) : undefined;
  const with_ = set ? compoundPdfsOf(set) : [];
  if (!set || !with_.some((p) => p !== pdf.sha256)) return compoundRowsNow(pdf.sha256, pdf.pages.length);
  const of: (PdfRead & CompoundsRead)[] = [];
  for (const sha256 of new Set([...with_, pdf.sha256])) {
    const p = sha256 === pdf.sha256 ? pdf : (doc.pdfs ?? []).find((x) => x.sha256 === sha256);
    if (p && (p === pdf || indexProgress(sha256))) of.push({ sha256, name: p.name, ...(await compoundsRead(sha256, p.pages.length, true)) });
  }
  const held = (set.members ?? []).flatMap((m) => ("structure" in m && m.record?.sources ? [m.record.sources] : []));
  const rows = rowsJoined(of, held, false).filter((r) => r.sources.some((s) => regionOf(s.at)?.pdf === pdf.sha256));
  return { rows, unread: of.find((p) => p.sha256 === pdf.sha256)!.unread };
}

/** What a PDF gives a set now (`CompoundsRead`): see `compoundRowsNow`. */
export async function compoundsRead(sha256: string, pages: number, others = false): Promise<CompoundsRead> {
  const numbered = indexPlaces(sha256);
  const places = [...numbered, ...unnumbered(sha256, numbered)];
  const reads = new Map<LabelPlace, ReturnType<typeof readOf>>();
  for (const { place } of places) if (!place.picture && !reads.has(place)) reads.set(place, readOf(sha256, place));
  const whole = indexWhole(sha256);
  // (every page gone through, those that could not be read left)
  const gone = whole || !indexGoing(sha256);
  const families = places.filter(({ label, place }) => label && reads.get(place) && generic(reads.get(place)!.model));
  const said = (families.length || others) && gone ? await saidIn(sha256, pages, whole) : null;
  // (each number's own structure, where its drawing is its family's and the PDF states its groups)
  const own = new Map<string, ReturnType<typeof asRead>>();
  for (const { label, place } of families) {
    const text = place.shared ? null : await textOf(sha256, place.page).catch(() => null);
    const line = text && { text: wordsInBox(text, place.caption), page: place.page };
    for (const l of new Set([label, ...(place.generic ? (said?.named ?? []).filter((n) => familyOf(n.label) === label).map((n) => n.label) : [])])) {
      const s = reads.get(place)!;
      const model = filledFor(s.model, l, l === label ? line : null, said);
      if (model) own.set(ownKey(place, l), asRead(model, s.box));
    }
  }
  const read = [...reads.values(), ...own.values()].filter((r): r is NonNullable<typeof r> => !!r);
  // (each identity asked of the worker - never worked out on the drawing thread - and read once answered)
  await identitiesAsked(read.map((r) => r.asked.input)).catch(() => undefined);
  for (const r of read) {
    const found = identityKnown(r.asked.input);
    // (taken for the same structure only where its identity is whole and no wedge of it went unread - as Duplicates takes it)
    r.identity = found && found.complete && !r.asked.unread.length && !isNotStatedText(found.text) ? found.text : null;
  }
  const { rows, unread } = rowsRead(sha256, places, (place) => reads.get(place) ?? null, whole, () => said?.named ?? [], (place, label) => own.get(ownKey(place, label)) ?? (gone ? null : "wait"));
  // (a number this PDF sets by a structure of its own is that structure's, read or not - one not read, a picture's, a family's: never another PDF's)
  const set = new Set(places.map((p) => sameNumber(p.label)));
  return { rows, unread, gone, numbers: (said?.numbers ?? []).filter((n) => !set.has(sameNumber(n.label))) };
}

/** A number's own structure by the drawing it is made from. */
const ownKey = (place: LabelPlace, label: string) => `${place.page}:${place.figure.join(",")}:${place.key}#${label}`;

/** What the PDFs' texts say of their compounds let go: for a workspace closed, and for tests. */
export function forgetNamed(): void {
  saidKept.clear();
}
