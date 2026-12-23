/**
 * Which atom of one molecule in 3D is which of another, by their bonds: what one is laid on the other by (./superpose; docs/WORKSPACE.md,
 * *Superposition*).
 *
 * - **One constitution** (`basis` "same"): the same elements, hydrogens and bonds, and the same charge in all; every atom but the hydrogens
 *   is paired, whatever order each file lists them in. The orders of the bonds are not asked: one compound can be drawn with its double
 *   bonds in more than one place - an acetylacetonate's on its metal, a carboxylate's, a cyanine's, a ring's - and two drawings of it are
 *   one constitution. They only choose between ways that lie as near as each other (`AS_NEAR`). A symmetric molecule can be paired in
 *   several ways - a phenyl turned over, a carboxylate's two O, a tert-butyl's methyls round - and the way of least RMSD is taken, so that
 *   none of these makes two alike structures look apart. All ways are tried up to `MOST_WAYS`; past it the best found from several starts,
 *   within a number of steps, is taken, and said not to be sure (`searched` false).
 * - **One skeleton** (`basis` "skeleton"): the same atoms but for the hydrogens, bonded alike, and as many hydrogens in all, but in other places -
 *   tautomers, a zwitterion and its uncharged form. Every atom is paired here too, and it is said that the two are not one constitution.
 * - **A part in common** (`basis` "shared"): the largest connected part the two have alike - the same elements, bonds of the same order,
 *   ring atoms on ring atoms - found by growing it bond by bond and going back (J. J. McGregor, Software Pract. Exper. 12, 23 (1982)), within
 *   `MOST_STEPS`: past it, the largest found. Of the ways it lies as well, the one that brings what is outside it nearest.
 * - **Which way round**: a centre that holds its arrangement in space - a carbon with four groups, a sulfoxide's S - is paired so that its
 *   groups run the same way round in both; a double bond so that it is cis, or trans, in both; an allene's axis and a metal's donors
 *   likewise (./pairedUnits, by Meno's own reading of places). So an isopropyl's two methyls, or a CH2's two hydrogens, are never exchanged
 *   to make a number smaller: beside a stereocentre they are two kinds of group. What the two molecules hold otherwise all the same is as
 *   little as can be, and named: nothing for two conformers, every stereocentre for two enantiomers.
 *
 * What a file does not say is not asked. Hydrogens are its hydrogen atoms and those its valences leave (`hydrogensSaid`); a file without
 * any - an entry's ligand - says those of its carbons, but not which of an acid's two O has one, nor its charges: there the number of
 * double bonds stands in for them (`wholesAlike`). Where a file gives no orders (an XYZ file, a PDB entry), atoms are alike by element and,
 * where both molecules have their hydrogens, by how many atoms are bonded to them.
 *
 * In a part in common, bond orders are compared where both molecules have them: a Kekulé structure as its aromatic form; a bond to a metal
 * as a bond of whatever order; and the bonds between two ends alike that single and double bonds run between by turns - a carboxylate's
 * (a nitro's, a phosphate's, an amidinium's), a cyanine's, a chelate's on its metal (`sharedOrders`) - as single or double ones, whichever
 * the other has. An oxide of S, P, Se or the like is one, drawn S=O or S(+)-O(-), as Meno's identity has it (`written`). Pure.
 */
import { COORDINATION_BOND } from "./molecule";
import { aromaticForm } from "./perception/aromatic";
import { unchargedEnds } from "./perception/chalcogenEnds";
import { notMetal } from "./perception/elements";
import { hydrogenCounts } from "./perception/hydrogens";
import { valenceOrders } from "./perception/kekule";
import { ringParts } from "./perception/rings";
import { CENTRE_ELEMENTS } from "./perception/stereo/candidates";
import { lonePairCentres } from "./perception/stereo/lonePairs";
import { difference, differing, differs, inSpace, spaceWithin, unitsOf, type Differing, type InSpace, type Unit } from "./pairedUnits";
import { carried, centred, fitted, fixesTurn, rmsdCentred, type Fit, type Point } from "./rigidFit";

/** A molecule in 3D as pairing reads it: its atoms, and its bonds by their places in the list, of CTfile bond types; `bondOrders` "unknown" where its file gave none and none have been found or given since. */
export type PairedStructure = {
  atoms: readonly (Point & { el: string; charge?: number })[];
  bonds: readonly { a1: number; a2: number; order: number }[];
  bondOrders?: string;
};

/** Atoms paired: each pair an atom of the first molecule and its partner in the second, by their places in the lists - those the fit is of, and the rest (`rest`), paired but not chosen; what they were paired by; what the first holds the other way round, by the second's atoms (./pairedUnits); and whether every way there is was looked at. */
export type Paired = { pairs: [number, number][]; rest: [number, number][]; basis: "same" | "skeleton" | "shared"; searched: boolean } & Differing;

/** The most ways of pairing two molecules of one constitution that are all tried: the number a molecule's own ways onto itself are held to elsewhere. */
const MOST_WAYS = 1000;
/** The most parts of one size, of different atoms, that a search keeps to choose from; and the most there are once each is given the other ends it could have. */
const MOST_PARTS = 100;
const MOST_WITH_ENDS = 400;
/** How many bonds out two atoms' surroundings are compared, for the likeliest partner to be tried first. */
const ALIKE_ROUNDS = 6;
/** The most steps - an atom tried as another's partner - a search takes before what it has found by then is taken. */
const MOST_STEPS = 200_000;
/** The most atoms two molecules' shared part is looked for among, hydrogens left out. */
export const SHARED_MOST_ATOMS = 400;
/** Ways a shared part lies that differ by no more than this in RMSD, in ångströms, fit as well as each other: what is outside the part then says which is taken. */
const FIT_ALIKE = 0.1;
/** RMSDs of two ways of pairing one constitution that differ by no more than this, in ångströms, are as near as each other: the double bonds as they are drawn then say which is taken. */
const AS_NEAR = 1e-3;

/** The kinds of bond that are no order of their own: to a metal; one of a group's that share their orders (a carboxylate's); and what is added where a bond is in a ring. */
const TO_A_METAL = 0;
const SHARED_ORDER = 5;
const IN_A_RING = 10;
const HYDROGEN_BOND = 10;
/** The bonds of an atom that three groups lie flat about, as drawn: double, aromatic. */
const FLAT: ReadonlySet<number> = new Set([2, 4]);
/** The atoms a group shares its double bond, and its charge, between. */
const SHARING: ReadonlySet<string> = new Set(["O", "S", "Se", "N"]);
/** The most steps taken looking for the bonds of a molecule's groups that share their orders. */
const SHARING_STEPS = 20_000;
/** Elements whose lone pair can hold three groups in a pyramid; N's only where Meno's rule says so (`lonePairCentres`). */
const HOLDS_A_PYRAMID: ReadonlySet<string> = new Set(["P", "As", "Sb", "S", "Se", "Te"]);
/** Of the elements a centre may be, those whose lone pair takes a fourth group's place: three groups on any other leave room for a hydrogen, and are flat where there is none. */
const CARRIES_A_PAIR: ReadonlySet<string> = new Set(["N", "P", "As", "Sb", "Bi", "S", "Se", "Te"]);

type V3 = [number, number, number];

/** A molecule's atoms that take part, by their own numbers here: `of`, each one's place in the molecule's list. */
type Graph = {
  of: number[];
  el: string[];
  /** A number two atoms must have in common besides their element to be alike: their hydrogens, or how many atoms are bonded to them; the same for all where neither file says. */
  mark: number[];
  inRing: boolean[];
  /** The atoms bonded to each, with the kind of the bond, by which it is compared. */
  near: Map<number, number>[];
  /** The same, with the bond's order as it is drawn, a ring's aromatic bonds one. */
  drawn: Map<number, number>[];
  at: V3[];
  /** Whether each could be a centre that holds its arrangement, its geometry not asked. */
  holds: boolean[];
  /** What its places give of its double bonds, axes and metals. */
  space: InSpace;
};

