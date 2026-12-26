/**
 * Entries matched on a property where several of the other input have its
 * value (docs/WORKFLOWS.md, *A step that asks*): which of them is meant is
 * asked, by a step set to, and an answer carried out. Those that match one,
 * or none, are as lib/nodes `matchedOn` gives them.
 */
import type { matchedOn } from "../../../../lib/nodes/match";
import type { AskedQuestion, WorkflowStep } from "../store/types";
import { answerTo, ASIDE, questionOn } from "./asked";
import { entryRow } from "./entryRows";
import type { SetEntry } from "./entries";

/** What a step that asks is given: the answers it has. */
export type Asking = { answers: WorkflowStep["answers"] };
/** What its run leaves: the questions that wait, and every one it met, answered or not (workflow/asked `askedKept`). */
export type LeftAsked = { asked: AskedQuestion[]; met: Set<string> };
/** An entry as it is matched: with one of the others - by whom, where that was answered -, with none, and why, or waiting for its answer, by its question's key. */
export type MatchedNow = { index: number; chosen?: string } | { why: string } | { waits: string };
/** `matchesAsked` as a step that asks gives it to what pairs its entries (workflow/pairs, loaded before this module). */
export type MatchAsks = (matched: ReturnType<typeof matchedOn>, entries: readonly SetEntry[], others: readonly SetEntry[]) => { matched: MatchedNow[]; left?: LeftAsked };
export const matchAsks = (asking: Asking | undefined): MatchAsks | undefined => (asking ? (matched, entries, others) => matchesAsked(matched, entries, others, asking) : undefined);
/** Who chose an answer, as what came of it says it. */
export const chosenBy = (a: { by?: "conversation" }): string => (a.by ? "chosen in a conversation, kept by you" : "chosen by you");

/** One entry - or several taken together, `mine` - that several of the other input match (`found`): as it was answered, or its question left in `left`. */
export function oneMatchAsked(m: { why: string; found: readonly number[] }, mine: readonly SetEntry[], others: readonly SetEntry[], asking: Asking, left: LeftAsked): MatchedNow {
  const choices = m.found.map((k) => entryRow(others[k]));
  if (new Set(choices).size < choices.length) return m;
  const [row, ...also] = mine.map(entryRow);
  const q = questionOn(row, { kind: "match", said: m.why, atoms: [], bonds: [], choices, every: 0 }, also);
  left.met.add(q.key);
  const given = answerTo(asking.answers, q);
  if (given?.choice === ASIDE) return m;
  if (given) return { index: m.found[choices.indexOf(given.choice)], chosen: chosenBy(given) };
  if (!left.asked.some((o) => o.key === q.key)) left.asked.push(q);
  return { waits: q.key };
}

/** `matched`, each of `entries` with one of `others`, those with several asked about: none, where the step does not ask, nor where two of them are one geometry, which no answer tells apart. */
export function matchesAsked(matched: ReturnType<typeof matchedOn>, entries: readonly SetEntry[], others: readonly SetEntry[], asking?: Asking): { matched: MatchedNow[]; left?: LeftAsked } {
  if (!asking) return { matched };
  const left: LeftAsked = { asked: [], met: new Set() };
  const now = matched.map((m, i): MatchedNow => ("index" in m || !m.found ? m : oneMatchAsked({ why: m.why, found: m.found }, [entries[i]], others, asking, left)));
  return { matched: now, left };
}

/** How many of them wait, as a step's line says it. */
export const waitSaid = (matched: readonly MatchedNow[] | null): string[] => {
  const n = matched?.filter((m) => "waits" in m).length ?? 0;
  return n ? [`${n} to answer`] : [];
};
