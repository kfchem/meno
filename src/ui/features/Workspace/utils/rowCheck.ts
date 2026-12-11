/**
 * Which rows of a PDF's compounds are still to check (docs/PDF.md, *A PDF's
 * compounds as a set*): the one rule the table's sign and the set's own
 * *To check* exit go by (docs/WORKFLOWS.md, *A set that sets aside what is
 * unsure*), so that a row the table marks is the row that exit gives, and
 * no other. Pure.
 */
import type { CompoundSource, Model, WorkflowSet } from "../store/types";
import { readMarks } from "./readMarks";

/** Whether a set holds a PDF's compounds: a member whose record has a source. */
export const holdsCompounds = (set: WorkflowSet): boolean => (set.members ?? []).some((m) => "structure" in m && !!m.record?.sources?.length);

/** Why a row is to be checked, in words, where it is: a number set under another structure too, or a part of its drawing Meno is unsure of. */
export function toCheck(sources: readonly CompoundSource[], drawingUnsure: boolean): string | null {
  const said = [...new Set(sources.flatMap((s) => (s.unsure ? [s.unsure] : [])))];
  if (drawingUnsure) said.push("parts of its drawing were not read with certainty");
  return said.length ? said.join("; ") : null;
}

/** The marks still standing in a drawing (`readMarks`), worked out once for each drawing - one changed is a new one. */
const marked = new WeakMap<Model["atoms"], { bonds: Model["bonds"]; marks: ReturnType<typeof readMarks> }>();
function marksOf(model: Pick<Model, "atoms" | "bonds">): ReturnType<typeof readMarks> {
  const was = marked.get(model.atoms);
  if (was && was.bonds === model.bonds) return was.marks;
  const marks = readMarks(model);
  marked.set(model.atoms, { bonds: model.bonds, marks });
  return marks;
}

/**
 * Why the row whose structure is the atoms `ids` of `model` is to check, in
 * words (`toCheck`); none where it is not. A row is to check while one of
 * its sources says why (a number under two structures, a caption shared)
 * or a part of its drawing is still marked unsure - one of its atoms read
 * from a figure and not said to be checked, or a bond to one, still as it
 * was read. It is answered, and no longer to check:
 * - by an edit, the chemist's or a conversation's: a part changed loses its
 *   mark, and only that part (`readMarks`), so a row whose unsure parts are
 *   all put right is not to check - unless a source still says why;
 * - by *Checked against the figure*: every atom of it read from a figure
 *   said to be checked answers the row whole, its sources too - the
 *   chemist has looked at it against the page.
 */
export function rowCheck(model: Pick<Model, "atoms" | "bonds">, ids: readonly number[], sources: readonly CompoundSource[]): string | null {
  const own = new Set(ids);
  let read = 0;
  const open = new Set<number>();
  for (const a of model.atoms) {
    if (!a.seen || !own.has(a.id)) continue;
    read++;
    if (!a.seen.checked) open.add(a.id);
  }
  // (all of it said to be checked: answered)
  if (read && !open.size) return null;
  let unsure = false;
  if (open.size) {
    const marks = marksOf(model);
    unsure = [...open].some((id) => marks.atoms.has(id)) || model.bonds.some((b) => own.has(b.a) && (open.has(b.a) || open.has(b.b)) && marks.bonds.has(b.id));
  }
  return toCheck(sources, unsure);
}
