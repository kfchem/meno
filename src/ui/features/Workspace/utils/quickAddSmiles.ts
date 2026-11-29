import type { EditorState, Model } from "../store/types";
import { centredAt } from "./copyPaste";
import { styleOf } from "../../../../lib/chem/style";
import { cycleThings, snapToCycles } from "./cycles";
import { emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { drawnFoot, freeRoomFor } from "./freePlace";

/**
 * A SMILES read put down where Quick Add was opened (`asked`, the Quick Add
 * it was typed in) - unless that Quick Add has gone while it was read:
 * Escape, a press elsewhere, another opened, or the drawing of the same
 * SMILES entered twice. Before, the structure came anyway, after Escape,
 * and a quick second Enter drew it twice, one on the other. Put down
 * near a catalytic cycle's line, it is put on the line, as one let go there
 * is (lib/chem/cycle). Never over what is there: where something is, in
 * the free room nearest, clear of every frame too (./freePlace
 * `freeRoomFor`) - and, put further off, brought into view where it is not
 * seen whole. One step to undo, named `step` where it is not a paste.
 * Whether it was put down.
 */
export function putDownSmiles(store: { getState(): EditorState }, asked: EditorState["quickAdd"], drawn: Model, step?: string): boolean {
  const st = store.getState();
  if (!asked || st.quickAdd !== asked) return false;
  st.setQuickAdd(null);
  const style = styleOf(st.docStyle);
  let placed = centredAt(drawn, asked.at);
  const [thing] = st.cycles.length ? cycleThings(placed, [], style) : [];
  const by = thing ? snapToCycles(st.cycles, thing.box) : null;
  const target = by ? { x: asked.at.x + by.x, y: asked.at.y + by.y } : asked.at;
  if (by) placed = centredAt(drawn, target);
  // (over nothing: where something is there already, in the free room nearest, never inside a frame: ./freePlace)
  const foot = drawnFoot(placed, target, style);
  const free = freeRoomFor(st, foot, target, style);
  const moved = free.x !== target.x || free.y !== target.y;
  if (moved) placed = centredAt(drawn, free);
  st.pasteModel(placed, step);
  // (put further off, it is brought into view where it is not seen whole, as a conversation's frame is)
  if (moved) st.requestShow({ x0: free.x + foot.x0, y0: free.y + foot.y0, x1: free.x + foot.x1, y1: free.y + foot.y1 });
  return true;
}

/**
 * A molecule the dictionary draws whole - typed in Quick Add, and read as
 * the dictionary's (chem/resolve, a `"label"` reading of a molecule: DMF,
 * Et3N, PdCl2) - drawn as the canvas draws its label out: one atom so
 * labelled, drawn out where it is (`expandAbbreviation`), one function for
 * both. No plugin is asked: the dictionary has its structure.
 */
export function namedDrawn(label: string): Model {
  const doc = { ...emptyWorkspaceDocument(), model: { atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: label }], bonds: [] }, nextId: 2 };
  return expandAbbreviation(doc, 1).model;
}