const isHydrogen = (el: string) => el === "H" || el === "D" || el === "T";

/** Whether two bonds are alike: of one kind; or the one of a group that shares its orders, and the other single or double. Both in a ring, or neither. */
const bondsAlike = (x: number, y: number): boolean => {
  if (x === y) return true;
  const [a, b] = [Math.min(x, y), Math.max(x, y)];
  return b % IN_A_RING === SHARED_ORDER && b - a < SHARED_ORDER && (a % IN_A_RING === 1 || a % IN_A_RING === 2);
};

/** A kind of bond as atoms are sorted by their bonds: one for all that `bondsAlike` may take for each other. */
const bondSort = (o: number) => (o % IN_A_RING === 2 || o % IN_A_RING === SHARED_ORDER ? o - (o % IN_A_RING) + 1 : o);

type Drawn = { atoms: readonly { el: string; charge: number; hs: number }[]; bonds: readonly { a: number; b: number; order: number }[] };

/**
 * The bonds of groups that share their orders: those between two atoms alike - O, S, Se or N, with as many hydrogens and as many other
 * neighbours, both on a metal or neither - that single and double bonds by turns run between, so that the double bonds could as well be
 * drawn from the other end: the one has a single bond and the charge, or the metal, that goes with it, the other the double bond. A
 * carboxylate's, a nitro group's, a phosphate's and a sulfonate's; an amidinium's and a cyanine's, the charge on the N of the double bond;
 * a chelate's on its metal - a carboxylate's, an acetylacetonate's, an amidinate's. Not through an aromatic ring, whose bonds are one kind
 * as they are. `bare`: a structure without hydrogens, whose acids' two O cannot be told apart either.
 */
function sharedOrders({ atoms, bonds }: Drawn, bare: boolean): Set<number> {
  const around = atoms.map((): { to: number; bond: number }[] => []);
  const onMetal = atoms.map(() => false);
  bonds.forEach((b, k) => {
    for (const [x, y] of [[b.a, b.b], [b.b, b.a]]) {
      if (!notMetal.has(atoms[y].el)) onMetal[x] = true;
      else if (notMetal.has(atoms[x].el)) around[x].push({ to: y, bond: k });
    }
  });
  const order = (k: number) => bonds[k].order;
  const alike = (x: number, y: number) =>
    atoms[x].el === atoms[y].el && atoms[x].hs === atoms[y].hs && onMetal[x] === onMetal[y] && around[x].length === around[y].length;
  const out = new Set<number>();
  let steps = 0;
  atoms.forEach((one, from) => {
    const { el, charge, hs } = one;
    if (!SHARING.has(el) || around[from].some((e) => order(e.bond) !== 1)) return;
    if (el !== "N" && hs) return;
    const [end, given] = [around[from].length === 1, charge < 0 || onMetal[from]];
    // (an N with its lone pair gives it to an N with the charge: an amidinium's)
    const lends = el === "N" && charge === 0 && !onMetal[from];
    if (!given && !lends && !(bare && end && charge === 0)) return;
    const takes = (x: number) => alike(from, x) && (lends ? atoms[x].charge > 0 || (bare && end) : atoms[x].charge === 0 || onMetal[x]);
    // (single and double by turns: from each atom come to by a double bond on by a single one, and by a double one from there)
    const seen = new Set([from]);
    const path: number[] = [];
    const on = (at: number) => {
      for (const s of around[at]) {
        if (seen.has(s.to) || order(s.bond) !== 1) continue;
        for (const d of around[s.to]) {
          if (seen.has(d.to) || order(d.bond) !== 2 || ++steps > SHARING_STEPS) continue;
          path.push(s.bond, d.bond);
          if (takes(d.to)) for (const k of path) out.add(k);
          seen.add(s.to).add(d.to);
          on(d.to);
          seen.delete(s.to);
          seen.delete(d.to);
          path.length -= 2;
        }
      }
    };
    on(from);
  });
  return out;
}

/** A structure's own bonds, each pair of atoms once: no hydrogen bond. */
function bondsOf(s: PairedStructure): { a: number; b: number; order: number }[] {
  const joined = new Set<string>();
  return s.bonds.flatMap(({ a1, a2, order }) => {
    const key = `${Math.min(a1, a2)} ${Math.max(a1, a2)}`;
    if (order === HYDROGEN_BOND || a1 === a2 || joined.has(key)) return [];
    joined.add(key);
    return [{ a: a1, b: a2, order }];
  });
}

/** A structure with its oxides of S, P, Se and their like written one way, as Meno's identity has them (./perception/chalcogenEnds): S(+)-O(-) as S=O. */
function written(s: PairedStructure): PairedStructure {
  if (ordersUnknown(s)) return s;
  const bonds = bondsOf(s);
  const g = { atoms: s.atoms.map(({ el, charge }) => ({ el, ...(charge ? { charge } : {}) })), bonds };
  const one = unchargedEnds(g);
  if (one === g) return s;
  return { atoms: s.atoms.map((a, i) => ({ ...a, charge: one.atoms[i].charge ?? 0 })), bonds: one.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order })) };
}

const ordersUnknown = (s: PairedStructure) => s.bondOrders === "unknown";
const hasHydrogens = (s: PairedStructure) => s.atoms.some((a) => isHydrogen(a.el));

/**
 * How many hydrogens each atom has, as its file says: the hydrogen atoms bonded to it, and those its valence leaves where the bonds'
 * orders are given - not of an atom on a metal. `every`: of every atom; a file with no hydrogen atom says those of its carbons, but not
 * whether an acid's O or an amine's N has one. Null where nothing is said.
 */
function hydrogensSaid(s: PairedStructure): { counts: number[]; every: boolean } | null {
  const every = hasHydrogens(s);
  if (!every && ordersUnknown(s)) return null;
  const bonds = bondsOf(s);
  const left = ordersUnknown(s) ? null : hydrogenCounts(s.atoms, bonds);
  const counts = s.atoms.map(() => 0);
  const onMetal = s.atoms.map(() => false);
  for (const { a, b } of bonds)
    for (const [x, y] of [[a, b], [b, a]]) {
      if (isHydrogen(s.atoms[y].el)) counts[x]++;
      if (!notMetal.has(s.atoms[y].el)) onMetal[x] = true;
    }
  return { counts: counts.map((n, i) => (!left || isHydrogen(s.atoms[i].el) || onMetal[i] ? n : n + left[i])), every };
}

/** The hydrogens by which two structures' atoms are compared, atom by atom of each: every atom's where both say them; the carbons' where one does not say the rest, but on a metal, whose bonds are drawn in more than one way; -1 for an atom not compared by them. */
function hydrogensCompared(first: PairedStructure, second: PairedStructure): [number[], number[]] {
  const said = [hydrogensSaid(first), hydrogensSaid(second)];
  const [one, two] = [first, second].map((s, k) => {
    const its = said[k];
    if (!its || !said[1 - k]) return s.atoms.map(() => -1);
    if (said.every((x) => x!.every)) return its.counts;
    const onMetal = new Set(s.bonds.flatMap(({ a1, a2 }) => [...(notMetal.has(s.atoms[a2].el) ? [] : [a1]), ...(notMetal.has(s.atoms[a1].el) ? [] : [a2])]));
    return its.counts.map((n, i) => (s.atoms[i].el === "C" && !onMetal.has(i) ? n : -1));
  });
  return [one, two];
}

