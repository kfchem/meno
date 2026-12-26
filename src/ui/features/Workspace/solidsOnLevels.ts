import { levelParts, onPart, type PictureLayout } from "../../../lib/chem/levelledPicture";
import type { Style3D } from "../../../lib/chem/style3d";
import { solidsDrawnInSteps, type solidReach, type SolidsDrawn } from "./render3d";
import type { Carried3D } from "./store/types";

/**
 * A picture's molecules in 3D drawn (render3d `solidsDrawnInSteps`), those
 * on each level of the page its things lie on apart (lib/chem/levelledPicture
 * `levelParts`), from the back: none for a level with none - or whose
 * molecules could not be drawn, or once `stale`.
 */
export async function solidsOnLevels(
  ms: readonly Carried3D[],
  layout: PictureLayout,
  style: Style3D,
  dpi: number,
  reach: readonly ReturnType<typeof solidReach>[],
  stale?: () => boolean,
): Promise<(SolidsDrawn | null)[]> {
  const out: (SolidsDrawn | null)[] = [];
  for (const part of levelParts(layout)) {
    const on = onPart(layout, part, ms, reach);
    out.push(await solidsDrawnInSteps(on.ms, part.layout, style, dpi, on.reach, stale).catch(() => null));
  }
  return out;
}
