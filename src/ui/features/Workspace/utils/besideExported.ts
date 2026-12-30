/** Where Export's card stands over the page: clear of what it writes, where there is room beside it (docs/FILE-IO.md, *Save and Export*). */
import type { DrawingStyle } from "../../../../lib/chem/style";
import { cardClearOf, EXPORT_CARD, type CardBeside } from "../components/cardBeside";
import type { cutBox } from "../presenting/columnPicture";
import type { ColumnFrame, EditorState } from "../store/types";
import type { MenuAnchor } from "../useMenuAt";
import type { Box } from "./extent";
import { movedBox } from "./guiding";

/**
 * Beside what is selected on the page - what Export writes, a slide or a column of it as its frame -, as it is seen now on the canvas
 * `anchor` tells of. A column (`column`) that leaves the card no room beside it has it beside what its edge cuts, which the card tells of.
 * None where that has no room either, or nothing is selected: it stands over the middle of the canvas. `cut`: what tells what it cuts, of the
 * part that draws columns (parts/presenting).
 */
export function besideExported(st: EditorState, style: DrawingStyle, anchor: Pick<MenuAnchor, "project" | "room">, column?: ColumnFrame, cut?: typeof cutBox): CardBeside | undefined {
  const room = anchor.room();
  if (!room) return undefined;
  const clearOf = (box: Box | null) => {
    if (!box) return undefined;
    const [from, to] = [anchor.project({ x: box.x0, y: box.y1 }), anchor.project({ x: box.x1, y: box.y0 })];
    if (!from || !to || !Number.isFinite(from.x + from.y + to.x + to.y)) return undefined;
    return cardClearOf({ left: from.x, top: from.y, right: to.x, bottom: to.y }, { width: room.width - room.cover, height: room.height }, EXPORT_CARD);
  };
  return clearOf(movedBox(st, style)) ?? (column && cut ? clearOf(cut(st, column, style)) : undefined);
}
