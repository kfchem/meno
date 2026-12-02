import type { EditorState, Model } from "../store/types";
import { centredAt } from "./copyPaste";
import { styleOf } from "../../../../lib/chem/style";
import { cycleThings, snapToCycles } from "./cycles";
import { emptyWorkspaceDocument, expandAbbreviation } from "../document";
import { drawnFoot, freeRoomFor } from "./freePlace";
import { gestureUnderWay, wordsUnderWay } from "../store/gesture";
import { selectedOf } from "../store/slices/selectionSlice";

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
  const shown = placedAt(st, asked.at, drawn, step);
  // (put further off, it is brought into view where it is not seen whole, as a conversation's frame is)
  if (shown) st.requestShow(shown);
  return true;
}

/**
 * A compound found by a name looked up from Quick Add (`asked`, the Quick
 * Add it was asked in), put down where that Quick Add was opened. With that
 * Quick Add still open, as a SMILES read is (`putDownSmiles`). Gone - a
 * press elsewhere, a turn of the wheel, another opened, anything but
 * Escape - it is put down all the same, at the same place on the page,
 * wherever the view has gone since, and the view is not moved to it, nor a
 * Quick Add open now closed; one step to undo, named `step`. Selected only
 * where nothing is selected as it comes: what the chemist has chosen since
 * stays chosen. Never inside a gesture or an edit under way - atoms
 * dragged, a bond drawn, a box pulled, a label or words typed (store/gesture):
 * held until it has ended, then put down, its own step after the
 * gesture's. `dropped`: Escape pressed while it was looked up, or the
 * workspace closed - nothing is put down. Whether it was, or will be.
 */
export function putDownFound(store: FoundStore, asked: EditorState["quickAdd"], drawn: Model, step: string, dropped: () => boolean): boolean {
  if (!asked || dropped()) return false;
  if (store.getState().quickAdd === asked) return putDownSmiles(store, asked, drawn, step);
  const busy = (st: EditorState) => gestureUnderWay(st) || wordsUnderWay(st);
  const put = () => {
    if (!dropped()) arrivedAt(store, asked.at, drawn, step);
  };
  if (!busy(store.getState())) {
    put();
    return true;
  }
  const off = store.subscribe((st) => {
    if (busy(st)) return;
    off();
    put();
  });
  return true;
}

/** What putting a found compound down needs of a workspace's store. */
export type FoundStore = { getState(): EditorState; setState(partial: Partial<EditorState>): void; subscribe(listener: (st: EditorState) => void): () => void };

/** The selection, all of it: what an arrival keeps as it was (`putDownFound`). */
const SELECTION = ["sel", "sel3d", "selPictures", "selPdfs", "selSlides", "selShapes", "selInks", "selCycles", "selArrows", "selPluses", "selTexts", "selCaptions", "selFlow", "chosen3d", "selAnchor"] as const;

/** Put down at `at`, the view left where it is; selected where nothing was, else the selection kept as it was. */
function arrivedAt(store: FoundStore, at: { x: number; y: number }, drawn: Model, step: string): void {
  const before = store.getState();
  const kept = selectedOf(before).any ? Object.fromEntries(SELECTION.map((k) => [k, before[k]])) : null;
  placedAt(before, at, drawn, step);
  if (kept) store.setState(kept as Partial<EditorState>);
}

/**
 * `drawn` put down centred at `at`, as one step to undo: on a catalytic
 * cycle's line, where by it; over nothing - where something is there
 * already, in the free room nearest, never inside a frame (./freePlace).
 * The box it went to, where that is not `at`, for the view to show it.
 */
function placedAt(st: EditorState, at: { x: number; y: number }, drawn: Model, step?: string) {
  const style = styleOf(st.docStyle);
  let placed = centredAt(drawn, at);
  const [thing] = st.cycles.length ? cycleThings(placed, [], style) : [];
  const by = thing ? snapToCycles(st.cycles, thing.box) : null;
  const target = by ? { x: at.x + by.x, y: at.y + by.y } : at;
  if (by) placed = centredAt(drawn, target);
  const foot = drawnFoot(placed, target, style);
  const free = freeRoomFor(st, foot, target, style);
  const moved = free.x !== target.x || free.y !== target.y;
  if (moved) placed = centredAt(drawn, free);
  st.pasteModel(placed, step);
  return moved ? { x0: free.x + foot.x0, y0: free.y + foot.y0, x1: free.x + foot.x1, y1: free.y + foot.y1 } : null;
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
