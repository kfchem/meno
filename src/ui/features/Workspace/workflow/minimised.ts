/**
 * *Minimise with restraints* done by Meno itself: what its workers are asked of an entry (lib/calc/minimisers), and the entry they make -
 * its places, its energy without the restraints', how far each kind was missed - or why it goes out of *Failed*: a molecule the force
 * field has no numbers for, one not at rest in the steps given, one whose stereochemistry is no longer what it was.
 */
import type { MinimiseAsked, MinimiseSaid } from "../../../../lib/calc/minimiseWork";
import type { ReaderOutput } from "../../../../lib/calc/output";
import type { Changed } from "../../../../lib/chem/forcefield/stereoKept";
import type { Restraint } from "../../../../lib/entry";
import type { OptionValues } from "../../../../lib/options";
import { factor } from "../../../../lib/units";
import { doersAdded, kindsOf, MENO } from "./doers";
import type { SetEntry } from "./entries";
import type { Failure } from "./failures";
import { isFailure, pluginEntry, workedOf, type CarriedRows } from "./programs";
import type { Worked } from "./run";

const HARTREES = factor("kcal/mol", "Eh");

const fieldOf = (v: OptionValues) => (v.field === "MMFF94s" ? "MMFF94s" : "MMFF94");

/** What is asked of an entry held by `rows`, with the step's options. */
export function minimiseAskedOf(e: SetEntry, rows: readonly Restraint[], v: OptionValues): MinimiseAsked {
  const start = v.start === "first" ? pluginEntry(e).start : undefined;
  return {
    atoms: e.atoms.map(({ el, charge, radical }) => ({ el, ...(charge ? { charge } : {}), ...(radical ? { radical } : {}) })),
    bonds: e.bonds.map(({ a1, a2, order }) => ({ a1, a2, order })),
    xyz: e.xyz,
    ...(start ? { start } : {}),
    restraints: rows,
    field: fieldOf(v),
    steps: Number(v.steps),
  };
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

/** What Meno's minimisation made of an entry, as any program's result of the step is taken in (programs `workedOf`); or why it made nothing of it. */
export function minimisedOf(e: SetEntry, said: MinimiseSaid | Error, rows: readonly Restraint[] | undefined, v: OptionValues, restrained: boolean | CarriedRows): Worked | Failure {
  const field = fieldOf(v);
  if (said instanceof Error) return { kind: "failed", why: said.message };
  if ("refused" in said) {
    const names = said.atoms.map((i) => `${e.atoms[i].el}${i + 1}`);
    // (its atoms named, and who else does the step here: a step of theirs may take what this one's Failed holds)
    const others = names.length ? doersAdded().filter((d) => d.id !== MENO.id && kindsOf(d.id).includes("minimise")).map((d) => d.name) : [];
    return { kind: "refused", why: `${said.refused.join(" ").replace(/\.$/, "")}${names.length ? ` (${names.join(", ")})` : ""}${others.length ? `; wire Failed into a step of ${others.join(" or ")} to try it there` : ""}` };
  }
  if (said.why === "no energy") return { kind: "failed", why: `${field} has no energy for it where its atoms are` };
  const { missed } = said;
  const out: ReaderOutput = {
    schema: 1,
    program: "Meno",
    method: `${field}${rows?.length ? ", restrained" : ""}`,
    atoms: e.atoms.map((a) => a.el),
    frames: [said.xyz],
    energies: [said.energy * HARTREES],
    optimised: said.why === "arrived",
    results: [
      ...(missed.distance != null ? [{ id: "restraint-distance-missed", on: "molecule", group: "Restraints", label: "Largest distance miss", value: missed.distance, quantity: "length" }] : []),
      ...(missed.dihedral != null ? [{ id: "restraint-torsion-missed", on: "molecule", group: "Restraints", label: "Largest torsion miss", value: missed.dihedral, quantity: "angle" }] : []),
      ...(said.byRule ? [{ id: "field-by-rule", on: "molecule", group: "Force field", label: `Numbers made by ${field}'s own rules`, value: said.byRule, quantity: "number", digits: 0 }] : []),
    ],
  } as ReaderOutput;
  const made = workedOf("minimise", e, out, [], undefined, [], restrained);
  if (isFailure(made)) return made;
  if (said.changed.length) return { ...made, failed: { kind: "failed", why: changedSaid(said.changed, e.atoms) } };
  return made.failed && said.why === "stuck" ? { ...made, failed: { ...made.failed, why: "No lower energy was found, though it is not at rest" } } : made;
}
