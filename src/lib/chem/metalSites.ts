/**
 * What a molecule's metals say of a SMILES that writes them as ions apart from their ligands (./ordersFromSmiles): which of the SMILES's
 * atoms stands at the metal, where the molecule has a bond to one of several alike, and what that bond is to the atom laid there. Pure.
 *
 * - **Which atom stands there** (`metalCost`). Of atoms alike, the one written to bind it: the larger minus charge, then an unpaired
 *   electron, then a pair and no charge, then a pi bond or an empty orbital, last nothing to lend and nothing to take with -
 *   phenylpyridine's carbanion on its iridium, a carboxylate's O- on its zinc, an allyl cation's C+ on its palladium and not the methyl
 *   beside it. Of atoms that all stand at metals, the larger minus charge where the bonds are the shorter or the more
 *   (`sitesOf`): vanadyl's oxide is the oxygen at 1.6 angstroms, not a water's at 2.0; a bridging one, that between the two irons.
 * - **What the bond is** (`bondAt`). An atom with a lone pair lends it, and so does one of a C=C that the metal stands over, or that is held
 *   beside the other. An atom that has none, but a pi bond or an empty orbital that faces the metal, is bonded too where the atom beside it
 *   is held: the C of a C=N in a pyridine that lies flat on its metal, a tropylium's C+, the C of a side-on C=O. The carbon between a
 *   carboxylate's two oxygens has the metal in its plane, not over it: it is near it because they are, and is not bonded to it. An atom
 *   with nothing to lend there that is as near as bonded atoms are, and held by itself - an iron's CO given as C=O, an iridium's phenyl
 *   given as benzene, its pi bonds edge on - is bonded, whatever the SMILES says: the two do not agree.
 */
import { elementOf } from "./elements";
import type { Radical } from "./perception/hydrogens";

type Place = { x: number; y: number; z: number };
type At = Place & { el: string };

/** An atom of a SMILES, as a metal finds it: its charge, hydrogens and unpaired electrons, and whether it has a pair to lend (`lends`), its own and not a C=C's (`own`), a pi bond or an empty orbital (`open`), two pi bonds in a line (`line`). */
export type Written = { el: string; charge: number; hs: number; radical?: Radical; lends: boolean; own: boolean; open: boolean; line: boolean };

/** How much longer a bond is of a third its strength, in angstroms: a bond's strength falls so with its length, whatever the two elements. */
const FALLS = 0.37;
/** The most and the least a site's strength counts, as `sitesOf` gives it: a bond far too short or too long is an error of the file. */
const MOST_SITE = 4;

const apart = (p: Place, q: Place) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
/** The length of a single bond between two elements, in angstroms. */
const single = (a: string, b: string) => ((elementOf(a)?.radii[0] ?? 150) + (elementOf(b)?.radii[0] ?? 150)) / 100;

/**
 * How strongly each atom is held by the metals it is bonded to (`bonds`: the atom, by its place, and the metal), all of them together: the
 * logarithm of the sum of its bonds' strengths, a single bond's length counting one. Null, where it is bonded to none.
 */
export function sitesOf(atoms: readonly At[], bonds: readonly { atom: number; metal: At }[]): (number | null)[] {
  const strength = atoms.map(() => 0);
  for (const { atom, metal } of bonds) strength[atom] += Math.exp((single(atoms[atom].el, metal.el) - apart(atoms[atom], metal)) / FALLS);
  return strength.map((v) => (v ? Math.max(-MOST_SITE, Math.min(MOST_SITE, Math.log(v))) : null));
}

/** What it costs that an atom one step less written to bind a metal stands at one: more than all the lengths round it can. */
const AT_METAL = 10;
/** And, for each step, what a site stronger by a factor of e is worth: of two alike at metals, a bond shorter by 0.15 angstroms says plainly which has the charge (`LENGTHS_TELL`, ./ordersFromSmiles). */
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
