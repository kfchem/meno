/**
 * The numbers of each term, by the equations of the field's paper (./table), its equation numbers beside them. Two places of it cannot be
 * taken as printed, and its own printed results say which way:
 * - equation 2 adds the electronegativity's correction, which must be taken away: Si-O in (Cl3Si)2O is 1.592 A, 1.117 + 0.528 - 0.0533.
 * - equation 10 for a linear atom (n = 1) has its highest value at 180 degrees: its sign is turned, so that it has its lowest there.
 *
 * **Where the paper has no number.** A bond's length wants both elements' electronegativities, in print for sixteen elements (./electronegativities).
 * A bond of any other is as long as the caller says (`lengths`: what is measured, by the elements, the order and how many bonds each has). Where
 * nothing is said, boron and the main groups have the length of ../singleLength, by published radii and electronegativities, and what is left, the
 * metals and whole double and triple bonds, that of the core's covalent radii; no electronegativity is made up. Its force constant follows from
 * the length by the paper's own equation, so nothing else is wanting. An atom's bonds that no type of the field describes lie as ./types `Round` says.
 */
import { elementOf } from "../../elements";
import { covalentLength, etaLength } from "../../metalHolds";
import { metal as anyMetal, transitionMetal } from "../../perception/elements";
import type { FieldMolecule } from "../field";
import { SIZED, singleLength } from "../singleLength";
import { PERIOD_ENDS, type Bound } from "./bound";
import { CHALCOGEN_BARRIER, TETRAHEDRAL_BARRIER, TRIGONAL_BARRIER, type UffType } from "./table";
import type { Round, Typed } from "./types";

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
 * equation 10; at any other, and at all of them where `general`, equations 11 and 12.
 */
export function bendOf({ lies, angle }: UffType, general = false): readonly [number, number, number, number, number] {
  if (angle === 180) return [1, 1, 0, 0, 0];
  if (angle === 120 && !general) return [1 / 9, 3 / 9, 0, -4 / 9, 0];
  if (lies === "4" || lies === "6") return [0, 0, 8 / 16, 0, -8 / 16];
  const cos = Math.cos(angle * DEGREES);
  const c2 = 1 / (4 * (1 - cos * cos));
  return [c2 * (2 * cos * cos + 1) - c2, -4 * c2 * cos, 2 * c2, 0, 0];
}

/** What brings a pentagon's pair energy to the others' stiffness (`ROUND`). */
const IN_PENTAGON = 1 / (2.5 * Math.sin(72 * DEGREES) ** 2);

/**
 * The same where the bonds do not lie as a type says (./types `Round`). `apart`, ours: ((1 + cos) / 2)^4, 0 for two bonds across from each
 * other and higher the nearer they are, so that five bonds end as a trigonal bipyramid and eight as a square antiprism. `face`, for bonds
 * at 90 degrees: cos^2 (1 + cos) / 2, low at 90 and 180 and highest at 0, where the paper's equation 10 is as low again - from a rough start
 * two ligands would end on one place, and nothing else of the field keeps two atoms on one atom apart. `square` and `octahedron`: the same and
 * (1 + cos) / 4, which comes to one sum over all pairs wherever the bonds balance each other and to more where they do not: without it four
 * ligands at the corners of an octahedron with two beside each other missing are as low as the square. `pentagon`: (cos^2 + cos / 2 - 1/4)^2, none at the
 * 72 and 144 degrees of a flat pentagon alone, and 1 + cos, by which that is its only low; as stiff at 72 degrees as the others at theirs.
 */
export const ROUND: Readonly<Record<Round, { size: number; form: readonly [number, number, number, number, number] }>> = {
  line: { size: 180, form: [1, 1, 0, 0, 0] },
  square: { size: 90, form: [1 / 4, 1 / 4, 1 / 2, 1 / 2, 0] },
  octahedron: { size: 90, form: [1 / 4, 1 / 4, 1 / 2, 1 / 2, 0] },
  face: { size: 90, form: [0, 0, 1 / 2, 1 / 2, 0] },
  pyramid: { size: 90, form: [0, 0, 1 / 2, 1 / 2, 0] },
  seesaw: { size: 90, form: [0, 0, 1 / 2, 1 / 2, 0] },
  T: { size: 90, form: [0, 0, 1 / 2, 1 / 2, 0] },
  opened: { size: 90, form: [0, 0, 1 / 2, 1 / 2, 0] },
  pentagon: { size: 72, form: [IN_PENTAGON * (1 / 16 + 1), IN_PENTAGON * (-1 / 4 + 1), -IN_PENTAGON / 4, IN_PENTAGON, IN_PENTAGON] },
  tetrahedron: { size: 109.47, form: bendOf({ lies: "3", angle: 109.47 } as UffType) },
  apart: { size: 180, form: [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16] },
};

