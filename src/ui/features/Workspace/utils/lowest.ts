/**
 * The lowest a conformer's energy is told from (docs/WORKFLOWS.md, *One
 * lowest*): what its chip and its bars, its set's table, the energies copied
 * and a conversation each say an energy above is above - here alone.
 *
 * Of a whole set, the lowest of its own conformers that finished. Where a
 * step has split a compound's conformers between two sets, the lowest before
 * the split in both (the maintainer, 2026-12-26: a set told from its own
 * would read 0.00 for a conformer that lies above another): so that lowest is
 * kept with each part (Molecule3D `zero`) - its energy, which conformer it
 * is, and what worked it out - and is used only of energies the same thing
 * worked out. A step that works out new energies keeps none of it.
 */
import { levelOf } from "../../../../lib/calc/output";
import type { Molecule3D } from "../store/types";

/** The lowest of a compound's conformers: its energy, in hartrees, its number among them where that is one of theirs still, and what worked it out (`energiesFrom`). */
export type Lowest = { energy: number; number?: number; by: string };

/**
 * What worked a molecule's energies out, in the words of what did: its
 * calculation's program, with its version, and level - not its job or its
 * state, which are not how - or the plugin's that made it; "" where nothing
 * says. One rule for the set's table (*From*), its summary's chart, which
 * sets energies against one another only where this is the same, and the
 * lowest they are told from: two versions of a program are two, as provenance.
 */
export function energiesFrom(m: Pick<Molecule3D, "calc" | "energies" | "made">): string {
  const c = m.energies?.length && (m.calc?.program || m.calc?.method) ? m.calc : undefined;
  if (!c) return m.made?.energies ?? "";
  return [[c.program, c.version].filter(Boolean).join(" "), levelOf(c)].filter(Boolean).join(" \u00b7 ");
}

type Told = Pick<Molecule3D, "energies" | "failed" | "marksUnread" | "calc" | "made" | "numbers" | "zero" | "partOf">;

/** The lowest of a molecule's own frames, of those that finished with an energy; none, where none did, or which did is not known. */
export function ownLowest(m: Told): Lowest | undefined {
  const { energies, failed } = m;
  if (!energies || m.marksUnread || (failed && failed.length !== energies.length)) return undefined;
  const at = energies.reduce((lo, e, k) => (Number.isFinite(e) && !failed?.[k] && (lo < 0 || e < energies[lo]) ? k : lo), -1);
  return at < 0 ? undefined : { energy: energies[at], number: m.numbers?.length === energies.length ? m.numbers[at] : at + 1, by: energiesFrom(m) };
}

/** The lowest kept with a molecule, where what worked its energies out worked that one out too. */
const keptLowest = (m: Told): Lowest | undefined => (m.zero && m.zero.by === energiesFrom(m) ? m.zero : undefined);

/** The lowest a molecule's energies are told from where it is not one of its own frames: the one kept with it, below them all. */
export function lowestElsewhere(m: Told): Lowest | undefined {
  const kept = keptLowest(m);
  const own = kept && ownLowest(m);
  return own && own.energy <= kept.energy ? undefined : kept;
}

/** The lowest of a molecule's compound: kept with it, or its own; none of a part of its conformers that says none (`partOf`), whose lowest may not be among them. */
export const lowestKnown = (m: Told): Lowest | undefined => (m.partOf && !keptLowest(m) ? undefined : (lowestElsewhere(m) ?? ownLowest(m)));

/** Which lowest that is, after "the lowest", where it is none of those shown: "#10, not among these". */
export const elsewhereSaid = ({ number }: Pick<Lowest, "number">): string => `${number != null ? `#${number}, ` : ""}not among these`;

/** The lowest of several, each worked out by `by`: the first of two alike; none of none. */
export const lowestOf = (all: readonly (Lowest | undefined)[], by: string): Lowest | undefined =>
  all.reduce<Lowest | undefined>((lo, z) => (z && z.by === by && (!lo || z.energy < lo.energy) ? z : lo), undefined);

/**
 * What is kept with a set made of these conformers, each with the lowest it
 * came told from (`zero`), their energies worked out by `by`: the lowest of
 * those, where the set is a part of its compound's conformers and each of
 * them says one - or where it is below all of the set's own. Nothing else is
 * kept: of a whole set its own conformers say it.
 */
export function lowestKept(of: readonly { energy?: number; failed?: unknown; zero?: Lowest; partOf?: true }[], by: string): Lowest | undefined {
  const lowest = lowestOf(of.map((e) => e.zero), by);
  if (!lowest) return undefined;
  if (of.some((e) => e.partOf)) return of.every((e) => e.zero?.by === by) ? lowest : undefined;
  return of.some((e) => !e.failed && e.energy != null && e.energy <= lowest.energy) ? undefined : lowest;
}
