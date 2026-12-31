/**
 * The Universal Force Field for a molecule (../field): its atom types and bond orders (./types), each term's numbers (./parameters), and
 * the terms themselves (./terms). No charges: the field was fitted without them, and names a way to have them that is another paper's.
 */
import type { FieldMolecule, ForceField, Refused } from "../field";
import { ELECTRONEGATIVITY } from "./electronegativities";
import { uffParameters, type Lengths } from "./parameters";
import { angleEnergy, bondEnergy, centreEnergy, contactEnergy, freeEnergy, inversionEnergy, torsionEnergy } from "./terms";
import { uffTypes } from "./types";

export type UffTerm = "bonds" | "angles" | "torsions" | "inversions" | "van der Waals";

export type UffOptions = {
  /** What bond lengths are corrected by (eV, by element); those in print where not given. */
  electronegativity?: Readonly<Record<string, number>>;
  /** How long a bond is that the paper's numbers do not give, a metal's above all. */
  lengths?: Lengths;
};

/** The field for `molecule`; or why it cannot be made, which is only where it is no structure. */
export function uff(molecule: FieldMolecule, { electronegativity = ELECTRONEGATIVITY, lengths }: UffOptions = {}): ForceField<UffTerm> | Refused {
  const typed = uffTypes(molecule);
  if ("refused" in typed) return typed;
  const { bonds, angles, free, torsions, inversions, centres, told } = uffParameters(molecule, typed, electronegativity, lengths);
  const { types } = typed;
  const stars = new Set(centres.map((c) => c.star));
  const middles = centres.map((c) => ({ star: 3 * c.star, atoms: c.atoms.map((i) => 3 * i), constant: c.constant }));

  const offsets = (terms: readonly { atoms: readonly number[] }[]) => Int32Array.from(terms.flatMap((t) => t.atoms.map((i) => 3 * i)));
  const stretches = { at: offsets(bonds), of: Float64Array.from(bonds.flatMap((b) => [b.constant / 2, b.length])) };
  const bends = { at: offsets(angles), of: Float64Array.from(angles.flatMap((a) => a.form.map((c) => a.constant * c))) };
  const places = free.map((f) => ({ ...f, centre: 3 * f.centre, atoms: f.atoms.map((i) => 3 * i) }));
  const turns = { at: offsets(torsions), of: Float64Array.from(torsions.flatMap((t) => [t.barrier / 2, t.best, t.fold])) };
  const flips = { at: offsets(inversions), of: Float64Array.from(inversions.flatMap(({ constant, c0, c1, c2 }) => [constant * c0, constant * c1, constant * c2])) };

  // (every two atoms but those bonded to each other or to one atom)
  const near: number[][] = types.map(() => []);
  for (const { atoms: [a, b] } of bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const first = new Int32Array(types.length + 1);
  const others: number[] = [];
  near.forEach((es, i) => {
    const left = new Set(es.flatMap((e) => [e, ...near[e]]));
    for (let j = i + 1; j < types.length; j++) if (!left.has(j) && !stars.has(i) && !stars.has(j)) others.push(j);
    first[i + 1] = others.length;
  });
  const contacts = { first, others: Int32Array.from(others), distance: Float64Array.from(types, (t) => t.distance), depth: Float64Array.from(types, (t) => Math.sqrt(t.depth)) };

  return {
    name: "UFF",
    told: [...typed.told, ...told],
    energy(x, g) {
      g.fill(0);
      return bondEnergy(stretches, x, g) + centreEnergy(middles, x, g) + angleEnergy(bends, x, g) + freeEnergy(places, x, g) + torsionEnergy(turns, x, g) + inversionEnergy(flips, x, g) + contactEnergy(contacts, x, g);
    },
    parts: (x) => ({
      bonds: bondEnergy(stretches, x, null) + centreEnergy(middles, x, null),
      angles: angleEnergy(bends, x, null) + freeEnergy(places, x, null),
      torsions: torsionEnergy(turns, x, null),
      inversions: inversionEnergy(flips, x, null),
      "van der Waals": contactEnergy(contacts, x, null),
    }),
  };
}