/**
 * Where pairs of electrons keep places among the bonds, the bonds lie at right angles or in line, as `face` has them, and the sum of the bonds'
 * directions says which of the octahedron's corners are left free, where there is a choice, and leans the bonds beside a pair from it (./types
 * `LEAN`): `square` is the sum's own square, and each bond's direction has with the sum the product `low`, across it, or `high`, along it. The
 * stem of a T and the tip of a pyramid lie along it, the waist of a seesaw on both sides of it; of an octahedron `opened` at one face, the
 * three bonds round that face lie against it. A `square`'s sum is none: without that its angles have a second, false low where one pair stays in line
 * and the other two bonds close to 105 degrees, and bulky ligands fall into it. No pair has a place of its own to be kept, so the energy is smooth.
 */
export type Free = { square: number; low: number; high: number };
/** How much of the angles' own force constant holds a sum: with less the angles' own terms, lowest at 90 degrees, undo the lean; with twice as much a seesaw has a second, false shape. */
const HOLD = 2;
/** A seesaw's waist (degrees), and how many times the lean its ends are given: against the angles' own terms they end as measured, SF4's at 101 and 174 degrees (101.6 and 173.1). */
const SEESAW = { waist: 105, lean: 1.5 };
/**
 * Between two bonds of the face XeF6 is opened at, and of the face across from it (degrees), as calculated of the free molecule: in the gas it is
 * mostly near such shapes, its bonds up to 5 or 10 degrees from an octahedron's (L. S. Bartell, R. M. Gavin, J. Chem. Phys. 1968, 48, 2466-2483).
 */
const OPENED = [113, 81] as const;
export function freeOf(way: Round, lean: number): Free | null {
  const by = Math.sin(lean * DEGREES * (way === "seesaw" ? SEESAW.lean : 1));
  if (way === "T" || (way === "pyramid" && lean > 0)) {
    const all = 1 + (way === "T" ? 2 : 4) * by;
    return { square: all * all, low: by * all, high: all };
  }
  if (way === "seesaw") {
    const waist = Math.cos((SEESAW.waist / 2) * DEGREES);
    const all = 2 * waist + 2 * by;
    return { square: all * all, low: by * all, high: waist * all };
  }
  if (way === "square") return { square: 0, low: 0, high: 0 };
  if (way !== "opened") return null;
  // (the cosine of each of three alike bonds to the axis they stand round, by the angle between them)
  const [near, far] = OPENED.map((a) => Math.sqrt(1 - (1 - Math.cos(a * DEGREES)) / 1.5));
  const all = 3 * (far - near);
  return { square: all * all, low: -near * all, high: far * all };
}

/**
 * A trigonal atom's angle by the paper's equations 11 and 12, as it has every other atom's: as stiff at 120 degrees as its equation 10, which is
 * as low again at 0, so that an allyl's two hydrogens on one carbon could end on one place.
 */
const WIDE = bendOf({ lies: "3", angle: 120 } as UffType, true);

/** Two bonds that do not lie across from each other (./types `notAcross`): cos^2, low at 90 degrees alone; at a bipyramid `apart` and cos^2 (cos + 1/2)^2, which adds nothing at its 90 and 120 degrees. */
const NOT_ACROSS = { octahedron: [0, 0, 1, 0, 0], bipyramid: [1 / 16, 4 / 16, 6 / 16 + 1 / 4, 4 / 16 + 1, 1 / 16 + 1] } as const;

/** Turning about a bond: its barrier (kcal/mol), how many times it repeats in a turn, and the cosine of that many times its best angle. */
export type Turning = { barrier: number; fold: 2 | 3 | 6; best: 1 | -1 };

const tetrahedral = (t: UffType) => t.lies === "3";
const trigonal = (t: UffType) => t.lies === "2" || t.lies === "R";
const chalcogen = (t: UffType) => CHALCOGENS.has(t.el);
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
/** The centre of a ring or chain bound through all its atoms: held in the middle of them. */
export type CentreTerm = { star: number; atoms: readonly number[]; constant: number };
/** The bonds round an atom that has pairs of electrons among them: its neighbours, and what the sum of the bonds' directions is held to (`freeOf`). */
export type FreeTerm = { centre: number; atoms: readonly number[]; square: number; along: readonly (readonly [number, number, number])[]; constant: number };
export type Parameters = { free: FreeTerm[]; bonds: BondTerm[]; angles: AngleTerm[]; torsions: TorsionTerm[]; inversions: InversionTerm[]; centres: CentreTerm[]; told: string[] };

