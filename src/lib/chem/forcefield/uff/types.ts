/**
 * Which atom type of the Universal Force Field (./table) each atom of a molecule has, and the order each bond is given, by Meno's own
 * reading of the molecule: its elements, neighbours, bond orders, charges, and aromatic rings (../../perception).
 *
 * **Resonant** (C_R, N_R, O_R, S_R) is an atom of an aromatic ring; an amide's C and N; the carbons of a C=C beside another or beside an
 * aromatic ring - the paper's lengths of butadiene (1.330 and 1.471 A) come out only so, and acrolein's only with C_2 -; a nitrogen, oxygen or sulfur whose lone pair
 * stands beside a trigonal atom - the paper takes methyl vinyl ether's oxygen so, and its printed barriers of anisole (3.6) and
 * thioanisole (1.7) come out only so - and a nitrogen of three neighbours with a double bond, whose bonds lie in one plane (a nitro
 * group's, an iminium's): N_2's angle is one beside a lone pair.
 *
 * **Bond orders** are those drawn, but for an aromatic ring's bonds (1.5) and an amide's C-N (1.41), as the paper gives them; and for the
 * double bond to an oxygen or a nitrogen of a sulfur, phosphorus or their like with more bonds than its valence, which is of order 3, as the
 * field's authors take it for the main groups (C. J. Casewit, K. S. Colwell, A. K. Rappe, J. Am. Chem. Soc. 1992, 114, 10046: by a double
 * bond's order S=O is 0.09 A too long). Where a group's end atoms are alike but for how it is drawn - a carboxylate's oxygens, a nitro
 * group's, a sulfonate's - each has its share of their orders, or the energy would tell one from the other; on carbon and nitrogen they are
 * resonant, as the authors' lengths of nitromethane have them (N-O 1.300 A). A bond a donor gives to a metal is a single one; one given to
 * boron or its like is a half (the same paper), and so is one drawn with no order.
 *
 * **Pairs of electrons that take a place.** Below the second period an atom may have more bonds than its type's shape has places, and pairs
 * of its own among them; together they stand at the corners of a trigonal bipyramid (five) or an octahedron (six), the pairs in the first one's
 * waist and across from each other in the second (R. J. Gillespie, R. S. Nyholm, Q. Rev. Chem. Soc. 1957, 11, 339-380): sulfur
 * tetrafluoride is a seesaw, chlorine trifluoride a T, iodine pentafluoride a square pyramid. Across from each
 * other lie the most electronegative atoms, and no double bond (E. L. Muetterties, W. Mahler, R. Schmutzler, Inorg. Chem. 1963, 2, 613-618): the
 * oxygens of an aryliodine(III) diacetate are a bipyramid's two ends, the carbon of an iodine(V) reagent is a pyramid's tip. A pair takes more
 * room than a bond: the ligands at right angles to it lean from it, the more the smaller they are beside the atom (`LEAN`), but not where a
 * double bond among them takes as much room. Seven places are a pentagonal bipyramid's: with two pairs, at its ends, the five bonds lie in one
 * plane (XeF5-: K. O. Christe and others, J. Am. Chem. Soc. 1991, 113, 3351-3361); with one, the six bonds are an octahedron with
 * the pair on one of its faces where there is room for it beside them (XeF6), and a regular one where there is not (TeCl6 2-, BrF6-).
 *
 * **Nickel(II) with four bonds** is the one metal here whose d electrons leave the shape open: a square or a tetrahedron, as strong or weak
 * donors split its d levels far or a little. Its donors decide it (`weakDonors`), and it is told.
 *
 * **No structure is without types.** Where the field has none - a carbon of five bonds, seven about a metal, an element past lawrencium, a
 * ring bound through all its atoms (./bound) - the nearest stands in, it is told, and the angles at such an atom are those of `Round`, which
 * ask for no shape the type would have and the atom has not. Only what is no structure is refused: an R group, a dummy atom.
 */
import { ELEMENTS, elementOf } from "../../elements";
import { dElectrons, groupOf, metalGeometries, SQUARE_PLANAR_D, TETRAHEDRAL_D, type HoldsAtom, type HoldsBond } from "../../metalHolds";
import { halogens, metal as anyMetal, transitionMetal } from "../../perception/elements";
import { aromaticIn } from "../../perception/flatRings";
import { D_ORBITAL_VALENCE } from "../../perception/hydrogens";
import { smallestRings } from "../../perception/rings";
import type { FieldMolecule, Refused } from "../field";
import { SIZED } from "../singleLength";
import { boundIn, columnOf, lentBonds, type Bound } from "./bound";
import { ELECTRONEGATIVITY } from "./electronegativities";
import { UFF_TYPES, type Lie, type UffType } from "./table";

