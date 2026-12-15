/**
 * A PDF's compounds as a set, as a chemist asks for it (docs/PDF.md, *A
 * PDF's compounds as a set*): the PDF's menu makes the set beside it - one
 * step, which undo takes back - and opens it as a table in the column; the
 * PDF's pages are then read for their numbers at once (./compoundIndex
 * `hurryIndex`), and each time its index grows the set's rows are worked
 * out again (./compoundSet) and put in it (./compoundSetPage). What the
 * reading finds is learnt of the PDF, not done by the chemist: it comes in
 * as a step's results do, with no undo step of its own (lib/doc `amend`),
 * kept when the workspace is saved.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { isNotStatedText } from "../../../../lib/chem/ligandsNotStated";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { textOf } from "../../../../lib/pdf/text";
import type { Box } from "../../../../lib/pdf/figures";
import { styleOf } from "../../../../lib/chem/style";
import { documentOf, type EditorStore } from "../store";
import type { PdfItem } from "../store/types";
import { pdfNamed } from "./pdfReadingNotice";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import { structureInputOf } from "../workflow/entries";
import { GAP } from "../workflow/look";
import { figuresRead, hurryIndex, indexGoing, indexPdf, indexPlaces, indexProgress, indexWhole, onIndexGrown, type LabelPlace } from "./compoundIndex";
import { compoundRows, mentionedOn, type Named, type StructureRead } from "./compoundSet";
import { COMPOUND_SET_SIZE, compoundSetAdded, compoundSetOf, compoundsFilled, compoundsName } from "./compoundSetPage";
import { fillKey, fillOf, useCompoundFills, type CompoundFill } from "./compoundFills";
import { freePlace, pageBoxes } from "./freePlace";
import { pdfPageLabels, pickedStructure, structuresKept } from "./pdfStructures";

/** The sets filling now, by workspace and id (./compoundFills `fillKey`): what stops each listening to its PDF's index, and what reads it on. */
const filling = new Map<string, { stop: () => void; readOn: () => void }>();
/** The rows put in each set this session, by key: one taken out by the chemist is not put again (./compoundSetPage `compoundsFilled`). */
const placedIn = new Map<string, Set<string>>();

/**
 * The set of PDF `pdfId`'s compounds (docs/PDF.md, *A PDF's compounds as a
 * set*): the one there is, where it has been made, or one made now beside
 * the PDF, to its right and level with its top, where that is clear - one
 * step; opened as a table in the column, and filled as the PDF's pages are
 * read. Its id; none where there is no such PDF.
 */
export function compoundsAsSet(store: EditorStore, pdfId: number): number | null {
  const st = store.getState();
  const p = st.pdfs.find((x) => x.id === pdfId);
  const doc = documentOf(store);
  if (!p || !doc) return null;
  pdfNamed(p.sha256, p.name);
  // (one made for it before - holding its rows, or this session's, still empty)
  const fills = useCompoundFills.getState().fills;
  let id = compoundSetOf(doc.getState(), p.sha256) ?? (doc.getState().sets ?? []).find((b) => fillOf(fills, doc, b.id)?.sha256 === p.sha256)?.id ?? null;
  if (id == null) {
    const room = pdfRoom(p);
    const { w, h } = COMPOUND_SET_SIZE;
    const at = freePlace(pageBoxes(st, styleOf(st.docStyle)), { x0: 0, x1: w, y0: -h, y1: 0 }, { x: room.x1 + GAP, y: room.y1 }, NOMINAL_BOND_LENGTH);
    const made = doc.getState().nextWorkflowId ?? 1;
    if (!doc.edit("compounds as a set", (d) => compoundSetAdded(d, at, compoundsName(p.name)))) return null;
    id = made;
  }
  store.getState().readSetTable(id);
  fillFrom(store, id, p);
  return id;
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
 * Set `id` filled from PDF `p` from now on: each time its index grows, its
 * rows worked out again - each numbered structure's drawing as it was read,
 * its identity asked off the drawing thread - and put in the set; its index
 * read on at once, never waiting for the hands to rest. Once a set; asked
 * again, its index read on - a page that could not be read gone through
 * again - and its rows worked out again.
 */
function fillFrom(store: EditorStore, id: number, p: PdfItem): void {
  const sha256 = p.sha256;
  const pages = p.pages.length;
  const of = documentOf(store);
  if (!of) return;
  const key = fillKey(of, id);
  const had = filling.get(key);
  if (had) return had.readOn();
  if (!placedIn.has(key)) placedIn.set(key, new Set());
  const placed = placedIn.get(key)!;
  const say = (unread: CompoundFill["unread"]) => {
    const progress = indexProgress(sha256) ?? { read: 0, of: pages };
    const fill: CompoundFill = { sha256, pdf: p.id, read: progress.read, of: progress.of, reading: indexGoing(sha256), unread };
    useCompoundFills.setState((s) => ({ fills: { ...s.fills, [key]: fill } }));
  };
  let busy = false;
  let again = false;
  const go = async () => {
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    try {
      do {
        again = false;
        const doc = documentOf(store);
        if (doc !== of) break;
        // (every structure numbered, then every other one its figures read draws - none of a picture's, as none of its numbers is taken)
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
        const { rows, unread } = compoundRows(sha256, places, (place) => reads.get(place) ?? null, whole, () => named);
        // (into every state of the history that holds the set - its making undone, a redo brings it back filled)
        doc.amend((d) => compoundsFilled(d, id, rows, placed), { unsaved: true });
        for (const r of rows) placed.add(r.key);
        say(unread);
      } while (again);
    } finally {
      busy = false;
    }
  };
  // (its pages gone through - those left, where it went through them before - then its rows worked out again, once they have been)
  const readOn = () => {
    void indexPdf(sha256, pages, pdfPageLabels(sha256)).then(() => void go());
    hurryIndex(sha256);
    void go();
  };
  filling.set(key, { stop: onIndexGrown(sha256, () => void go()), readOn });
  readOn();
  say([]);
}

/** The sets of a PDF's compounds let go - their PDFs' indexes no longer listened to: for a workspace closed, and for tests. */
export function forgetCompoundFills(): void {
  for (const { stop } of filling.values()) stop();
  filling.clear();
  placedIn.clear();
  namedKept.clear();
  useCompoundFills.setState({ fills: {} });
}
