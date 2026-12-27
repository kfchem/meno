/**
 * How much a conformer counts beside its energy, of a set's conformers and a
 * step's entries (docs/WORKFLOWS.md, *How much a conformer counts*): what a
 * chip, a table, *Populations*, *Ensemble energy* and *Put onto structures*
 * each weigh by, by the one rule of lib/boltzmann (`weightsOf`).
 *
 * In how many ways a conformer lies on itself, turned alone, is told by the
 * ways that tell two apart (./sameConformer `ontoItself`). It is measured
 * once for each geometry - with whether copies are there (./copies), off the
 * page's thread, or by the step that needs it first - and kept with the set.
 * Of a molecule with too many ways to try it is not told, and none of its
 * conformers' symmetry is counted: said where the shares are.
 */
import { formsOf, weightsOf, type Formed } from "../../../../lib/boltzmann";
import { ALIKE_WAYS, Sameness } from "./sameConformer";

/** Each frame's rotational symmetry number; or that they cannot be told: the ways the molecule maps onto itself are too many to try. */
export type SymmetryNumbers = number[] | "unknown";

/** What a molecule in 3D says of how much each of its frames counts. */
export type Counted = {
  conformerSet?: boolean;
  partsAlone?: true;
  /** How many forms each frame stands for, where that is said. */
  degeneracies?: readonly number[];
  /** Whose count that is, where its conformer search's own: it stands as it is, its forms' symmetry in it. */
  countsFrom?: "search";
  symmetryNumbers?: SymmetryNumbers;
};
type Frames = { frames?: readonly unknown[] };

/** Each geometry's rotational symmetry number by a molecule's own ways. */
export function numbersOf(same: Sameness, frames: readonly (readonly number[])[]): SymmetryNumbers {
  const numbers: number[] = [];
  for (const xyz of frames) {
    const ways = same.ontoItself(xyz);
    if (!ways) return "unknown";
    numbers.push(ways.length);
  }
  return numbers;
}

/** A molecule's symmetry numbers, where it says them: one for each of its frames - a list of another length is of other frames, and none - or that they cannot be told. */
export const symmetrySaid = (m: Counted & Frames): SymmetryNumbers | undefined => (m.symmetryNumbers === "unknown" || m.symmetryNumbers?.length === 1 + (m.frames?.length ?? 0) ? m.symmetryNumbers : undefined);

/** Whether a molecule's symmetry numbers are to be measured: a set of conformers that may be weighed, whose count is not its search's own, and which has none yet. */
export const symmetryToAsk = (m: Counted & Frames): boolean => !!m.conformerSet && !m.partsAlone && m.countsFrom !== "search" && !!m.frames?.length && !symmetrySaid(m);

/** What each of a molecule's frames counts beside its energy; none, while its symmetry numbers are still to be measured. */
export function countedFrames(m: Counted & Frames): Omit<Formed, "held">[] | undefined {
  const n = 1 + (m.frames?.length ?? 0);
  const counts = m.degeneracies?.length === n ? m.degeneracies : undefined;
  if (symmetryToAsk(m)) return undefined;
  const numbers = m.countsFrom === "search" ? undefined : symmetrySaid(m);
  return Array.from({ length: n }, (_, f) => ({ ...(counts ? { count: counts[f] } : {}), ...(numbers && numbers !== "unknown" ? { symmetryNumber: numbers[f] } : {}) }));
}

/** How many forms each of a set's conformers has, as its table says it: a search's own count as it stands; else beside the others' of its compound, in the smallest whole numbers. None where nothing tells them apart - each one's as many, and no count given. */
export function formsShown(m: Counted & Frames): readonly number[] | undefined {
  const of = countedFrames(m);
  const counts = of && m.degeneracies?.length === of.length ? m.degeneracies : undefined;
  if (!of) return undefined;
  if (m.countsFrom === "search") return counts;
  const forms = formsOf(of);
  return counts || forms.some((n) => n !== forms[0]) ? forms : undefined;
}

/** An entry of a step, as far as it says how much it counts. */
type CountedEntry = {
  compound: number;
  atoms: ConstructorParameters<typeof Sameness>[0];
  bonds: ConstructorParameters<typeof Sameness>[1];
  xyz: readonly number[];
  degeneracy?: number;
  countsFrom?: "search";
  symmetryNumber?: number | "unknown";
};

/** A step's entries, each with its rotational symmetry number: its own, or measured here where the page has not yet. One whose count is its search's own is given none. */
export function withSymmetry<E extends CountedEntry>(entries: readonly E[]): E[] {
  const ways = new Map<number, Sameness>();
  return entries.map((e) => {
    if (e.countsFrom === "search" || e.symmetryNumber != null) return e;
    let same = ways.get(e.compound);
    if (!same) ways.set(e.compound, (same = new Sameness(e.atoms, e.bonds, e.xyz)));
    return { ...e, symmetryNumber: same.ontoItself(e.xyz)?.length ?? "unknown" };
  });
}

/** An entry's rotational symmetry number, where it is told and is to be counted. */
export const symmetryCounted = (e: CountedEntry): number | undefined => (e.countsFrom === "search" || typeof e.symmetryNumber !== "number" ? undefined : e.symmetryNumber);

/** Whether each of `entries` says how many forms it stands for, all by one count - a search's own, of what it came upon, is none beside Meno's. */
export const countsAlike = (entries: readonly CountedEntry[]): boolean => entries.every((e) => e.degeneracy != null && e.countsFrom === entries[0].countsFrom);

/** How much each of `entries` counts beside its energy, `held` the symmetry number that has in it: one compound's conformers, or its isomers' too - each with its number (`withSymmetry`). */
export function entryWeights<E extends CountedEntry>(entries: readonly E[], held: (e: E) => number | "its own"): number[] {
  const counted = countsAlike(entries);
  return weightsOf(entries.map((e) => ({ ...(counted ? { count: e.degeneracy! } : {}), symmetryNumber: symmetryCounted(e), held: held(e) })));
}

/** Why no conformer's symmetry is counted, of one compound or several, after a name or in a row. */
export const SYMMETRY_UNKNOWN = `more than ${ALIKE_WAYS.toLocaleString("en")} symmetric ways: its conformers' own symmetry is not counted`;
/** What a step's line says of how `entries` were weighed where that is not plain: a compound whose symmetry could not be told, a free energy that does not say the symmetry number it has in it. Nothing, else. */
export function weighedSaid<E extends CountedEntry>(entries: readonly E[], held: (e: E) => number | "its own"): string {
  const untold = new Set(entries.filter((e) => e.countsFrom !== "search" && e.symmetryNumber === "unknown").map((e) => e.compound)).size;
  const unsaid = entries.some((e) => (symmetryCounted(e) ?? 1) > 1 && held(e) === "its own");
  return [
    untold ? ` \u00b7 ${untold} compound${untold === 1 ? " has" : "s have"} ${untold === 1 ? SYMMETRY_UNKNOWN : SYMMETRY_UNKNOWN.replace("its", "their")}` : "",
    unsaid ? " \u00b7 G's symmetry number not stated: taken as each conformer's own" : "",
  ].join("");
}
