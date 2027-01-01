import type { EditorState } from "../store/types";
import type { Flow } from "./flow";

/**
 * What the page's steps read of the editor: the drawing whole, every record of each stack of drawings in it (utils/stacks) - what a run
 * reads (store/slices/stepRuns, on the document). By the drawing as it is shown (`model`), a set round a stack would hold the one record
 * in sight, and a step run on them all be said to have changed, run or not.
 */
export const wholeFlow = (s: Pick<EditorState, "model" | "molecules3d" | "sets" | "steps" | "wires" | "pictures" | "arrows" | "pluses"> & Partial<Pick<EditorState, "fullModel">>): Flow => ({
  model: s.fullModel ?? s.model,
  molecules3d: s.molecules3d,
  sets: s.sets,
  steps: s.steps,
  wires: s.wires,
  pictures: s.pictures,
  arrows: s.arrows,
  pluses: s.pluses,
});
