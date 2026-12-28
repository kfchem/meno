/** Which molecules in 3D go together, by the superposition they stand in (./superposition3d gives it on): asked of their ids alone, nothing in 3D worked out. */
import type { Molecule3D } from "../store/types";

/** Molecules by id, and with each that is one of a superposition all of that superposition: what moves, turns and is magnified together. */
export function wholesOf(molecules: readonly Pick<Molecule3D, "id" | "superposed">[], ids: Iterable<number>): number[] {
  const asked = new Set(ids);
  const of = new Set(molecules.flatMap((m) => (m.superposed && asked.has(m.id) ? [m.superposed.id] : [])));
  if (!of.size) return [...asked];
  const there = molecules.filter((m) => asked.has(m.id) || (m.superposed && of.has(m.superposed.id))).map((m) => m.id);
  return [...there, ...[...asked].filter((id) => !there.includes(id))];
}
