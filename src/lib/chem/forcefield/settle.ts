/**
 * A molecule brought to its lowest energy from where it is, in any field, with what is asked of it held (./restraints): the minimiser
 * (./lbfgs) given the atoms that may move, and what a chemist should know of the answer said with it. What a field cannot see - whether
 * each centre and double bond is still the one it was - is ./stereoKept's.
 */
import { lowest, type Energy, type Limits, type Why } from "./lbfgs";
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
  /** All its atoms lie in one plane, as they did at the start: no force leads out of one, so it may be the top of a pass and no minimum. */
  flat: boolean;
};

/** Two atoms nearer than this are on one place: which way they would part is not known. */
const ONE_PLACE = 1e-6;
/** Atoms within this of one plane lie in it. */
const IN_PLANE = 1e-6;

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
  const end = lowest(
    (x, g) => {
      put(x);
      const energy = field(whole, pull);
      const both = energy + heldEnergy(held, whole, pull);
      for (let k = 0; k < free.length; k++) g[k] = pull[free[k]];
      return both;
    },
    Float64Array.from(free, (i) => places[i]),
    limits,
  );
  put(end.x);
  const { gradient, why, steps, calls } = end;
  return { places: whole, energy: field(whole, pull), gradient, why, steps, calls: calls + 1, missed: missedAt(held, whole), flat: inPlane(places) && inPlane(whole) };
}

/** The first two atoms on one place, if any are. */
function onOnePlace(x: Float64Array): [number, number] | null {
  for (let i = 0; i < x.length; i += 3) for (let j = 0; j < i; j += 3) if (Math.abs(x[i] - x[j]) < ONE_PLACE && Math.abs(x[i + 1] - x[j + 1]) < ONE_PLACE && Math.abs(x[i + 2] - x[j + 2]) < ONE_PLACE) return [j / 3, i / 3];
  return null;
}

/** Whether four atoms or more all lie in one plane: that of the first, the one farthest from it, and the one farthest from their line. */
function inPlane(x: Float64Array): boolean {
  if (x.length < 12) return false;
  const from = (i: number) => [x[i] - x[0], x[i + 1] - x[1], x[i + 2] - x[2]];
  const cross = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  let line = [0, 0, 0];
  let normal = [0, 0, 0];
  for (let i = 3; i < x.length; i += 3) if (dot(from(i), from(i)) > dot(line, line)) line = from(i);
  for (let i = 3; i < x.length; i += 3) {
    const over = cross(line, from(i));
    if (dot(over, over) > dot(normal, normal)) normal = over;
  }
  const size = Math.sqrt(dot(normal, normal));
  for (let i = 3; i < x.length; i += 3) if (Math.abs(dot(normal, from(i))) > IN_PLANE * size) return false;
  return true;
}
