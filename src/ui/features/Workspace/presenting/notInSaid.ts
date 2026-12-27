import { sayOfWorkspace, useNotices, type Notice } from "../../../notices";
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";

/** The one notice of a workspace of what a way out of its page has no drawing of. */
const NOT_IN = "not-in";

/** Those that stay, by their id: how each is no longer looked after. */
const lookedAfter = new Map<string, () => void>();

/**
 * Says, `title`d "Not in the print", what a way out of the page just taken - a print, a file exported, a copied picture - left out (`text`):
 * in the place of what was said of the one before, so that the notice stands for one thing done, the last. With nothing left out, what was
 * said of the one before goes. Each workspace has its own - that of the tab said (`of`), else of the tab in front -: what another's page
 * leaves out never takes its place, and none is seen with another in front. One that `stays` goes once nothing it speaks of is on the page
 * any more (`there`, asked as the page of `store` changes).
 */
export function sayNotIn(title: string, text: string | null, more: Pick<Notice, "stays" | "of"> & { while?: { store: EditorStore; there: (st: EditorState) => boolean } } = {}): void {
  const { front, dismiss } = useNotices.getState();
  const tab = more.of ?? front;
  const id = tab ? `${NOT_IN} ${tab}` : NOT_IN;
  lookedAfter.get(id)?.();
  if (!text) return dismiss(id);
  sayOfWorkspace({ id: NOT_IN, title, text, stays: more.stays }, tab);
  const { store, there } = more.while ?? {};
  if (!store || !there) return;
  const done = store.subscribe((st) => {
    // (put away, or the page closed: nothing to look after)
    const shown = useNotices.getState().notices.some((n) => n.id === id);
    if (shown && there(st)) return;
    lookedAfter.get(id)?.();
    if (shown) dismiss(id);
  });
  lookedAfter.set(id, () => {
    done();
    lookedAfter.delete(id);
  });
}
