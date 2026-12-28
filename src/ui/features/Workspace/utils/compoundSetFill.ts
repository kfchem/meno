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
import { styleOf } from "../../../../lib/chem/style";
import { actsSoFar, pressHeld, scrollsSoFar } from "../components/pressHeld";
import { documentOf, type EditorStore } from "../store";
import type { PdfItem } from "../store/types";
import { figuresRead, indexGoing, indexProgress, onIndexGrown, wideLeft } from "./compoundIndex";
import type { WorkspaceDocument } from "../document";
import { findSet } from "../workflow/flow";
import { onPageOrder } from "../pdfMake";
import type { CompoundRow } from "./compoundSet";
import { rowsJoined } from "./compoundsJoined";
import { compoundPdfsAdded, compoundPdfsOf, compoundsAnew, COMPOUND_SET_SIZE, compoundSetAdded, compoundSetOfAll, compoundsFilled } from "./compoundSetPage";
import { arrivedRoom } from "./arrivalView";
import { aloneSaid, compoundSetPlace, compoundsRead, forgetNamed, readCompounds, type CompoundsRead } from "./compoundRowsNow";
import { fillKey, useCompoundFills, type CompoundFill, type PdfFill } from "./compoundFills";
import { conversationRooms, pageBoxes } from "./freePlace";
import { comingIntoView } from "./appear";

/** The sets filling now, by workspace and id (./compoundFills `fillKey`): what stops each listening to its PDFs' indexes, what reads them on, and what is done each time rows were put in it. */
const filling = new Map<string, { stop: () => void; readOn: (pdfs: readonly PdfItem[]) => void; filled: () => void }>();

/**
 * The set of PDF `pdfId`'s compounds (docs/PDF.md, *A PDF's compounds as a
 * set*): the one there is, where it has been made, or one made now beside
 * the PDF, to its right and level with its top, where that is clear - one
 * step; opened as a table in the column, and filled as the PDF's pages are
 * read. One the chemist emptied is filled anew (./compoundSetPage
 * `compoundsAnew`). Of several PDFs, one set of them all, in the order they
 * are read on the page: the one there is of any of them, the rest added to
 * it - one step - or one made beside the first. Its id; none where there is
 * no such PDF.
 */
export function compoundsAsSet(store: EditorStore, pdfId: number | readonly number[]): number | null {
  const st = store.getState();
  const ids = typeof pdfId === "number" ? [pdfId] : pdfId;
  // (one held twice on the page once, the first of the two)
  const chosen = onPageOrder(st.pdfs.filter((x) => ids.includes(x.id))).filter((p, i, all) => all.findIndex((q) => q.sha256 === p.sha256) === i);
  const doc = documentOf(store);
  if (!chosen.length || !doc) return null;
  const shas = chosen.map((p) => p.sha256);
  // (one made for it before, in this session or in the one that saved the file)
  let id = compoundSetOfAll(doc.getState(), shas);
  let shown: (() => void) | undefined;
  if (id != null) {
    const had = id;
    const names = Object.fromEntries(st.pdfs.map((p) => [p.sha256, p.name]));
    // (PDFs added to those it is filled from: one step, which undo takes back)
    if (compoundPdfsAdded(doc.getState(), had, shas, names) !== doc.getState()) doc.edit("compounds as a set", (d) => compoundPdfsAdded(d, had, shas, names));
    doc.amend((d) => compoundsAnew(d, had), { unsaved: true });
  } else {
    const at = compoundSetPlace(pageBoxes(st, styleOf(st.docStyle)), chosen[0], conversationRooms(st));
    const made = doc.getState().nextWorkflowId ?? 1;
    if (!doc.edit("compounds as a set", (d) => compoundSetAdded(d, at, ...chosen))) return null;
    id = made;
    shown = shownAsFilled(store, made);
  }
  store.getState().readSetTable(id);
  // (made now: the view eases to it, beside the column its table opens in - ./arrivalView - and as it fills)
  const room = arrivedRoom(st, store.getState());
  if (room) store.getState().requestShow(room);
  // (every PDF it is filled from that is on the page, in its order)
  const set = findSet(doc.getState(), id);
  const all = [...new Set([...(set ? compoundPdfsOf(set) : []), ...shas])];
  fillFrom(store, id, all.flatMap((sha) => chosen.find((p) => p.sha256 === sha) ?? st.pdfs.find((p) => p.sha256 === sha) ?? []), shown);
  return id;
}