/** A bond whose length the paper's numbers do not give: its two elements, its order, how many bonds each atom has, and whether it is a lent pair. */
export type AskedLength = { elements: readonly [string, string]; order: number; bonds: readonly [number, number]; dative: boolean };
/** How long (A) a bond is, as measured; undefined where it is not known. */
export type Lengths = (bond: AskedLength) => number | undefined;

/** A centre's hold on the middle of its ring (kcal/mol/A^2): what the field's authors hold theirs to a ring's carbons by. */
const CENTRE_HOLD = 700;

/** Every term's numbers for a molecule's types. */
export function uffParameters({ atoms, bonds: drawn }: FieldMolecule, { types, orders, round, wide, notAcross, besidePairs, bound }: Typed, electronegativity: Readonly<Record<string, number>>, lengths?: Lengths): Parameters {
  const told = new Set<string>();
  const count = atoms.map(() => 0);
  for (const { a, b } of drawn) for (const i of [a, b]) count[i]++;
  /** The ring or chain atom `i` is one of, on `metal`. */
  const boundAt = (metal: number, i: number): Bound | undefined => bound.find((r) => r.metal === metal && r.atoms.includes(i));
  const lengthOf = (a: number, b: number, order: number, dative: boolean): number => {
    const [p, q] = [atoms[a].el, atoms[b].el];
    const own = types[a].el === p && types[b].el === q;
    if (own && p === q) return naturalLength(types[a], types[b], order, null);
    if (own && p in electronegativity && q in electronegativity) return naturalLength(types[a], types[b], order, [electronegativity[p], electronegativity[q]]);
    const given = lengths?.({ elements: [p, q], order, bonds: [count[a], count[b]], dative });
    if (given !== undefined) return given;
    // (the published rule is for single bonds: by the field's own way with an order it is good between them, and makes S=O's like and B=N 0.08 A too short)
    const whole = order === 2 || order === 3;
    const [first, second] = [SIZED.get(p), SIZED.get(q)];
    const single = first && second && !whole ? singleLength(first, second, p === "H" || q === "H") : null;
    const known = whole ? covalentLength(p, q, order) : (single ?? covalentLength(p, q, 1) ?? 0) * (1 - BY_ORDER * Math.log(order));
    const length = known || naturalLength(types[a], types[b], order, null);
    told.add(`The length of ${p}-${q} is taken from the two covalent radii${single === null ? "" : " and electronegativities"}, ${length.toFixed(2)} A${order === 1 ? "" : ` at the order ${Number(order.toFixed(2))}`}: UFF's own needs an electronegativity that is not in print.`);
    return length;
  };
  /** A ring's or chain's atom to its metal. */
  const heldAt = (metal: number, i: number, order: number): number =>
    lengths?.({ elements: [atoms[metal].el, atoms[i].el], order, bonds: [count[metal], count[i]], dative: true }) ?? etaLength(atoms[metal].el, atoms[i].el) ?? naturalLength(types[metal], types[i], 1, null);

  const bonds = drawn.flatMap(({ a, b, endpoints, dative }, i): BondTerm[] => {
    const ring = endpoints?.length ? bound.find((r) => r.star === a || r.star === b) : boundAt(a, b) ?? boundAt(b, a);
    if (!ring) {
      const length = lengthOf(a, b, orders[i], !!dative || orders[i] < 1);
      return [{ atoms: [a, b], length, constant: stretching(types[a], types[b], length) }];
    }
    // (one bond's worth of force for each place the ring fills, shared among its atoms)
    const { metal, star, atoms: run, places } = ring;
    // (two atoms drawn by a plain bond each are a ring of three with the metal: its bonds are plain ones)
    const plain = star < 0 && run.length === 2;
    return (star < 0 ? [a === metal ? b : a] : run).map((k) => {
      const length = plain ? lengthOf(metal, k, orders[i], !!dative) : heldAt(metal, k, orders[i]);
      return { atoms: [metal, k], length, constant: (stretching(types[metal], types[k], length) * places) / run.length };
    });
  });
  const centres = bound.flatMap(({ star, atoms: run }): CentreTerm[] => (star < 0 ? [] : [{ star, atoms: run, constant: CENTRE_HOLD }]));

  // (a bond to a ring or chain bound through all its atoms is none of the ring's own: it bends and turns nothing there)
  const near: { to: number; length: number }[][] = atoms.map(() => []);
  for (const { atoms: [a, b], length } of bonds) {
    if (boundAt(a, b) || boundAt(b, a)) continue;
    near[a].push({ to: b, length });
    near[b].push({ to: a, length });
  }
  const angles = near.flatMap((es, j): AngleTerm[] => {
    const way = round.get(j);
    const { form, size } = way ? ROUND[way] : { form: wide.has(j) ? WIDE : bendOf(types[j]), size: types[j].angle };
    const at = way ? { ...types[j], angle: way === "apart" ? 90 : size } : types[j];
    const angle = (p: { to: number; length: number }, q: { to: number; length: number }, by = 1, as = form): AngleTerm => ({ atoms: [p.to, j, q.to], size, constant: by * bending(types[p.to], at, types[q.to], p.length, q.length), form: as });
    const rings = bound.filter((r) => r.metal === j);
    // (where three atoms are bonded each to the others, as in a cluster, the three lengths say the angle; so too at an atom that bridges two metals bonded to each other)
    const closed = (p: number, q: number) => (way === "apart" || (anyMetal.has(atoms[p].el) && anyMetal.has(atoms[q].el))) && near[p].some((e) => e.to === q);
    const kept = notAcross.get(j) ?? [];
    const lies = (p: number, q: number) => (kept.some((k) => k.includes(p) && k.includes(q)) ? (way === "apart" ? NOT_ACROSS.bipyramid : NOT_ACROSS.octahedron) : form);
    if (!rings.length) return es.flatMap((p, k) => es.slice(k + 1).flatMap((q) => (closed(p.to, q.to) ? [] : [angle(p, q, 1, lies(p.to, q.to))])));
    // (a ring pushes with the places it fills: from its centre, or, where it is drawn by its atoms, from each of them for its share)
    const sites = [
      ...es.map((e) => [{ ...e, by: 1 }]),
      ...rings.map(({ star, atoms: run, places }) => (star < 0 ? run : [star]).map((to, _, all) => ({ to, length: heldAt(j, run[0], 1), by: places / all.length }))),
    ];
    // (a ring on an octahedron's face lies along none of its bonds: it only pushes)
    const as = (site: number, other: number) => (way === "face" && [site, other].some((k) => k >= es.length) ? ROUND.apart.form : form);
    return sites.flatMap((site, k) => sites.slice(k + 1).flatMap((other, l) => site.flatMap((p) => other.map((q) => angle(p, q, p.by * q.by, as(k, k + 1 + l))))));
  });
  const free = [...round].flatMap(([centre, way]): FreeTerm[] => {
    const known = besidePairs.get(centre);
    const held = freeOf(way, known?.lean ?? 0);
    const of = angles.filter((a) => a.atoms[1] === centre);
    // (a ring counts by its centre; where it is drawn by its atoms it has none, and nothing is asked)
    const centresHere = bound.filter((r) => r.metal === centre).map((r) => r.star);
    if (!held || centresHere.some((star) => star < 0)) return [];
    const sites = [...near[centre].map((e) => e.to), ...centresHere];
    const { square, low, high } = held;
    const along = sites.map((to) => (known?.ends.includes(to) ? ([(low - high) * low, high - low, 0] as const) : known?.others.includes(to) ? ([(low - high) * high, high - low, 0] as const) : ([low * high, -low - high, 1] as const)));
    return [{ centre, atoms: sites, square, along, constant: (HOLD * of.reduce((s, a) => s + a.constant, 0)) / of.length }];
  });
  const torsions = drawn.flatMap(({ a: j, b: k }, bond) => {
    const [flat, other] = trigonal(types[j]) ? [j, k] : [k, j];
    const besideFlat = near[flat].some((e) => e.to !== other && trigonal(types[e.to]));
    const turns = near[j].flatMap(({ to: i }) => near[k].flatMap(({ to: l }) => (i !== k && l !== j && i !== l ? [[i, l] as const] : [])));
    return turns.flatMap(([i, l]): TorsionTerm[] => {
      const turning = turningOf(types[i], types[j], types[k], types[l], orders[bond], besideFlat);
      // (nothing turns about a bond at an atom whose shape is not its type's)
      if (round.has(j) || round.has(k)) return [];
      return turning?.barrier ? [{ ...turning, atoms: [i, j, k, l], barrier: turning.barrier / turns.length }] : [];
    });
  });
  const inversions = near.flatMap((es, o) => {
    const inverting = es.length === 3 && !round.has(o) ? invertingOf(types[o], es.some((e) => types[e.to].name === "O_2")) : null;
    return inverting ? [[0, 1, 2], [0, 2, 1], [1, 2, 0]].map(([i, j, k]): InversionTerm => ({ ...inverting, atoms: [o, es[i].to, es[j].to, es[k].to], constant: inverting.constant / 3 })) : [];
  });
  return { bonds, angles, free, torsions, inversions, centres, told: [...told] };
}
