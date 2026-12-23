/**
 * A molecule in 3D's bond orders and charges, which its file does not give, from a SMILES of it (docs/WORKSPACE.md, *Hydrogens and bond
 * orders*, *Given from a SMILES*): the SMILES read by Meno's own reader (./smiles `readSmiles`), its atoms laid on the molecule's, whole
 * on whole (./wholeMatch), and each bond given the order the SMILES has for it, each atom its charge. Pure: atoms, bonds and a text in,
 * orders and charges out.
 *
 * - **Whose atom is whose.** By element and by what is bonded to what; where the molecule has its hydrogens, by how many each atom has
 *   too, so that an acid's OH is the oxygen that has the H. Where that leaves several ways - a carboxylate's two oxygens, an
 *   imidazole's two nitrogens without their hydrogens - the one whose orders fit the bonds' lengths best, as `orderFromLength` reads
 *   them (./ordersFromGeometry): the C=O is the shorter. A bond that is single in some of a ring's Kekulé structures and double in
 *   others (`aromaticForm`) is weighed as one and a half, however the SMILES was written.
 * - **Hydrogens.** A molecule without any takes a SMILES's word for them. One that has them has said how it is protonated: a SMILES with
 *   others is refused, and says at which atom, since its charges would not be this molecule's. A file that leaves out the hydrogens on
 *   carbon - on all of it, or all but aromatic rings - and keeps those on N and O is taken as it is.
 * - **Metals.** A lent bond (`->`) is given as a coordination bond, from its donor. A metal written as an ion apart from its ligands,
 *   [Fe+2] beside a porphyrin of two [N-], is laid on the metal the molecule has bonded to them, and those bonds are coordination
 *   bonds, each ligand's atom lending its pair: the charges are the SMILES's, and add up as it wrote them.
 * - **Refused**, in a sentence, the molecule as it was: a SMILES that cannot be read, one with other atoms, one whose atoms are joined
 *   in another way.
 */
import { aromaticForm, AROMATIC } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { aromaticIn } from "./perception/flatRings";
import { smallestRings } from "./perception/rings";
import { COORDINATION_BOND } from "./molecule";
import { orderFromLength } from "./ordersFromGeometry";
import { readSmiles, type SmilesRead } from "./smiles";
import { SmilesError, type Place } from "./smilesError";
import { ordinal, SmilesNotRead } from "./smilesWhy";
import { wholeMatch, type Match, type MatchGraph } from "./wholeMatch";

export type OrdersAtom = { el: string; x: number; y: number; z: number };
export type OrdersBond = { a1: number; a2: number; order?: number };

/**
 * What a SMILES gives a molecule: each of its bonds, in their order, with the order it is given - a coordination bond's
 * (`COORDINATION_BOND`) `a1` the atom that lends its pair, as everywhere - and each of its atoms' formal charge.
 */
export type SmilesOrders = { bonds: { a1: number; a2: number; order: number }[]; charges: number[] };

/** A SMILES that reads, but is not the molecule's: why, and where in its text (`at`, zero-based, `length` characters), where one atom of it shows it. */
export class SmilesNotIts extends Error {
  readonly at?: number;
  readonly length?: number;
  constructor(why: string, place?: Place) {
    super(why);
    this.name = "SmilesNotIts";
    if (place) {
      this.at = place.at;
      this.length = place.length;
    }
  }
}

/** A hydrogen bond in a file's bond types: no bond of the structure. */
const HYDROGEN_BOND = 10;
/** What an atom laid on one with another number of hydrogens costs, for each: more than any lengths can. */
const HYDROGEN_OFF = 1000;

/** A structure with its plain hydrogens counted on the atoms they are bonded to: the atoms left (`of`, by the structure's own index), their hydrogens, and the bonds between them (`bonds`, by the structure's). */
type Folded = { of: number[]; el: string[]; hs: number[]; joined: { a1: number; a2: number }[]; bonds: number[] };

/**
 * `atoms` without the hydrogens that are one atom's own - bonded to it alone, and it no hydrogen - each counted on it, beside those said
 * of it already (`hs`). One that bridges two atoms, or is bonded to a hydrogen or to nothing, stays an atom; `bridging` false, one that
 * bridges is left out too: a structure to lay on a molecule that has no hydrogens.
 */
