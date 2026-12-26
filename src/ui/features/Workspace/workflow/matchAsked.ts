/**
 * What a step that pairs two inputs asks (docs/WORKFLOWS.md, *A step that
 * asks*). Entries matched on a property where several of the other input have its
 * value: which of them is meant is asked, by a step set to, and an answer
 * carried out. Those that match one, or none, are as lib/nodes `matchedOn`
 * gives them. And a side of an *Atom map* that several maps bring onto its
 * reference: which of them is taken.
 */
import type { matchedOn } from "../../../../lib/nodes/match";
import { reactionText, type MappedProduct } from "../../../../lib/chem/reactionMap";
import type { AskedQuestion, WorkflowStep } from "../store/types";
import { answerTo, ASIDE, EVERY, questionOn } from "./asked";
import { asOne, entryRow } from "./entryRows";
import { hash, type SetEntry } from "./entries";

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

/** A map a side goes on by: the reaction it makes, written (lib/chem/reactionMap `reactionText`), and which of several it is, from 0. */
export type MapTaken = { m: MappedProduct; text: string; is?: number };
/** The maps a side goes on by - by whom one was chosen of how many, where it was -, why it goes on by none, or that it waits. */
export type MapsNow = { maps: MapTaken[]; chosen?: { by: string; of: number } } | { why: string } | { waits: string };

/**
 * One side of an *Atom map*, its `maps` onto its reference's, best first:
 * those that make the same reaction are one, the first of them - which of
 * atoms alike is which is no question. One left is the side's; of several,
 * the one answered, every one of them, or its question left in `left`.
 */
export function mapsAsked(maps: readonly MappedProduct[], side: readonly SetEntry[], onto: readonly SetEntry[], asking: Asking, left: LeftAsked): MapsNow {
  const reference = asOne(onto);
  const texts = new Map<string, MapTaken>();
  // (maps that write the side alike, bond for bond, make one reaction: written once)
  const written = new Set<string>();
  for (const m of maps) {
    const as = JSON.stringify([m.molecule.atoms.map((a) => a.charge ?? 0), m.molecule.bonds.map((b) => `${b.a1},${b.a2},${b.order}`).sort()]);
    if (written.has(as)) continue;
    written.add(as);
    const text = reactionText(reference, m.molecule);
    if (!texts.has(text)) texts.set(text, { m, text });
  }
  const distinct = [...texts.values()];
  if (distinct.length < 2) return { maps: distinct };
  const several = distinct.map((d, is) => ({ ...d, is }));
  const pair = { side: side.map(entryRow), onto: onto.map(entryRow), orders: several.map((d) => [...d.m.order]) };
  const choices = pair.orders.map((order) => {
    const text = JSON.stringify([pair.side, pair.onto, order]);
    return `map-${hash(text).toString(36)}-${hash(text, 0x01000193).toString(36)}`;
  });
  const said = `${several.length} maps, each changing other bonds`;
  const q = questionOn(pair.side[0], { kind: "map", said, atoms: [], bonds: [], choices, every: several.length, pair });
  left.met.add(q.key);
  const given = answerTo(asking.answers, q);
  if (given?.choice === ASIDE) return { why: said };
  if (given?.choice === EVERY) return { maps: several };
  if (given) return { maps: [several[choices.indexOf(given.choice)]], chosen: { by: chosenBy(given), of: several.length } };
  if (!left.asked.some((o) => o.key === q.key)) left.asked.push(q);
  return { waits: q.key };
}

/** How many of them wait, as a step's line says it. */
export const waitSaid = (matched: readonly MatchedNow[] | null): string[] => {
  const n = matched?.filter((m) => "waits" in m).length ?? 0;
  return n ? [`${n} to answer`] : [];
};
