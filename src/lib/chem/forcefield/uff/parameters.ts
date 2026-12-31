/**
 * The numbers of each term, by the equations of the field's paper (./table), its equation numbers beside them. Two places of it cannot be
 * taken as printed, and its own printed results say which way:
 * - equation 2 adds the electronegativity's correction, which must be taken away: Si-O in (Cl3Si)2O is 1.592 A, 1.117 + 0.528 - 0.0533.
 * - equation 10 for a linear atom (n = 1) has its highest value at 180 degrees: its sign is turned, so that it has its lowest there.
 */
import { elementOf } from "../../elements";
import { transitionMetal } from "../../perception/elements";
import type { FieldMolecule, Refused } from "../field";
import { CHALCOGEN_BARRIER, TETRAHEDRAL_BARRIER, TRIGONAL_BARRIER, type UffType } from "./table";
import type { Typed } from "./types";

/** How a bond's length falls with its order's logarithm (equation 3). */
const BY_ORDER = 0.1332;
/** Twice the energy of two unit charges an angstrom apart (kcal A/mol; equation 6). */
const TWICE_COULOMB = 664.12;
const DEGREES = Math.PI / 180;
const CHALCOGENS: ReadonlySet<string> = new Set(["O", "S", "Se", "Te", "Po"]);

/** The natural length (A) of a bond of `order` (equations 2 to 4); `chi` its two atoms' electronegativities, null for two of one element. */
export function naturalLength(a: UffType, b: UffType, order: number, chi: readonly [number, number] | null): number {
  const single = a.radius + b.radius;
  const byOrder = BY_ORDER * single * Math.log(order);
  const byPull = chi ? (a.radius * b.radius * (Math.sqrt(chi[0]) - Math.sqrt(chi[1])) ** 2) / (chi[0] * a.radius + chi[1] * b.radius) : 0;
  return single - byOrder - byPull;
}

/** A bond's force constant (kcal/mol/A^2), the energy half of it times the square of what the length is out by (equations 1a and 6). */
export const stretching = (a: UffType, b: UffType, length: number): number => (TWICE_COULOMB * a.charge * b.charge) / length ** 3;

/**
 * An angle's force constant (kcal/mol/rad^2) at `at`, its two bonds `p` and `q` long (equation 13). The text gives an amide's C-N-C half
 * of what the equation does; the paper's angles of propane, two amines and an ether come out by the whole of it.
 */
export function bending(a: UffType, at: UffType, c: UffType, p: number, q: number): number {
  const cos = Math.cos(at.angle * DEGREES);
  const across2 = p * p + q * q - 2 * p * q * cos;
  return ((TWICE_COULOMB * a.charge * c.charge) / across2 ** 2.5) * (3 * p * q * (1 - cos * cos) - across2 * cos);
}

/**
 * An angle's energy for a force constant of 1, as a polynomial in its cosine, the lowest power first: so its gradient has no exception
 * where three atoms lie in a line. At an atom whose bonds lie evenly round it - linear, trigonal, square planar, octahedral - it is
 * equation 10; at any other, equations 11 and 12.
 */
export function bendOf({ lies, angle }: UffType): readonly [number, number, number, number, number] {
  if (angle === 180) return [1, 1, 0, 0, 0];
  if (angle === 120) return [1 / 9, 3 / 9, 0, -4 / 9, 0];
  if (lies === "4" || lies === "6") return [0, 0, 8 / 16, 0, -8 / 16];
  const cos = Math.cos(angle * DEGREES);
  const c2 = 1 / (4 * (1 - cos * cos));
  return [c2 * (2 * cos * cos + 1) - c2, -4 * c2 * cos, 2 * c2, 0, 0];
}

/** Turning about a bond: its barrier (kcal/mol), how many times it repeats in a turn, and the cosine of that many times its best angle. */
export type Turning = { barrier: number; fold: 2 | 3 | 6; best: 1 | -1 };

