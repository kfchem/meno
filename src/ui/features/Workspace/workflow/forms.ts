/**
 * How much a conformer counts beside its energy, of a set's conformers and a
 * step's entries (docs/WORKFLOWS.md, *How much a conformer counts*): what a
 * chip, a table, *Populations*, *Ensemble energy* and *Put onto structures*
 * each weigh by, by the one rule of lib/boltzmann (`weightsOf`).
 *
 * In how many ways a conformer lies on itself, turned alone, is told by the
 * limit that tells two apart (./sameConformer `ontoItself`). It is measured
 * once for each geometry - with whether copies are there (./copies), off the
 * page's thread, or by the step that needs it first - and kept with the set.
 */
import { formsOf, weightsOf, type Formed } from "../../../../lib/boltzmann";
import { Sameness } from "./sameConformer";

/** What a molecule in 3D says of how much each of its frames counts. */
export type Counted = {
  conformerSet?: boolean;
  partsAlone?: true;
  /** How many forms each frame stands for, where that is said. */
  degeneracies?: readonly number[];
  /** Whose count that is, where its conformer search's own: it stands as it is, its forms' symmetry in it. */
  countsFrom?: "search";
  symmetryNumbers?: readonly number[];
};
type Frames = { frames?: readonly unknown[] };

/** Each geometry's rotational symmetry number. */
export const numbersOf = (same: Sameness, frames: readonly (readonly number[])[]): number[] => frames.map((xyz) => same.ontoItself(xyz).length);

/** A molecule's symmetry numbers, where it says them: one for each of its frames - a list of another length is of other frames, and none. */
export const symmetrySaid = <M extends Counted & Frames>(m: M): M["symmetryNumbers"] => (m.symmetryNumbers?.length === 1 + (m.frames?.length ?? 0) ? m.symmetryNumbers : undefined);
/** A molecule as it will be once its symmetry numbers are measured, 1 for each where they are not yet: for whether it will have shares, never for what they are. */
export const symmetryAsKnown = <M extends Counted & Frames>(m: M): M => ({ ...m, symmetryNumbers: symmetrySaid(m) ?? Array.from({ length: 1 + (m.frames?.length ?? 0) }, () => 1) });

/** Whether a molecule's symmetry numbers are to be measured: a set of conformers that may be weighed, whose count is not its search's own, and which has none yet. */
export const symmetryToAsk = (m: Counted & Frames): boolean => !!m.conformerSet && !m.partsAlone && m.countsFrom !== "search" && !!m.frames?.length && !symmetrySaid(m);

/** What each of a molecule's frames counts beside its energy; none, while its symmetry numbers are still to be measured. */
export function countedFrames(m: Counted & Frames): Omit<Formed, "held">[] | undefined {
  const n = 1 + (m.frames?.length ?? 0);
  const counts = m.degeneracies?.length === n ? m.degeneracies : undefined;
  if (symmetryToAsk(m)) return undefined;
  const numbers = m.countsFrom === "search" ? undefined : symmetrySaid(m);
  return Array.from({ length: n }, (_, f) => ({ ...(counts ? { count: counts[f] } : {}), ...(numbers ? { symmetryNumber: numbers[f] } : {}) }));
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
  symmetryNumber?: number;
};

/** A step's entries, each with its rotational symmetry number: its own, or measured here where the page has not yet. One whose count is its search's own is given none. */
export function withSymmetry<E extends CountedEntry>(entries: readonly E[]): E[] {
  const ways = new Map<number, Sameness>();
  return entries.map((e) => {
    if (e.countsFrom === "search" || e.symmetryNumber != null) return e;
    let same = ways.get(e.compound);
    if (!same) ways.set(e.compound, (same = new Sameness(e.atoms, e.bonds, e.xyz)));
    return { ...e, symmetryNumber: same.ontoItself(e.xyz).length };
  });
}

/** An entry's rotational symmetry number, where it has one that is to be counted. */
export const symmetryCounted = (e: CountedEntry): number | undefined => (e.countsFrom === "search" ? undefined : e.symmetryNumber);

/** Whether each of `entries` says how many forms it stands for, all by one count - a search's own, of what it came upon, is none beside Meno's. */
export const countsAlike = (entries: readonly CountedEntry[]): boolean => entries.every((e) => e.degeneracy != null && e.countsFrom === entries[0].countsFrom);

/** How much each of `entries` counts beside its energy, `held` the symmetry number that has in it: one compound's conformers, or its isomers' too - each with its number (`withSymmetry`). */
export function entryWeights<E extends CountedEntry>(entries: readonly E[], held: (e: E) => NonNullable<Formed["held"]>): number[] {
  const counted = countsAlike(entries);
  return weightsOf(entries.map((e) => ({ ...(counted ? { count: e.degeneracy! } : {}), symmetryNumber: symmetryCounted(e), held: held(e) })));
}

/** How many equal forms of each of a conformer set's entries there are beside the others of its compound, in the smallest whole numbers, as its table's *Alike* says it (`formsShown`): by its count and its symmetry, or its search's own count - what a plugin given the set weighs each by, beside exp(-E/RT) of an energy with no symmetry number in it. */
export function formsGiven(entries: readonly CountedEntry[]): number[] {
  const of = new Map<number, { e: CountedEntry; i: number }[]>();
  withSymmetry(entries).forEach((e, i) => of.set(e.compound, [...(of.get(e.compound) ?? []), { e, i }]));
  const forms = entries.map(() => 1);
  for (const g of of.values()) {
    const all = g.map(({ e }) => e);
    const counted = countsAlike(all);
    const said = counted && all[0].countsFrom === "search" ? all.map((e) => e.degeneracy!) : formsOf(all.map((e) => ({ ...(counted ? { count: e.degeneracy! } : {}), symmetryNumber: symmetryCounted(e) })));
    g.forEach(({ i }, k) => (forms[i] = said[k]));
  }
  return forms;
}

/** What a step's line says of how `entries` were weighed where that is not plain: a free energy that does not say the symmetry number it has in it. Nothing, else. */
export const weighedSaid = <E extends CountedEntry>(entries: readonly E[], held: (e: E) => NonNullable<Formed["held"]>): string =>
  entries.some((e) => (symmetryCounted(e) ?? 1) > 1 && held(e) === "its own") ? " \u00b7 G's symmetry number not stated: taken as each conformer's own" : "";
