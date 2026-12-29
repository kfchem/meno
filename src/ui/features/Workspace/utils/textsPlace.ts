import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import { textsInRow } from "../document";
import { pointOfStyle } from "../restyle";
import type { EditorState } from "../store/types";
import { conversationRooms, freeOutside, freeRoomFor, pageBoxes, roomByItself } from "./freePlace";
import { sheetRoom } from "./textSheets";

type Pt = { x: number; y: number };

/**
 * Where texts' sheets go on `st`'s page, put down about `at` (document `textsInRow`), so that they lie over nothing there - a set's drawings
 * neither. `opened`: `at` is the middle of the view, and they go clear of all there is (./freePlace `freeOutside`) and out of every
 * conversation's frame, as any file opened does.
 * Dropped or pasted, `at` is the person's: kept exactly where they touch nothing there, else the free room nearest it - never into a
 * conversation's frame they were not dropped in, nor across the side of one they were: in it, whole, where it has room, else outside; on a slide, a shape or a catalytic cycle they stay, as anything put down there does (`freeRoomFor`).
 * `unpointed`: pasted with the pointer off the drawing, `at` the middle of the view: as anything pasted so goes, clear of the shapes too (`roomByItself`).
 */
export function textsPlace(st: EditorState, texts: Parameters<EditorState["addTexts"]>[0], at: Pt, opened: boolean, unpointed = false): Pt {
  const style = styleOf(st.docStyle);
  // (their room about the point they are put at: the page's own things not asked, which would move them on from it)
  const rooms = textsInRow(texts, { x: 0, y: 0 }, {}, pointOfStyle(st.docStyle)).flatMap((t) => sheetRoom(t) ?? []);
  if (!rooms.length) return at;
  const foot = { x0: Math.min(...rooms.map((r) => r.x0)), y0: Math.min(...rooms.map((r) => r.y0)), x1: Math.max(...rooms.map((r) => r.x1)), y1: Math.max(...rooms.map((r) => r.y1)) };
  if (opened) return freeOutside(pageBoxes(st, style), conversationRooms(st), foot, at, NOMINAL_BOND_LENGTH);
  if (unpointed) return roomByItself(st, foot, at, style);
  return freeRoomFor(st, foot, at, style, [at]);
}
