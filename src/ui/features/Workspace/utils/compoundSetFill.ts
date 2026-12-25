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
import { documentOf, type EditorStore } from "../store";
import type { PdfItem } from "../store/types";
import { figuresRead, indexGoing, indexProgress, onIndexGrown } from "./compoundIndex";
import { compoundsAnew, compoundSetAdded, compoundSetOf, compoundsFilled } from "./compoundSetPage";
import { compoundRowsNow, compoundSetPlace, forgetNamed, readCompounds } from "./compoundRowsNow";
import { fillKey, useCompoundFills, type CompoundFill } from "./compoundFills";
import { pageBoxes } from "./freePlace";
import { comingIntoView } from "./appear";

/** The sets filling now, by workspace and id (./compoundFills `fillKey`): what stops each listening to its PDF's index, and what reads it on. */
const filling = new Map<string, { stop: () => void; readOn: (name: string) => void }>();

/**
 * The set of PDF `pdfId`'s compounds (docs/PDF.md, *A PDF's compounds as a
 * set*): the one there is, where it has been made, or one made now beside
 * the PDF, to its right and level with its top, where that is clear - one
 * step; opened as a table in the column, and filled as the PDF's pages are
 * read. One the chemist emptied is filled anew (./compoundSetPage
 * `compoundsAnew`). Its id; none where there is no such PDF.
 */
export function compoundsAsSet(store: EditorStore, pdfId: number): number | null {
  const st = store.getState();
  const p = st.pdfs.find((x) => x.id === pdfId);
  const doc = documentOf(store);
  if (!p || !doc) return null;
  // (one made for it before, in this session or in the one that saved the file)
  let id = compoundSetOf(doc.getState(), p.sha256);
  if (id != null) {
    const had = id;
    doc.amend((d) => compoundsAnew(d, had), { unsaved: true });
  } else {
    const at = compoundSetPlace(pageBoxes(st, styleOf(st.docStyle)), p);
    const made = doc.getState().nextWorkflowId ?? 1;
    if (!doc.edit("compounds as a set", (d) => compoundSetAdded(d, at, p))) return null;
    id = made;
  }
  store.getState().readSetTable(id);
  fillFrom(store, id, p);
  return id;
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
  if (had) return had.readOn(p.name);
  const say = (unread: CompoundFill["unread"]) => {
    const progress = indexProgress(sha256) ?? { read: 0, of: pages };
    const fill: CompoundFill = { sha256, pdf: p.id, read: progress.read, of: progress.of, reading: indexGoing(sha256), unread, pictures: figuresRead(sha256).flatMap((f) => (f.picture ? [f.page] : [])) };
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
        const { rows, unread } = await compoundRowsNow(sha256, pages);
        // (into every state of the history that holds the set - its making undone, a redo brings it back filled)
        comingIntoView(() => doc.amend((d) => compoundsFilled(d, id, rows), { unsaved: true }));
        say(unread);
      } while (again);
    } finally {
      busy = false;
    }
  };
  // (its pages gone through - those left, where it went through them before - then its rows worked out again, once they have been;
  //  the corner saying it by the PDF's name as it is now)
  const readOn = (name: string) => {
    void readCompounds(sha256, name, pages).then(() => void go());
    void go();
  };
  filling.set(key, { stop: onIndexGrown(sha256, () => void go()), readOn });
  readOn(p.name);
  say([]);
}

/** The sets of a PDF's compounds let go - their PDFs' indexes no longer listened to: for a workspace closed, and for tests. */
export function forgetCompoundFills(): void {
  for (const { stop } of filling.values()) stop();
  filling.clear();
  forgetNamed();
  useCompoundFills.setState({ fills: {} });
}
