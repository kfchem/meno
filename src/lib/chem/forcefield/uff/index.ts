/**
 * The Universal Force Field for a molecule (../field): its atom types and bond orders (./types), each term's numbers (./parameters), and
 * the terms themselves (./terms). No charges: the field was fitted without them, and names a way to have them that is another paper's.
 */
import type { FieldMolecule, ForceField, Refused } from "../field";
import { ELECTRONEGATIVITY } from "./electronegativities";
import { bending, bendOf, invertingOf, naturalLength, stretching, turningOf } from "./parameters";
import { angleEnergy, bondEnergy, contactEnergy, inversionEnergy, torsionEnergy } from "./terms";
import { uffTypes } from "./types";

/** The field for `molecule`; or why it cannot be made. `electronegativity` (eV, by element) is what bond lengths are corrected by. */
export function uff(molecule: FieldMolecule, electronegativity: Readonly<Record<string, number>> = ELECTRONEGATIVITY): ForceField | Refused {
  const { atoms, bonds } = molecule;
  const typed = uffTypes(molecule);
  if ("refused" in typed) return typed;
  const { types, orders, told } = typed;
  const missing = new Set<string>();
  const chiOf = (a: number, b: number): readonly [number, number] | null => {
    const [p, q] = [atoms[a].el, atoms[b].el];
    if (p === q) return null;
    for (const el of [p, q]) if (!(el in electronegativity)) missing.add(el);
    return [electronegativity[p], electronegativity[q]];
  };
  const lengths = bonds.map((b, i) => naturalLength(types[b.a], types[b.b], orders[i], chiOf(b.a, b.b)));
  if (missing.size) return { refused: [...missing].map((el) => `UFF as published has no complete numbers for ${el}: how long its bonds to another element are needs an electronegativity that is not in print.`) };

  const near: { to: number; bond: number }[][] = atoms.map(() => []);
  bonds.forEach((b, bond) => {
    near[b.a].push({ to: b.b, bond });
    near[b.b].push({ to: b.a, bond });
  });

  const stretches = {
    at: Int32Array.from(bonds.flatMap((b) => [3 * b.a, 3 * b.b])),
    of: Float64Array.from(bonds.flatMap((b, i) => [stretching(types[b.a], types[b.b], lengths[i]) / 2, lengths[i]])),
  };

  const [bendAt, bendBy]: [number[], number[]] = [[], []];
  near.forEach((es, j) => {
    const form = es.length > 1 ? bendOf(types[j]) : null;
    if (form)
      es.forEach((p, k) => {
        for (const q of es.slice(k + 1)) {
          const constant = bending(types[p.to], types[j], types[q.to], lengths[p.bond], lengths[q.bond]);
          bendAt.push(3 * p.to, 3 * j, 3 * q.to);
          bendBy.push(...form.map((c) => constant * c));
        }
      });
  });
  const bends = { at: Int32Array.from(bendAt), of: Float64Array.from(bendBy) };

  const [turnAt, turnBy]: [number[], number[]] = [[], []];
  const flat = (i: number) => types[i].lies === "2" || types[i].lies === "R";
  bonds.forEach(({ a: j, b: k }, bond) => {
    const [trigonal, other] = flat(j) ? [j, k] : [k, j];
    const besideFlat = near[trigonal].some((e) => e.to !== other && flat(e.to));
    const turns = near[j].flatMap(({ to: i }) => near[k].flatMap(({ to: l }) => (i !== k && l !== j && i !== l ? [[i, l] as const] : [])));
    for (const [i, l] of turns) {
      const turning = turningOf(types[i], types[j], types[k], types[l], orders[bond], besideFlat);
      if (!turning?.barrier) continue;
      turnAt.push(3 * i, 3 * j, 3 * k, 3 * l);
      turnBy.push(turning.barrier / turns.length / 2, turning.best, turning.fold);
    }
  });
  const turns = { at: Int32Array.from(turnAt), of: Float64Array.from(turnBy) };

  const [flipAt, flipBy]: [number[], number[]] = [[], []];
  near.forEach((es, o) => {
    const inverting = es.length === 3 ? invertingOf(types[o], es.some((e) => types[e.to].name === "O_2")) : null;
    if (!inverting) return;
    const share = inverting.constant / 3;
    for (const [i, j, k] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) {
      flipAt.push(3 * o, 3 * es[i].to, 3 * es[j].to, 3 * es[k].to);
      flipBy.push(share * inverting.c0, share * inverting.c1, share * inverting.c2);
    }
  });
  const flips = { at: Int32Array.from(flipAt), of: Float64Array.from(flipBy) };

  // (every two atoms but those bonded to each other or to one atom)
  const first = new Int32Array(atoms.length + 1);
  const others: number[] = [];
  atoms.forEach((_, i) => {
    const left = new Set(near[i].flatMap((e) => [e.to, ...near[e.to].map((f) => f.to)]));
    for (let j = i + 1; j < atoms.length; j++) if (!left.has(j)) others.push(j);
    first[i + 1] = others.length;
  });
  const contacts = { first, others: Int32Array.from(others), distance: Float64Array.from(types, (t) => t.distance), depth: Float64Array.from(types, (t) => Math.sqrt(t.depth)) };

  return {
    name: "UFF",
    told,
    energy(x, g) {
      g.fill(0);
      return bondEnergy(stretches, x, g) + angleEnergy(bends, x, g) + torsionEnergy(turns, x, g) + inversionEnergy(flips, x, g) + contactEnergy(contacts, x, g);
    },
    parts: (x) => ({
      bonds: bondEnergy(stretches, x, null),
      angles: angleEnergy(bends, x, null),
      torsions: torsionEnergy(turns, x, null),
      inversions: inversionEnergy(flips, x, null),
      "van der Waals": contactEnergy(contacts, x, null),
    }),
  };
}
