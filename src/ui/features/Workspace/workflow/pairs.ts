/**
 * The entries of a program step of two inputs - *Path search*'s *Start* and
 * *End* - paired as its options say (docs/WORKFLOWS.md, *Path search*): in
 * order, each start with the end in its place; each with each; or matched
 * on a property the chemist types, an ID a *Tag* gave (lib/nodes `matchedOn`)
 * - never by an implicit rule. Each pair is one entry, the start's, with its
 * end beside it (`SetEntry.end`). A pair that cannot be worked out - its two
 * not the same atoms in one numbering, or not of one charge and spin; one of
 * them no converged optimisation, or the two not at one level (method, basis
 * set, solvation), so that a barrier from its start would be none; or a
 * start with no end to pair with - is kept, refused with why: it goes out
 * of the step's *Failed* exit, never dropped.
 */
import { levelOf, type CalcInfo } from "../../../../lib/calc/output";
import { MOST_PAIRS } from "./mostPairs";
import { matchedOn } from "../../../../lib/nodes/match";
import { compoundLetter, entryOfSet, type SetEntry } from "./entries";
import type { OptionValues } from "../../../../lib/options";
import type { LeftAsked, MatchAsks, MatchedNow } from "./matchAsked";
import { nameAmong } from "./namesRead";

export type Pairing = "order" | "each" | "property";

export { MOST_PAIRS } from "./mostPairs";

/** The most pairs a step's *Each with each* makes, as its *At most* option says - a whole number from 1 - or Meno's own. */
export const mostOf = (options: OptionValues): number => {
  const most = Number(options.most);
  return Number.isInteger(most) && most >= 1 ? most : MOST_PAIRS;
};

/** A start and an end, as one entry: the start's, with the end it is paired with - none where it is paired with none, and refused. Those that wait for an answer are in none, `waits` how many; `left`, what was asked. One refused as it was answered: `aside`. */
export type Paired = { entries: SetEntry[]; refused: { entry: number; why: string; aside?: true }[]; waits?: number; left?: LeftAsked } | { why: string };

const named = (e: SetEntry) => `${compoundLetter(e.compound)} #${e.number}`;
/** The property that says which entry one that several matched was matched with, and who chose it. */
export const MATCH_CHOSEN = "match_chosen";
/** `e` with that written on it, where it was chosen: `with_`, what it was matched with. */
export const matchChosen = (e: SetEntry, with_: SetEntry, chosen: string | undefined): SetEntry =>
  chosen ? { ...e, properties: { ...e.properties, [MATCH_CHOSEN]: { value: `${named(with_)}, ${chosen}`, unit: "none", status: "computed" } } } : e;
/** The property that says which of a side's maps an *Atom map* took, and who chose it. */
export const MAP_CHOSEN = "map_chosen";
const speciesOf = (e: SetEntry) => {
  const s = entryOfSet(e, "").species;
  return s ? `${s.charge}|${s.multiplicity}` : "none";
};

/** A calculation's level, as two are compared: its method, basis set and solvation, each in any case, none said as none. */
export const levelKey = (c: CalcInfo | undefined): string =>
  [c?.method, c?.basis, c?.solvation === "none" ? null : c?.solvation].map((v) => (v ?? "").trim().toLowerCase()).join("|");
/** A calculation's level in words: "GFN2-xTB", "B3LYP/def2-SVP · SMD(water)" - or that none was said. */
export const levelSaid = (c: CalcInfo | undefined): string => (c && levelOf(c)) || "no level said";

/** Whether an entry is a converged optimisation: its calculation optimised it, to its end, and it failed in nothing. */
const optimised = (e: SetEntry) => e.calc?.optimised === true && !e.failed;

/**
 * Why a start and an end cannot be one path's: other atoms, or another order of them; another charge or spin; one of
 * them no converged optimisation - a path's barrier is from its start, which is then no minimum - or the two not at one
 * level. None where they can.
 */
function unlike(start: SetEntry, end: SetEntry): string | null {
  if (start.atoms.length !== end.atoms.length || start.atoms.some((a, i) => a.el !== end.atoms[i].el))
    return `${named(start)} and its end ${named(end)} are not the same atoms in one numbering: put the end in the start's numbering first (a reaction arrow's Atom map, then Export reaction in 3D…)`;
  if (speciesOf(start) !== speciesOf(end)) return `${named(start)} and its end ${named(end)} are not of one charge and spin`;
  const not = [start, end].filter((e) => !optimised(e));
  if (not.length)
    return `${not.map((e) => (e === start ? named(start) : `its end ${named(end)}`)).join(" and ")} ${not.length === 1 ? "is no converged optimisation" : "are no converged optimisations"}: optimise ${not.length === 1 ? "it" : "them"} first, at the path's level`;
  if (levelKey(start.calc) !== levelKey(end.calc))
    return `${named(start)} (${levelSaid(start.calc)}) and its end ${named(end)} (${levelSaid(end.calc)}) are not at one level: optimise both at the path's`;
  return null;
}

/**
 * What a kind's two inputs are called - each port's name, and what one of
 * each is - and why two of them cannot be worked out together: a path's
 * start and end (`unlike`), or a guess and one of its sides (`sideUnlike`).
 */
export type PairAs = { first: string; second: string; one: string; other: string; unlike: (a: SetEntry, b: SetEntry) => string | null };

/** A path search's start and end. */
export const PATH_PAIR: PairAs = { first: "Start", second: "End", one: "start", other: "end", unlike };