function folded(atoms: readonly { el: string }[], bonds: readonly OrdersBond[], hs: readonly number[], bridging = true): Folded {
  const near = atoms.map(() => [] as number[]);
  for (const b of bonds) {
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  }
  const heavy = (i: number) => atoms[i].el !== "H";
  const own = atoms.map((_, i) => !heavy(i) && near[i].length === 1 && heavy(near[i][0]));
  const kept = atoms.flatMap((_, i) => (own[i] || (!bridging && !heavy(i) && near[i].some(heavy)) ? [] : [i]));
  const at = new Map(kept.map((i, k) => [i, k]));
  const count = kept.map((i) => hs[i] + near[i].filter((j) => own[j]).length);
  const inside = bonds.flatMap((b, k) => (at.has(b.a1) && at.has(b.a2) ? [k] : []));
  return { of: kept, el: kept.map((i) => atoms[i].el), hs: count, joined: inside.map((k) => ({ a1: at.get(bonds[k].a1)!, a2: at.get(bonds[k].a2)! })), bonds: inside };
}

/** How many of each element: "9 C and 1 Cl", those alone that differ. */
function elementsApart(smiles: readonly string[], molecule: readonly string[]): { smiles: string; molecule: string } | null {
  const count = (els: readonly string[]) => {
    const n = new Map<string, number>();
    for (const el of els) n.set(el, (n.get(el) ?? 0) + 1);
    return n;
  };
  const [s, m] = [count(smiles), count(molecule)];
  const apart = [...new Set([...s.keys(), ...m.keys()])].filter((el) => s.get(el) !== m.get(el));
  if (!apart.length) return null;
  const said = (n: Map<string, number>) => {
    const each = apart.map((el) => `${n.get(el) ?? "no"} ${el}`);
    return each.length === 1 ? each[0] : `${each.slice(0, -1).join(", ")} and ${each[each.length - 1]}`;
  };
  return { smiles: said(s), molecule: said(m) };
}

/** The metals a SMILES writes as ions apart, by element: every one of that element with no bond. */
function ionsApart(s: Folded): Set<string> {
  const apart = new Set(s.el.filter((el) => metal.has(el)));
  for (const b of s.joined) for (const i of [b.a1, b.a2]) apart.delete(s.el[i]);
  return apart;
}

/**
 * The orders of a molecule's bonds and its atoms' charges, as `smiles` has them; `called`, what the molecule is called where it is
 * refused ("the ligand"). Throws `SmilesNotRead` where the SMILES cannot be read, and `SmilesNotIts` where it is not the molecule's.
 */
export function ordersFromSmiles(atoms: readonly OrdersAtom[], bonds: readonly OrdersBond[], smiles: string, called = "the molecule"): SmilesOrders {
  let read: SmilesRead;
  try {
    read = readSmiles(smiles);
  } catch (e) {
    throw e instanceof SmilesError ? new SmilesNotRead(e) : e;
  }
  const real = bonds.flatMap((b, k) => (b.order === HYDROGEN_BOND ? [] : [k]));
  const m = folded(
    atoms,
    real.map((k) => bonds[k]),
    atoms.map(() => 0),
  );
  const hasHydrogens = atoms.some((a) => a.el === "H");
  const s = folded(read.atoms, read.bonds, read.hydrogens, hasHydrogens);

  const apart = elementsApart(s.el, m.el);
  if (apart) throw new SmilesNotIts(`the SMILES is not ${called}'s: it has ${apart.smiles}, ${called} ${apart.molecule}`);

  // (a metal written as an ion apart, which the molecule has bonded: laid without those bonds)
  const apartIn = ionsApart(s);
  const toIon = m.joined.map((b) => apartIn.has(m.el[b.a1]) || apartIn.has(m.el[b.a2]));
  const mBonds = m.joined.flatMap((_, k) => (toIon[k] ? [] : [k]));

  const drawn = {
    atoms: s.of.map((i, k) => ({ el: read.atoms[i].el, hs: s.hs[k], ...(read.atoms[i].charge ? { charge: read.atoms[i].charge } : {}) })),
    bonds: s.joined.map((b, k) => ({ a: b.a1, b: b.a2, order: read.orders[s.bonds[k]] })),
  };
  const near = lengthsFit(aromaticForm(drawn).bonds, atoms, m, mBonds);
  const graph = (f: Folded, among: readonly number[], hs: boolean): MatchGraph => ({ kinds: f.el.map((el, i) => (hs ? `${el} ${f.hs[i]}` : el)), bonds: among.map((k) => f.joined[k]) });
  const all = s.joined.map((_, k) => k);
  // (each atom with the hydrogens the SMILES says, first: most often it has)
  let found = hasHydrogens ? wholeMatch(graph(s, all, true), graph(m, mBonds, true), { bonds: near }) : { match: null, finished: true };
  if (!found.match) {
    const off = (i: number, k: number) => (hasHydrogens ? HYDROGEN_OFF * Math.abs(s.hs[i] - m.hs[k]) : 0);
    found = wholeMatch(graph(s, all, false), graph(m, mBonds, false), { atoms: off, bonds: near });
    if (found.match && found.finished && hasHydrogens) protonatedAlike(read, s, m, found.match, called, aromaticIn(drawn.atoms, drawn.bonds, smallestRings(s.of.length, s.joined.map((b) => [b.a1, b.a2] as const))));
  }
  if (!found.finished) throw new SmilesNotIts(`the SMILES could not be laid on ${called}: its atoms are too much alike`);
  if (!found.match) {
    const [has, its] = [s.joined.length, mBonds.length];
    throw new SmilesNotIts(`the SMILES is not ${called}'s: its atoms are the same, but joined in another way${has === its ? "" : ` - by ${has} ${has === 1 ? "bond" : "bonds"}, ${called}'s by ${its}`}`);
  }

  const charges = atoms.map(() => 0);
  found.match.atoms.forEach((k, i) => (charges[m.of[k]] = read.atoms[s.of[i]].charge ?? 0));
  const given = bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order === HYDROGEN_BOND ? HYDROGEN_BOND : 1 }));
  found.match.bonds.forEach((k, j) => {
    const [mine, its] = [real[m.bonds[mBonds[k]]], s.bonds[j]];
    const from = read.bonds[its];
    given[mine] = from.coordination ? lentFrom(given[mine], m.of[found.match!.atoms[s.of.indexOf(from.a1)]]) : { ...given[mine], order: read.orders[its] };
  });
  // (an ion's bonds in the molecule: its ligand's atom lends each its pair)
  m.joined.forEach((_, k) => {
    const mine = real[m.bonds[k]];
    const { a1, a2 } = bonds[mine];
    if (toIon[k] && metal.has(atoms[a1].el) !== metal.has(atoms[a2].el)) given[mine] = lentFrom(given[mine], metal.has(atoms[a1].el) ? a2 : a1);
  });
  return { bonds: given, charges };
}

