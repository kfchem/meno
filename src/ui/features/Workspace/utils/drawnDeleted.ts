import * as ops from "../document";
import type { WorkspaceDocument } from "../document";
import type { Drawn } from "../store/types";
import { flowLeaves, runningSteps } from "../workflow/leaves";
import { removeParts } from "../workflow/parts";

const ids = (things: readonly { id: number }[] | undefined) => new Set((things ?? []).map((x) => x.id));

/**
 * What a cut of `part` takes of a workflow: its sets and steps - but not a step running, nor a set that holds its molecules itself, on no
 * page, which a copy does not carry (`left`: said by the cut): workflow/leaves.
 */
export function flowCut(flow: Parameters<typeof flowLeaves>[0], part: Drawn, running = runningSteps(flow)): { sets: number[]; steps: number[]; left: number[] } {
  const { goes, stays } = flowLeaves(flow, { sets: ids(part.flow?.sets), steps: ids(part.flow?.steps) }, "cut", running);
  return { ...goes, left: stays.sets };
}

/** `doc` without what `part` holds, nor the molecules in 3D `molecules3d`: what a cut takes away, every kind of thing on the page - but the steps that are `running`. */
export function drawnDeleted(doc: WorkspaceDocument, part: Drawn, molecules3d: Iterable<number> = [], running = runningSteps(doc)): WorkspaceDocument {
  // (the arrows on the atoms it holds: those cut with their atoms go with them; one selected for itself goes alone)
  let d = (part.relations ?? []).reduce((x, r) => ops.removePush(x, r.id), doc);
  d = ops.deleteDrawn(d, ids(part.atoms), ids(part.bonds), ids(part.arrows), ids(part.pluses), ids(part.captions));
  d = ops.removeMolecules3d(d, molecules3d);
  d = ops.removePictures(d, ids(part.pictures));
  d = ops.removeSlides(d, ids(part.slides));
  d = ops.removeShapes(d, ids(part.shapes));
  d = ops.removeInks(d, ids(part.inks));
  d = ops.removeTexts(d, ids(part.sheets));
  d = ops.removePdfs(d, ids(part.pdfs));
  d = ops.removeCycles(d, ids(part.cycles));
  const { sets, steps } = flowCut(doc, part, running);
  return removeParts(d, sets, steps);
}
