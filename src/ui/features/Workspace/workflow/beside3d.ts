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
import { LEFT_WITH } from "../../../../lib/whyCounted";
import type { Molecule3D, WorkflowStep } from "../store/types";
import { checked, CHECKS, type Check, type ReadAtom, type ReadStructure } from "./checkStructures";
import { stepValues } from "./doers";
import { nameOf } from "./entries";
import { notDescribedWhy } from "./entriesMade";

/** How many molecules in 3D a step's line names, the rest counted. */
const NAMED = 5;
/** How many its line's tip names. */
const TIP_NAMED = 30;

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
 * "2 in 3D not taken beside drawings: aspirin, ferrocene"; of *Check structures*, what it found, each with something found by name,
 * with what, those with nothing counted: "3 in 3D checked and left in the set: salt, 2 parts; nothing found in 2", "2 in 3D: nothing
 * found" - a line its card holds whole. The names of those with nothing are in its tip (`clear3dNamed`).
 */
export function beside3dSaid(step: Pick<WorkflowStep, "kind" | "by" | "options">, molecules: readonly Molecule3D[]): string | null {
  if (!molecules.length) return null;
  if (step.kind !== "check-structures") return `${molecules.length} in 3D not taken beside drawings: ${listed(molecules.map(called), ", ", NAMED)}`;
  const { some, clear } = checked3d(step, molecules);
  if (!some.length) return `${clear.length} in 3D: nothing found`;
  return `${molecules.length} in 3D checked and ${LEFT_WITH}${listed(some.map((e) => `${e.name}, ${e.found}`), "; ", NAMED)}${clear.length ? `; nothing found in ${clear.length}` : ""}`;
}

/** The molecules in 3D *Check structures* found nothing in, by name, for its line's tip (`StepRan.named`): "Checked in 3D and left in the set, nothing found: aspirin, ferrocene". Null of any other step, and where there is none. */
export function clear3dNamed(step: Pick<WorkflowStep, "kind" | "by" | "options">, molecules: readonly Molecule3D[]): string | null {
  const clear = step.kind === "check-structures" ? checked3d(step, molecules).clear : [];
  return clear.length ? `Checked in 3D and left in the set, nothing found: ${listed(clear.map((e) => e.name), ", ", TIP_NAMED)}` : null;
}

const called = (m: Molecule3D, i: number): string => nameOf(m) || `molecule ${i + 1}`;
const listed = (said: readonly string[], by: string, most: number): string => `${said.slice(0, most).join(by)}${said.length > most ? ` and ${said.length - most} more` : ""}`;

/** Each molecule in 3D by name with what the step's checks found in it: those with something, and those with nothing. */
function checked3d(step: Pick<WorkflowStep, "kind" | "by" | "options">, molecules: readonly Molecule3D[]) {
  const own = stepValues(step);
  const keep = new Set(CHECKS.filter((k) => own[k] === "keep"));
  const each = molecules.map((m, i) => ({ name: called(m, i), found: foundIn3d(m, keep) }));
  return { some: each.filter((e) => e.found !== "nothing found"), clear: each.filter((e) => e.found === "nothing found") };
}
