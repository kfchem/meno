import { styleOf } from "../../../../lib/chem/style";
import type { EditorStore } from "../store";
import { nothingOnPage } from "../document";
import type { Drawn, EditorState } from "../store/types";
import { centredAt, drawnInStyle } from "./copyPaste";
import type { Box } from "./extent";
import { pageBoxes, pointedFoot, pointedPlace, roomByItself } from "./freePlace";

/** What a thing put down may be, by the page's lists (a conversation's frame shows itself: store/slices/conversationsSlice). */
const LISTS = ["molecules3d", "arrows", "pluses", "captions", "pictures", "pdfs", "texts", "slides", "shapes", "cycles", "inks", "relations", "sets", "steps"] as const;

/** The room of all that is on `now`'s page and was not on `was`'s, as one box; none where nothing came. */
export function arrivedRoom(was: EditorState, now: EditorState): Box | null {
  const came = <T extends { id: number }>(a: readonly T[] | undefined, b: readonly T[] | undefined): T[] => {
    const had = new Set((a ?? []).map((x) => x.id));
    return (b ?? []).filter((x) => !had.has(x.id));
  };
  const only = { ...now, renderFrames: [], conversations: [], model: { ...now.model, atoms: came(was.model.atoms, now.model.atoms), bonds: came(was.model.bonds, now.model.bonds) } } as EditorState;
  for (const k of LISTS) (only as unknown as Record<string, unknown>)[k] = came(was[k] as { id: number }[], now[k] as { id: number }[]);
  const boxes = pageBoxes(only, styleOf(now.docStyle), true);
  return boxes.length ? boxes.reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) })) : null;
}

/**
 * What is put down where nobody asked for it - opened, pasted with the
 * pointer off the drawing, moved within a conversation's frame or kept out
 * of one - is seen:
 * `put` puts it down, and the view eases to it, by no more than takes the
 * whole of it in beside the column, and not at all where it is seen already
 * (./viewShow; docs/WORKSPACE.md, *Putting things down*).
 */
export function putAndShown<R>(store: Pick<EditorStore, "getState">, put: () => R): R {
  const was = store.getState();
  const made = put();
  const room = arrivedRoom(was, store.getState());
  if (room) {
    store.getState().requestShow(room);
    store.getState().viewWithStep();
  }
  return made;
}

/** A file's drawing put down by `put`, seen: on a page with nothing on it in the middle of the view, as a structure's file dropped there is (store `fitAsOpened`); on any other as all that is put down is (`putAndShown`). */
export function putFileShown<R>(store: Pick<EditorStore, "getState">, put: () => R): R {
  if (!nothingOnPage(store.getState().writing())) return putAndShown(store, put);
  const made = put();
  store.getState().fitAsOpened();
  store.getState().viewWithStep();
  return made;
}

/**
 * What has come since `was`, pasted where the pointer is, is seen whole where it is larger than the view: the view eases out to take it
 * in. One no larger leaves the view as it is; one shown already, as it went elsewhere (`putAndShown`), is left to that.
 */
export function pastedSeen(store: Pick<EditorStore, "getState">, was: EditorState): void {
  const now = store.getState();
  const room = now.showRequest === was.showRequest ? arrivedRoom(was, now) : null;
  if (room) now.requestShow(room, true);
}

/** `drawn` put down centred at the point `at` the person pastes or drops it at (./freePlace `pointedPlace`), as one step to undo; seen, where it went elsewhere - or wherever it went (`given`: a drawing a reader gave of a file dropped, as a structure's file is). `by`: the person's own point, where `at` is another by where the drawing's rings lie (./copyPaste `levelAt`). `unpointed`: a file's, pasted with the pointer off the drawing, `at` the middle of the view: over nothing there (./freePlace `roomByItself`), and seen. */
export function putPointed<D extends Drawn>(store: Pick<EditorStore, "getState">, drawn: D, at: { x: number; y: number }, step?: string, given = false, unpointed = false, by = at): void {
  const st = store.getState();
  const style = styleOf(st.docStyle);
  const foot = pointedFoot(st, drawnInStyle(centredAt(drawn, at), st.docStyle), at, style, unpointed);
  const to = unpointed ? roomByItself(st, foot, at, style, [], drawn) : pointedPlace(st, foot, at, style, foot, by);
  const put = () => st.pasteModel(centredAt(drawn, to), step);
  if (to === at && !given && !unpointed) put();
  else (given ? putFileShown : putAndShown)(store, put);
}