/**
 * Whether two structures, as wholes, can be one constitution: of one charge, where both say all their hydrogens and the orders of their
 * bonds; where one is without hydrogens - and so, as often, without its charges -, with as many double bonds, a triple one counted twice,
 * unless there is a metal, whose bonds and carbonyls are drawn in more than one way. Nothing is asked where a file gives no orders.
 */
function wholesAlike(first: PairedStructure, second: PairedStructure, mine: readonly number[], theirs: readonly number[]): boolean {
  if (ordersUnknown(first) || ordersUnknown(second)) return true;
  const each = [[first, mine], [second, theirs]] as const;
  const sum = (xs: readonly number[]) => xs.reduce((x, y) => x + y, 0);
  if (each.every(([s]) => hasHydrogens(s))) {
    const [q, r] = each.map(([s, of]) => sum(of.map((i) => s.atoms[i].charge ?? 0)));
    return q === r;
  }
  if (each.some(([s, of]) => of.some((i) => !notMetal.has(s.atoms[i].el)))) return true;
  const [d, e] = each.map(([s, of]) => {
    const [bonds, within] = [bondsOf(s), new Set(of)];
    return sum(valenceOrders(s.atoms, bonds).map((o, k) => (o > 1 && o <= 3 && within.has(bonds[k].a) && within.has(bonds[k].b) ? o - 1 : 0)));
  });
  return d === e;
}

/** Whether two structures that are not one constitution have as many hydrogens as each other, and one charge, where both say them: tautomers, if their skeletons are one. */
function hydrogensMoved(first: PairedStructure, second: PairedStructure, mine: readonly number[], theirs: readonly number[]): boolean {
  const [one, two] = [[first, mine] as const, [second, theirs] as const].map(([s, of]) => {
    const said = hydrogensSaid(s);
    return said?.every ? [said.counts, s.atoms.map((a) => a.charge ?? 0)].map((each) => of.reduce((sum, i) => sum + (isHydrogen(s.atoms[i].el) ? 0 : each[i]), 0)) : null;
  });
  return !!one && !!two && one[0] === two[0] && (one[1] === two[1] || ordersUnknown(first) || ordersUnknown(second));
}

/** What a structure's atoms and bonds are compared by: the orders of its bonds where they are known, `whole` where they are but drawn and only what is joined to what is compared; and each atom's `mark`. */
type Compared = { orders: boolean; whole: boolean; mark: readonly number[] };

function graphOf(s: PairedStructure, atoms: readonly number[], hydrogens: boolean, { orders, whole, mark }: Compared): Graph {
  const of = atoms.filter((i) => s.atoms[i].el !== "*" && (hydrogens || !isHydrogen(s.atoms[i].el)));
  const place = new Map(of.map((i, k) => [i, k]));
  const hs = s.atoms.map(() => 0);
  const bonds: { a: number; b: number; order: number }[] = [];
  for (const { a: a1, b: a2, order } of bondsOf(s)) {
    if (isHydrogen(s.atoms[a2].el)) hs[a1]++;
    if (isHydrogen(s.atoms[a1].el)) hs[a2]++;
    const [a, b] = [place.get(a1), place.get(a2)];
    if (a !== undefined && b !== undefined) bonds.push({ a, b, order: orders ? order : 1 });
  }
  const el = of.map((i) => s.atoms[i].el);
  const metal = (k: number) => !notMetal.has(el[k]);
  const charged = of.map((i) => ({ el: s.atoms[i].el, ...(s.atoms[i].charge ? { charge: s.atoms[i].charge } : {}) }));
  const holdsByPair = lonePairCentres(
    charged.map((a, k) => ({ ...a, hs: hydrogens ? 0 : hs[of[k]] })),
    bonds,
  );
  const kinds = bonds.map((b) => b.order);
  const near = of.map(() => new Map<number, number>());
  const drawn = of.map(() => new Map<number, number>());
  const shown = orders ? aromaticForm({ atoms: charged, bonds }).bonds : bonds;
  const shares = orders ? sharedOrders({ atoms: charged.map((a, k) => ({ el: a.el, charge: a.charge ?? 0, hs: hs[of[k]] })), bonds: shown }, !hasHydrogens(s)) : new Set<number>();
  if (whole) kinds.fill(1);
  else if (orders) {
    shown.forEach((b, k) => (kinds[k] = b.order));
    for (const k of shares) kinds[k] = SHARED_ORDER;
  }
  bonds.forEach((b, k) => {
    if (metal(b.a) || metal(b.b) || b.order === COORDINATION_BOND) kinds[k] = TO_A_METAL;
  });
  const inRing = of.map(() => false);
  const rings = ringParts(
    of.length,
    bonds.map((b) => [b.a, b.b] as const),
  );
  for (const part of rings) {
    for (const k of part.edges) kinds[k] += IN_A_RING;
    for (const a of part.atoms) inRing[a] = true;
  }
  bonds.forEach(({ a, b }, k) => {
    near[a].set(b, kinds[k]);
    near[b].set(a, kinds[k]);
    drawn[a].set(b, shown[k].order);
    drawn[b].set(a, shown[k].order);
  });
  // (flat by what it is, and not by how it stands: a coordinate entry can give a carboxylate's carbon as steep a pyramid as a tetrahedral one's. By its bonds' orders - or, where a file has none, by two O, S or N that end on it)
  const flat = (k: number) => {
    if (orders) return [...drawn[k].values()].some((o) => FLAT.has(o));
    const ends = [...near[k].keys()].filter((j) => near[j].size === 1).map((j) => el[j]);
    return ["O", "S", "N"].some((x) => ends.filter((e) => e === x).length > 1);
  };
  const joins = bondsOf(s).filter((b) => place.has(b.a) || place.has(b.b));
  const holds = of.map((_, k) => {
    // (a metal's donors are read as such: ./donorShape)
    if (metal(k) || !CENTRE_ELEMENTS.has(el[k])) return false;
    const n = near[k].size;
    if (n === 4) return true;
    if (n !== 3) return false;
    if (el[k] === "N") return holdsByPair(k);
    return HOLDS_A_PYRAMID.has(el[k]) || (!CARRIES_A_PAIR.has(el[k]) && !flat(k));
  });
  // (read with what each atom is bonded to that takes no part itself: its hydrogens, a metal's donors in a chain)
  const beside = [...new Set([...of, ...joins.flatMap((b) => [b.a, b.b])])];
  const its = new Map(beside.map((i, k) => [i, k]));
  const orderOf = new Map(bonds.map((b, k) => [`${of[b.a]} ${of[b.b]}`, k]));
  const all = joins.map((b) => ({ a: its.get(b.a)!, b: its.get(b.b)!, k: orderOf.get(`${b.a} ${b.b}`), order: orders ? b.order : 1 }));
  const space = inSpace(
    {
      atoms: beside.map((i) => s.atoms[i]),
      of: beside,
      bonds: all.map(({ a, b, k, order }) => ({ a, b, order: k === undefined ? order : shown[k].order })),
      shared: new Set(all.flatMap(({ k }, n) => (k !== undefined && shares.has(k) ? [n] : []))),
    },
    new Map(of.map((i, k) => [its.get(i)!, k])),
  );
  return { of, el, mark: of.map((i) => mark[i]), inRing, near, drawn, at: of.map((i): V3 => [s.atoms[i].x, s.atoms[i].y, s.atoms[i].z]), holds, space };
}

const point = ([x, y, z]: V3): Point => ({ x, y, z });