const tetrahedral = (t: UffType) => t.lies === "3";
const trigonal = (t: UffType) => t.lies === "2" || t.lies === "R";
const chalcogen = (t: UffType) => CHALCOGENS.has(t.el);
/** The atomic numbers the periods end at. */
const PERIOD_ENDS = [2, 10, 18, 36, 54, 86, 118];
const trigonalBarrier = (t: UffType) => TRIGONAL_BARRIER[1 + PERIOD_ENDS.findIndex((z) => (elementOf(t.el)?.number ?? 0) <= z)] ?? 0;

/** The barrier between two trigonal atoms, by their bond's order (equation 17). */
const besideTrigonal = (a: UffType, b: UffType, order: number) => 5 * Math.sqrt(trigonalBarrier(a) * trigonalBarrier(b)) * (1 + 4.18 * Math.log(order));

/**
 * The turning of `from` - `j` = `k` - `to` about the bond of `j` and `k` (equations 15 to 17 and the rules beside them), the barrier the
 * whole bond's; null where the paper gives none: about a linear atom, and at an element that is not of the main groups.
 *
 * `besideFlat`: between a trigonal and a tetrahedral atom, whether the trigonal one is bonded to another trigonal atom, as in propene.
 * The paper gives such a bond a barrier of its own, three-fold, and does not say about which of its torsions: its printed barrier of
 * acetaldehyde (0.83) and geometry of propene come out only where it is about those that do not run through that other trigonal atom -
 * a C-H of the methyl group then lies over the double bond, as it is known to.
 */
export function turningOf(from: UffType, j: UffType, k: UffType, to: UffType, order: number, besideFlat: boolean): Turning | null {
  if (transitionMetal.has(j.el) || transitionMetal.has(k.el)) return null;
  if (tetrahedral(j) && tetrahedral(k)) {
    if (chalcogen(j) && chalcogen(k)) {
      const of = (t: UffType) => (t.el === "O" ? CHALCOGEN_BARRIER.oxygen : CHALCOGEN_BARRIER.other);
      return { barrier: Math.sqrt(of(j) * of(k)), fold: 2, best: -1 };
    }
    return { barrier: Math.sqrt((TETRAHEDRAL_BARRIER[j.el] ?? 0) * (TETRAHEDRAL_BARRIER[k.el] ?? 0)), fold: 3, best: -1 };
  }
  if (trigonal(j) && trigonal(k)) return { barrier: besideTrigonal(j, k, order), fold: 2, best: 1 };
  if (!(tetrahedral(j) || trigonal(j)) || !(tetrahedral(k) || trigonal(k))) return null;
  const [flat, round, beyond] = trigonal(j) ? [j, k, from] : [k, j, to];
  if (chalcogen(round) && !chalcogen(flat)) return { barrier: besideTrigonal(j, k, order), fold: 2, best: -1 };
  return besideFlat && !trigonal(beyond) ? { barrier: 2, fold: 3, best: -1 } : { barrier: 1, fold: 6, best: 1 };
}

/** An atom of three bonds going through the plane of its neighbours: its force constant, and the energy's three coefficients (equation 18). */
export type Inverting = { constant: number; c0: number; c1: number; c2: number };

/** What a pyramid of phosphorus, arsenic, antimony or bismuth has to climb to turn inside out (kcal/mol). */
const PYRAMID = 22;
/**
 * The inversion at an atom of three bonds; null where the paper has none, nitrogen among them. The best angle of a pyramid's bond to the
 * plane of the other two is that of the hydride the natural angle is taken from, its three angles alike.
 */
export function invertingOf(at: UffType, besideOxo: boolean): Inverting | null {
  if (at.name === "C_2" || at.name === "C_R") return { constant: besideOxo ? 50 : 6, c0: 1, c1: -1, c2: 0 };
  if (!["P_3+3", "As3+3", "Sb3+3", "Bi3+3"].includes(at.name)) return null;
  const cos = -Math.cos(at.angle * DEGREES) / Math.cos((at.angle * DEGREES) / 2);
  return { constant: PYRAMID / (2 * (1 - cos) ** 2), c0: 2 * cos * cos + 1, c1: -4 * cos, c2: 1 };
}

