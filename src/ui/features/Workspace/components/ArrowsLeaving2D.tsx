import { arrowEnds } from "../../../../lib/chem/reactionScheme";
import { atLevel } from "../pageGl/levels";
import { useEditor } from "../store";
import type { Arrow } from "../store/types";
import { shrunkAbout } from "../utils/appear";
import { useDrawnLayout } from "./drawnLayoutContext";
import ReactionArrow2D from "./ReactionArrow2D";

/**
 * The reaction arrows that left the page with a structure (utils/appear `arrowsLeft`) - a step put in, undone: each shrunk to its middle
 * as that structure is to its own, as strong, in the same frames, and gone with it - from how it was drawn `last`, drawn out for its
 * words. Nothing of them takes the pointer.
 */
export default function ArrowsLeaving2D({ last }: { last: (a: Arrow) => Arrow }) {
  const leaving = useEditor((s) => s.leaving);
  const { growing, leaving: drawn, faded } = useDrawnLayout();
  if (!drawn?.size) return null;
  return leaving.flatMap((l) => {
    const { id } = l.atoms[0];
    const k = drawn.has(id) ? growing?.get(id) : undefined;
    if (k == null) return [];
    return (l.arrows ?? []).map((was) => {
      const a = last(was);
      const { from, to } = arrowEnds(a);
      const { size, at, strength } = shrunkAbout({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, k, !!faded?.has(id));
      return (
        <group key={a.id} position={[at.x, at.y, 0.02]} scale={[size, size, 1]} userData={atLevel(a.level)}>
          <ReactionArrow2D x1={from.x} y1={from.y} x2={to.x} y2={to.y} look={a.look} form={a} color={a.color} strength={strength} />
        </group>
      );
    });
  });
}