/** An Atom map's sides taken in order: the k-th side of *Molecules* onto the k-th of *Reference* - their charge and the rest judged by the map, not here. */
export const ATOM_MAP_PAIR: PairAs = { first: "Molecules", second: "Reference", one: "side", other: "reference side", unlike: () => null };

/**
 * Why a guess and one of its sides - `other`, "reactant side" - cannot be
 * one saddle point's, taken by its program as a geometry beside it: other
 * atoms, or another order of them; another charge or spin. None where they
 * can: a side need be no optimisation, nor at any level.
 */
export const sideUnlike =
  (other: string) =>
  (guess: SetEntry, side: SetEntry): string | null => {
    if (guess.atoms.length !== side.atoms.length || guess.atoms.some((a, i) => a.el !== side.atoms[i].el))
      return `${named(guess)} and its ${other} ${named(side)} are not the same atoms in one numbering`;
    if (speciesOf(guess) !== speciesOf(side)) return `${named(guess)} and its ${other} ${named(side)} are not of one charge and spin`;
    return null;
  };

/** Which of the second each of the first is paired with, by their places - a list each, empty where it is paired with none, with why - or why none can be. Of a step that asks: which wait for an answer, each by its question's key, who chose one answered, which were set aside by their answer, and what was asked. */
export type Matches = { /** The property they were matched on, as their entries hold it. */ on?: string; ends: number[][]; why: (string | undefined)[]; waits?: (string | undefined)[]; chosen?: (string | undefined)[]; aside?: boolean[]; left?: LeftAsked } | { why: string };

/** Each of the first matched with the second as `pairing` says (`property`, the name matched on): by their places. `asks`: how a step that asks which of several is meant matches them (workflow/matchAsked). */
export function matchesOf(starts: readonly SetEntry[], ends: readonly SetEntry[], pairing: Pairing, property: string, as: PairAs, most = MOST_PAIRS, asks?: MatchAsks): Matches {
  if (!starts.length) return { why: `Nothing comes into ${as.first}` };
  if (!ends.length) return { why: `Nothing comes into ${as.second}` };
  if (pairing === "order") {
    if (starts.length !== ends.length) return { why: `${as.first} holds ${starts.length} and ${as.second} ${ends.length}: in order, each ${as.one} is paired with the ${as.other} in its place` };
    return { ends: starts.map((_, k) => [k]), why: starts.map(() => undefined) };
  }
  if (pairing === "each") {
    if (starts.length * ends.length > most)
      return { why: `${as.first} holds ${starts.length} and ${as.second} ${ends.length}: each with each makes ${starts.length * ends.length} pairs, and it makes at most ${most} - match them on a property instead, or raise At most` };
    return { ends: starts.map(() => ends.map((_, j) => j)), why: starts.map(() => undefined) };
  }
  if (!property.trim()) return { why: "Name the property to pair them on" };
  // (as either's entries hold it, whatever way it was typed)
  const on = nameAmong(property, starts, ends);
  if ("why" in on) return on;
  const { name } = on;
  const found = matchedOn(
    starts.map((e, i) => entryOfSet(e, String(i))),
    ends.map((e, i) => entryOfSet(e, String(i))),
    name,
    as.second,
  );
  const { matched, left }: { matched: MatchedNow[]; left?: LeftAsked } = asks?.(found, starts, ends) ?? { matched: found };
  return {
    on: name,
    ends: matched.map((m) => ("index" in m ? [m.index] : [])),
    why: matched.map((m, k) => ("why" in m ? `${named(starts[k])} is paired with no ${as.other}: ${m.why}` : undefined)),
    ...(left ? { waits: matched.map((m) => ("waits" in m ? m.waits : undefined)), chosen: matched.map((m) => ("index" in m ? m.chosen : undefined)), aside: matched.map((m) => "why" in m && !!m.aside), left } : {}),
  };
}

/** Each of the first paired with one of the second as `pairing` says (`property`, the name matched on), and checked as `as` says; or why they cannot be paired at all. */
export function pairEntries(starts: readonly SetEntry[], ends: readonly SetEntry[], pairing: Pairing, property = "", as: PairAs = PATH_PAIR, most = MOST_PAIRS, asks?: MatchAsks): Paired {
  const m = matchesOf(starts, ends, pairing, property, as, most, asks);
  if (!("ends" in m)) return m;
  const { on = property.trim(), ends: to, why: none, waits, chosen, aside, left } = m;
  // (how each was paired, kept with it: in order is by place alone - of two conformer sets, never a match of which is which)
  const how = (start: SetEntry, end: SetEntry, by?: string) =>
    by ? `matched on ${on}: ${as.one} ${named(start)} with ${as.other} ${named(end)}, ${by}` : pairing === "order" ? `in order, by place: ${as.one} ${named(start)} with ${as.other} ${named(end)}` : pairing === "each" ? "each with each" : `matched on ${on}`;
  const entries: SetEntry[] = [];
  const refused: { entry: number; why: string; aside?: true }[] = [];
  starts.forEach((start, k) => {
    if (waits?.[k]) return;
    if (!to[k].length) {
      refused.push({ entry: entries.length, why: none[k] ?? `${named(start)} is paired with no ${as.other}`, ...(aside?.[k] ? { aside: true as const } : {}) });
      entries.push({ ...start });
      return;
    }
    for (const j of to[k]) {
      const why = as.unlike(start, ends[j]);
      if (why) refused.push({ entry: entries.length, why });
      entries.push({ ...matchChosen(start, ends[j], chosen?.[k]), end: ends[j], paired: how(start, ends[j], chosen?.[k]) });
    }
  });
  return { entries, refused, ...(left ? { waits: waits?.filter(Boolean).length ?? 0, left } : {}) };
}
