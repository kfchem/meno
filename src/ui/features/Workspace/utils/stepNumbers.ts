/**
 * A scheme's numbers as one more step is put into it (docs/EDITOR-2D.md, *A
 * step put in*): where every compound of it had one, they run on again from
 * the first, the new compound among them, in the step's own undo - written by
 * *Number compounds* (./numbersFound `numberedAnew`), on the page as the step
 * leaves it.
 */
import { movedWith, type WorkspaceDocument } from "../document";
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { allNumbered, numberedFrom, schemeArrows } from "./compoundNumbers";
import { together } from "./lineUpMove";
import { numberedAnew } from "./numbersFound";
import { partOf, type Part } from "./stepGoing";

type Going = { of: Part; by: { x: number; y: number } };

/** What the scheme of the arrow `id` is numbered from, where its numbers are to run on: all its compounds numbered; else null, and they stay as they are. */
export function runsOnFrom(st: EditorState, id: number): number | null {
  const page = { ...st, style: st.docStyle };
  const of = schemeArrows(page, id, new Set());
  return of.length && allNumbered(page, of) ? numberedFrom(page, of) : null;
}

/**
 * The scheme of the arrow `id` numbered from `from` as it is once each of
 * `going` has gone as far as it goes, in the step `gesture` names - nothing
 * of it, with no `from`. The numbers read so from the first frame on, each
 * where its compound is now; the words that name the compounds follow, as
 * with any edit, and the new compound's number goes with it. Given back:
 * `going` from the page as it is then. `copied`: the atoms of a copy put in
 * to be changed, a compound of its own.
 */
export function numbersRunOn(store: EditorStore, gesture: string, id: number, from: number | null, going: readonly Going[], copied?: ReadonlySet<number>): Going[] {
  if (from == null) return [...going];
  store.getState().editMoving(gesture, (d) => {
    const at = going.map(({ of, by }) => of.at(by.x, by.y));
    const there = movedWith(d, at.flatMap((p) => p.atoms), together(at.map((p) => p.marks)));
    return numbersOf(numberedAnew(there, schemeArrows(there, id, new Set()), from, copied), there, d);
  });
  const st = store.getState();
  return going.map(({ of, by }) => ({ by, of: partOf(st, of.sel) }));
}

/** The page `d` with the words `numbered` has where it differs from `there` - the same page, things of it moved - each as far from its place there as it is in `numbered`. */
function numbersOf(numbered: WorkspaceDocument, there: WorkspaceDocument, d: WorkspaceDocument): WorkspaceDocument {
  if (numbered === there) return d;
  const [was, now] = [new Map(there.captions?.map((c) => [c.id, c])), new Map(d.captions?.map((c) => [c.id, c]))];
  const [atomsThere, atoms] = [new Map(there.model.atoms.map((a) => [a.id, a])), new Map(d.model.atoms.map((a) => [a.id, a]))];
  const captions = numbered.captions!.map((c) => {
    const [p, q] = was.has(c.id) ? [was.get(c.id)!, now.get(c.id)!] : c.of && "atom" in c.of ? [atomsThere.get(c.of.atom)!, atoms.get(c.of.atom)!] : [c, c];
    return p === c ? q as typeof c : { ...c, x: c.x + q.x - p.x, y: c.y + q.y - p.y };
  });
  return { ...d, captions, nextCaptionId: numbered.nextCaptionId };
}
