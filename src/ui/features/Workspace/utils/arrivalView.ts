import { styleOf } from "../../../../lib/chem/style";
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import type { Box } from "./extent";
import { pageBoxes } from "./freePlace";

/** What a thing put down may be, by the page's lists (a conversation's frame shows itself: store/slices/conversationsSlice). */
const LISTS = ["molecules3d", "arrows", "pluses", "captions", "pictures", "pdfs", "texts", "slides", "shapes", "cycles", "inks", "sets", "steps"] as const;

/** The room of all that is on `now`'s page and was not on `was`'s, as one box; none where nothing came. */
export function arrivedRoom(was: EditorState, now: EditorState): Box | null {
  const came = <T extends { id: number }>(a: readonly T[] | undefined, b: readonly T[] | undefined): T[] => {
    const had = new Set((a ?? []).map((x) => x.id));
    return (b ?? []).filter((x) => !had.has(x.id));
  };
  const only = { ...now, renderFrames: [], conversations: [], model: { ...now.model, atoms: came(was.model.atoms, now.model.atoms), bonds: came(was.model.bonds, now.model.bonds) } } as EditorState;
  for (const k of LISTS) (only as unknown as Record<string, unknown>)[k] = came(was[k] as { id: number }[], now[k] as { id: number }[]);
  // (a cycle's circle, which `pageBoxes` leaves out: things stand on and in it)
  const boxes = [...pageBoxes(only, styleOf(now.docStyle)), ...only.cycles.map((c) => ({ x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r }))];
  return boxes.length ? boxes.reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) })) : null;
}

/**
 * What is put down where nobody asked for it - opened, pasted with the
 * pointer off the drawing, kept out of a conversation's frame - is seen:
 * `put` puts it down, and the view eases to it, by no more than takes the
 * whole of it in beside the column, and not at all where it is seen already
 * (./viewShow; docs/WORKSPACE.md, *Putting things down*).
 */
export function putAndShown<R>(store: Pick<EditorStore, "getState">, put: () => R): R {
  const was = store.getState();
  const made = put();
  const room = arrivedRoom(was, store.getState());
  if (room) store.getState().requestShow(room);
  return made;
}
