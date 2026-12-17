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
import type { PdfItem } from "../store/types";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import { structureInputOf } from "../workflow/entries";
import { GAP } from "../workflow/look";
import { figuresRead, hurryIndex, indexPdf, indexPlaces, indexWhole, type LabelPlace } from "./compoundIndex";
import { compoundRows, mentionedOn, type CompoundRows, type Named, type StructureRead } from "./compoundSet";
import { COMPOUND_SET_SIZE } from "./compoundSetPage";
import { freePlace } from "./freePlace";
import type { Box as PageBox } from "./extent";
import { pdfNamed } from "./pdfReadingNotice";
import { pdfPageLabels, pickedStructure, structuresKept } from "./pdfStructures";

/** Where a set of PDF `p`'s compounds is made, its top left: to the PDF's right and level with its top, where that is clear of `taken` - else the clear room nearest. */
export function compoundSetPlace(taken: readonly PageBox[], p: PdfItem): { x: number; y: number } {
  const room = pdfRoom(p);
  const { w, h } = COMPOUND_SET_SIZE;
  return freePlace(taken, { x0: 0, x1: w, y0: -h, y1: 0 }, { x: room.x1 + GAP, y: room.y1 }, NOMINAL_BOND_LENGTH);
}

/**
 * A PDF's pages read for its compounds' numbers now, as its menu's *Compounds as a set* reads them (./compoundSetFill): named for the
 * corner's words while it reads (./pdfReadingNotice), gone through - the pages left, each page's figures read as the column reads them
 * (./pdfStructures `pdfPageLabels`) - and hurried, never waiting for the hands to rest (./compoundIndex `hurryIndex`). Done once every
 * page has been gone through.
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
  return { model: s.read.model, box: s.box, identity: null, asked: structureInputOf(s.read.model) };
}

/** The structures a PDF draws with no number, in the figures read so far but a picture's: each with an empty number, its place its own drawing's. */
function unnumbered(sha256: string, numbered: readonly { place: LabelPlace }[]): { label: string; place: LabelPlace }[] {
  const id = (page: number, figure: Box, key: string) => `${page}:${figure.join(",")}:${key}`;
  const has = new Set(numbered.map(({ place }) => id(place.page, place.figure, place.key)));
  return figuresRead(sha256)
    .filter((f) => !f.picture)
    .flatMap((f) => (structuresKept(sha256, f.page, f.figure) ?? []).filter((s) => !has.has(id(f.page, f.figure, s.key))).map((s) => ({ label: "", place: { page: f.page, figure: f.figure, key: s.key, box: s.box, caption: s.box } })));
}

/** The members of each family a PDF's text names, page by page, as they are read: kept for the session. */
const namedKept = new Map<string, Named[]>();
async function namedIn(sha256: string, pages: number): Promise<Named[]> {
  const had = namedKept.get(sha256);
  if (had) return had;
  const all: Named[] = [];
  for (let p = 0; p < pages; p++) {
    const t = await textOf(sha256, p).catch(() => null);
    if (t) all.push(...mentionedOn(sha256, p, t));
  }
  namedKept.set(sha256, all);
  return all;
}

/**
 * A PDF's compounds as rows (./compoundSet `compoundRows`), as Meno holds them now - nothing more of the PDF read for them but, for a
 * number that stands for its family alone once every page has been read, the members its text names: every structure numbered, then
 * every other one its figures read draw - none of a picture's, as none of its numbers is taken - each as it was read, its identity
 * asked of the worker.
 */
export async function compoundRowsNow(sha256: string, pages: number): Promise<CompoundRows> {
  const numbered = indexPlaces(sha256);
  const places = [...numbered, ...unnumbered(sha256, numbered)];
  const reads = new Map<LabelPlace, ReturnType<typeof readOf>>();
  for (const { place } of places) if (!place.picture && !reads.has(place)) reads.set(place, readOf(sha256, place));
  const read = [...reads.values()].filter((r): r is NonNullable<typeof r> => !!r);
  // (each identity asked of the worker - never worked out on the drawing thread - and read once answered)
  await identitiesAsked(read.map((r) => r.asked.input)).catch(() => undefined);
  for (const r of read) {
    const found = identityKnown(r.asked.input);
    // (taken for the same structure only where its identity is whole and no wedge of it went unread - as Duplicates takes it)
    r.identity = found && found.complete && !r.asked.unread.length && !isNotStatedText(found.text) ? found.text : null;
  }
  const whole = indexWhole(sha256);
  const named = whole && places.some((x) => x.place.generic) ? await namedIn(sha256, pages) : [];
  return compoundRows(sha256, places, (place) => reads.get(place) ?? null, whole, () => named);
}

/** The members of each family the PDFs' texts name let go: for a workspace closed, and for tests. */
export function forgetNamed(): void {
  namedKept.clear();
}
