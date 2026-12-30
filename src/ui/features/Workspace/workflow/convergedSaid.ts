/** What a geometry that converged is said to be, and what it was held at, in words: asked by what runs steps and what draws them. That it did, as an entry keeps it, is in `converged`. */
import { geometryKey, type Restraint } from "../../../../lib/entry";
import { numberText } from "../../../../lib/calc/results";
import { restraintSaid } from "../../../../lib/steps/restraints";
import type { ConvergedHow, Converged } from "./converged";

/** What a run that converged held, as its step's line says it, of those it gave: "with restraints held" where any held a row exactly, else "with atoms held" where any held atoms - as their `converged` says it; none where none held anything. */
export function heldSaid(given: readonly { converged?: Converged }[]): string | null {
  const hows = given.map((g) => g.converged?.how ?? "");
  return (["with restraints held", "with atoms held"] as const).find((held) => hows.some((h) => h.endsWith(held))) ?? null;
}

/** A run's ending converged at `xyz`, as `how` says: the atoms it held (`held`) and the rows it held exactly (`rows`) with it, where any. */
export const convergedAt = (how: ConvergedHow, xyz: readonly number[], held?: readonly number[], rows?: readonly Restraint[]): Converged => ({
  how,
  geometry: geometryKey(xyz),
  ...(held?.length ? { held: [...held] } : {}),
  ...(rows?.length ? { rows: rows.map((r) => ({ ...r, atoms: [...r.atoms] })) } : {}),
});

/** Whether a run converged holding anything - atoms where they stood (`held`), or a distance or dihedral exactly (`rows`): no stationary point, its energy and frequencies of none. */
export const heldAt = (c: Converged | undefined): boolean => !!c?.held?.length || !!c?.rows?.length;

/** A restraint with its value, as a table's cell says it: "distance 1-2 at 1.5 Å", "torsion 1-2-3-4 at −60°"; atoms fixed, "atoms fixed 1, 4". */
export const rowAtSaid = (r: Restraint): string => (r.value == null ? restraintSaid(r) : `${restraintSaid(r)} at ${numberText(r.value)}${r.kind === "distance" ? " \u00c5" : "\u00b0"}`);

/** A row held exactly, as said where it is refused: "distance 1-2 held at 1.5 Å", "torsion 1-2-3-4 held at -60°". */
const rowHeldSaid = (r: Restraint) => `${restraintSaid(r)} held at ${r.value}${r.kind === "distance" ? " \u00c5" : "\u00b0"}`;

/** What a run held as it converged, for a table's cell: "distance 1-2 at 1.5 Å; atoms 1, 4" - its rows held exactly, and the atoms it held where they stood, from 1; none where it held nothing. */
export function heldList(c: Converged | undefined): string | null {
  const atoms = c?.held?.length ? [`${c.held.length === 1 ? "atom" : "atoms"} ${c.held.map((a) => a + 1).join(", ")}`] : [];
  return [...(c?.rows ?? []).map(rowAtSaid), ...atoms].join("; ") || null;
}

/** Why a step that takes a stationary point refuses an entry optimised holding anything (`heldAt`): what, atoms from 1, and what to do; none where it was not. */
export function heldWhy(c: Converged | undefined): string | null {
  const held = c?.held ?? [];
  const rows = c?.rows ?? [];
  if (!held.length && !rows.length) return null;
  const atoms = held.length ? `${held.length === 1 ? "atom" : "atoms"} ${held.map((a) => a + 1).join(", ")} held where ${held.length === 1 ? "it" : "they"} stood` : null;
  const one = held.length + rows.length === 1;
  return `Optimised with ${[...rows.map(rowHeldSaid), ...(atoms ? [atoms] : [])].join(" and ")}: no stationary point - optimise it free of ${one ? "it" : "them"} first`;
}
