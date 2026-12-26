/**
 * The molecules in 3D of a set that holds structures drawn as well: a step
 * it is wired into works on the drawings alone (entries `holdsOf`), and its
 * line names each of them as not taken, never passed over unsaid
 * (docs/WORKFLOWS.md, *A set of drawings and molecules in 3D*). *Check
 * structures* checks them all the same, each by its own atoms and bonds, and
 * says what it found; they stay in the set they are in.
 */
import { electronsOf } from "../../../../lib/chem/electrons";
import { overBonded } from "../../../../lib/chem/perception/overBonded";
import type { Molecule3D, WorkflowStep } from "../store/types";
import { checked, CHECKS, type Check, type ReadAtom, type ReadStructure } from "./checkStructures";
import { stepValues } from "./doers";
import { nameOf, notDescribedWhy } from "./entries";

/** How many molecules in 3D a step's line names, the rest counted. */
const NAMED = 5;

/** A molecule in 3D as the checks read a structure (checkStructures `readOf`), by its own atoms and bonds: no hydrogen counted that is no atom of it. */
export function readOf3d(m: Pick<Molecule3D, "atoms" | "bonds">): ReadStructure {
  const atoms = m.atoms.map(({ el, charge, radical }) => ({ el, hs: 0, ...(charge ? { charge } : {}), ...(radical ? { radical } : {}) }));
  const bonds = m.bonds.map(({ a1, a2, order }) => ({ a: a1, b: a2, order }));
  const said = (i: number): ReadAtom => ({ el: atoms[i].el, charge: atoms[i].charge ?? 0 });
  const pieces = electronsOf(atoms, bonds);
  return {
    parts: pieces.length,
    over: [...overBonded(atoms, bonds).keys()].map(said),
    pieces: pieces.map(({ atoms: own, unpaired, either, beyond, ...p }) => ({ ...p, atoms: own.map(said), unpaired: unpaired.map(said), either: either.map(said), beyond: beyond.map(said) })),
  };
}

/** What the checks not kept find in a molecule in 3D, in words - or why it was not checked: no atoms, or its bond orders or hydrogens not in its file. */
export function foundIn3d(m: Molecule3D, keep: ReadonlySet<Check>): string {
  const not = m.atoms.length ? notDescribedWhy(m) : "it has no atoms";
  if (not) return `not checked: ${not}`;
  const a = checked(readOf3d(m), keep);
  if ("aside" in a) return a.aside.replace("the drawing does not say", "its bonds do not say");
  if (a.odd) return `an odd number of electrons (${a.odd.join(", ")})`;
  return a.untold ? `not checked for radicals (${a.untold.join(", ")})` : "nothing found";
}

/**
 * What a step's line says of the molecules in 3D beside the structures drawn it worked on, each by its name, else its place among them:
 * "2 in 3D not taken beside drawings: aspirin, ferrocene"; of *Check structures*, what it found in each, those with something found first.
 */
export function beside3dSaid(step: Pick<WorkflowStep, "kind" | "by" | "options">, molecules: readonly Molecule3D[]): string | null {
  if (!molecules.length) return null;
  const names = molecules.map((m, i) => nameOf(m) || `molecule ${i + 1}`);
  const more = names.length > NAMED ? ` and ${names.length - NAMED} more` : "";
  if (step.kind !== "check-structures") return `${names.length} in 3D not taken beside drawings: ${names.slice(0, NAMED).join(", ")}${more}`;
  const own = stepValues(step);
  const keep = new Set(CHECKS.filter((k) => own[k] === "keep"));
  const each = molecules.map((m, i) => ({ name: names[i], found: foundIn3d(m, keep) }));
  const clear = ({ found }: { found: string }) => found === "nothing found";
  const first = [...each.filter((e) => !clear(e)), ...each.filter(clear)];
  return `${names.length} in 3D checked by ${names.length === 1 ? "its" : "their"} own bonds and left in the set: ${first.slice(0, NAMED).map((e) => `${e.name}, ${e.found}`).join("; ")}${more}`;
}
