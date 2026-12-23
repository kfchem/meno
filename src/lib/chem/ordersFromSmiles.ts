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
 * - **Configurations.** What the SMILES writes of them (@, / and \) is asked of the molecule's places before the lengths are: of the ways
 *   the SMILES can be laid on it, one that agrees at every centre and double bond is taken, and so which of two alike groups is which.
 *   Where none agrees the SMILES is of another stereoisomer, and is refused at the first place that differs. Compared is what the SMILES
 *   writes and the places show clearly (`clearSenseAt`, `clearTurnAt`): a tetrahedral centre, whatever its element, a double bond, an
 *   allene and a longer run of double bonds; not a metal's arrangement, nor a centre that lies nearly flat.
 * - **Hydrogens.** A molecule without any takes a SMILES's word for them. One that has them has said how it is protonated: a SMILES with
 *   others is refused, and says at which atom, since its charges would not be this molecule's. A file that leaves out the hydrogens on
 *   carbon - on all of it, or all but aromatic rings - and keeps those on N and O is taken as it is.
 * - **Metals.** A lent bond (`->`) is given as a coordination bond, from its donor. A metal written as an ion apart from its ligands,
 *   [Fe+2] beside a porphyrin of two [N-], is laid on the metal the molecule has bonded to them, and those bonds are coordination
 *   bonds, each ligand's atom lending its pair: the charges are the SMILES's, and add up as it wrote them.
 * - **Refused**, in a sentence, the molecule as it was: a SMILES that cannot be read, one with other atoms, one whose atoms are joined
 *   in another way, one with other hydrogens, one of another configuration.
 */
import { aromaticForm, AROMATIC } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { aromaticIn } from "./perception/flatRings";
import { smallestRings } from "./perception/rings";
import { clearSenseAt, clearTurnAt } from "./perception/stereo/from3d";
import { COORDINATION_BOND } from "./molecule";
import { orderFromLength } from "./ordersFromGeometry";
import { readSmiles, type SmilesRead } from "./smiles";
import { SmilesError, type Place } from "./smilesError";
import { ordinal, SmilesNotRead } from "./smilesWhy";
import { wholeMatch, type Match, type MatchGraph, type MatchHold } from "./wholeMatch";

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
/**
 * How much worse a way may fit the lengths and still be taken for its configurations. A single and a double bond, each laid on the other's
 * length, cost two: past half of that the lengths say plainly which is which, and it is the configuration that is another - as where
 * L-glyceraldehyde's SMILES agrees with D-glyceraldehyde only with its CHO on the CH2OH.
 */
const LENGTHS_PLAIN = 1;