/**
 * Set `id`, made now, shown beside the column its table opened in as it fills: it is made a card wide, and gets wider with the compounds put
 * in it. Each time it has, the view eases along, or out as little as needed, to all its width and as much of its height, from its top -
 * until the chemist has pressed, typed or scrolled anything, as after a Clean-up (components/cleanedInView). What does so, called after each
 * fill.
 */
function shownAsFilled(store: EditorStore, id: number): () => void {
  const done = () => actsSoFar() + scrollsSoFar();
  const [doc, was] = [documentOf(store), done()];
  let wide: number = COMPOUND_SET_SIZE.w;
  return () => {
    const set = doc && documentOf(store) === doc ? findSet(doc.getState(), id) : undefined;
    if (!set || done() !== was || pressHeld() || set.x1 - set.x0 <= wide + 1e-6) return;
    wide = set.x1 - set.x0;
    store.getState().requestShow({ x0: set.x0, x1: set.x1, y0: Math.max(set.y0, set.y1 - wide), y1: set.y1 });
  };
}

/**
 * Set `id` filled from PDFs `pdfs` from now on: each time the index of one
 * grows, its rows worked out again - each numbered structure's drawing as
 * it was read, its identity asked off the drawing thread - joined with the
 * others' (./compoundsJoined) and put in the set; the PDFs' pages read on
 * at once, one PDF after another in their order, never waiting for the
 * hands to rest. Once a set; asked again, their indexes read on - a page
 * that could not be read gone through again - and their rows worked out
 * again. `filled`: done each time rows were put in it.
 */