/** A bond as a coordination bond, its pair lent by `donor`, one of its two atoms. */
const lentFrom = (b: { a1: number; a2: number }, donor: number) => ({ a1: donor, a2: b.a1 === donor ? b.a2 : b.a1, order: COORDINATION_BOND });

type FormBonds = readonly { a: number; b: number; order: number }[];

/**
 * How ill a bond of the SMILES (by its place in its aromatic `form`) fits one of the molecule (among `mBonds`), by the molecule's
 * length: the square of the order it reads as less the SMILES's - an aromatic bond's one and a half. Nothing, where the elements' radii
 * say no order.
 */
function lengthsFit(form: FormBonds, atoms: readonly OrdersAtom[], m: Folded, mBonds: readonly number[]): (a: number, b: number) => number {
  const orders = form.map((b) => (b.order === AROMATIC ? 1.5 : b.order));
  const lengths = mBonds.map((k) => {
    const [p, q] = [atoms[m.of[m.joined[k].a1]], atoms[m.of[m.joined[k].a2]]];
    return orderFromLength(p.el, q.el, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z));
  });
  return (a, b) => {
    const read = lengths[b];
    return read == null ? 0 : (read - orders[a]) ** 2;
  };
}

/**
 * Refuses a SMILES whose hydrogens are not the molecule's, which has its own: its charges, and so its electrons, would be another
 * molecule's. A file may leave out the hydrogens on carbon and keep the rest: on every carbon, or every one but an aromatic ring's
 * (`aromatic`, the SMILES's atoms in one). Then an atom that has none may have had its own left out, and the SMILES's word is taken for
 * them; one that has some has all of them, and is held to them.
 */
function protonatedAlike(read: SmilesRead, s: Folded, m: Folded, match: Match, called: string, aromatic: ReadonlySet<number>): void {
  const its = match.atoms.map((k) => m.hs[k]);
  const carbons = s.el.flatMap((el, i) => (el === "C" && s.hs[i] > 0 ? [i] : []));
  const leftOut = carbons.some((i) => its[i] < s.hs[i]) && carbons.every((i) => its[i] === 0 || (aromatic.has(i) && its[i] === s.hs[i]));
  const wrong = s.of.flatMap((_, i) => (its[i] !== s.hs[i] && !(leftOut && its[i] === 0)) ? [i] : []);
  if (!wrong.length) return;
  // (the first in the text, one that is no carbon before a carbon: where a proton comes and goes)
  const i = wrong.find((x) => s.el[x] !== "C") ?? wrong[0];
  const h = (n: number) => `${n || "no"} H`;
  throw new SmilesNotIts(
    `the SMILES has other hydrogens than ${called}: its ${ordinal(s.of[i] + 1)} atom, ${s.el[i]}, has ${h(s.hs[i])} in the SMILES and ${h(its[i])} in ${called}. Write the SMILES protonated as ${called} is, with its charges`,
    read.places.atoms[s.of[i]],
  );
}