/** A structure with its plain hydrogens counted on the atoms they are bonded to: the atoms left (`of`, by the structure's own index), their hydrogens (`hs`, and `own`, those that are atoms of the structure, by its index), and the bonds between them (`bonds`, by the structure's). */
type Folded = { of: number[]; el: string[]; hs: number[]; own: number[][]; joined: { a1: number; a2: number }[]; bonds: number[] };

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
  const its = kept.map((i) => near[i].filter((j) => own[j]));
  const inside = bonds.flatMap((b, k) => (at.has(b.a1) && at.has(b.a2) ? [k] : []));
  return { of: kept, el: kept.map((i) => atoms[i].el), hs: kept.map((i, k) => hs[i] + its[k].length), own: its, joined: inside.map((k) => ({ a1: at.get(bonds[k].a1)!, a2: at.get(bonds[k].a2)! })), bonds: inside };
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
  const off = (i: number, k: number) => (hasHydrogens ? HYDROGEN_OFF * Math.abs(s.hs[i] - m.hs[k]) : 0);
  const way = (byHydrogens: boolean, holds: readonly MatchHold[]) => {
    const found = wholeMatch(graph(s, all, byHydrogens), graph(m, mBonds, byHydrogens), { atoms: off, bonds: near }, holds);
    if (!found.finished) throw new SmilesNotIts(`the SMILES could not be laid on ${called}: its atoms are too much alike`);
    return found.match;
  };
  const protonated = (match: Match) => protonatedAlike(read, s, m, match, called, aromaticIn(drawn.atoms, drawn.bonds, smallestRings(s.of.length, s.joined.map((b) => [b.a1, b.a2] as const))));
  // (each atom with the hydrogens the SMILES says, first: most often it has)
  const exact = hasHydrogens ? way(true, []) : null;
  let match = exact ?? way(false, []);
  if (!match) {
    const [has, its] = [s.joined.length, mBonds.length];
    throw new SmilesNotIts(`the SMILES is not ${called}'s: its atoms are the same, but joined in another way${has === its ? "" : ` - by ${has} ${has === 1 ? "bond" : "bonds"}, ${called}'s by ${its}`}`);
  }
  if (!exact && hasHydrogens) protonated(match);

  const said = configurationsSaid(read, s, atoms, m);
  const turned = ({ atoms: on }: Match) => said.filter((c) => !c.holds(on));
  if (turned(match).length) {
    const weight = (x: Match) => x.atoms.reduce((sum, k, i) => sum + off(i, k), 0) + x.bonds.reduce((sum, k, i) => sum + near(i, k), 0);
    const agreeing = way(!!exact, said);
    if (agreeing && weight(agreeing) - weight(match) <= LENGTHS_PLAIN) match = agreeing;
    if (!exact && hasHydrogens) protonated(match);
    const other = turned(match);
    if (other.length) throw otherConfiguration(other, called);
  }

  const charges = atoms.map(() => 0);
  match.atoms.forEach((k, i) => (charges[m.of[k]] = read.atoms[s.of[i]].charge ?? 0));
  const given = bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order === HYDROGEN_BOND ? HYDROGEN_BOND : 1 }));
  const laidOn = match.atoms;
  match.bonds.forEach((k, j) => {
    const [mine, its] = [real[m.bonds[mBonds[k]]], s.bonds[j]];
    const from = read.bonds[its];
    given[mine] = from.coordination ? lentFrom(given[mine], m.of[laidOn[s.of.indexOf(from.a1)]]) : { ...given[mine], order: read.orders[its] };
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

/** A configuration the SMILES writes, as what is asked of the way it is laid: where in the text, what is there, and with which marks. */
type ConfigurationSaid = MatchHold & { place: Place; named: string; marks: "@" | "/" };

/**
 * The configurations the SMILES writes, each asked of the places of the atoms it is laid on: it holds where they show the same, or show
 * none clearly. An H the SMILES has as an atom is its atom's own, as one in a bracket is: a centre's is put last, and at a double bond's
 * end the group beside it stands for it, the other way round - or, where there is none (an imine's N-H), the molecule's own H, if it has it.
 */
function configurationsSaid(read: SmilesRead, s: Folded, atoms: readonly OrdersAtom[], m: Folded): ConfigurationSaid[] {
  const at = new Map(s.of.map((i, k) => [i, k]));
  const placeOf = (i: number): [number, number, number] => [atoms[i].x, atoms[i].y, atoms[i].z];
  const laid = (on: readonly number[], k: number) => placeOf(m.of[on[k]]);
  const near = s.of.map(() => [] as { to: number; double: boolean }[]);
  s.joined.forEach((b, k) => {
    const double = read.orders[s.bonds[k]] === 2;
    near[b.a1].push({ to: b.a2, double });
    near[b.a2].push({ to: b.a1, double });
  });
  const atomSaid = (k: number) => `its ${ordinal(s.of[k] + 1)} atom, ${s.el[k]}`;

  const centres = read.atoms.flatMap((a, i): ConfigurationSaid[] => {
    const centre = at.get(i);
    if (!a.tetra || centre == null) return [];
    const around = a.tetra.neighbours.map((n) => at.get(n) ?? -1);
    const heavy = around.filter((n) => n >= 0);
    // (two hydrogens, or a centre of two groups, a hydrogen and a lone pair: nothing the places of the others show)
    if (heavy.length < 3 || around.length - heavy.length > 1) return [];
    const moves = heavy.length < around.length ? around.length - 1 - around.indexOf(-1) : 0;
    const sense = moves % 2 ? -a.tetra.volume : a.tetra.volume;
    const holds = (on: readonly number[]) => {
      const shown = clearSenseAt(laid(on, centre), heavy.map((n) => laid(on, n)));
      return shown === 0 || shown === sense;
    };
    return [{ run: [centre], holds, place: read.places.atoms[i], named: atomSaid(centre), marks: "@" }];
  });

  /** A run of double bonds from `ends[0]` to `ends[1]`, a group at each end: `agrees`, whether how the two stand is as written, `turns` of the two being the other group of their end. */
  const along = (ends: readonly number[], refs: readonly number[], agrees: (turn: ReturnType<typeof clearTurnAt>, turns: number) => boolean) => {
    const [from, to] = ends.map((e) => at.get(e)!);
    let runs = [[from]];
    while (runs.length && !runs.some((r) => r[r.length - 1] === to)) runs = runs.flatMap((r) => near[r[r.length - 1]].flatMap((e) => (e.double && !r.includes(e.to) ? [[...r, e.to]] : [])));
    const run = runs.find((r) => r[r.length - 1] === to);
    if (!run) return null;
    const groups = [from, to].map((end, k) => {
      const ref = at.get(refs[k]);
      const others = near[end].flatMap((e) => (run.includes(e.to) ? [] : [e.to]));
      return ref != null ? { end, to: ref, turned: false } : { end, to: others[0] as number | undefined, turned: others.length > 0 };
    });
    const holds = (on: readonly number[]) => {
      const [p, q] = groups.map((g) => {
        const hs = m.own[on[g.end]];
        return g.to != null ? laid(on, g.to) : hs.length === 1 ? placeOf(hs[0]) : null;
      });
      return !p || !q || agrees(clearTurnAt(laid(on, from), laid(on, to), p, q), groups.filter((g) => g.turned).length);
    };
    return { run, holds };
  };
  const cisTrans = (ends: readonly number[], refs: readonly number[], cis: boolean): ConfigurationSaid[] => {
    const found = along(ends, refs, (turn, turns) => turn.cis == null || turn.cis === (turns % 2 ? !cis : cis));
    if (!found) return [];
    const { run } = found;
    const first = s.joined.findIndex((b) => run.slice(0, 2).every((i) => i === b.a1 || i === b.a2));
    const [p, q] = [...ends].sort((x, y) => x - y);
    const named = `its double bond${run.length > 2 ? "s" : ""} from its ${ordinal(p + 1)} atom, ${read.atoms[p].el}, to its ${ordinal(q + 1)}, ${read.atoms[q].el}`;
    return [{ ...found, place: read.places.bonds[s.bonds[first]], named, marks: "/" }];
  };
  const doubles = read.bonds.flatMap((b) => (b.cisTrans ? cisTrans([b.a1, b.a2], b.cisTrans.refs, b.cisTrans.cis) : []));
  const runs = (read.cumulated ?? []).flatMap((c) => cisTrans(c.atoms, c.refs, c.cis));
  const axes = (read.axes ?? []).flatMap((x): ConfigurationSaid[] => {
    const found = along(x.atoms, x.refs, (turn, turns) => turn.sense === 0 || turn.sense === (turns % 2 ? -x.sense : x.sense));
    if (!found) return [];
    const middle = found.run[(found.run.length - 1) / 2];
    return [{ ...found, place: read.places.atoms[s.of[middle]], named: atomSaid(middle), marks: "@" }];
  });
  return [...centres, ...doubles, ...runs, ...axes].sort((p, q) => p.place.at - q.place.at);
}

/** Why a SMILES of another stereoisomer is refused: at the first place in its text that differs, how many more there are, and how its orders are given all the same. */
function otherConfiguration(other: readonly ConfigurationSaid[], called: string): SmilesNotIts {
  const [first, ...more] = other;
  const besides = more.length ? `, and ${more.length} other ${more.length === 1 ? "place" : "places"}` : "";
  const marks = [...(other.some((c) => c.marks === "@") ? ["@"] : []), ...(other.some((c) => c.marks === "/") ? ["/", "\\"] : [])];
  const listed = marks.length === 1 ? marks[0] : `${marks.slice(0, -1).join(", ")} and ${marks[marks.length - 1]}`;
  return new SmilesNotIts(`the SMILES is of another stereoisomer than ${called}: at ${first.named}${besides}, it writes the opposite configuration. To give the bond orders all the same, write it without ${listed}`, first.place);
}
