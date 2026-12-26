import { useNotices, type Notice } from "../../../notices";

/** The one notice of a workspace of what a way out of its page has no drawing of. */
const NOT_IN = "not-in";

/**
 * Says, `title`d "Not in the print", what a way out of the page just taken - a print, a file exported, a copied picture - left out (`text`):
 * in the place of what was said of the one before, so that the notice stands for one thing done, the last. With nothing left out, what was
 * said of the one before goes. Each workspace has its own - that of the tab said (`of`), else of the tab in front -: what another's page
 * leaves out never takes its place.
 */
export function sayNotIn(title: string, text: string | null, more: Pick<Notice, "stays" | "of"> = {}): void {
  const { front, show, dismiss } = useNotices.getState();
  const id = `${NOT_IN} ${more.of ?? front ?? ""}`;
  if (text) show({ id, title, text, ...more });
  else dismiss(id);
}
