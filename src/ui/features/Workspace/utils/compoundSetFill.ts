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
import { styleOf } from "../../../../lib/chem/style";
import { actsSoFar, pressHeld, scrollsSoFar } from "../components/pressHeld";
import { documentOf, type EditorStore } from "../store";
import type { PdfItem } from "../store/types";
import { figuresRead, indexGoing, indexLeft, indexProgress, indexStopped, onIndexGrown, wideLeft } from "./compoundIndex";
import { whenShut } from "./pdfsOpen";
import type { WorkspaceDocument } from "../document";
import { setMembers } from "../workflow/entries";
import { findSet } from "../workflow/flow";
import { ROW_MOST, SET_PAD } from "../workflow/look";
import { moveSet } from "../workflow/model";
import { onPageOrder } from "../pdfMake";
import type { CompoundRow } from "./compoundSet";
import { rowsJoined } from "./compoundsJoined";
import { compoundPdfsAdded, compoundPdfsOf, compoundsAnew, COMPOUND_SET_SIZE, compoundSetAdded, compoundSetOfAll, compoundsFilled } from "./compoundSetPage";
import { arrivedRoom } from "./arrivalView";
import { aloneSaid, compoundSetPlace, compoundsRead, forgetNamed, readCompounds, type CompoundsRead } from "./compoundRowsNow";
import { fillKey, useCompoundFills, type CompoundFill, type PdfFill } from "./compoundFills";
import { conversationRooms, freeOutside, pageBoxes } from "./freePlace";
import { comingIntoView } from "./appear";
import { overlap } from "./thingBoxes";

/** The sets filling now, by workspace and id (./compoundFills `fillKey`): what stops each listening to its PDFs' indexes, what reads them on, what goes on with those stopped, and what stands by one made now as it grows. */
const filling = new Map<string, { stop: () => void; readOn: (pdfs: readonly PdfItem[]) => void; goOn: () => void; grows: Grows }>();

/** What is asked of a set made now each time rows are put in it: where it goes to have room for them (`off`), and that it is seen (`filled`). */
type Grows = { off: (full: WorkspaceDocument, more: boolean) => { x: number; y: number } | null; filled: () => void };
/** A set there was before: it stays where it is, and so does the view. */
const STAYS: Grows = { off: () => null, filled: () => {} };

/** How wide a set is whose rows go as wide as a fill lays them (./compoundSetPage), but for one compound wider than that. */
const WIDEST = ROW_MOST + 2 * SET_PAD;

/**
 * The set of PDF `pdfId`'s compounds (docs/PDF.md, *A PDF's compounds as a
 * set*): the one there is, where it has been made, or one made now beside
 * the PDF, to its right and level with its top, where that is clear for
 * rows as wide as it lays them - one step; opened as a table in the column, and filled as the PDF's pages are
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
  let grows: Grows | undefined;
  if (id != null) {
    const had = id;
    const names = Object.fromEntries(st.pdfs.map((p) => [p.sha256, p.name]));
    // (PDFs added to those it is filled from: one step, which undo takes back)
    if (compoundPdfsAdded(doc.getState(), had, shas, names) !== doc.getState()) doc.edit("compounds as a set", (d) => compoundPdfsAdded(d, had, shas, names));
    doc.amend((d) => compoundsAnew(d, had), { unsaved: true });
  } else {
    const at = compoundSetPlace(pageBoxes(st, styleOf(st.docStyle)), chosen[0], conversationRooms(st), WIDEST);
    const made = doc.getState().nextWorkflowId ?? 1;
    if (!doc.edit("compounds as a set", (d) => compoundSetAdded(d, at, ...chosen))) return null;
    id = made;
    grows = { off: roomAsFilled(store, made), filled: shownAsFilled(store, made) };
  }
  store.getState().readSetTable(id);
  // (made now: the view eases to it, beside the column its table opens in - ./arrivalView - and as it fills)
  const room = arrivedRoom(st, store.getState());
  if (room) store.getState().requestShow(room);
  // (every PDF it is filled from that is on the page, in its order)
  const set = findSet(doc.getState(), id);
  const all = [...new Set([...(set ? compoundPdfsOf(set) : []), ...shas])];
  fillFrom(store, id, all.flatMap((sha) => chosen.find((p) => p.sha256 === sha) ?? st.pdfs.find((p) => p.sha256 === sha) ?? []), grows);
  return id;
}

/**
 * Set `id`, made now, kept clear of what else is on the page as it fills: it is made holding nothing, and nobody knows how tall it will be.
 * Where the rows put in it now would take it over anything - a structure under it, a card, a conversation's frame - it goes, with all it
 * holds, to the nearest place where the whole of it has room, and as much again under it while pages are left to read; what stands there
 * stays. How far it goes, told what the page is with those rows in it; none where it has room, where a button is held, or once the chemist
 * has made it their own: moved, named or sized it, or a structure in it, put one in or taken one out, or wired it to a step.
 */
