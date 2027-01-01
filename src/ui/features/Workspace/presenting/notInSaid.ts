import { sayOfWorkspace, useNotices, type Notice } from "../../../notices";
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { goneWhenMended, letBe } from "../utils/noticeWhile";

/** The one notice of a workspace of what a way out of its page has no drawing of. */
const NOT_IN = "not-in";

/**
 * Says, `title`d "Not in the print", what a way out of the page just taken - a print, a file exported, a copied picture - left out (`text`):
 * in the place of what was said of the one before, so that the notice stands for one thing done, the last. With nothing left out, what was
 * said of the one before goes. Each workspace has its own - that of the tab said (`of`), else of the tab in front -: what another's page
 * leaves out never takes its place, and none is seen with another in front. One that `stays` goes once nothing it speaks of is on the page
 * any more (`there`, asked as the page of `store` changes). `on`: the workspace's store, said on the page that stands on (ui/page).
 */
export function sayNotIn(title: string, text: string | null, more: Pick<Notice, "stays" | "of"> & { on?: EditorStore; while?: { store: EditorStore; there: (st: EditorState) => boolean } } = {}): void {
  const { front, dismiss } = useNotices.on(more.on).getState();
  const tab = more.of ?? front;
  const id = tab ? `${NOT_IN} ${tab}` : NOT_IN;
  letBe(id, more.on);
  if (!text) return dismiss(id);
  sayOfWorkspace({ id: NOT_IN, title, text, stays: more.stays }, tab, more.on);
  const { store, there } = more.while ?? {};
  if (!store || !there) return;
  goneWhenMended(id, more.on, (heard) => store.subscribe(heard), () => there(store.getState()));
}
