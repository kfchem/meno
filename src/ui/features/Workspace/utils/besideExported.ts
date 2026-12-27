/** Where Export's card stands over the page: clear of what it writes, where there is room beside it (docs/FILE-IO.md, *Save and Export*). */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { cardClearOf, EXPORT_CARD, type CardBeside } from "../components/cardBeside";
import type { EditorState } from "../store/types";
import type { MenuAnchor } from "../useMenuAt";
import { movedBox } from "./guiding";

/** Beside what is selected on the page - what Export writes, a slide or a column of it as its frame -, as it is seen now on the canvas `anchor` tells of. None where it leaves the card no room, or nothing is selected: it stands over the middle of the canvas. */
export function besideExported(st: EditorState, style: DrawingStyle, anchor: Pick<MenuAnchor, "project" | "room">): CardBeside | undefined {
  const box = movedBox(st, style);
  const room = anchor.room();
  if (!box || !room) return undefined;
  const [from, to] = [anchor.project({ x: box.x0, y: box.y1 }), anchor.project({ x: box.x1, y: box.y0 })];
  if (!from || !to || !Number.isFinite(from.x + from.y + to.x + to.y)) return undefined;
  return cardClearOf({ left: from.x, top: from.y, right: to.x, bottom: to.y }, { width: room.width - room.cover, height: room.height }, EXPORT_CARD);
}
