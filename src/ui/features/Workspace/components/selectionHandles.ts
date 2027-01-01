/**
 * What is drawn round a selection past what it holds (Selection2D's turn
 * handle, Make3dButton2D's button, the selection's port): the box those
 * take up on the page, for Fit to content to leave room for. Each is as
 * large on the page at every zoom (utils/pageScale), so its box is the
 * same in world units whatever the view.
 */
import type { Frame } from "../workflow/entries";
import { PORT_PAGE_PX } from "../workflow/look";
import { selectionFrame } from "../workflow/selectionSet";
import { pageLength } from "../utils/pageScale";
import type { PageBox } from "../utils/fitExtent";
import { joined } from "../utils/fitExtent";
import { MAKE3D_BUTTON_PX, make3dButtonAt, type Make3dAround } from "./make3dButton";
import { HANDLE_PX, handleOf, selectionExtent } from "./selectionExtent";
import type { Model } from "../store/types";

const around = (x: number, y: number, r: number): PageBox => ({ x0: x - r, x1: x + r, y0: y - r, y1: y + r });

/**
 * The box the turn handle, the port and the 3D button of the selection
 * `atoms` take up, as they stand now; null where none of them is shown (an
 * empty selection, or one atom or bond alone). The handle stands where a
 * turn handle does (more than one atom, or anything else selected with
 * them); the port and the button where the selection holds structures
 * whole (`selectionFrame`, `make3dButtonAt`). `turning`: the atoms a turn
 * takes - the selection's, and the two ends of each bond selected
 * (utils/selection `atomsTaken`); its atoms unless said.
 */
export function selectionHandlesBox(model: Model, atoms: ReadonlySet<number>, picked: number, ctx: Make3dAround & { labels?: ReadonlyMap<number, Frame> }, turning: ReadonlySet<number> = atoms): PageBox | null {
  const extent = selectionExtent(model, turning, ctx.molecules, ctx.sel3d, ctx.turns, ctx.frames, ctx.style, ctx.eyeHeight, ctx.pictures);
  if (!extent) return null;
  let box: PageBox | null = null;
  if (turning.size > 1 || ctx.sel3d.size > 0 || picked > 0) {
    const h = handleOf(extent);
    box = joined(box, around(h.x, h.y, pageLength(HANDLE_PX)));
  }
  const frame = selectionFrame(model, atoms, ctx.molecules, ctx.sel3d, ctx.style, ctx.turns, ctx.frames, ctx.labels);
  if (frame) box = joined(box, around(frame.x1, (frame.y0 + frame.y1) / 2, pageLength(PORT_PAGE_PX) / 2));
  const button = make3dButtonAt(model, atoms, ctx);
  if (button) box = joined(box, around(button.x, button.y, pageLength(MAKE3D_BUTTON_PX)));
  return box;
}
