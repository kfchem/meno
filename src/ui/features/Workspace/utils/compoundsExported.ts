/**
 * The rows chosen in the table of a PDF's compounds, as Export takes them
 * (docs/PDF.md, *A PDF's compounds as a set*): what a copy of them would
 * carry - their drawings with what is on them and the words that belong to
 * them - in a set that carries their records in the table's order, so that
 * an SD file writes them in that order, each with its numbers, its pages
 * and its PDF (../fileActions `structureFileText`).
 */
import { drawnOf } from "../fileActions";
import type { Drawn, DrawnRecord, EditorState, WorkflowSet } from "../store/types";
import { drawingOf } from "./compoundSetPage";
import { tiedAmong } from "./tiedCaptions";

export function chosenDrawn(state: Parameters<typeof drawnOf>[0] & Pick<EditorState, "model">, set: WorkflowSet, chosen: readonly { ids: readonly number[]; record?: DrawnRecord }[]): Drawn {
  const { atoms, bonds, relations, ringFills, captions } = drawnOf(state);
  const ids = new Set(chosen.flatMap((c) => c.ids));
  const words = tiedAmong({ model: { atoms, bonds }, captions }, ids);
  const carried = chosen.map((c) => ({ structure: [...c.ids], record: c.record ?? {} }));
  return {
    ...drawingOf({ atoms, bonds, relations, ringFills }, ids),
    ...(words.length ? { captions: words } : {}),
    // (a set of these rows alone, numbered as none on the page is: what the set itself holds besides is not written with them)
    flow: { sets: [{ id: 0, x0: set.x0, y0: set.y0, x1: set.x1, y1: set.y1, carried }], steps: [], wires: [] },
  };
}
