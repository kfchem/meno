/**
 * What a molecule's metals say of a SMILES that writes them as ions apart from their ligands (./ordersFromSmiles): which of the SMILES's
 * atoms stands at the metal, where the molecule has a bond to one of several alike, and what that bond is to the atom laid there. Pure.
 *
 * - **Which atom stands there** (`metalCost`). Of atoms alike, the one written to bind it: the larger minus charge, then an unpaired
 *   electron, then a pair and no charge, then a pi bond or an empty orbital, last nothing to lend and nothing to take with -
 *   phenylpyridine's carbanion on its iridium, a carboxylate's O- on its zinc, an allyl cation's C+ on its palladium and not the methyl
 *   beside it. Of atoms alike that all stand at metals (`sitesOf`), the larger minus charge at the metal of the higher charge, then at one
 *   that is no alkali or alkaline earth metal: a hydroxide is on the zinc and the water on the potassium. At metals alike in both, where the
 *   bonds are the shorter or the more, each measured by the single bond of its two elements: vanadyl's oxide is the oxygen at 1.6
 *   angstroms, not a water's at 2.0; a bridging one, that between the two irons. An oxide's bond is so short that it is known by it
 *   whatever the metals' charges (`oxidesAt`).
 * - **What the bond is** (`bondAt`). An atom with a lone pair lends it, and so does one of a C=C that the metal stands over, or that is held
 *   beside the other. An atom that has none, but a pi bond or an empty orbital that faces the metal, is bonded too where the atom beside it
 *   is held: the C of a C=N in a pyridine that lies flat on its metal, a tropylium's C+, the C of a side-on C=O. The carbon between a
 *   carboxylate's two oxygens has the metal in its plane, not over it: it is near it because they are, and is not bonded to it. An atom
 *   with nothing to lend there that is as near as bonded atoms are, and held by itself - an iron's CO given as C=O, an iridium's phenyl
 *   given as benzene, its pi bonds edge on - is bonded, whatever the SMILES says: the two do not agree.
 */
import { elementOf } from "./elements";
import { ionic } from "./perception/elements";
import type { Radical } from "./perception/hydrogens";

type Place = { x: number; y: number; z: number };
type At = Place & { el: string };

/** An atom of a SMILES, as a metal finds it: its charge, hydrogens and unpaired electrons, and whether it has a pair to lend (`lends`), its own and not a C=C's (`own`), a pi bond or an empty orbital (`open`), two pi bonds in a line (`line`). */
export type Written = { el: string; charge: number; hs: number; radical?: Radical; lends: boolean; own: boolean; open: boolean; line: boolean };

/** How much longer a bond is of a third its strength, in angstroms: a bond's strength falls so with its length, whatever the two elements. */
const FALLS = 0.37;
/** The most by which one site counts as weaker than another of the same kind of metal, as `sitesOf` gives it: a bond far too short or too long is an error of the file. */
const MOST_SITE = 4;
/** How much more a site counts at the lowest of a kind of metal that comes before another than at the highest of that one: less than the lengths of a group's own bonds, where they tell it from the other (`LENGTHS_TELL`, ./ordersFromSmiles). */
const NEXT_KIND = 0.3;

const apart = (p: Place, q: Place) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
/** The length of a single bond between two elements, in angstroms. */
const single = (a: string, b: string) => ((elementOf(a)?.radii[0] ?? 150) + (elementOf(b)?.radii[0] ?? 150)) / 100;

/** By how much an oxide's bond to a metal is shorter than a water's to be told from it by that alone, in angstroms, each measured by the single bond of its two elements. */
const OXIDE_SHORTER = 0.35;

/** A bond of an atom, by its place, to a metal; `charge`, that of the metal's ions in the SMILES: of its element, where they differ, their mean. */
export type MetalBond = { atom: number; metal: At; charge: number };

/** Of each atom bonded to metals, the shortest of these bonds: to which element, and by how much it is shorter than a single bond of the two. */
export type Shortest = ReadonlyMap<number, { el: string; by: number }>;

export function shortestOf(atoms: readonly At[], bonds: readonly MetalBond[]): Shortest {
  const of = new Map<number, { el: string; by: number }>();
  for (const { atom, metal } of bonds) {
    const by = single(atoms[atom].el, metal.el) - apart(atoms[atom], metal);
    if (by > (of.get(atom)?.by ?? -Infinity)) of.set(atom, { el: metal.el, by });
  }
  return of;
}

/** Whether a bond is so much shorter than another that it is an oxide's, and the other a water's. */
const oxideBy = (short: number, long: number) => short - long >= OXIDE_SHORTER - 1e-6;

/** Whether an oxide and a water at one kind of metal are told apart by their bonds alone: as vanadyl's are, and those of an oxide between two irons are not. */
export function oxideTold(shortest: Shortest, oxide: number, water: number): boolean {
  const [o, w] = [shortest.get(oxide), shortest.get(water)];
  return !!o && !!w && o.el === w.el && oxideBy(o.by, w.by);
}

/** Of oxygens with no neighbour but metals (`alone`), those whose bonds mark them as the oxides the SMILES writes, so many (`oxides`): the shortest, held against the first that is a water's, after so many `hydroxides`. */
export function oxidesAt(shortest: Shortest, alone: readonly number[], oxides: number, hydroxides: number): Set<number> {
  const by = (k: number) => shortest.get(k)!.by;
  const held = alone.filter((k) => shortest.has(k)).sort((p, q) => by(q) - by(p));
  const water = held[oxides + hydroxides];
  return new Set(water == null ? [] : held.slice(0, oxides).filter((k) => oxideBy(by(k), by(water))));
}

