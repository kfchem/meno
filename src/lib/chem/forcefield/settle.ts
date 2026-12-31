/**
 * A molecule brought to its lowest energy from where it is, in any field, with what is asked of it held (./restraints): the minimiser
 * (./lbfgs) given the atoms that may move, and what a chemist should know of the answer said with it. What a field cannot see - whether
 * each centre and double bond is still the one it was - is ./stereoKept's.
 */
import { GRADIENT, lowest, type Energy, type Limits, type Why } from "./lbfgs";
import { heldEnergy, heldOf, missedAt, type Missed, type Restraint } from "./restraints";

export type Settled = {
  /** The places reached; fixed atoms' to the last bit as given. */
  places: Float64Array;
  /** The field's own energy there (kcal/mol), the restraints' not in it. With restraints it may be above the start's; the two together never are. */
  energy: number;
  /** The largest part of the gradient left, restraints and all, on the atoms that may move. */
  gradient: number;
  why: Why;
  steps: number;
  calls: number;
  missed: Missed;
};

/** Two atoms nearer than this are on one place: which way they would part is not known. */
const ONE_PLACE = 1e-6;
/**
 * The farthest a coordinate is moved before the first step, in angstroms. No force leads out of a perfect symmetry - a flat molecule's
 * plane, a chain exactly anti, three atoms in line - so one given as such would come to rest at the top of a pass. Moved by so little, each
 * by its own share and the same every time, it comes back where the symmetry is a minimum's and leaves it where it is not.
 */
const NUDGE = 1e-3;
/** The golden ratio's fraction: its multiples' fractions are spread evenly and repeat no pattern. */
const SPREAD = 0.6180339887498949;

/** The molecule at `places` (three for each atom, left as they are) at its lowest energy near there; or, in words, why it cannot be brought to one. */
export function settled(field: Energy, places: Float64Array, { restraints = [], ...limits }: Limits & { restraints?: readonly Restraint[] } = {}): Settled | { refused: readonly string[] } {
  const n = places.length / 3;
  const held = heldOf(restraints, n);
  if ("refused" in held) return held;
  const together = onOnePlace(places);
  if (together) return { refused: [`Atoms ${together[0] + 1} and ${together[1] + 1} are on one place`] };
  const free = Int32Array.from(places.keys()).filter((i) => !held.fixed.has(Math.floor(i / 3)));
  const [whole, pull] = [places.slice(), new Float64Array(places.length)];
  const put = (x: Float64Array) => {
    for (let k = 0; k < free.length; k++) whole[free[k]] = x[k];
  };
  const both = (x: Float64Array, g: Float64Array) => {
    put(x);
    const energy = field(whole, pull) + heldEnergy(held, whole, pull);
    for (let k = 0; k < free.length; k++) g[k] = pull[free[k]];
    return energy;
  };
  const start = Float64Array.from(free, (i) => places[i]);
  const g = new Float64Array(free.length);
  const given = both(start, g);
  const rest = g.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
  const end = lowest(both, Number.isFinite(given) ? start.map((v, k) => v + NUDGE * (2 * (((k + 1) * SPREAD) % 1) - 1)) : start, limits);
  // (no lower than what was given, as where that was at rest already: given back as it was)
  const back = end.energy >= given;
  put(back ? start : end.x);
  return { places: whole, energy: field(whole, pull), gradient: back ? rest : end.gradient, why: back && rest <= (limits.gradient ?? GRADIENT) ? "arrived" : end.why, steps: end.steps, calls: end.calls + 2, missed: missedAt(held, whole) };
}

/** The first two atoms on one place, if any are. */
function onOnePlace(x: Float64Array): [number, number] | null {
  for (let i = 0; i < x.length; i += 3) for (let j = 0; j < i; j += 3) if (Math.abs(x[i] - x[j]) < ONE_PLACE && Math.abs(x[i + 1] - x[j + 1]) < ONE_PLACE && Math.abs(x[i + 2] - x[j + 2]) < ONE_PLACE) return [j / 3, i / 3];
  return null;
}