/** The order of an amide's C-N bond, and of an aromatic ring's bonds. */
const AMIDE_ORDER = 1.41;
const AROMATIC_ORDER = 1.5;
/** The order of a double bond that is more than its atom's valence (the core's `D_ORBITAL_VALENCE`). */
const BEYOND_ORDER = 3;
/** The order of a pair lent to an atom of the main groups. */
const HALF_ORDER = 0.5;
/** The least ring held to be aromatic by its atoms alone: the ring of four between two aromatic ones, a biphenylene's, is not. */
const AROMATIC_RING = 5;

/**
 * How the bonds round an atom lie where its type does not say: in a `line`, a `square`, at the corners of a `tetrahedron` or an
 * `octahedron`, on a `face` of one, a ring on the face across from it, or `apart`, each two of them pushed as far from each other as the
 * others let them. With pairs of electrons that keep places for themselves among the bonds: a square `pyramid` (one, five bonds), a `seesaw`
 * (one, four bonds), a `T` (two, three bonds), a `pentagon` (two, five bonds), an octahedron `opened` at one face (one, six bonds).
 */
export type Round = "line" | "square" | "tetrahedron" | "octahedron" | "face" | "apart" | "pyramid" | "seesaw" | "T" | "pentagon" | "opened";

export type Typed = {
  types: readonly UffType[];
  orders: readonly number[];
  told: readonly string[];
  /** The atoms whose angles are not their type's. */
  round: ReadonlyMap<number, Round>;
  /** The trigonal atoms the paper has no word for, of a ring or chain on a metal and of a radical: their angles by its general form (./parameters `WIDE`). */
  wide: ReadonlySet<number>;
  /** Of the crowded ones, each two neighbours that do not lie across from each other, where the elements say which do. */
  notAcross: ReadonlyMap<number, readonly (readonly [number, number])[]>;
  /** At an atom with pairs of electrons among its bonds: by how much (degrees) the bonds at right angles to a pair lean from it, and which atoms are known to be at the ends, and which not to be. */
  besidePairs: ReadonlyMap<number, { lean: number; ends: readonly number[]; others: readonly number[] }>;
  /** The rings and chains bound to a metal through all their atoms. */
  bound: readonly Bound[];
};

/** By how much an atom is more electronegative than another to lie at an end before it (a heavy halogen, always before carbon, counts as chlorine); the largest ring that cannot reach across. */
const CLEAR = 0.3;
const SMALL_RING = 7;

/**
 * How far a bond at right angles to a lone pair leans from it, in degrees for each angstrom by which its ligand's covalent radius is less than
 * the atom's (../singleLength): one number of Meno's own, from seven structures measured in the gas. Bonds beside the pair, degrees under 90:
 * ClF3 2.5 (D. F. Smith, J. Chem. Phys. 1953, 21, 609), BrF3 3.8 (D. W. Magnuson, J. Chem. Phys. 1957, 27, 223), BrF5 4.9 and IF5 7.9 (R. K.
 * Heenan, A. G. Robiette, J. Mol. Struct. 1979, 54, 135 and 55, 191), SF4 3.5 (W. M. Tolles, W. D. Gwinn, J. Chem. Phys. 1962, 36, 1119), SeF4
 * 5.4 (I. C. Bowater, R. D. Brown, F. R. Burden, J. Mol. Spectrosc. 1968, 28, 454), TeCl4 1.8 (A. Kovacs, K.-G. Martinsen, R. J. M.
 * Konings, J. Chem. Soc., Dalton Trans. 1997, 1037).
 */
const LEAN = 11.3;
/** The least such difference of radii at which a pair has room on an octahedron's face: between BrF6-, regular, and IF6-, which is not (K. O. Christe, W. W.
 * Wilson, Inorg. Chem. 1989, 28, 3275-3277: iodine has the room, bromine has not). */
const ROOM_FOR_PAIR = 0.5;

/** The largest ring two phosphines and a nickel make whose bite, near a right angle, holds the metal square: that of 1,3-bis(diphenylphosphino)propane. */
const BITE_RING = 6;

/** What stands for the centre of a ring or chain bound through all its atoms: no atom, with no size and no pull of its own. */
const CENTRE: UffType = { name: "centre", el: "*", lies: "end", state: null, radius: 0, angle: 180, distance: 0, depth: 0, scale: 12, charge: 1.912 };

