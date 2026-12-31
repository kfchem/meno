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
 * resonant, as the authors' lengths of nitromethane have them (N-O 1.300 A). A bond a donor gives to a metal is a single one.
 */
import { elementOf } from "../../elements";
import { dElectrons, groupOf, metalGeometries, type HoldsAtom, type HoldsBond } from "../../metalHolds";
import { metal as anyMetal, transitionMetal } from "../../perception/elements";
import { aromaticIn } from "../../perception/flatRings";
import { smallestRings } from "../../perception/rings";
import type { FieldMolecule, Refused } from "../field";
import { UFF_TYPES, type Lie, type UffType } from "./table";

/** The order of an amide's C-N bond, and of an aromatic ring's bonds. */
const AMIDE_ORDER = 1.41;
const AROMATIC_ORDER = 1.5;
/** The order of a double bond that is more than its atom's valence, and that valence, by element. */
const BEYOND_ORDER = 3;
const VALENCE: Readonly<Record<string, number>> = { P: 3, As: 3, Sb: 3, S: 2, Se: 2, Te: 2, Cl: 1, Br: 1, I: 1 };
/** The least ring held to be aromatic by its atoms alone: the ring of four between two aromatic ones, a biphenylene's, is not. */
const AROMATIC_RING = 5;

export type Typed = { types: readonly UffType[]; orders: readonly number[]; told: readonly string[] };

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
  bonds.forEach((b, bond) => {
    if (b.endpoints?.length) refuse(`UFF as published has nothing for a ring or chain bound through all its atoms, as one is here to ${anyMetal.has(atoms[b.a].el) ? atoms[b.a].el : atoms[b.b].el}.`);
    else if (![1, 2, 3].includes(b.order)) refuse(`UFF as published has no bond of order ${b.order}.`);
    near[b.a].push({ to: b.b, bond, order: b.order, lent: !!b.dative });
    near[b.b].push({ to: b.a, bond, order: b.order, lent: !!b.dative });
  });
  atoms.forEach(({ el }, i) => {
    if (el !== "*" && !BY_ELEMENT.has(el)) refuse(elementOf(el) ? `UFF as published has no atom type for ${el}.` : `UFF has no atom type for ${el}, which is no element.`, i);
  });
  if (atoms.some((a) => a.el === "*") && !refused.size) refuse("UFF as published has nothing for a ring or chain bound through all its atoms.");
  if (refused.size) return { refused: [...refused], atoms: [...without] };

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

  const orders = bonds.map((b) => b.order);
  for (const r of rings)
    if (r.length >= AROMATIC_RING && r.every((i) => aromatic.has(i)))
      r.forEach((i, k) => {
        const e = near[i].find((x) => x.to === r[(k + 1) % r.length]);
        if (e) orders[e.bond] = AROMATIC_ORDER;
      });

  own.forEach((es, i) => {
    if (count[i] > (VALENCE[atoms[i].el] ?? Infinity)) for (const e of es) if (e.order === 2 && (atoms[e.to].el === "O" || atoms[e.to].el === "N")) orders[e.bond] = BEYOND_ORDER;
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

  const holds: HoldsBond[] = bonds.map((b) => ({ a: b.a, b: b.b, order: b.order, ...(b.dative ? { dative: true } : {}) }));
  const held: HoldsAtom[] = atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0, ...(a.radical ? { radical: a.radical } : {}) }));
  const squares = new Map(metalGeometries(held, holds).map((g) => [g.metal, g.as] as const));

  /** A metal's type: of its element's, the one whose shape and then whose oxidation state is the atom's, told where it is another's. */
  const metalType = (i: number): UffType => {
    const el = atoms[i].el;
    const n = near[i].length;
    const lies: Lie = n <= 2 ? "1" : n <= 4 ? (squares.get(i) === "square planar" ? "4" : "3") : "6";
    const group = groupOf(el);
    const d = group === null ? null : dElectrons(held, holds, i);
    const at = group === null ? (count[i] + charge(i) || null) : d === null ? null : group - d;
    const off = (t: UffType) => (t.lies === lies ? 0 : 2) + (t.state === null || at === null || t.state === at ? 0 : 1);
    const type = [...BY_ELEMENT.get(el)!].sort((p, q) => off(p) - off(q))[0];
    const [shape, oxidation] = [type.lies !== "end" && n > 1 && type.lies !== lies, type.state !== null && at !== null && type.state !== at];
    if (type.lies === "end" && n > 1) told.add(`${el} has ${n} bonds here: UFF has only a type of one bond for it.`);
    else if (shape || oxidation)
      told.add(`${el} is taken as UFF's ${SHAPE[type.lies]} ${el}${type.state === null ? "" : `(${roman(type.state)})`}, the nearest it has: here it has ${n} ${n === 1 ? "bond" : "bonds"}${at === null || !oxidation ? "" : ` and is ${el}(${roman(at)})`}.`);
    return type;
  };

  const nameOf = (i: number): string | null => {
    const n = near[i].length;
    switch (atoms[i].el) {
      case "H":
        return n > 2 ? null : n === 2 ? "H_b" : "H_";
      case "B":
        return n > 3 ? "B_3" : "B_2";
      case "C":
        if (n > 4) return null;
        return aromatic.has(i) || amideCarbon.has(i) || conjugated(i) ? "C_R" : letter(i) === "3" ? (charge(i) === 1 && n === 3 ? "C_2" : "C_3") : `C_${letter(i)}`;
      case "N":
        if (n > 4) return null;
        if (aromatic.has(i) || (n === 3 && doubles[i] > 0) || beside(i)) return "N_R";
        return `N_${letter(i)}`;
      case "O":
        if (n > 4) return null;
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
        return null;
    }
  };

  const types = atoms.map(({ el }, i): UffType => {
    const all = BY_ELEMENT.get(el)!;
    if (anyMetal.has(el)) return metalType(i);
    const name = all.length === 1 ? all[0].name : nameOf(i);
    const n = near[i].length;
    if (name === null) {
      refuse(`UFF as published has no atom type for ${el} with ${n} bonds.`, i);
      return all[0];
    }
    const type = UFF_TYPES.get(name)!;
    const flat = el !== "H" && all.every((t) => t.lies !== "2") && doubles[i] === 1 && count[i] === n + 1 && (state(i) === 3 || state(i) === 4) && el !== "S";
    if (n > ROOM[type.lies]) told.add(`${el} has ${n} bonds here: the type taken for it, ${name}, is for ${ROOM[type.lies] === 1 ? "one bond" : `at most ${ROOM[type.lies]}`}.`);
    else if (flat) told.add(`${el} with a double bond is taken as ${name}, whose bonds are not in one plane: UFF has no trigonal type for it.`);
    else if (type.state !== null && n > 0 && el !== "P" && type.state !== state(i) && type.lies === "3") told.add(`${el}(${roman(state(i))}) is taken as ${name}, the only type UFF has near it.`);
    return type;
  });
  return refused.size ? { refused: [...refused], atoms: [...without] } : { types, orders, told: [...told] };
}