/**
 * How much each atom's place at the metals it is bonded to (`bonds`) is one for the larger minus charge, among the atoms alike
 * (`alike`, a number for each kind): from 0 up, null where it is bonded to none. First those known as oxides (`oxides`); then by the charge
 * of its metal, then by whether that is an alkali or alkaline earth metal; and among those at metals alike in both by the strength of the
 * bonds to them, all of an atom's together: the logarithm of their sum, a single bond's length of the same two elements counting one.
 */
export function sitesOf(atoms: readonly At[], bonds: readonly MetalBond[], alike: readonly number[], oxides: ReadonlySet<number> = new Set()): (number | null)[] {
  const kindOf = ({ metal, charge }: MetalBond) => charge + (ionic.has(metal.el) ? 0 : 0.001);
  const kind = atoms.map(() => -Infinity);
  for (const b of bonds) kind[b.atom] = Math.max(kind[b.atom], kindOf(b));
  const strength = atoms.map(() => 0);
  for (const b of bonds) if (kindOf(b) === kind[b.atom]) strength[b.atom] += Math.exp((single(atoms[b.atom].el, b.metal.el) - apart(atoms[b.atom], b.metal)) / FALLS);
  const sites = strength.map((v): number | null => (v ? Math.log(v) : null));
  for (const k of oxides) kind[k] = Infinity;
  for (const of of new Set(alike)) {
    const held = atoms.flatMap((_, k) => (alike[k] === of && sites[k] != null ? [k] : []));
    let from = 0;
    for (const at of [...new Set(held.map((k) => kind[k]))].sort((p, q) => p - q)) {
      const ks = held.filter((k) => kind[k] === at);
      const least = Math.max(Math.min(...ks.map((k) => sites[k]!)), Math.max(...ks.map((k) => sites[k]!)) - MOST_SITE);
      for (const k of ks) sites[k] = Math.max(sites[k]! - least, 0) + from;
      from = Math.max(...ks.map((k) => sites[k]!)) + NEXT_KIND;
    }
  }
  return sites;
}

/** What it costs that an atom one step less written to bind a metal stands at one: more than all the lengths round it can. */
const AT_METAL = 10;
/** And, for each step, what a site stronger by a factor of e is worth: of two alike at metals of one kind, a bond shorter by 0.15 angstroms as much as the lengths that tell two groups apart (`LENGTHS_TELL`, ./ordersFromSmiles). */
const BY_STRENGTH = 1.25;

/**
 * How much an atom is written to bind a metal, in steps: each minus charge one, each plus charge one less; none to lend, one less - half of
 * one, where it has a pi bond or an empty orbital to bond with, its plus charge then being that orbital and counted no more; an unpaired
 * electron, and then the fewer hydrogens, between atoms alike in these.
 */
const claim = (w: Written) => (w.lends ? -w.charge : w.open ? -0.5 : -w.charge - 1) + (w.radical ? 0.3 : 0) - 0.05 * w.hs;

/** What it costs to lay each atom of the SMILES on one of the molecule's, by where the metals stand (`sites`): nothing on one that holds none. */
export function metalCost(written: readonly Written[], sites: readonly (number | null)[]): (i: number, k: number) => number {
  const claims = written.map(claim);
  const most = claims.reduce((p, q) => Math.max(p, q), -Infinity);
  return (i, k) => {
    const site = sites[k];
    return site == null ? 0 : (AT_METAL + BY_STRENGTH * site) * (most - claims[i]);
  };
}

/** What a bond of the molecule to a metal is to the atom the SMILES has there: one it lends its electrons to; none, the two being near each other for another reason; or one the SMILES has nothing for. */
export type BondAt = "lent" | "near" | "against";

/** How much longer than a single bond two atoms may be apart and be as near as bonded ones, in angstroms. */
const AS_BONDED = 0.2;
/** How far over an atom's plane a metal stands that its pi orbital faces: the sine of 30 degrees. */
const OVER = 0.5;

/** What the bond of an atom to a metal is (`BondAt`): where the two stand, `round`, where the atom's neighbours do, and whether one of them is held by the same metal (`beside`). */
export function bondAt(w: Written, atom: Place, metal: At, round: readonly Place[], beside: boolean): BondAt {
  if (w.own || w.radical) return "lent";
  if (beside) return w.lends || (w.open && (w.line || faces(atom, metal, round))) ? "lent" : "near";
  const near = apart(atom, metal) <= single(w.el, metal.el) + AS_BONDED;
  if (w.lends) return near && !faces(atom, metal, round) ? "against" : "lent";
  // (a borohydride's boron, held by its hydrogens)
  if (w.el === "B" && w.hs) return "near";
  return near ? "against" : "near";
}

/** Whether a metal stands over the plane of an atom and its neighbours, not in it; where they show no plane, beside their line. An atom of a pi bond has a neighbour. */
function faces(atom: Place, metal: Place, round: readonly Place[]): boolean {
  const to = (p: Place) => {
    const d = apart(p, atom) || 1;
    return [(p.x - atom.x) / d, (p.y - atom.y) / d, (p.z - atom.z) / d];
  };
  const ways = round.map(to);
  let [normal, long] = [[0, 0, 0], 0];
  ways.forEach((u, i) => {
    for (const v of ways.slice(0, i)) {
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const d = Math.hypot(...n);
      if (d > long) [normal, long] = [n, d];
    }
  });
  const up = to(metal);
  const along = (v: readonly number[]) => Math.abs(up[0] * v[0] + up[1] * v[1] + up[2] * v[2]);
  // (neighbours in a line, or one alone)
  if (long < 0.3) return Math.sqrt(Math.max(0, 1 - along(ways[0]) ** 2)) >= OVER;
  return along(normal) / long >= OVER;
}
