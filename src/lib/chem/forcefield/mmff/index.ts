/**
 * MMFF94 and MMFF94s for a molecule: its atom types (./types), charges (./charges), every term's numbers (./parameters), and the terms
 * themselves (./terms). The two differ in their out-of-plane and torsion tables alone (T. A. Halgren, J. Comput. Chem. 1999, 20, 720).
 */
import { mmffCharges } from "./charges";
import type { MmffMolecule } from "./molecule";
import { mmffParameters, type Variant } from "./parameters";
import { angleEnergy, BEND, bondEnergy, COULOMB, outOfPlaneEnergy, pairEnergy, STRETCH, STRETCH_BEND, torsionEnergy } from "./terms";
import { mmffTypes, type Refused } from "./types";

export type MmffTerm = "bonds" | "angles" | "stretch-bends" | "out of plane" | "torsions" | "van der Waals" | "charges";

export type MmffField = {
  /** The field's name, as shown. */
  name: string;
  /** What it did that is not plain: each number made by a rule because the tables have none. Each a sentence. */
  told: readonly string[];
  /** The energy (kcal/mol) of the atoms at `x` (three coordinates each, in angstroms), its gradient written into `g`. Nothing is made in a call. */
  energy(x: Float64Array, g: Float64Array): number;
  /** The energy at `x` by kind of term. */
  parts(x: Float64Array): Readonly<Record<MmffTerm, number>>;
};

export type MmffOptions = {
  /** MMFF94s: flatter nitrogens beside a multiple bond. */
  variant?: Variant;
  /** The dielectric constant, 1 as published; `growing`: it grows with the distance, the other form the paper gives. */
  dielectric?: number;
  growing?: boolean;
};

/** The field for `molecule`; or why it cannot be made. */
export function mmff(molecule: MmffMolecule, { variant = "MMFF94", dielectric = 1, growing = false }: MmffOptions = {}): MmffField | Refused {
  const typed = mmffTypes(molecule);
  if ("refused" in typed) return typed;
  const parameters = mmffParameters(typed, variant);
  if ("refused" in parameters) return parameters;
  const { bonds, angles, stretchBends, outOfPlane, torsions, pairs } = parameters;
  const { charges, byRule } = mmffCharges(typed);

  const named = (atoms: readonly number[]) => atoms.map((i) => `${typed.drawn.el[i]}${i + 1}`).join("-");
  const told = [
    ...byRule.map(({ a, b }) => `The share of charge between ${named([a, b])} is made by the rule of ${variant}: its tables have none.`),
    ...bonds.filter((b) => b.from === "rule").map((b) => `The length and strength of the bond ${named(b.atoms)} are made by the rule of ${variant}: its tables have none.`),
    ...angles.filter((a) => a.from === "rule").map((a) => `The size and strength of the angle ${named(a.atoms)} are made by the rule of ${variant}: its tables have none.`),
    ...torsions.filter((t) => t.from === "rule").map((t) => `The turn ${named(t.atoms)} is made by the rule of ${variant}: its tables have none.`),
  ];

  const offsets = (terms: readonly { atoms: readonly number[] }[]) => Int32Array.from(terms.flatMap((t) => t.atoms.map((i) => 3 * i)));
  const stretches = { at: offsets(bonds), of: Float64Array.from(bonds.flatMap((b) => [(STRETCH * b.constant) / 2, b.length])) };
  const lengths = new Map(bonds.flatMap(({ atoms: [i, j], length }) => [[`${i} ${j}`, length], [`${j} ${i}`, length]] as const));
  const coupled = new Map(stretchBends.map((s) => [s.atoms.join(" "), s]));
  const bends = {
    at: offsets(angles),
    line: Uint8Array.from(angles, (a) => +a.linear),
    of: Float64Array.from(angles.flatMap(({ atoms: [i, j, k], constant, size, linear }) => {
      const both = coupled.get(`${i} ${j} ${k}`);
      return [linear ? STRETCH * constant : (BEND * constant) / 2, size, lengths.get(`${i} ${j}`)!, lengths.get(`${j} ${k}`)!, STRETCH_BEND * (both?.first ?? 0), STRETCH_BEND * (both?.second ?? 0)];
    })),
  };
  // (a centre or a turn whose constants are all zero has no term)
  const bent = outOfPlane.filter((o) => o.constant);
  const flaps = { at: offsets(bent), of: Float64Array.from(bent, (o) => (BEND * o.constant) / 2) };
  const turning = torsions.filter((t) => t.v1 || t.v2 || t.v3);
  const turns = { at: offsets(turning), of: Float64Array.from(turning.flatMap((t) => [t.v1 / 2, t.v2 / 2, t.v3 / 2])) };

  const first = new Int32Array(typed.types.length + 1);
  for (const { atoms: [i] } of pairs) first[i + 1]++;
  for (let i = 0; i < typed.types.length; i++) first[i + 1] += first[i];
  const contacts = {
    first,
    others: Int32Array.from(pairs, (p) => 3 * p.atoms[1]),
    of: Float64Array.from(pairs.flatMap(({ atoms: [i, j], distance, depth, near }) => [1 / distance, depth, (COULOMB * charges[i] * charges[j] * (near ? 0.75 : 1)) / dielectric])),
    square: growing,
  };

  const second = new Float64Array(1);
  const charged = new Float64Array(1);
  return {
    name: variant,
    told,
    energy(x, g) {
      g.fill(0);
      return bondEnergy(stretches, x, g) + angleEnergy(bends, x, g, second) + second[0] + outOfPlaneEnergy(flaps, x, g) + torsionEnergy(turns, x, g) + pairEnergy(contacts, x, g, charged) + charged[0];
    },
    parts(x) {
      const of = { bonds: bondEnergy(stretches, x, null), angles: angleEnergy(bends, x, null, second), "out of plane": outOfPlaneEnergy(flaps, x, null), torsions: torsionEnergy(turns, x, null), "van der Waals": pairEnergy(contacts, x, null, charged) };
      return { ...of, "stretch-bends": second[0], charges: charged[0] };
    },
  };
}
