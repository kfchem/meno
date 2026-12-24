import * as ops from "../document";
import type { WorkspaceDocument } from "../document";
import type { Drawn } from "../store/types";
import { removeParts } from "../workflow/parts";

const ids = (things: readonly { id: number }[] | undefined) => new Set((things ?? []).map((x) => x.id));

/**
 * What a cut of `part` takes of a workflow: its sets and steps - but not a step running, which is asked about on its own, nor a set that
 * holds its molecules itself, on no page, which a copy does not carry (`left`: said by the cut).
 */
export function flowCut(flow: Pick<WorkspaceDocument, "sets" | "steps">, part: Drawn): { sets: number[]; steps: number[]; left: number[] } {
  const [sets, steps] = [ids(part.flow?.sets), ids(part.flow?.steps)];
  const cut = (flow.sets ?? []).filter((b) => sets.has(b.id));
  return {
    sets: cut.filter((b) => !b.collection?.length).map((b) => b.id),
    steps: (flow.steps ?? []).filter((s) => steps.has(s.id) && !s.running).map((s) => s.id),
    left: cut.filter((b) => b.collection?.length).map((b) => b.id),
  };
}

/** `doc` without what `part` holds, nor the molecules in 3D `molecules3d`: what a cut takes away, every kind of thing on the page. */
export function drawnDeleted(doc: WorkspaceDocument, part: Drawn, molecules3d: Iterable<number> = []): WorkspaceDocument {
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
  const { sets, steps } = flowCut(doc, part);
  return removeParts(d, sets, steps);
}
