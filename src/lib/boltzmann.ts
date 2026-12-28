/**
 * Meno's one Boltzmann distribution (docs/WORKFLOWS-FOUNDATION.md, PR 1):
 * what the 3D view's shares and the *Populations* step both take, so that a
 * set's shares are the same wherever they are shown or worked out.
 *
 * And the one rule for how much a conformer counts beside its energy
 * (docs/WORKFLOWS.md, *How much a conformer counts*): `weightsOf`. A
 * molecule's rotational partition function is that of its atoms told apart,
 * divided by its rotational symmetry number (D. A. McQuarrie, Statistical
 * Mechanics, University Science Books, 2000, chapter 8). Two conformers of
 * one compound have the same atoms, so the one that can be turned to lie as
 * it lay in s ways counts 1/s: pentane's chain bent at one end, which has no
 * symmetry, twice what the straight one does, which has two.
 */
import { GAS_CONSTANT_HARTREE } from "./units";

/** What a conformer counts beside its energy. */
export type Formed = {
  /** How many conformers it stands for: 1, or 2 where its mirror image is counted in - or how many forms of it its search counted, which stand as they are. One where not said. */
  count?: number;
  /** In how many ways it lies on itself, turned alone. Not given where it cannot be told, or where its count is its search's own, which has it in it already. */
  symmetryNumber?: number;
  /** The symmetry number its energy was worked out with, and so has in it: none, 1 - an electronic energy, a force field's, an enthalpy; a free energy's, the one its program used; "its own", where the free energy does not say which - or "its forms", where every form of it is counted in the value already, as in an ensemble's: it counts once, whatever its count and its number. */
  held?: number | "its own" | "its forms";
};

/**
 * How much each of a compound's conformers counts beside exp(-E/RT): count x
 * held / symmetryNumber, so that a symmetry number comes in once, whether or
 * not the energy has it already. Their counts alone, where the symmetry
 * number of any of them is not given: some with theirs and some without would
 * be weighed by two measures.
 */
export function weightsOf(of: readonly Formed[]): number[] {
  const counts = of.map((f) => (f.held === "its forms" ? 1 : (f.count ?? 1)));
  if (of.some((f) => f.symmetryNumber == null)) return counts;
  return of.map((f, i) => (f.held === "its own" || f.held === "its forms" ? counts[i] : (counts[i] * (f.held ?? 1)) / f.symmetryNumber!));
}

const divisor = (a: number, b: number): number => (b ? divisor(b, a % b) : a);

/** How many forms each of a compound's conformers has beside the others, in the smallest whole numbers (`weightsOf`, whatever their energies hold): pentane's four 1, 4, 2 and 2, cyclohexane's chair 1 and its twist-boat 3. */
export function formsOf(of: readonly Omit<Formed, "held">[]): number[] {
  const all = of.every((f) => f.symmetryNumber != null) ? of.reduce((m, f) => (m * f.symmetryNumber!) / divisor(m, f.symmetryNumber!), 1) : 1;
  const whole = weightsOf(of).map((w) => Math.round(w * all));
  const most = whole.reduce(divisor, 0) || 1;
  return whole.map((w) => w / most);
}

/**
 * Boltzmann populations at `kelvin`, from energies in hartrees: each weighed
 * by how much it counts (`weightsOf`) where that is given for each; a list of
 * another length is none at all, never read in part. The shares add up to
 * one.
 */
export function boltzmann(energies: readonly number[], kelvin: number, weights?: readonly number[]): number[] {
  if (!energies.length) return [];
  let lowest = energies[0];
  for (const e of energies) if (e < lowest) lowest = e;
  const counted = weights?.length === energies.length ? weights : undefined;
  const w = energies.map((e, i) => (counted ? counted[i] : 1) * Math.exp(-(e - lowest) / (GAS_CONSTANT_HARTREE * kelvin)));
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / sum);
}