/** The element whose types an element has: its own, or, past lawrencium, those of the one above it in its column. */
const LAST = 103;
const PERIOD = 32;
const typedAs = (el: string): string => {
  const z = elementOf(el)?.number ?? 0;
  return z > LAST ? ELEMENTS.find((e) => e.number === z - PERIOD)!.symbol : el;
};

const BY_ELEMENT = new Map<string, UffType[]>();
for (const t of UFF_TYPES.values()) BY_ELEMENT.set(t.el, [...(BY_ELEMENT.get(t.el) ?? []), t]);

/** The most bonds an atom of each shape has. */
const ROOM: Readonly<Record<Lie, number>> = { end: 1, bridge: 2, "1": 2, "2": 3, R: 3, "3": 4, "4": 4, "6": 6 };
const SHAPE: Readonly<Record<Lie, string>> = { end: "one bond", bridge: "a bridge", "1": "linear", "2": "trigonal", R: "trigonal", "3": "tetrahedral", "4": "square planar", "6": "octahedral" };
const roman = (n: number) => ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"][n] ?? `${n}`;

/** The types and orders of `molecule`; or why it has none, each reason a sentence. */
export function uffTypes({ atoms, bonds }: FieldMolecule): Typed | Refused {
  const refused = new Set<string>();
  const without = new Set<number>();
  const refuse = (why: string, ...on: number[]) => {
    refused.add(why);
    for (const i of on) without.add(i);
  };
  const told = new Set<string>();
  const near: { to: number; bond: number; order: number; lent: boolean }[][] = atoms.map(() => []);
  const stars = new Set(bonds.flatMap((b) => (b.endpoints?.length ? [atoms[b.a].el === "*" ? b.a : b.b] : [])));
  bonds.forEach((b, bond) => {
    near[b.a].push({ to: b.b, bond, order: b.order, lent: !!b.dative });
    near[b.b].push({ to: b.a, bond, order: b.order, lent: !!b.dative });
  });
  atoms.forEach(({ el }, i) => {
    if (el === "*" ? !stars.has(i) : !elementOf(el)) refuse(el === "*" ? "An R group or a dummy atom stands for no element: UFF has nothing for it." : `UFF has no atom type for ${el}, which is no element.`, i);
  });
  if (refused.size) return { refused: [...refused], atoms: [...without] };
  const bound = boundIn({ atoms, bonds });

  const charge = (i: number) => atoms[i].charge ?? 0;
  const isMetal = (i: number) => anyMetal.has(atoms[i].el);
  /** An atom's bonds that are its own to count: not a pair it lends to a metal. */
  const own = near.map((es, i) => es.filter((e) => !(e.lent && isMetal(e.to) && !isMetal(i))));
  const count = own.map((es) => es.reduce((s, e) => s + e.order, 0));
  const doubles = own.map((es) => es.filter((e) => e.order === 2).length);
  const triple = own.map((es) => es.some((e) => e.order === 3));
  const rings = smallestRings(atoms.length, bonds.map((b) => [b.a, b.b] as const));
  const plain = atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) }));
  const aromatic = aromaticIn(plain, bonds, rings);

  const lent = lentBonds({ atoms, bonds });
  const orders = bonds.map((b, k) => (lent.has(k) || !(b.order > 0) ? HALF_ORDER : b.order));
  if (lent.size) told.add("A pair lent to boron, aluminium, gallium or indium is a bond of order 1/2.");
  if (bonds.some((b) => !(b.order > 0))) told.add("A bond drawn with no order is given the order 1/2.");
  for (const r of rings)
    if (r.length >= AROMATIC_RING && r.every((i) => aromatic.has(i)))
      r.forEach((i, k) => {
        const e = near[i].find((x) => x.to === r[(k + 1) % r.length]);
        if (e) orders[e.bond] = AROMATIC_ORDER;
      });

  // (a ring, or a chain of three, bound through all its atoms: its bonds are alike, whatever is drawn; a longer chain's as drawn)
  const inBound = new Set(bound.filter((b) => b.atoms.length > 2).flatMap((b) => b.atoms));
  for (const { atoms: run, metal, places } of bound) {
    const within = bonds.flatMap((b, k) => (run.includes(b.a) && run.includes(b.b) ? [k] : []));
    if (run.length > 2 && (within.length >= run.length || run.length === 3)) for (const k of within) orders[k] = AROMATIC_ORDER;
    told.add(`${atoms[metal].el} is bound to ${run.length} atoms of one ring or chain at once: UFF has no type for that. Each of them is held at one distance from ${atoms[metal].el}, and together they take the place of ${places === 1 ? "one bond" : `${places} bonds`}.`);
  }

  own.forEach((es, i) => {
    // (a noble gas has no valence to fill: all its bonds are more than that)
    if (count[i] > (D_ORBITAL_VALENCE[atoms[i].el] ?? (columnOf(atoms[i].el) === 18 ? 0 : Infinity))) for (const e of es) if (e.order === 2 && (atoms[e.to].el === "O" || atoms[e.to].el === "N")) orders[e.bond] = BEYOND_ORDER;
  });

  /** The end atoms of one element round `i` that share its double bonds with a charge, and their bonds. */
  const shared = atoms.map((_, i) => {
    const ends = own[i].filter((e) => near[e.to].length === 1 && (atoms[e.to].el === "O" || atoms[e.to].el === "S") && (e.order === 2 ? !charge(e.to) : e.order === 1 && charge(e.to) === -1));
    const of = ends.filter((e) => atoms[e.to].el === atoms[ends[0].to].el);
    return of.length === ends.length && of.some((e) => e.order === 2) && of.some((e) => e.order === 1) ? of : [];
  });
  const sharedEnd = new Map(shared.flatMap((es, i) => es.map((e) => [e.to, atoms[i].el === "C" || atoms[i].el === "N" ? "R" : "2"] as const)));
  shared.forEach((es, i) => {
    if (!es.length) return;
    const order = es.reduce((s, e) => s + orders[e.bond], 0) / es.length;
    for (const e of es) orders[e.bond] = order;
    told.add(`The ${atoms[es[0].to].el} atoms that share a double bond and a charge at ${atoms[i].el} are given one bond order, ${Number(order.toFixed(2))}.`);
  });

  const trigonalCarbon = (i: number) => atoms[i].el === "C" && !triple[i] && (aromatic.has(i) || doubles[i] === 1);
  const acyl = (i: number) => atoms[i].el === "C" && !aromatic.has(i) && own[i].some((e) => e.order === 2 && (atoms[e.to].el === "O" || atoms[e.to].el === "S"));
  /** Whether `i` has a lone pair and only single bonds, one of them to a trigonal atom. */
  const beside = (i: number) => count[i] === own[i].length && near[i].length < 4 && charge(i) <= 0 && own[i].some((e) => trigonalCarbon(e.to) || (atoms[e.to].el === "N" && (doubles[e.to] === 1 || aromatic.has(e.to))));
  const amideAt = (i: number) => (atoms[i].el === "N" && !aromatic.has(i) && beside(i) ? own[i].filter((e) => acyl(e.to)) : []);
  const amides = atoms.flatMap((_, i) => amideAt(i));
  for (const e of amides) orders[e.bond] = AMIDE_ORDER;
  const amideCarbon = new Set(amides.map((e) => e.to));

  /** The other carbon of an atom's C=C, or -1. */
  const mate = (i: number) => (trigonalCarbon(i) && !aromatic.has(i) ? own[i].find((e) => e.order === 2 && trigonalCarbon(e.to))?.to ?? -1 : -1);
  const besideAnother = (i: number) => mate(i) >= 0 && own[i].some((e) => e.order === 1 && (mate(e.to) >= 0 || (atoms[e.to].el === "C" && aromatic.has(e.to))));
  const conjugated = (i: number) => besideAnother(i) || (mate(i) >= 0 && besideAnother(mate(i)));

  /** The geometry an atom of the main groups has by its bonds. */
  const letter = (i: number): "1" | "2" | "R" | "3" => (aromatic.has(i) ? "R" : triple[i] || doubles[i] > 1 ? "1" : doubles[i] === 1 ? "2" : "3");
  /** The oxidation state a P, S or their like has by its bonds: the number of its electrons in them. */
  const state = (i: number) => count[i] + Math.abs(charge(i));

  const holds: HoldsBond[] = bonds.map((b) => ({ a: b.a, b: b.b, order: b.order, ...(b.dative ? { dative: true } : {}), ...(b.endpoints ? { endpoints: [...b.endpoints] } : {}) }));
  const held: HoldsAtom[] = atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0, ...(a.radical ? { radical: a.radical } : {}) }));
  const squares = new Map(metalGeometries(held, holds).map((g) => [g.metal, g.as] as const));

  /**
   * Whether the four donors on a nickel(II) are weak ones, which leave it a tetrahedron, as measured: halides or isothiocyanates, two or more, with none but
   * nitrogen, oxygen, sulfur or triarylphosphine donors beside them (L. M. Venanzi, J. Chem. Soc. 1958, 719-724; the like with two alkyl groups on
   * phosphorus are square, those with one are found as both: R. G. Hayter, F. S. Humiec, Inorg. Chem. 1965, 4, 1701-1706), unless the
   * two phosphorus atoms are in one small ring with the metal (G. R. Van Hecke, W. D. Horrocks, Inorg. Chem. 1966, 5, 1968-1974); or four
   * thiolates, each by itself (D. Swenson, N. C. Baenziger, D. Coucouvanis, J. Am. Chem. Soc. 1978, 100, 1932-1934).
   */
  const weakDonors = (i: number): boolean => {
    const on = near[i].map((e) => e.to);
    const within = (p: number, q: number, most: number) => rings.some((r) => r.length <= most && r.includes(p) && r.includes(i) && r.includes(q) && r.every((k) => k === i || !isMetal(k)));
    const aryl = (k: number) => atoms[k].el === "C" && aromatic.has(k);
    const pnictide = (k: number) => atoms[k].el === "P" || atoms[k].el === "As";
    const triaryl = (k: number) => pnictide(k) && near[k].every((e) => e.to === i || aryl(e.to));
    const halide = (k: number) => halogens.has(atoms[k].el) || (atoms[k].el === "N" && near[k].some((e) => e.to !== i && atoms[e.to].el === "C" && doubles[e.to] === 2 && near[e.to].length === 2));
    const others = on.filter((k) => !halide(k));
    if (others.length > 2) return others.length === 4 && others.every((k) => atoms[k].el === "S" && !doubles[k] && near[k].length === 2 && own[k].length + Math.abs(charge(k)) === 2) && !others.some((p) => others.some((q) => p !== q && within(p, q, Infinity)));
    return others.every((k) => ["N", "O", "S", "Se"].includes(atoms[k].el) || triaryl(k)) && !(others.length === 2 && others.every(pnictide) && within(others[0], others[1], BITE_RING));
  };

  const boundTo = (i: number) => bound.filter((b) => b.metal === i);
  /** The bonds round an atom, a ring or chain bound through all its atoms one of them. */
  const sites = (i: number) => near[i].length - boundTo(i).reduce((s, b) => s + (b.star < 0 ? b.atoms.length - 1 : 0), 0);
  /** A metal's type: of its element's, the one whose shape and then whose oxidation state is the atom's, told where it is another's. */
  const metalType = (i: number): UffType => {
    const { el } = atoms[i];
    const n = sites(i);
    const lies: Lie = n <= 2 ? "1" : n <= 4 ? (squares.get(i) === "square planar" && !(el === "Ni" && weakDonors(i)) ? "4" : "3") : "6";
    const group = groupOf(el);
    const d = group === null ? null : dElectrons(held, holds, i);
    const at = group === null ? (count[i] + charge(i) || null) : d === null ? null : group - d;
    const off = (t: UffType) => (t.lies === lies ? 0 : 2) + (t.state === null || at === null || t.state === at ? 0 : 1);
    const type = [...BY_ELEMENT.get(typedAs(el))!].sort((p, q) => off(p) - off(q))[0];
    const [shape, oxidation] = [type.lies !== "end" && n > 1 && type.lies !== lies, type.state !== null && at !== null && type.state !== at];
    if (type.lies === "end" && n > 1) told.add(`${el} has ${n} bonds here: UFF has only a type of one bond for it.`);
    else if (shape || oxidation)
      told.add(`${el} is taken as UFF's ${SHAPE[type.lies]} ${el}${type.state === null ? "" : `(${roman(type.state)})`}, the nearest it has: here it has ${n} ${n === 1 ? "bond" : "bonds"}${at === null || !oxidation ? "" : ` and is ${el}(${roman(at)})`}.`);
    return type;
  };

  /**
   * Whether a carbon with single bonds alone lies flat between its neighbours: a cation, a radical of three (measured of CH3) unless two or
   * more of them are N, O or F, which make it a pyramid (CF3), and a carbene whose two electrons are apart, wider than a tetrahedron's angle.
   */
  const flatCarbon = (i: number): boolean => {
    if (near[i].length === 3) return charge(i) === 1 || (!charge(i) && count[i] === 3 && own[i].filter((e) => ["N", "O", "F"].includes(atoms[e.to].el)).length < 2);
    return near[i].length === 2 && atoms[i].radical === "triplet";
  };

  const nameOf = (i: number): string => {
    const n = near[i].length;
    switch (atoms[i].el) {
      case "H":
        return n > 1 ? "H_b" : "H_";
      case "B":
        return n > 3 ? "B_3" : "B_2";
      case "C":
        if (inBound.has(i)) return "C_R";
        // (a ring's carbon bound to a metal by itself, as a cyclopentadienyl's may be, is a tetrahedron's middle)
        if (n > 3) return "C_3";
        return aromatic.has(i) || amideCarbon.has(i) || conjugated(i) ? "C_R" : letter(i) === "3" ? (flatCarbon(i) ? "C_2" : "C_3") : `C_${letter(i)}`;
      case "N":
        if (inBound.has(i)) return "N_R";
        if (n > 4) return "N_3";
        if (aromatic.has(i) || (n === 3 && doubles[i] > 0) || beside(i)) return "N_R";
        return `N_${letter(i)}`;
      case "O":
        if (n > 4) return "O_3";
        if (aromatic.has(i)) return "O_R";
        if (sharedEnd.has(i)) return `O_${sharedEnd.get(i)}`;
        if (doubles[i] === 1) return "O_2";
        if (triple[i]) return "O_1";
        if (n === 2 && near[i].every((e) => atoms[e.to].el === "Si" || atoms[e.to].el === "Al") && near[i].some((e) => atoms[e.to].el === "Si")) return "O_3_z";
        return beside(i) ? "O_R" : "O_3";
      case "P":
        return n === 4 && near[i].some((e) => transitionMetal.has(atoms[e.to].el)) ? "P_3+q" : state(i) > 3 ? "P_3+5" : "P_3+3";
      case "S":
        if (aromatic.has(i)) return "S_R";
        if (sharedEnd.has(i)) return `S_${sharedEnd.get(i)}`;
        if (n === 1 && doubles[i] === 1) return "S_2";
        if (n === 2 && beside(i)) return "S_R";
        return state(i) > 4 ? "S_3+6" : state(i) > 2 ? "S_3+4" : "S_3+2";
      default:
        return BY_ELEMENT.get(typedAs(atoms[i].el))![0].name;
    }
  };

  const types = atoms.map(({ el }, i): UffType => {
    if (el === "*") return CENTRE;
    const all = BY_ELEMENT.get(typedAs(el))!;
    if (typedAs(el) !== el) told.add(`UFF has no atom type for ${el}: it is given the numbers of ${typedAs(el)}, above it in its column, but its own bond lengths.`);
    if (anyMetal.has(el)) return metalType(i);
    const name = all.length === 1 ? all[0].name : nameOf(i);
    const n = near[i].length;
    const type = UFF_TYPES.get(name)!;
    const flat = el !== "H" && all.every((t) => t.lies !== "2") && doubles[i] === 1 && count[i] === n + 1 && (state(i) === 3 || state(i) === 4) && el !== "S";
    if (n > ROOM[type.lies]) told.add(`${el} has ${n} bonds here: the type taken for it, ${name}, is for ${ROOM[type.lies] === 1 ? "one bond" : `at most ${ROOM[type.lies]}`}.`);
    else if (flat) told.add(`${el} with a double bond is taken as ${name}, whose bonds are not in one plane: UFF has no trigonal type for it.`);
    else if (type.state !== null && n > 0 && el !== "P" && type.state !== state(i) && type.lies === "3") told.add(`${el}(${roman(state(i))}) is taken as ${name}, the only type UFF has near it.`);
    return type;
  });

  /** The bonds as a metal's electrons are counted by: a carbonyl lends its pair, also where it is drawn without charges by a plain bond. */
  const carbonyl = (c: number) => atoms[c].el === "C" && near[c].some((e) => e.order === 3 && atoms[e.to].el === "O");
  const lending = holds.map((b) => ((isMetal(b.a) && carbonyl(b.b)) || (isMetal(b.b) && carbonyl(b.a)) ? { ...b, dative: true } : b));
  /** Whether two atoms on `i` are in one small ring with it, as a chelate's donors are. */
  const inSmallRing = (i: number, p: number, q: number) => rings.some((r) => r.length <= SMALL_RING && r.includes(p) && r.includes(i) && r.includes(q));
  /**
   * Whether four of the atoms on a metal hold it in their plane, whatever its electrons: a porphyrin's or a phthalocyanine's, each beside the next
   * in a small ring, or a salen's, three such rings in a row and all four atoms trigonal.
   */
  const heldInPlane = (i: number): boolean => {
    const on = near[i].map((e) => e.to);
    const pairs = on.flatMap((p, k) => on.slice(k + 1).filter((q) => inSmallRing(i, p, q)).map((q) => [p, q] as const));
    const donors = on.filter((p) => pairs.some((pair) => pair.includes(p)));
    if (donors.length !== 4 || donors.some((p) => pairs.filter((pair) => pair.includes(p)).length > 2)) return false;
    return pairs.length === 4 || (pairs.length === 3 && donors.every((p) => types[p].lies === "R" || types[p].lies === "2"));
  };
  /** Four bonds at a metal of `d` electrons (null where they cannot be counted): a square at d8, nickel's by its donors, and where the element's only type is one, but at d10. */
  const fourAt = (i: number, d: number | null): Round => {
    if (d === SQUARE_PLANAR_D && atoms[i].el === "Ni") {
      const weak = weakDonors(i);
      told.add(`Ni(II) with four bonds is a square or a tetrahedron by how strong its donors are: here it is taken as a ${weak ? "tetrahedron, its donors weak ones" : "square"}.`);
      return weak ? "tetrahedron" : "square";
    }
    return d === SQUARE_PLANAR_D || (types[i].lies === "4" && d !== TETRAHEDRAL_D) ? "square" : "tetrahedron";
  };
  /** An atom's covalent radius (A), and by how much its single ligands `on` are smaller, in the mean. */
  const radius = (i: number) => SIZED.get(atoms[i].el)?.radius ?? (elementOf(atoms[i].el)?.radii?.[0] ?? 0) / 100;
  const smaller = (i: number, on: readonly number[]) => (on.length ? radius(i) - on.reduce((s, k) => s + radius(k), 0) / on.length : 0);
  const bonded = (p: number, q: number) => near[p].some((e) => e.to === q);
  /** The pairs of electrons a main-group atom below the second period keeps to itself; none beside a metal, which it lends them to, nor in a cluster, whose atoms bonded to one another share theirs. */
  const pairsOf = (i: number): number => {
    const others = near[i].map((e) => e.to);
    if (others.some((k) => anyMetal.has(atoms[k].el) || others.some((l) => bonded(k, l)))) return 0;
    const given = isMetal(i) ? own[i].reduce((s, e) => s + (e.lent ? 0 : e.order), 0) : count[i];
    return Math.max(0, Math.floor((columnOf(atoms[i].el) - 10 - charge(i) - given) / 2));
  };
  /** The shape of an atom of the carbon to neon columns below the second period, and of fluorine; undefined where its type has it: as many places as bonds, and fewer than five for bonds and pairs. */
  const crowdedAt = (i: number, n: number): Round | undefined => {
    const [pairs, column] = [pairsOf(i), columnOf(atoms[i].el)];
    const all = n + pairs;
    if (column < 18 && n <= ROOM[types[i].lies] && all < 5) return undefined;
    if (!pairs) return n === 2 ? "line" : n === 4 ? "tetrahedron" : n === 6 ? "octahedron" : "apart";
    // (a halogen between two atoms: 92 to 98 degrees in Ph2I+ and ICl2+; 110 between a chlorite's oxygens, and at a fluorine)
    if (all < 5) return n === 2 && !doubles[i] && atoms[i].el !== "F" ? "face" : "tetrahedron";
    if (n === 2) return "line";
    if (all === 5) return n === 4 ? "seesaw" : "T";
    if (all === 6) return n === 5 ? "pyramid" : n === 4 ? "square" : "T";
    if (n === 6 && pairs === 1) return !doubles[i] && smaller(i, near[i].map((e) => e.to)) > ROOM_FOR_PAIR ? "opened" : "octahedron";
    return n === 6 ? "octahedron" : n === 5 && pairs === 2 ? "pentagon" : "apart";
  };
  /** How the bonds round `i` lie, where that is not its type's to say; undefined where it is, as for an atom of the first row and of its valence. */
  const roundOf = (i: number): Round | undefined => {
    const { el } = atoms[i];
    const n = sites(i);
    const rings = boundTo(i);
    if (n < 2 || el === "*") return undefined;
    if (rings.length) {
      if (n === 2) return "line";
      // (one pair of electrons a ring, as an alkene: it takes a ligand's place; three, as benzene, and three ligands: an octahedron's faces)
      const places = rings.reduce((all, r) => all + r.places, n - rings.length);
      if (n === 4 && places === 4 && groupOf(el) !== null) {
        // (an alkene lends its pair and changes no count)
        const others = lending.filter((b) => !b.endpoints && !rings.some((r) => (b.a === i && r.atoms.includes(b.b)) || (b.b === i && r.atoms.includes(b.a))));
        return fourAt(i, dElectrons(held, others, i));
      }
      return places === 6 && rings.length === 1 && groupOf(el) !== null ? "face" : "apart";
    }
    if (["H", "C", "N", "O"].includes(el)) return n > (el === "H" ? 2 : 4) ? "apart" : undefined;
    const column = columnOf(el);
    // (a halide that bridges two metals: its type's one bond has no angle, and 180 degrees would close a ring of four on itself)
    if (column === 17 && near[i].some((e) => anyMetal.has(atoms[e.to].el))) return "face";
    if (column > 13) return crowdedAt(i, n);
    // (lithium's and sodium's four; the bonds of heavier ones, and of six, go where the ligands hold them, as a crown ether's do)
    if (typedAs(el) in ELECTRONEGATIVITY) return n === 4 && (el === "Li" || el === "Na") ? "tetrahedron" : undefined;
    if (el === "B") return n === 4 ? undefined : n === 2 ? "line" : "apart";
    // (two atoms of one small ring do not lie in line: a chelate's bite is near a right angle)
    if (n === 2) return inSmallRing(i, near[i][0].to, near[i][1].to) ? "face" : "line";
    const plane = groupOf(el) !== null && n < 6 && heldInPlane(i);
    if (n === 4) return plane ? "square" : fourAt(i, dElectrons(held, lending, i));
    return n === 6 || plane ? "octahedron" : "apart";
  };
  const round = new Map(atoms.flatMap((_, i) => {
    const way = roundOf(i);
    return way ? [[i, way] as const] : [];
  }));
  for (const [i, way] of round) if (way === "apart" && !boundTo(i).length) told.add(`${atoms[i].el} has ${near[i].length} bonds here, for which UFF has no shape: they are held as far apart as they can be.`);
  const pull = (i: number) => (halogens.has(atoms[i].el) && atoms[i].el !== "F" ? SIZED.get("Cl") : SIZED.get(atoms[i].el))?.pull ?? 0;
  /** How many atoms round `i` lie across from another where not all can, and those that do before the rest: the most electronegative of the single bonds'. */
  const endsAt = (i: number, way: Round): { ends: number; first: readonly number[] } => {
    const ends = way === "pyramid" ? 4 : way === "seesaw" || way === "T" || (way === "apart" && near[i].length === 5) ? 2 : 0;
    const single = near[i].filter((e) => e.order <= 1).map((e) => e.to);
    if (!ends || columnOf(atoms[i].el) < 14 || !single.length) return { ends, first: [] };
    const most = Math.max(...single.map(pull));
    const first = single.filter((k) => most - pull(k) < CLEAR);
    return { ends, first: ends === 2 && first.length === 2 && inSmallRing(i, first[0], first[1]) ? [] : first };
  };
  const apartAt = (i: number, way: Round): (readonly [number, number])[] => {
    const { ends, first } = endsAt(i, way);
    if (!first.length) return [];
    const others = ends - first.length;
    const all = near[i].map((e) => e.to);
    const across = (p: number, q: number) => others > 1 || (others > 0 ? first.includes(p) || first.includes(q) : first.includes(p) && first.includes(q));
    return all.flatMap((p, k) => all.slice(k + 1).flatMap((q) => (across(p, q) ? [] : [[p, q] as const])));
  };
  const notAcross = new Map([...round].map(([i, way]) => [i, apartAt(i, way)] as const).filter(([, pairs]) => pairs.length));
  const besidePairs = new Map([...round].flatMap(([i, way]) => {
    if (way !== "pyramid" && way !== "seesaw" && way !== "T") return [];
    const all = near[i].map((e) => e.to);
    const { ends, first } = endsAt(i, way);
    const lean = doubles[i] ? 0 : Math.max(0, LEAN * smaller(i, first.length ? first : all));
    return [[i, { lean, ends: first.length <= ends ? first : [], others: first.length >= ends ? all.filter((k) => !first.includes(k)) : [] }] as const];
  }));
  const wide = new Set(atoms.flatMap((_, i) => (types[i].angle === 120 && !round.has(i) && (inBound.has(i) || (types[i].el === "C" && !charge(i) && letter(i) === "3" && flatCarbon(i))) ? [i] : [])));
  return { types, orders, told: [...told], round, wide, notAcross, besidePairs, bound };
}
