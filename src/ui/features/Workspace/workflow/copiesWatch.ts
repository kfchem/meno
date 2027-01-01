/**
 * Whether copies of one conformer are in each set of the page whose
 * geometries are new (./copies "ask"), and in how many ways each conformer
 * lies on itself, where a set does not say that yet (./forms) - its molecules' and its sets' held off
 * the page - measured off the page's thread (./copiesAsked), one set after
 * another, and its mark as the answer has it: the share then comes, or the
 * words why there is none.
 *
 * What is learnt of the document and not done to it (lib/doc `amend`): no
 * step to undo, the past states and the saved one with it, and the workspace
 * as saved as it was. Kept by the frames themselves (./copies
 * `copiesMeasured`): a set brought back by undo, or by a run shown again, is
 * answered by what was measured of them, others are asked of anew. Where it
 * could not be told - in no time, or the worker failed - nothing is said, and
 * no share given; a step that weighs them measures for itself.
 */
import type { DocumentStore } from "../../../../lib/doc";
import type { WorkspaceDocument } from "../document";
import type { Molecule3D } from "../store/types";
import { frameXyz } from "./entries";
import { copiesMeasured, toMeasure, withCopiesKnown, type Geometries, type Measured } from "./copies";
import { copiesAsked } from "./copiesAsked";
import { symmetryToAsk } from "./forms";

type Held = Omit<Molecule3D, "id" | "at">;
/** A molecule's conformers, its first among them. */
const geometriesOf = (m: Held): Geometries => ({ atoms: m.atoms, bonds: m.bonds, frames: [frameXyz(m, 0), ...(m.frames ?? [])] });
const asking = (m: Held) => m.mayHoldCopies === "ask" || (!m.mayHoldCopies && symmetryToAsk(m));

/** Every set the page holds that is still to be asked of. */
function* toAsk(d: WorkspaceDocument): Generator<Held> {
  for (const m of d.molecules3d ?? []) if (asking(m)) yield m;
  for (const s of d.sets ?? []) for (const m of s.collection ?? []) if (asking(m)) yield m;
}

const each = <M extends Held>(ms: M[]): M[] => (ms.some((m) => withCopiesKnown(m) !== m) ? ms.map((m) => withCopiesKnown(m)) : ms);

/** The page with what has been measured on it: itself, where nothing is new. */
export function copiesAnswered(d: WorkspaceDocument): WorkspaceDocument {
  const molecules3d = d.molecules3d && each(d.molecules3d);
  let changed = molecules3d !== d.molecules3d;
  const sets = d.sets?.map((s) => {
    const collection = s.collection && each(s.collection);
    if (collection === s.collection) return s;
    changed = true;
    return { ...s, collection };
  });
  return changed ? { ...d, ...(molecules3d ? { molecules3d } : {}), ...(sets ? { sets } : {}) } : d;
}

/** Those of `ms` still to be asked of measured first, before a step weighs them: `ask` has each off the page's thread. */
export async function copiesMeasuredFirst(ms: readonly Held[], signal: AbortSignal, ask = copiesAsked): Promise<void> {
  await Promise.all(
    ms.filter(toMeasure).map(async (m) => copiesMeasured(m.frames!, await ask(geometriesOf(m), signal))),
  );
}

/** The page's sets asked of as they come, until what this gives is called. */
export function watchCopies(doc: DocumentStore<WorkspaceDocument>, ask: (of: Geometries, signal: AbortSignal) => Promise<Measured> = copiesAsked): () => void {
  const asked = new WeakSet<object>();
  const left = new AbortController();
  const look = () => {
    let known = false;
    for (const m of toAsk(doc.getState())) {
      if (!toMeasure(m)) known ||= withCopiesKnown(m) !== m;
      else if (!asked.has(m.frames!)) {
        const frames = m.frames!;
        asked.add(frames);
        ask(geometriesOf(m), left.signal).then(
          (are) => {
            copiesMeasured(frames, are);
            if (!left.signal.aborted) look();
          },
          () => {},
        );
      }
    }
    if (known) doc.amend(copiesAnswered, { learnt: true });
  };
  const off = doc.subscribe(look);
  look();
  return () => {
    off();
    left.abort();
  };
}