function roomAsFilled(store: EditorStore, id: number): Grows["off"] {
  const doc = documentOf(store);
  const own = (d: WorkspaceDocument) => {
    const set = findSet(d, id);
    if (!set) return undefined;
    const atoms = new Set(setMembers(d, set).structures.flat());
    const places = [set.x0, set.y1, ...d.model.atoms.flatMap((a) => (atoms.has(a.id) ? [a.id, a.x, a.y] : []))].map((v) => v.toFixed(4));
    return { set, atoms, lie: [set.name, !!set.sized, set.members?.length ?? 0, (d.wires ?? []).some((w) => w.from.set === id), ...places].join() };
  };
  const made = doc && own(doc.getState());
  // (as it was left last; and where it stood when it was last looked for room)
  let [left, stood] = [made?.lie, made?.set];
  return (full, more) => {
    const [was, now] = [doc && documentOf(store) === doc ? own(doc.getState()) : undefined, own(full)];
    if (!was || !now || was.lie !== left) return null;
    if (pressHeld()) {
      left = now.lie;
      return null;
    }
    const leave = (by: { x: number; y: number } | null) => {
      const then = by ? own(moveSet(full, id, by.x, by.y))! : now;
      [left, stood] = [then.lie, then.set];
      return by;
    };
    const st = store.getState();
    const { atoms, set } = now;
    const bare = { ...st, sets: st.sets.filter((b) => b.id !== id), model: { atoms: st.model.atoms.filter((a) => !atoms.has(a.id)), bonds: st.model.bonds.filter((b) => !atoms.has(b.a)) } };
    const [there, rooms] = [pageBoxes(bare, styleOf(st.docStyle)), conversationRooms(st)];
    const near = { x0: set.x0 - SET_PAD, x1: set.x1 + SET_PAD, y0: set.y0 - SET_PAD, y1: set.y1 + SET_PAD };
    // (what it lay over before is the chemist's own doing: words written on it)
    if (![...there, ...rooms].some((b) => overlap(b, near) && !(stood && overlap(b, stood)))) return leave(null);
    const [w, h] = [Math.max(WIDEST, set.x1 - set.x0), (set.y1 - set.y0) * (more ? 2 : 1)];
    const to = freeOutside(there, rooms, { x0: 0, x1: w, y0: -h, y1: 0 }, { x: set.x0, y: set.y1 }, NOMINAL_BOND_LENGTH);
    return leave({ x: to.x - set.x0, y: to.y - set.y1 });
  };
}

/**
 * Set `id`, made now, shown beside the column its table opened in as it fills: it is made a card wide, and gets wider with the compounds put
 * in it, or goes where it has room for them (`roomAsFilled`). Each time it has, the view eases along, or out as little as needed, to all its width and as much of its height, from its top -
 * until the chemist has pressed, typed or scrolled anything, as after a Clean-up (components/cleanedInView). What does so, called after each
 * fill.
 */