type Atoms<N extends number> = readonly number[] & { length: N };
export type BondTerm = { atoms: Atoms<2>; length: number; constant: number };
/** The second atom is the centre; `form`: the energy's polynomial for a constant of 1 (`bendOf`). */
export type AngleTerm = { atoms: Atoms<3>; size: number; constant: number; form: readonly number[] };
/** The barrier is this one turn's share of its bond's. */
export type TorsionTerm = Turning & { atoms: Atoms<4> };
/** The first atom is the centre, the last the one whose bond is measured against the plane of the others; the constant this one's third. */
export type InversionTerm = Inverting & { atoms: Atoms<4> };
export type Parameters = { bonds: BondTerm[]; angles: AngleTerm[]; torsions: TorsionTerm[]; inversions: InversionTerm[] };

/** Every bonded term's numbers for a molecule's types; or which elements' electronegativity (eV, by element) is wanting for a bond to another element. */
export function uffParameters({ atoms, bonds: drawn }: FieldMolecule, { types, orders }: Typed, electronegativity: Readonly<Record<string, number>>): Parameters | Refused {
  const without = new Set<number>();
  const chiOf = (a: number, b: number): readonly [number, number] | null => {
    const [p, q] = [atoms[a].el, atoms[b].el];
    if (p === q) return null;
    for (const i of [a, b]) if (!(atoms[i].el in electronegativity)) without.add(i);
    return [electronegativity[p], electronegativity[q]];
  };
  const bonds = drawn.map(({ a, b }, i): BondTerm => {
    const length = naturalLength(types[a], types[b], orders[i], chiOf(a, b));
    return { atoms: [a, b], length, constant: stretching(types[a], types[b], length) };
  });
  if (without.size)
    return {
      refused: [...new Set([...without].map((i) => atoms[i].el))].map((el) => `UFF as published has no complete numbers for ${el}: how long its bonds to another element are needs an electronegativity that is not in print.`),
      atoms: [...without],
    };

  const near: { to: number; length: number }[][] = atoms.map(() => []);
  for (const { atoms: [a, b], length } of bonds) {
    near[a].push({ to: b, length });
    near[b].push({ to: a, length });
  }
  const angles = near.flatMap((es, j) => {
    if (es.length < 2) return [];
    const [form, size] = [bendOf(types[j]), types[j].angle];
    return es.flatMap((p, k) => es.slice(k + 1).map((q): AngleTerm => ({ atoms: [p.to, j, q.to], size, constant: bending(types[p.to], types[j], types[q.to], p.length, q.length), form })));
  });
  const torsions = drawn.flatMap(({ a: j, b: k }, bond) => {
    const [flat, other] = trigonal(types[j]) ? [j, k] : [k, j];
    const besideFlat = near[flat].some((e) => e.to !== other && trigonal(types[e.to]));
    const turns = near[j].flatMap(({ to: i }) => near[k].flatMap(({ to: l }) => (i !== k && l !== j && i !== l ? [[i, l] as const] : [])));
    return turns.flatMap(([i, l]): TorsionTerm[] => {
      const turning = turningOf(types[i], types[j], types[k], types[l], orders[bond], besideFlat);
      return turning?.barrier ? [{ ...turning, atoms: [i, j, k, l], barrier: turning.barrier / turns.length }] : [];
    });
  });
  const inversions = near.flatMap((es, o) => {
    const inverting = es.length === 3 ? invertingOf(types[o], es.some((e) => types[e.to].name === "O_2")) : null;
    return inverting ? [[0, 1, 2], [0, 2, 1], [1, 2, 0]].map(([i, j, k]): InversionTerm => ({ ...inverting, atoms: [o, es[i].to, es[j].to, es[k].to], constant: inverting.constant / 3 })) : [];
  });
  return { bonds, angles, torsions, inversions };
}
