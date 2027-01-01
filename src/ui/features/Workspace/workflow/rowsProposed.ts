/**
 * The questions of a set's rows to check (./rowsAsked) handed to a
 * conversation, as a step's are (./asked, docs/CONVERSATIONS.md, *A PDF's
 * rows to check*): it proposes, the person keeps or discards, and only what
 * is kept is an edit of the row - the same as the person's own answer. A row
 * the person has settled is asked about no more, so nothing proposed touches
 * it.
 */
import type { WorkspaceDocument } from "../document";
import type { WorkflowSet } from "../store/types";
import { askerHanded, askerProposed, proposedDiscarded, proposedKept, proposedLess, type AskerId } from "./asked";
import { findSet } from "./flow";
import { rowsAnswered, rowsAsked } from "./rowsAsked";

const setAs = (doc: WorkspaceDocument, set: WorkflowSet | undefined, now: WorkflowSet | undefined): WorkspaceDocument => (!set || now === set ? doc : { ...doc, sets: doc.sets!.map((b) => (b === set ? now! : b)) });

/** `doc` with set `id`'s questions handed to a conversation, or to none (./asked `handedTo`). */
export function rowsHandedTo(doc: WorkspaceDocument, id: number, conversation: number | null): WorkspaceDocument {
  const set = findSet(doc, id);
  return setAs(doc, set, set && askerHanded(doc, set, conversation));
}

/** `doc` with what conversation `by`, which set `id`'s questions are handed to, says of them put down as proposed: those that are asked now. */
export function rowsProposed(doc: WorkspaceDocument, id: number, by: number, said: readonly { key: string; choice?: string; why?: string }[], at: number): WorkspaceDocument {
  const set = findSet(doc, id);
  return setAs(doc, set, set && set.handed === by ? askerProposed(set, rowsAsked(doc, set).waiting, by, said, at) : set);
}

/** `doc` with answers proposed for the questions `keys` of a step or a set kept or let go. A set's kept: its rows answered so, where they are still asked about; one no longer asked is let go, and one left open stays so, with why. */
export function proposedSettled(doc: WorkspaceDocument, of: AskerId, how: "keep" | "discard", keys: readonly string[], at: number): WorkspaceDocument {
  if (of.set == null) return how === "keep" ? proposedKept(doc, of.step, keys, at) : proposedDiscarded(doc, of.step, keys);
  const less = (d: WorkspaceDocument, gone: readonly string[]) => {
    const set = findSet(d, of.set);
    return setAs(d, set, set && proposedLess(set, gone));
  };
  if (how === "discard") return less(doc, keys);
  const set = findSet(doc, of.set);
  if (!set) return doc;
  const open = new Set(rowsAsked(doc, set).waiting.map((w) => w.question.key));
  const given = keys.flatMap((key) => (set.proposed?.[key]?.choice != null ? [{ key, choice: set.proposed[key].choice }] : []));
  return less(rowsAnswered(doc, of.set, given), keys.filter((key) => !open.has(key)));
}
