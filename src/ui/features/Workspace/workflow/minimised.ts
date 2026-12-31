/**
 * *Minimise with restraints* done by Meno itself: what its workers are asked of an entry (lib/calc/minimisers), and the entry they make -
 * its places, its energy without the restraints', how far each kind was missed, and, where the force field chosen has no numbers for it, that
 * UFF did it and why - or why it goes out of *Failed*: what is no structure, one not at rest in the steps given, one whose stereochemistry
 * is no longer what it was.
 */
import type { MinimiseAsked, MinimiseSaid } from "../../../../lib/calc/minimiseWork";
import type { ReaderOutput } from "../../../../lib/calc/output";
import type { Refused } from "../../../../lib/chem/forcefield/field";
import type { FieldName } from "../../../../lib/chem/forcefield/fieldFor";
import type { Changed } from "../../../../lib/chem/forcefield/stereoKept";
import type { Restraint } from "../../../../lib/entry";
import type { OptionValues } from "../../../../lib/options";
import { factor } from "../../../../lib/units";
import type { SetEntry } from "./entries";
import type { Failure } from "./failures";
import { isFailure, pluginEntry, workedOf, type CarriedRows } from "./programs";
import type { Worked } from "./run";
import { FIELDS } from "./minimiseOptions";

const HARTREES = factor("kcal/mol", "Eh");

const fieldOf = (v: OptionValues): FieldName => FIELDS.find((f) => f === v.field) ?? FIELDS[0];

/** What is asked of an entry held by `rows`, with the step's options. */
export function minimiseAskedOf(e: SetEntry, rows: readonly Restraint[], v: OptionValues): MinimiseAsked {
  const start = v.start === "first" ? pluginEntry(e).start : undefined;
  return {
    atoms: e.atoms.map(({ el, charge, radical }) => ({ el, ...(charge ? { charge } : {}), ...(radical ? { radical } : {}) })),
    bonds: e.bonds.map(({ a1, a2, order }) => ({ a1, a2, order })),
    ...(e.keep?.centres?.length ? { centres: e.keep.centres } : {}),
    xyz: e.xyz,
    ...(start ? { start } : {}),
    restraints: rows,
    field: fieldOf(v),
    steps: Number(v.steps),
  };
}

/** The most atoms named one by one, the rest counted. */
const ATOMS_NAMED = 6;
const named = (atoms: readonly number[], of: SetEntry["atoms"]) => {
  const more = atoms.length - ATOMS_NAMED;
  return atoms.length ? ` (${atoms.slice(0, ATOMS_NAMED).map((i) => `${of[i].el}${i + 1}`).join(", ")}${more > 0 ? ` and ${more} more` : ""})` : "";
};
const unended = (sentence: string) => sentence.replace(/\.$/, "");

/** Whether an entry was done by UFF though another field was chosen. */
export const byUff = (said: MinimiseSaid | Error): boolean => !(said instanceof Error) && "instead" in said;
/** How many of a step's `total` entries were, as its line says it: "1 by UFF"; none, nothing. */
export const byUffSaid = (n: number, total: number): string[] => (n ? [total === 1 ? "by UFF" : `${n} by UFF`] : []);
/** Why, in a sentence, of the many reasons there may be the shortest: that of an element the field has nothing for at all, where there is one, and not those of the atoms beside it. */
function insteadSaid({ refused, each }: Refused, atoms: SetEntry["atoms"]): string {
  const k = refused.reduce((least, why, i) => (why.length < refused[least].length ? i : least), 0);
  return `UFF: ${unended(refused[k])}${named(each?.[k] ?? [], atoms)}`;
}

/** Each centre and double bond that is no longer as it came, in words, by its atoms: never by a descriptor nobody asked for. */
export function changedSaid(changed: readonly Changed[], atoms: SetEntry["atoms"]): string {
  const name = (i: number) => `${atoms[i].el}${i + 1}`;
  const each = changed.map(({ unit, atoms: [a, b], now }) => {
    const other = now === "other";
    if (unit === "centre") return `the centre ${name(a)} ${other ? "is turned inside out" : "is flat"}`;
    const between = `${name(a)} ${unit === "double bond" ? "and" : "to"} ${name(b)}`;
    if (unit === "allene") return `the allene ${between} ${other ? "is turned to its mirror image" : "has its ends in one plane"}`;
    return `the double bond${unit === "double bond" ? " between" : "s from"} ${between} ${unit === "double bond" ? "is" : "are"} turned ${other ? "over" : "half way"}`;
  });
  return `Its stereochemistry changed: ${each.join(", ")}`;
}

/** An entry with a row more to how it was made. */
const withHow = (w: Worked, row: { label: string; text: string }): Worked => ({ ...w, keep: { ...w.keep, made: { ...w.keep?.made, how: [...(w.keep?.made?.how ?? []), row] } } });

/** What Meno's minimisation made of an entry, as any program's result of the step is taken in (programs `workedOf`); or why it made nothing of it. */
export function minimisedOf(e: SetEntry, said: MinimiseSaid | Error, rows: readonly Restraint[] | undefined, v: OptionValues, restrained: boolean | CarriedRows): Worked | Failure {
  if (said instanceof Error) return { kind: "failed", why: said.message };
  if ("refused" in said) return { kind: "refused", why: `${unended(said.refused.join(" "))}${named(said.atoms, e.atoms)}` };
  const { used, instead, missed } = said;
  if (said.why === "no energy") return { kind: "failed", why: `${used} has no energy for it where its atoms are` };
  const out: ReaderOutput = {
    schema: 1,
    program: "Meno",
    method: `${used}${rows?.length ? ", restrained" : ""}`,
    atoms: e.atoms.map((a) => a.el),
    frames: [said.xyz],
    energies: [said.energy * HARTREES],
    optimised: said.why === "arrived",
    results: [
      ...(missed.distance != null ? [{ id: "restraint-distance-missed", on: "molecule", group: "Restraints", label: "Largest distance miss", value: missed.distance, quantity: "length" }] : []),
      ...(missed.dihedral != null ? [{ id: "restraint-torsion-missed", on: "molecule", group: "Restraints", label: "Largest torsion miss", value: missed.dihedral, quantity: "angle" }] : []),
      ...(said.byRule ? [{ id: "field-by-rule", on: "molecule", group: "Force field", label: `Numbers made by ${used}'s own rules`, value: said.byRule, quantity: "number", digits: 0 }] : []),
    ],
  } as ReaderOutput;
  const worked = workedOf("minimise", e, out, [], undefined, [], restrained);
  if (isFailure(worked)) return worked;
  const made = instead ? withHow(worked, { label: "Force field", text: insteadSaid(instead, e.atoms) }) : worked;
  if (said.changed.length) return { ...made, failed: { kind: "failed", why: changedSaid(said.changed, e.atoms) } };
  return made.failed && said.why === "stuck" ? { ...made, failed: { ...made.failed, why: "No lower energy was found, though it is not at rest" } } : made;
}