/** How far apart a pairing leaves the atoms measured, `t`'s laid on `p`'s. */
function apartBy(p: Graph, t: Graph, map: ArrayLike<number>, measured: readonly number[]): number {
  const a: number[] = [];
  const b: number[] = [];
  for (const k of measured) {
    if (map[k] < 0) continue;
    a.push(...p.at[k]);
    b.push(...t.at[map[k]]);
  }
  return rmsdCentred(centred(a), centred(b));
}

/** The move that lays `t` on `p` by a pairing's atoms measured. */
function fitBy(p: Graph, t: Graph, map: ArrayLike<number>, measured: readonly number[]): Fit {
  const by = measured.filter((k) => map[k] >= 0);
  return fitted(
    by.map((k) => point(t.at[map[k]])),
    by.map((k) => point(p.at[k])),
  );
}

/** How many bonds away, at most, atoms are told apart by what stands there: enough for any but a polymer's chain, whose middle the search itself tells. */
const KIND_ROUNDS = 40;

/** The two graphs' atoms sorted into kinds alike by what they are and, step by step, what they are bonded to: each atom's kind, one numbering for both. Null where the two do not have as many of each: not one constitution. */
function kindsOf(p: Graph, t: Graph): { p: Int32Array; t: Int32Array } | null {
  const n = p.of.length;
  if (n !== t.of.length || p.near.reduce((s, m) => s + m.size, 0) !== t.near.reduce((s, m) => s + m.size, 0)) return null;
  let names = new Map<string, number>();
  const named = (s: string) => names.get(s) ?? names.set(s, names.size).get(s)!;
  const first = (g: Graph) => Int32Array.from(g.of, (_, k) => named(`${g.el[k]} ${g.near[k].size} ${g.inRing[k] ? 1 : 0} ${g.mark[k]}`));
  let [a, b] = [first(p), first(t)];
  const alike = () => {
    const count = new Int32Array(names.size);
    for (const k of a) count[k]++;
    for (const k of b) count[k]--;
    return count.every((c) => c === 0);
  };
  if (!alike()) return null;
  for (let size = names.size, round = 0; ; size = names.size, round++) {
    if (round >= KIND_ROUNDS) return { p: a, t: b };
    names = new Map();
    const next = (g: Graph, was: Int32Array) =>
      Int32Array.from(g.of, (_, k) => named(`${was[k]}|${[...g.near[k]].map(([j, o]) => `${was[j]}:${bondSort(o)}`).sort().join()}`));
    [a, b] = [next(p, a), next(t, b)];
    if (!alike()) return null;
    if (names.size === size) return { p: a, t: b };
  }
}

type Kinds = { p: Int32Array; t: Int32Array };
type Asked = {
  /** The most ways wanted, and the most steps taken for them. */
  most: number;
  steps: number;
  /** The most the two may differ by, at the places compared (./pairedUnits `differs`). */
  differ: number;
  /** Atoms whose partners tell one way from another; the rest are paired as they come. All, where none are given. */
  telling?: ReadonlySet<number>;
  /** The atom to begin with, and its partner. */
  start?: readonly [number, number];
  /** The move under which each atom's partner is looked for nearest it first; else in the lists' order, its own place first. */
  under?: Fit;
  /** A pairing whose partners are tried before any other. */
  prefer?: ArrayLike<number>;
  /** The orders atoms are gone through in, by the one they begin with, for searches of the same two graphs to share. */
  orders?: Map<number, Order>;
};

/** The order a graph's atoms are gone through in: each after one bonded to it, `from` it; `before`, its bonds to those before it; `whole`, the places compared whose atoms are all paired at its turn. */
type Order = { order: number[]; from: Int32Array; turn: Int32Array; before: [number, number][][]; whole: Unit[][] };

/** A part at a time, each from its atom of the rarest kind - or from `start`. */
function orderOf(p: Graph, kinds: Kinds, start?: number): Order {
  const n = p.of.length;
  const order: number[] = [];
  const from = new Int32Array(n).fill(-1);
  const turn = new Int32Array(n).fill(-1);
  const add = (k: number, by: number) => {
    turn[k] = order.length;
    from[k] = by;
    order.push(k);
  };
  const many = new Map<number, number>();
  for (const k of kinds.p) many.set(k, (many.get(k) ?? 0) + 1);
  const starts = p.of.map((_, k) => k).sort((x, y) => many.get(kinds.p[x])! - many.get(kinds.p[y])! || p.near[y].size - p.near[x].size || x - y);
  if (start !== undefined) starts.unshift(start);
  for (const s of starts) {
    if (turn[s] >= 0) continue;
    for (let q = (add(s, -1), order.length - 1); q < order.length; q++) for (const k of p.near[order[q]].keys()) if (turn[k] < 0) add(k, order[q]);
  }
  const whole: Unit[][] = order.map(() => []);
  for (const u of unitsOf(p)) whole[Math.max(...u.atoms.map((k) => turn[k]))].push(u);
  return { order, from, turn, before: order.map((k, i) => [...p.near[k]].filter(([j]) => turn[j] < i)), whole };
}

/**
 * The ways `p`'s atoms are `t`'s, one constitution: searched for atom by atom, each after one bonded to it, each taken only to an atom of
 * its kind bonded to the partners of those before it by bonds of the same kinds, and no more than `differ` held the other way round.
 * Without recursion: a long chain would overflow the stack.
 */
