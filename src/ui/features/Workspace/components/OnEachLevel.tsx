import type { ComponentType } from "react";
import { AS_ITS_OWN, atLevel } from "../pageGl/levels";
import { DrawnLayoutContext, useDrawnLayout } from "./drawnLayoutContext";

/**
 * What draws all of the drawing at once from its layout (`part`) - its
 * bonds in one mesh, its wedges in another - drawn once for each level of
 * the page its structures are on (docs/EDITOR-2D.md, *Front and back*):
 * each draws what is on its own, and lies on it. Once, where they are all
 * on one, as ever - and in a drawing that says no levels (a record going
 * over to the next, what a conversation took away), as what it is in lies.
 */
export default function OnEachLevel({ part: Part }: { part: ComponentType }) {
  const drawn = useDrawnLayout();
  const { levels } = drawn;
  return (levels ?? [{ level: 0, drawn }]).map((l) => (
    <DrawnLayoutContext.Provider key={l.level} value={l.drawn}>
      <group userData={levels ? atLevel(l.level) : AS_ITS_OWN}>
        <Part />
      </group>
    </DrawnLayoutContext.Provider>
  ));
}