function fillFrom(store: EditorStore, id: number, pdfs: readonly PdfItem[], filled: () => void = () => {}): void {
  const of = documentOf(store);
  if (!of) return;
  const key = fillKey(of, id);
  const had = filling.get(key);
  if (had) {
    had.filled = filled;
    return had.readOn(pdfs);
  }
  let from: readonly PdfItem[] = [];
  // (those whose pages have been begun: one waiting for its turn gives nothing yet)
  const begun = new Set<string>();
  // (what each gave last, till its index grows; and what each could not read)
  const reads = new Map<string, CompoundsRead>();
  const unread = new Map<string, PdfFill["unread"]>();
  const stops = new Map<string, () => void>();
  const say = () => {
    const parts = from.map(({ sha256, id: pdf, name, pages }): PdfFill => {
      const progress = indexProgress(sha256) ?? { read: 0, of: pages.length };
      return { sha256, pdf, read: progress.read, of: progress.of, reading: indexGoing(sha256), unread: unread.get(sha256) ?? [], pictures: figuresRead(sha256).flatMap((f) => (f.picture ? [f.page] : [])), wide: wideLeft(sha256), ...(from.length > 1 ? { name } : {}) };
    });
    const fill: CompoundFill = { ...parts[0], ...(parts.length > 1 ? { rest: parts.slice(1) } : {}) };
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
        const now = from.filter((p) => begun.has(p.sha256));
        const several = from.length > 1;
        const given: { p: PdfItem; read: CompoundsRead }[] = [];
        for (const p of now) {
          let read = reads.get(p.sha256);
          if (!read) {
            // (kept till its index grows: grown while this is worked out, it is worked out again)
            const asked: CompoundsRead = await compoundsRead(p.sha256, p.pages.length, several);
            read = asked;
            if (!again) reads.set(p.sha256, asked);
          }
          given.push({ p, read });
          unread.set(p.sha256, read.unread);
        }
        // (into every state of the history that holds the set - its making undone, a redo brings it back filled - each by the PDFs that
        //  state's own set is filled from: a PDF's adding undone, its rows are gone with it)
        const rowsOf = rowsFor(given, from);
        // (and the PDFs whose pages have been gone through, once those of every one that state's set is filled from have been)
        const goneOf = (d: WorkspaceDocument, set: number) => {
          const own = from.filter((p) => findSet(d, set)?.compounds?.pdfs.includes(p.sha256) ?? true);
          return own.every((p) => reads.get(p.sha256)?.gone) ? new Set(own.map((p) => p.sha256)) : undefined;
        };
        comingIntoView(() => doc.amend((d) => compoundsFilled(d, id, rowsOf(d, id), { gone: goneOf(d, id) }), { unsaved: true }));
        filling.get(key)?.filled();
        say();
      } while (again);
    } finally {
      busy = false;
    }
  };
  const grown = (sha256: string) => {
    reads.delete(sha256);
    void go();
  };
  // (its pages gone through - those left, where it went through them before - then its rows worked out again, once they have been;
  //  the corner saying it by the PDF's name as it is now; then the next PDF's)
  const readOn = (now: readonly PdfItem[]) => {
    // (one the set was filled from alone, and is not now: what it gave asked for anew, the numbers its text names with it)
    if (from.length <= 1 && now.length > 1) reads.clear();
    from = now;
    for (const p of now) if (!stops.has(p.sha256)) stops.set(p.sha256, onIndexGrown(p.sha256, () => grown(p.sha256)));
    const next = (k: number) => {
      const p = now[k];
      if (!p || !filling.has(key)) return;
      begun.add(p.sha256);
      void readCompounds(p.sha256, p.name, p.pages.length).then(() => {
        grown(p.sha256);
        next(k + 1);
      });
      grown(p.sha256);
    };
    next(0);
  };
  filling.set(key, { stop: () => stops.forEach((stop) => stop()), readOn, filled });
  readOn(pdfs);
  say();
}

/** The rows each state of a workspace's history gives set `id`, from what its PDFs gave (`given`): its one PDF's alone, or those of the ones its set is filled from, joined - worked out once for the states that ask alike. */
function rowsFor(given: readonly { p: PdfItem; read: CompoundsRead }[], from: readonly PdfItem[]): (d: WorkspaceDocument, id: number) => CompoundRow[] {
  const known = new Map<string, CompoundRow[]>();
  return (d, id) => {
    const set = findSet(d, id);
    if (!set) return [];
    const pdfs = set.compounds?.pdfs ?? from.map((p) => p.sha256);
    const own = given.filter(({ p }) => pdfs.includes(p.sha256));
    // (what it holds of a PDF not read now - taken off the page, or waiting its turn - says still that a number is set there too)
    const read = new Set(own.map(({ p }) => p.sha256));
    const held = pdfs.some((p) => !read.has(p)) ? (set.members ?? []).flatMap((m) => ("structure" in m && m.record?.sources ? [m.record.sources] : [])) : [];
    const as = held.length ? null : [pdfs.length, ...read].join();
    const had = as != null ? known.get(as) : undefined;
    if (had) return had;
    // (one waiting its turn: the pages are not all gone through)
    const waiting = from.some((p) => pdfs.includes(p.sha256) && !read.has(p.sha256));
    const rows = pdfs.length > 1 ? rowsJoined(own.map(({ p, read: r }) => ({ ...r, sha256: p.sha256, name: p.name, gone: r.gone && !waiting })), held) : own.flatMap(({ read: r }) => aloneSaid(r.rows));
    if (as != null) known.set(as, rows);
    return rows;
  };
}

/** The sets of a PDF's compounds let go - their PDFs' indexes no longer listened to: for a workspace closed, and for tests. */
export function forgetCompoundFills(): void {
  for (const { stop } of filling.values()) stop();
  filling.clear();
  forgetNamed();
  useCompoundFills.setState({ fills: {} });
}