function shownAsFilled(store: EditorStore, id: number): () => void {
  const done = () => actsSoFar() + scrollsSoFar();
  const [doc, was] = [documentOf(store), done()];
  let wide: number = COMPOUND_SET_SIZE.w;
  const placed = () => {
    const set = doc && findSet(doc.getState(), id);
    return set ? `${set.x0},${set.y1}` : "";
  };
  let at = placed();
  return () => {
    const set = doc && documentOf(store) === doc ? findSet(doc.getState(), id) : undefined;
    if (!set || done() !== was || pressHeld() || (set.x1 - set.x0 <= wide + 1e-6 && placed() === at)) return;
    [wide, at] = [set.x1 - set.x0, placed()];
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
 * again. `grows`: what is asked each time rows are put in it.
 */
function fillFrom(store: EditorStore, id: number, pdfs: readonly PdfItem[], grows: Grows = STAYS): void {
  const of = documentOf(store);
  if (!of) return;
  const key = fillKey(of, id);
  const had = filling.get(key);
  if (had) {
    had.grows = grows;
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
      const progress = indexProgress(sha256) ?? { read: 0, past: 0, of: pages.length };
      // (its PDF taken off the page, and open nowhere else: no more of it is read, and there is nothing to go on with)
      const left = indexLeft(sha256);
      const stopped = !left && indexStopped(sha256);
      return { sha256, pdf, ...progress, reading: indexGoing(sha256) && !stopped && !left, ...(stopped ? { stopped: true as const } : {}), ...(left && progress.past < progress.of ? { left: true as const } : {}), unread: unread.get(sha256) ?? [], pictures: figuresRead(sha256).flatMap((f) => (f.picture ? [f.page] : [])), wide: wideLeft(sha256), ...(from.length > 1 ? { name } : {}) };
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
        if (doc !== of || !filling.has(key)) break;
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
        const fill = (d: WorkspaceDocument) => compoundsFilled(d, id, rowsOf(d, id), { gone: goneOf(d, id) });
        const [here, stands] = [doc.getState(), findSet(doc.getState(), id)];
        const full = fill(here);
        // (gone to where it has room in the same change, so that a row comes into view where it stays - in each state where it stood here)
        const off = full === here ? null : (filling.get(key)?.grows.off(full, from.some((p) => indexGoing(p.sha256))) ?? null);
        const stoodHere = (d: WorkspaceDocument, set = findSet(d, id)) => !!set && !!stands && Math.abs(set.x0 - stands.x0) + Math.abs(set.y1 - stands.y1) < 1e-6;
        comingIntoView(() =>
          doc.amend(
            (d) => {
              const next = d === here ? full : fill(d);
              return off && stoodHere(d) ? moveSet(next, id, off.x, off.y) : next;
            },
            { unsaved: true },
          ),
        );
        filling.get(key)?.grows.filled();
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
    inTurn(now);
  };
  const inTurn = (now: readonly PdfItem[]) => {
    // (one stopped before this was asked is gone on with; one stopped since, its turn to come, is not begun again)
    const before = new Set(now.filter((p) => indexStopped(p.sha256)).map((p) => p.sha256));
    const next = (k: number) => {
      const p = now[k];
      if (!p || !filling.has(key)) return;
      if (indexStopped(p.sha256) && !before.has(p.sha256)) return next(k + 1);
      begun.add(p.sha256);
      void readCompounds(p.sha256, p.name, p.pages.length).then(() => {
        grown(p.sha256);
        next(k + 1);
      });
      grown(p.sha256);
    };
    next(0);
  };
  // (its workspace shut: nothing more is put in it, nor the next of its PDFs begun)
  whenShut(of, () => {
    stops.forEach((stop) => stop());
    filling.delete(key);
    useCompoundFills.setState(({ fills: { [key]: _, ...fills } }) => ({ fills }));
  });
  filling.set(key, { stop: () => stops.forEach((stop) => stop()), readOn, goOn: () => inTurn(from.filter((p) => indexStopped(p.sha256))), grows });
  readOn(pdfs);
  say();
}

/** Set `id`'s PDFs whose analysis the person stopped gone on with, from where each was: the table's *Go on*. */
export function compoundsGoOn(store: EditorStore, id: number): void {
  const of = documentOf(store);
  if (of) filling.get(fillKey(of, id))?.goOn();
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
