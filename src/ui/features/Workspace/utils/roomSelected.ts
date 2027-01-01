import type { DrawingStyle } from "../../../../lib/chem/style";
import type { EditorState } from "../store/types";
import { partsBounds } from "../workflow/parts";
import { selectedBox, type Box } from "./extent";

/**
 * The room all that is selected takes on the page, for what is put round it - a slide, a print frame, a box: the drawing's things as each
 * is drawn (`selectedBox`) with the orbitals on it, and a workflow's, a set by its frame - a table, a chart, or what else it holds - and a step by its card. Null
 * with nothing selected.
 */
export function roomSelected(st: EditorState, style: DrawingStyle, zoom = 1, eyeHeight?: number): Box | null {
  const drawn = selectedBox(st, style, zoom, eyeHeight, false, true);
  const flow = partsBounds({ sets: st.sets.filter((b) => st.selFlow.sets.has(b.id)), steps: st.steps.filter((s) => st.selFlow.steps.has(s.id)), wires: [] });
  if (!drawn || !flow) return drawn ?? flow;
  return { x0: Math.min(drawn.x0, flow.x0), y0: Math.min(drawn.y0, flow.y0), x1: Math.max(drawn.x1, flow.x1), y1: Math.max(drawn.y1, flow.y1) };
}