function waysOnto(p: Graph, t: Graph, kinds: Kinds, asked: Asked): { ways: Int32Array[]; complete: boolean; steps: number } {
  const n = p.of.length;
  const begun = asked.start ? asked.start[0] : -1;
  const { order, from, turn, before, whole } = asked.orders?.get(begun) ?? orderOf(p, kinds, asked.start?.[0]);
  asked.orders?.set(begun, { order, from, turn, before, whole });
  const last = asked.telling ? Math.max(-1, ...[...asked.telling].map((k) => turn[k])) : n - 1;
  const byKind = new Map<number, number[]>();
  kinds.t.forEach((k, j) => (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(j));
  const map = new Int32Array(n).fill(-1);
  const taken = new Uint8Array(n);
  const flipped = new Int32Array(n + 1);
  let steps = 0;
  const { under } = asked;
  const here = under ? p.at.map(point) : [];
  const laid = under && t.at.map((at) => carried(under, point(at)));
  const wanted = (i: number): number[] => {
    const k = order[i];
    if (asked.start && k === asked.start[0]) return [asked.start[1]];
    const among = from[k] >= 0 ? [...t.near[map[from[k]]].keys()].filter((j) => kinds.t[j] === kinds.p[k]) : [...(byKind.get(kinds.p[k]) ?? [])];
    if (among.length < 2) return among;
    if (laid) {
      // (looking through many - water on water - is work too)
      steps += among.length >> 2;
      const first = asked.prefer ? asked.prefer[k] : -1;
      const { x, y, z } = here[k];
      const far = (j: number) => (j === first ? -1 : (laid[j].x - x) ** 2 + (laid[j].y - y) ** 2 + (laid[j].z - z) ** 2);
      return among.map((j) => ({ j, far: far(j) })).sort((a, b) => a.far - b.far).map(({ j }) => j);
    }
    const own = among.indexOf(k);
    if (own > 0) among.unshift(...among.splice(own, 1));
    return among;
  };
  const ways: Int32Array[] = [];
  const choices: { list: number[]; next: number }[] = [];
  if (n) choices.push({ list: wanted(0), next: 0 });
  while (choices.length) {
    const i = choices.length - 1;
    const k = order[i];
    const top = choices[i];
    if (map[k] >= 0) {
      taken[map[k]] = 0;
      map[k] = -1;
    }
    if (top.next >= top.list.length) {
      choices.pop();
      continue;
    }
    if (++steps > asked.steps) return { ways, complete: false, steps };
    const j = top.list[top.next++];
    if (taken[j] || kinds.t[j] !== kinds.p[k]) continue;
    let bonds = 0;
    for (const q of t.near[j].keys()) if (taken[q]) bonds++;
    if (bonds !== before[i].length || !before[i].every(([q, o]) => bondsAlike(t.near[j].get(map[q]) ?? NaN, o))) continue;
    map[k] = j;
    taken[j] = 1;
    let other = flipped[i];
    for (const u of whole[i]) other += differs(p, t, u, map);
    if (other > asked.differ) continue;
    flipped[i + 1] = other;
    if (i + 1 < n) {
      choices.push({ list: wanted(i + 1), next: 0 });
      continue;
    }
    ways.push(map.slice());
    if (ways.length >= asked.most) return { ways, complete: false, steps };
    // (what comes after the last atom that tells one way from another is one way however it is paired)
    while (choices.length - 1 > last) {
      const at = order[choices.length - 1];
      taken[map[at]] = 0;
      map[at] = -1;
      choices.pop();
    }
  }
  return { ways, complete: true, steps };
}

/** How many bonds a pairing takes onto bonds drawn of the same order. */
function drawnAlike(p: Graph, t: Graph, map: ArrayLike<number>): number {
  let n = 0;
  p.drawn.forEach((around, k) => around.forEach((o, j) => (n += Number(j > k && t.drawn[map[k]].get(map[j]) === o))));
  return n;
}

/** One constitution's atoms paired at the least RMSD over `measured` - of ways as near as each other (`AS_NEAR`), the one with the most bonds onto bonds drawn alike -, within about `steps` steps of each kind of search - and, `alike`, each way found that comes within `FIT_ALIKE` of it. Null where the two are not one. */
function sameOnto(p: Graph, t: Graph, measured: readonly number[], steps = MOST_STEPS): { map: Int32Array; alike: Int32Array[]; searched: boolean } | null {
  const kinds = kindsOf(p, t);
  if (!kinds) return null;
  const n = p.of.length;
  const orders = new Map<number, Order>();
  const one = waysOnto(p, t, kinds, { most: 1, steps: MOST_STEPS, differ: Infinity, orders }).ways[0];
  if (!one) return null;
  const telling = measured.length < n ? new Set(measured) : undefined;
  // (as little the other way round as can be: nothing, then one, up to what the first way has)
  const top = difference(p, t, one);
  let found = { ways: [one], complete: false };
  let differ = 0;
  for (; differ <= top; differ++) {
    found = waysOnto(p, t, kinds, { most: MOST_WAYS + 1, steps, differ, telling, orders });
    if (found.ways.length || !found.complete) break;
  }
  if (!found.ways.length) {
    found = { ways: [one], complete: false };
    differ = top;
  }
  type Way = { map: Int32Array; rmsd: number };
  const least = (ways: readonly Way[], searched: boolean) => {
    const nearest = Math.min(...ways.map((w) => w.rmsd));
    const best = ways
      .filter((w) => w.rmsd <= nearest + AS_NEAR)
      .map((w) => ({ ...w, drawn: drawnAlike(p, t, w.map) }))
      .reduce((x, y) => (y.drawn > x.drawn || (y.drawn === x.drawn && y.rmsd < x.rmsd - 1e-6) ? y : x));
    return { map: best.map, alike: ways.filter((w) => w.rmsd <= best.rmsd + FIT_ALIKE).map((w) => w.map), searched };
  };
  const told = found.ways.map((map): Way => ({ map, rmsd: apartBy(p, t, map, measured) }));
  if (found.complete) return least(told, true);

  // Too many ways to try them all: from a few starts, each atom's partner taken as the nearest under the fit made so far, and the fit
  // made anew, until it settles; then, from the best of those on, each atom given another atom bonded to its neighbour's partner in turn - a
  // methyl the next methyl, a phenyl's carbon the one across -, the rest following only as they must, for as long as that comes nearer.
  let left = 3 * steps;
  const near = (under: Fit, start: readonly [number, number], prefer?: Int32Array): Way | null => {
    const w = waysOnto(p, t, kinds, { most: 1, steps: 20 * n + 1000, differ, start, under, prefer, orders });
    left -= w.steps;
    return w.ways.length ? { map: w.ways[0], rmsd: apartBy(p, t, w.ways[0], measured) } : null;
  };
  const settled = new Map<string, Way>();
  const settle = (under: Fit, start: readonly [number, number]) => {
    let way: Way | null = null;
    for (let round = 0; round < 8 && left > 0; round++) {
      const next = near(under, start);
      if (!next || (way && next.rmsd >= way.rmsd - 1e-6)) break;
      way = next;
      under = fitBy(p, t, way.map, measured);
    }
    if (way) settled.set(way.map.join(), way);
  };
  const members = new Map<number, number[]>();
  kinds.t.forEach((k, j) => (members.get(k) ?? members.set(k, []).get(k)!).push(j));
  const roots = p.of.map((_, k) => k).filter((k) => p.near[k].size >= 2);
  const root = roots.sort((x, y) => members.get(kinds.p[x])!.length - members.get(kinds.p[y])!.length || p.near[y].size - p.near[x].size || x - y)[0];
  if (root !== undefined) {
    const [a, b] = [...p.near[root].keys()];
    for (const r of members.get(kinds.p[root])!)
      for (const x of t.near[r].keys())
        for (const y of t.near[r].keys()) {
          if (x === y || kinds.t[x] !== kinds.p[a] || kinds.t[y] !== kinds.p[b] || left <= 1.5 * steps) continue;
          const three = new Int32Array(n).fill(-1);
          [three[root], three[a], three[b]] = [r, x, y];
          settle(fitBy(p, t, three, [root, a, b]), [root, r]);
        }
  }
  const nearest: Way[] = [];
  for (let way of [...settled.values(), told.reduce((x, y) => (y.rmsd < x.rmsd ? y : x))].sort((x, y) => x.rmsd - y.rmsd)) {
    // (none lies nearer than one that lies on the other)
    if (nearest.length && nearest.some((w) => w.rmsd <= AS_NEAR)) break;
    for (let better = way.rmsd > AS_NEAR; better && left > 0; ) {
      better = false;
      for (let k = 0; k < n && left > 0; k++) {
        const others = new Set([...p.near[k].keys()].flatMap((q) => [...t.near[way.map[q]].keys()]));
        for (const j of others) {
          if (j === way.map[k] || kinds.t[j] !== kinds.p[k]) continue;
          const next = near(fitBy(p, t, way.map, measured), [k, j], way.map);
          if (!next || next.rmsd >= way.rmsd - 1e-6) continue;
          way = next;
          better = true;
        }
      }
    }
    nearest.push(way);
  }
  return least(nearest, false);
}

/** A graph's connected parts, each its atoms in order. */
function partsOf(g: Graph): number[][] {
  const seen = g.of.map(() => false);
  const out: number[][] = [];
  for (let s = 0; s < seen.length; s++) {
    if (seen[s]) continue;
    seen[s] = true;
    const part = [s];
    for (let q = 0; q < part.length; q++)
      for (const k of g.near[part[q]].keys())
        if (!seen[k]) {
          seen[k] = true;
          part.push(k);
        }
    out.push(part.sort((x, y) => x - y));
  }
  return out;
}

/** The atoms `keep` of a graph and the bonds between them, as a graph of its own; what each atom is, rings and bonded atoms too, stays the whole's. */
function within(g: Graph, keep: readonly number[]): Graph {
  const place = new Map(keep.map((k, i) => [k, i]));
  const kept = (around: Map<number, number>) => new Map([...around].flatMap(([j, o]) => (place.has(j) ? [[place.get(j)!, o] as const] : [])));
  return {
    of: keep.map((k) => g.of[k]),
    el: keep.map((k) => g.el[k]),
    mark: keep.map((k) => g.mark[k]),
    inRing: keep.map((k) => g.inRing[k]),
    near: keep.map((k) => kept(g.near[k])),
    drawn: keep.map((k) => kept(g.drawn[k])),
    at: keep.map((k) => g.at[k]),
    holds: keep.map((k) => g.holds[k]),
    space: spaceWithin(g.space, place),
  };
}

/**
 * The largest connected parts two graphs have alike found within `steps` steps, each as one way it lies: from each pair of atoms alike, one
 * atom at a time along the bonds, every bond between atoms of the part in one a bond of the same kind in the other and no more; a branch is
 * given up as soon as it cannot outgrow the largest found, of `least` atoms at the least. An end is put on an end where there is one, and on
 * one of them for all: no part with it elsewhere is larger. The parts as large that have it elsewhere are found after (`withOtherEnds`).
 */
function largestShared(p: Graph, t: Graph, least: number, steps: number): { size: number; ways: Int32Array[]; complete: boolean; steps: number } {
  const [n, m] = [p.of.length, t.of.length];
  let names = new Map<string, number>();
  const named = (s: string) => names.get(s) ?? names.set(s, names.size).get(s)!;
  const kind = (g: Graph) => Int32Array.from(g.of, (_, k) => named(`${g.el[k]} ${g.inRing[k] ? 1 : 0} ${g.mark[k]}`));
  const [a, b] = [kind(p), kind(t)];
  const freeP = new Int32Array(names.size);
  const freeT = new Int32Array(names.size);
  for (const k of a) freeP[k]++;
  for (const k of b) freeT[k]++;
  // (how far out from two atoms their surroundings are alike: the partner tried first is the one most like)
  const rounds: [Int32Array, Int32Array][] = [[a, b]];
  for (let r = 0; r < ALIKE_ROUNDS; r++) {
    names = new Map();
    const next = (g: Graph, was: Int32Array) => Int32Array.from(g.of, (_, k) => named(`${was[k]}|${[...g.near[k]].map(([j, o]) => `${was[j]}:${bondSort(o)}`).sort().join()}`));
    const [x, y] = rounds[r];
    rounds.push([next(p, x), next(t, y)]);
  }
  const likeness = (k: number, j: number) => {
    let r = 0;
    while (r < rounds.length && rounds[r][0][k] === rounds[r][1][j]) r++;
    return r;
  };
  const room = () => {
    let s = 0;
    for (let k = 0; k < freeP.length; k++) s += Math.min(freeP[k], freeT[k]);
    return s;
  };
  const map = new Int32Array(n).fill(-1);
  const back = new Int32Array(m).fill(-1);
  const out = new Uint8Array(n);
  const part: number[] = [];
  let size = least - 1;
  let ways = new Map<string, Int32Array>();
  let taken = 0;
  let limit = steps;
  let cut = false;
  let more = false;
  const fits = (k: number, j: number) => {
    if (back[j] >= 0 || a[k] !== b[j]) return false;
    let bonds = 0;
    for (const [q, o] of p.near[k])
      if (map[q] >= 0) {
        if (!bondsAlike(t.near[j].get(map[q]) ?? NaN, o)) return false;
        bonds++;
      }
    for (const q of t.near[j].keys()) if (back[q] >= 0) bonds--;
    return bonds === 0;
  };
  const joined = (k: number, j: number) => {
    map[k] = j;
    back[j] = k;
    part.push(k);
    freeP[a[k]]--;
    freeT[b[j]]--;
    grow(true);
    part.pop();
    map[k] = -1;
    back[j] = -1;
    freeP[a[k]]++;
    freeT[b[j]]++;
  };
  const keep = () => {
    if (part.length > size) {
      size = part.length;
      ways = new Map();
    }
    const atoms = atomsOf(map);
    if (ways.has(atoms)) return;
    if (ways.size >= MOST_PARTS) more = true;
    else ways.set(atoms, map.slice());
  };
  const grow = (grew: boolean) => {
    if (++taken > limit) {
      cut = true;
      return;
    }
    if (grew && part.length >= size) keep();
    const could = part.length + room();
    if (could < size || (could === size && more)) return;
    let k = -1;
    for (const q of part) for (const j of p.near[q].keys()) if (map[j] < 0 && !out[j] && (k < 0 || j < k)) k = j;
    if (k < 0) return;
    const among: number[] = [];
    let end = -1;
    for (const q of p.near[k].keys())
      if (map[q] >= 0)
        for (const j of t.near[map[q]].keys()) {
          if (among.includes(j) || !fits(k, j)) continue;
          if (t.near[j].size > 1) among.push(j);
          else if (end < 0) among.push((end = j));
        }
    // (an end on an end: no way with either left out, or on another, is larger)
    if (end >= 0 && p.near[k].size === 1) return joined(k, end);
    if (among.length > 1) among.sort((x, y) => likeness(k, y) - likeness(k, x) || x - y);
    for (const j of among) {
      if (cut) return;
      joined(k, j);
    }
    if (cut) return;
    out[k] = 1;
    freeP[a[k]]--;
    grow(false);
    freeP[a[k]]++;
    out[k] = 0;
  };
  // (the atoms of the rarest kinds first, and of those the most bonded; each that has been begun with is in no part after)
  const count = Int32Array.from(freeP);
  const seeds = p.of.map((_, k) => k).sort((x, y) => count[a[x]] - count[a[y]] || p.near[y].size - p.near[x].size || x - y);
  const partners = (s: number) => t.of.flatMap((_, j) => (fits(s, j) ? [j] : [])).sort((x, y) => likeness(s, y) - likeness(s, x) || x - y);
  // A quick look from every atom first, at the partners most like it, so that a large part is known early and the rest is cut short by it.
  for (const s of seeds) {
    for (const j of partners(s).slice(0, 2)) {
      if (taken > steps / 4) break;
      limit = taken + 2 * n + 50;
      joined(s, j);
      cut = false;
    }
  }
  limit = steps;
  for (const s of seeds) {
    for (const j of partners(s)) if (!cut) joined(s, j);
    if (cut) break;
    out[s] = 1;
    freeP[a[s]]--;
  }
  return { size: ways.size ? size : 0, ways: [...ways.values()], complete: !cut && !more, steps: taken };
}

/** How far what is outside a shared part lies from what is outside it in the other, once the part is laid on the other's: the sum over the atoms outside it in the one with fewer of them - of both, where they have as many - of the square of the distance to the nearest of the other's. */
function outsideApart(p: Graph, t: Graph, map: ArrayLike<number>, fit: Fit): number {
  const used = new Set(Array.from(map));
  const mine = p.at.filter((_, k) => map[k] < 0).map(point);
  const theirs = t.at.filter((_, j) => !used.has(j)).map((at) => carried(fit, point(at)));
  if (!mine.length || !theirs.length) return 0;
  const over = (some: readonly Point[], others: readonly Point[]) =>
    some.reduce((sum, a) => sum + Math.min(...others.map((b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2)), 0);
  if (mine.length === theirs.length) return (over(mine, theirs) + over(theirs, mine)) / 2;
  return mine.length < theirs.length ? over(mine, theirs) : over(theirs, mine);
}

/** The parts that come of a shared part by one exchange: an atom of it with one neighbour in it given up for another of that neighbour's that is as good - in the one molecule or in the other. */
function exchanged(p: Graph, t: Graph, map: Int32Array): Int32Array[] {
  const back = new Int32Array(t.of.length).fill(-1);
  map.forEach((j, k) => j >= 0 && (back[j] = k));
  const out: Int32Array[] = [];
  // (the atoms of `g` that could stand for its atom `end` on `on`: like it, and bonded to nothing else of the part)
  const instead = (g: Graph, its: Int32Array, on: number, end: number, bond: number) =>
    [...g.near[on]].flatMap(([k, o]) =>
      its[k] < 0 && g.el[k] === g.el[end] && g.inRing[k] === g.inRing[end] && g.mark[k] === g.mark[end] && bondsAlike(o, bond) && [...g.near[k].keys()].every((q) => q === on || q === end || its[q] < 0) ? [k] : [],
    );
  map.forEach((j, k) => {
    if (j < 0) return;
    const held = [...p.near[k].keys()].filter((q) => map[q] >= 0);
    if (held.length !== 1) return;
    const [on] = held;
    for (const other of instead(p, map, on, k, t.near[map[on]].get(j)!)) {
      const next = map.slice();
      [next[other], next[k]] = [j, -1];
      out.push(next);
    }
    for (const other of instead(t, back, map[on], j, p.near[on].get(k)!)) {
      const next = map.slice();
      next[k] = other;
      out.push(next);
    }
  });
  return out;
}

/** Which atoms of each molecule a part is of, not which on which. */
const atomsOf = (map: Int32Array) => `${[...map.keys()].filter((k) => map[k] >= 0).join()}|${[...map].filter((j) => j >= 0).sort((x, y) => x - y).join()}`;

/** Shared parts with every other that comes of them by exchanges (`exchanged`), one after another - so that a methyl can lie on a methyl or on the CH2 beside it, whichever is nearer -, and whether that is all of them: `MOST_WITH_ENDS` at the most. */
function withOtherEnds(p: Graph, t: Graph, ways: readonly Int32Array[]): { ways: Int32Array[]; complete: boolean } {
  const seen = new Map(ways.map((map) => [atomsOf(map), map]));
  for (const map of seen.values())
    for (const next of exchanged(p, t, map)) {
      const its = atomsOf(next);
      if (seen.has(its)) continue;
      if (seen.size >= MOST_WITH_ENDS) return { ways: [...seen.values()], complete: false };
      seen.set(its, next);
    }
  return { ways: [...seen.values()], complete: true };
}

/** Whether the atoms measured fix a turn, laid on their partners: three or more, not in a line in either molecule. */
const fixes = (p: Graph, t: Graph, map: ArrayLike<number>, measured: readonly number[]) => {
  const by = measured.filter((k) => map[k] >= 0);
  return fixesTurn(by.map((k) => point(p.at[k]))) && fixesTurn(by.map((k) => point(t.at[map[k]])));
};

/** Of the parts shared, the one taken, and the way it lies: one that fixes a turn; the least held the other way round; then the least RMSD; and of those within `FIT_ALIKE` of it, what is outside the part nearest. */
function wayTaken(p: Graph, t: Graph, found: readonly Int32Array[], measured: readonly number[]): { map: Int32Array; searched: boolean } {
  const counted = new Set(measured);
  const { ways, complete } = withOtherEnds(p, t, found);
  const steps = Math.max(1500, Math.floor(MOST_STEPS / ways.length));
  let searched = complete;
  type Laid = { map: Int32Array; line: number; differ: number; rmsd: number };
  const told = (map: Int32Array): Laid => ({ map, line: Number(!fixes(p, t, map, measured)), differ: difference(p, t, map), rmsd: apartBy(p, t, map, measured) });
  const worse = (x: Laid, y: Laid) => x.line - y.line || x.differ - y.differ;
  const nearer = (x: Laid, y: Laid) => (worse(x, y) || (x.rmsd < y.rmsd - 1e-6 ? -1 : 0)) < 0;
  // (the part of the one onto the part of the other as one constitution onto itself: every way, by its symmetry, the nearest first)
  const laid = (way: Int32Array): Laid[] => {
    const mine = p.of.flatMap((_, k) => (way[k] >= 0 ? [k] : []));
    const theirs = mine.map((k) => way[k]).sort((x, y) => x - y);
    const by = mine.flatMap((k, i) => (counted.has(k) ? [i] : []));
    const same = sameOnto(within(p, mine), within(t, theirs), by, steps);
    if (!same?.searched) searched = false;
    if (!same) return [told(way)];
    return [same.map, ...same.alike].map((some) => {
      const map = new Int32Array(p.of.length).fill(-1);
      some.forEach((j, i) => (map[mine[i]] = theirs[j]));
      return told(map);
    });
  };
  const all = ways.map(laid);
  // (more parts than are gone through: from the best of them on, by exchanges, for as long as that comes nearer)
  if (!complete) {
    let best = all.reduce((x, y) => (nearer(y[0], x[0]) ? y : x));
    for (let better = true; better; ) {
      better = false;
      for (const other of exchanged(p, t, best[0].map)) {
        const next = laid(other);
        if (!nearer(next[0], best[0])) continue;
        best = next;
        better = true;
        break;
      }
    }
    all.push(best);
  }
  const every = all.flat();
  const least = every.reduce((x, y) => (nearer(y, x) ? y : x));
  const alike = every
    .filter((w) => !worse(w, least) && w.rmsd <= least.rmsd + FIT_ALIKE)
    .map((w) => ({ ...w, outside: outsideApart(p, t, w.map, fitBy(p, t, w.map, measured)) }));
  const { map } = alike.reduce((x, y) => (y.outside < x.outside - 1e-6 || (y.outside < x.outside + 1e-6 && y.rmsd < x.rmsd - 1e-6) ? y : x));
  return { map, searched };
}

/**
 * What of each molecule takes part - the atoms not a chain's or water's, in an entry - and the atoms of the second the fit is to be of, where
 * the chemist chose some; how many atoms a part in common must have to be looked for, where that is more than three; and whether the
 * hydrogens are paired too, of one constitution. `work.untried` is told where null does not mean that there is nothing in common: a piece
 * was too large to be looked through, or there were more steps to take than are.
 */
export type PairedBy = { first?: readonly number[]; second?: readonly number[]; on?: readonly number[]; least?: number; hydrogens?: true; work?: { untried: boolean } };

/**
 * The atoms of two molecules paired by their bonds (the header says how), `on` those of the second the fit is of: every atom but the
 * hydrogens where none are chosen - and the hydrogens too, where one is. Null where the two have fewer than three atoms in common, or than
 * `least`; whether as many of those chosen have a partner, and whether the pairs fix a turn, is the caller's to ask. Whichever of the two is
 * named first, the pairs are the same, and what is said to be the other way round: the one that comes first (`comesFirst`) is always gone
 * through - but where atoms are chosen, which are the second's.
 */
export function boundAlike(first: PairedStructure, second: PairedStructure, by: PairedBy = {}): Paired | null {
  if (by.on || !comesFirst(first, second)) return pairedBy(first, second, by);
  const turned = pairedBy(second, first, { ...by, first: by.second, second: by.first }, 1);
  return turned && { ...turned, pairs: theOtherWay(turned.pairs) };
}

/** Pairs told of from the other side, in the order of the second's atoms. */
const theOtherWay = (pairs: readonly (readonly [number, number])[]) => pairs.map(([j, i]): [number, number] => [i, j]).sort((x, y) => x[1] - y[1]);

/**
 * What the first of two molecules holds otherwise than the second, its atoms paired with the second's as `pairs` say (./pairedUnits), by the
 * second's atoms: as they stand in the coordinates given, so that a molecule changed since it was paired is judged as it is now. `among`, the
 * atoms of each that take part, as `PairedBy` has them.
 */
export function heldOtherwise(first: PairedStructure, second: PairedStructure, pairs: readonly (readonly [number, number])[], among: Pick<PairedBy, "first" | "second"> = {}): Differing {
  const of = comesFirst(first, second) ? 1 : 0;
  if (of) [first, second, pairs, among] = [second, first, theOtherWay(pairs), { first: among.second, second: among.first }];
  [first, second] = [written(first), written(second)];
  const orders = !ordersUnknown(first) && !ordersUnknown(second);
  const hydrogens = pairs.some(([, j]) => isHydrogen(second.atoms[j].el));
  const [p, t] = ([[second, among.second], [first, among.first]] as const).map(([s, atoms]) =>
    graphOf(s, atoms ?? s.atoms.map((_, i) => i), hydrogens, { orders, whole: true, mark: s.atoms.map(() => 0) }),
  );
  const [inP, inT] = [p, t].map((g) => new Map(g.of.map((i, k) => [i, k])));
  const map = new Int32Array(p.of.length).fill(-1);
  for (const [i, j] of pairs) {
    const [k, l] = [inP.get(j), inT.get(i)];
    if (k !== undefined && l !== undefined) map[k] = l;
  }
  return differing(p, t, map)[of];
}

/** Whether, of two structures, `a` is the one gone through for a partner to each of its atoms: the one with fewer atoms, or bonds; else by their atoms, one after another. */
export function comesFirst(a: PairedStructure, b: PairedStructure): boolean {
  const [x, y] = [a, b].map((s) => [s.atoms.length, s.bonds.length, ...s.atoms.flatMap((v) => [v.el, v.x, v.y, v.z, v.charge ?? 0]), ...s.bonds.flatMap((v) => [v.a1, v.a2, v.order])]);
  const at = x.findIndex((v, k) => v !== y[k]);
  return at >= 0 && x[at] < y[at];
}

/** `boundAlike`, going through the second's atoms for a partner in the first to each; what differs by the atoms of the second, or (`of` 1) of the first. */
function pairedBy(first: PairedStructure, second: PairedStructure, by: PairedBy, of: 0 | 1 = 0): Paired | null {
  [first, second] = [written(first), written(second)];
  const orders = !ordersUnknown(first) && !ordersUnknown(second);
  const all = (s: PairedStructure) => s.atoms.map((_, i) => i);
  const [mine, theirs] = [by.first ?? all(first), by.second ?? all(second)];
  const chosen = by.on && new Set(by.on);
  const withHydrogens = by.hydrogens || !!by.on?.some((i) => isHydrogen(second.atoms[i].el));
  const graphs = (h: boolean, whole: boolean, [one, two]: readonly [readonly number[], readonly number[]]) =>
    [graphOf(second, theirs, h, { orders, whole, mark: two }), graphOf(first, mine, h, { orders, whole, mark: one })] as const;
  const measuredOf = (g: Graph) => g.of.flatMap((i, k) => (!chosen || chosen.has(i) ? [k] : []));
  const said = (p: Graph, t: Graph, map: ArrayLike<number>, measured: readonly number[], basis: Paired["basis"], searched: boolean): Paired => ({
    pairs: measured.flatMap((k): [number, number][] => (map[k] >= 0 ? [[t.of[map[k]], p.of[k]]] : [])),
    rest: chosen ? p.of.flatMap((i, k): [number, number][] => (map[k] >= 0 && !chosen.has(i) ? [[t.of[map[k]], i]] : [])) : [],
    basis,
    searched,
    ...differing(p, t, map)[of],
  });

  if (wholesAlike(first, second, mine, theirs)) {
    const [p, t] = graphs(withHydrogens, true, hydrogensCompared(first, second));
    const measured = measuredOf(p);
    const same = p.of.length ? sameOnto(p, t, measured) : null;
    if (same) return said(p, t, same.map, measured, "same", same.searched);
  }
  if (by.hydrogens) return null;
  if (hydrogensMoved(first, second, mine, theirs)) {
    const none = [first, second].map((s) => s.atoms.map(() => 0));
    const [p, t] = graphs(false, true, [none[0], none[1]]);
    const measured = measuredOf(p);
    const one = p.of.length ? sameOnto(p, t, measured) : null;
    if (one) return said(p, t, one.map, measured, "skeleton", one.searched);
  }

  // (not one constitution: the part in common - of all there is, or where that holds none of the atoms chosen, of those alone)
  const bonded = (s: PairedStructure) => {
    const n = s.atoms.map(() => 0);
    if (!orders && hasHydrogens(first) && hasHydrogens(second)) for (const { a, b } of bondsOf(s)) for (const i of [a, b]) n[i]++;
    return n;
  };
  const [p, t] = graphs(false, false, [bonded(first), bonded(second)]);
  const tried = (whole: Graph): Paired | null => {
    const [ours, others] = [partsOf(whole), partsOf(t)];
    const some = [ours, others].map((parts) => parts.filter((x) => x.length <= SHARED_MOST_ATOMS));
    let untried = some[0].length < ours.length || some[1].length < others.length;
    const pairs = some[0]
      .flatMap((x) => some[1].map((y) => ({ x, y, most: Math.min(x.length, y.length) })))
      .filter(({ x }) => !chosen || x.some((k) => chosen.has(whole.of[k])))
      .sort((u, v) => v.most - u.most);
    let left = MOST_STEPS;
    let complete = true;
    let size = Math.max(3, by.least ?? 0);
    let found: { p: Graph; t: Graph; map: ArrayLike<number>; measured: number[]; line: boolean; differ: number; rmsd: number }[] = [];
    for (const { x, y, most } of pairs) {
      if (most < size) break;
      const [pp, tt] = [within(whole, x), within(t, y)];
      const measured = measuredOf(pp);
      // (a part alike as a whole is paired as one constitution is, all its ways looked at)
      const same = sameOnto(pp, tt, measured);
      const part = same ? null : largestShared(pp, tt, size, left);
      if (part) {
        left -= part.steps;
        complete &&= part.complete;
      }
      const way = same ?? (part!.ways.length ? wayTaken(pp, tt, part!.ways, measured) : null);
      if (!way) {
        if (left <= 0) {
          untried = true;
          break;
        }
        continue;
      }
      complete &&= way.searched;
      const { map } = way;
      const its = same ? x.length : part!.size;
      // (atoms in a line - an alkyne's - fix no turn: taken only where no other part is)
      const line = !fixes(pp, tt, map, measured);
      if (line && found.length) continue;
      if (its > size || found[0]?.line) found = [];
      size = Math.max(size, its);
      found.push({ p: pp, t: tt, map, measured, line, differ: difference(pp, tt, map), rmsd: apartBy(pp, tt, map, measured) });
    }
    if (!found.length) {
      if (untried && by.work) by.work.untried = true;
      return null;
    }
    const best = found.reduce((u, v) => (v.differ < u.differ || (v.differ === u.differ && v.rmsd < u.rmsd - 1e-6) ? v : u));
    return said(best.p, best.t, best.map, best.measured, "shared", complete);
  };
  const whole = tried(p);
  const chosenHeavy = chosen ? p.of.flatMap((i, k) => (chosen.has(i) ? [k] : [])) : [];
  if (!chosen || (whole && whole.pairs.length === chosenHeavy.length)) return whole;
  const alone = tried(within(p, chosenHeavy));
  return alone && (!whole || alone.pairs.length > whole.pairs.length) ? alone : whole;
}
