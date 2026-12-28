/**
 * Which rows of a PDF's compounds are still to check (docs/PDF.md, *A PDF's
 * compounds as a set*): the one rule the table's sign and the set's own
 * *To check* exit go by (docs/WORKFLOWS.md, *A set that sets aside what is
 * unsure*), so that a row the table marks is the row that exit gives, and
 * no other. Pure.
 */
import type { CompoundSource, Model, WorkflowSet } from "../store/types";
import { filledIn } from "./filledMarks";
import { readMarks } from "./readMarks";

/** Whether a set holds a PDF's compounds: a member whose record has a source. */
export const holdsCompounds = (set: WorkflowSet): boolean => (set.members ?? []).some((m) => "structure" in m && !!m.record?.sources?.length);

/** Why a row is to be checked, in words, where it is: a number set under another structure too, a group filled in (`filled`: ./filledMarks), or a part of its drawing Meno is unsure of. */
export function toCheck(sources: readonly CompoundSource[], drawingUnsure: boolean, filled: readonly string[] = []): string | null {
  const said = [...new Set([...sources.flatMap((s) => (s.unsure && !s.checked ? [s.unsure] : [])), ...filled])];
  if (drawingUnsure) said.push("parts of its drawing were not read with certainty");
  return said.length ? said.join("; ") : null;
}

/** A drawing's atoms by id, its bonds by id, and the marks still standing in it (`readMarks`, worked out only where asked), once for each drawing - one changed is a new one. */
type Indexed = { bonds: Model["bonds"]; atomOf: Map<number, Model["atoms"][number]>; bondOf: Map<number, Model["bonds"][number]>; marks?: ReturnType<typeof readMarks> };
const indexed = new WeakMap<Model["atoms"], Indexed>();
function indexOf(model: Pick<Model, "atoms" | "bonds">): Indexed {
  const was = indexed.get(model.atoms);
  if (was && was.bonds === model.bonds) return was;
  const made: Indexed = { bonds: model.bonds, atomOf: new Map(model.atoms.map((a) => [a.id, a])), bondOf: new Map(model.bonds.map((b) => [b.id, b])) };
  indexed.set(model.atoms, made);
  return made;
}
function marksOf(model: Pick<Model, "atoms" | "bonds">, at: Indexed): ReturnType<typeof readMarks> {
  return (at.marks ??= readMarks(model));
}

/** What is in doubt of a row's drawing: whether all of it is said to be checked, its groups filled in, as a row says them, and its atoms and bonds still marked for anything else, with what their marks say. */
export type RowDoubts = { checked: boolean; filled: string[]; atoms: number[]; bonds: number[]; said: string[] };

/** What is in doubt of the drawing of the row whose structure is the atoms `ids` of `model` (`rowCheck`). */
export function rowDoubts(model: Pick<Model, "atoms" | "bonds">, ids: readonly number[]): RowDoubts {
  // (its own atoms alone, looked up: a page of many rows asks this of each, as the page changes - never a walk over the whole drawing a row)
  const at = indexOf(model);
  let read = 0;
  const open = new Set<number>();
  for (const id of ids) {
    const a = at.atomOf.get(id);
    if (!a?.seen) continue;
    read++;
    if (!a.seen.checked) open.add(a.id);
  }
  const out: RowDoubts = { checked: read > 0 && !open.size, filled: [], atoms: [], bonds: [], said: [] };
  if (!open.size) return out;
  const marks = marksOf(model, at);
  const own = new Set(ids);
  for (const id of open) {
    if (!marks.atoms.has(id)) continue;
    // (a group filled in is said by what it is; a mark that says anything else, as a part not read with certainty)
    const other = at.atomOf.get(id)!.unsure!.said.filter((w) => {
      const put = filledIn(w);
      if (put) out.filled.push(put);
      return !put;
    });
    if (!other.length) continue;
    out.atoms.push(id);
    out.said.push(other.join(" "));
  }
  for (const [id, said] of marks.bonds) {
    const b = at.bondOf.get(id);
    if (!b || !own.has(b.a) || !(open.has(b.a) || open.has(b.b))) continue;
    out.bonds.push(id);
    out.said.push(said);
  }
  return out;
}

/**
 * Why the row whose structure is the atoms `ids` of `model` is to check, in
 * words (`toCheck`); none where it is not. A row is to check while one of
 * its sources says why (a number under two structures, a caption shared),
 * a group of it was filled in from what the PDF says (./statedGroups), or a
 * part of its drawing is still marked unsure - one of its atoms read
 * from a figure and not said to be checked, or a bond to one, still as it
 * was read. It is answered, and no longer to check:
 * - by an edit, the chemist's or a conversation's: a part changed loses its
 *   mark, and only that part (`readMarks`), so a row whose unsure parts are
 *   all put right is not to check - unless a source still says why;
 * - by *Checked against the figure*: every atom of it read from a figure
 *   said to be checked answers the row whole, its sources too - the
 *   chemist has looked at it against the page;
 * - of its number, by the one who says on the card beside *To check* which
 *   structure has it (workflow/rowsAsked): a source `checked`.
 */
export function rowCheck(model: Pick<Model, "atoms" | "bonds">, ids: readonly number[], sources: readonly CompoundSource[]): string | null {
  const doubts = rowDoubts(model, ids);
  // (all of it said to be checked: answered)
  return doubts.checked ? null : toCheck(sources, doubts.atoms.length + doubts.bonds.length > 0, doubts.filled);
}
