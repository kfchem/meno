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
 *   allene and a longer run of double bonds; not a metal's arrangement. What they do not show clearly - a centre that lies nearly flat -
 *   is no reason to refuse it, and is given back (`unclear`), with the way it leans: the molecule may be the other stereoisomer there.
 * - **Hydrogens.** A molecule without any takes a SMILES's word for them. One that has them has said how it is protonated: a SMILES with
 *   others is refused, and says at which atom, since its charges would not be this molecule's. One that has some of them and lacks others
 *   (`lacksSome`) is held to those it has: each must be one the SMILES has there. An N, O, S or P without one the SMILES gives it, in a
 *   molecule that shows such hydrogens, is given back (`bare`): the file may lack it, or the molecule be protonated another way.
 * - **Bonds to what is not of it** (`Round`): a ligand's to its chain, each in place of a hydrogen or of a group that left. The SMILES may
 *   be written with a hydrogen there or without.
 * - **Metals.** A lent bond (`->`) is given as a coordination bond, from its donor. A metal written as an ion apart from its ligands,
 *   [Fe+2] beside a porphyrin of two [N-], is laid on the metal the molecule has bonded to them, and those bonds are coordination
 *   bonds, each ligand's atom lending its pair: the charges are the SMILES's, and add up as it wrote them.
 * - **Lengths that are another compound's.** Where the molecule has no hydrogens a SMILES of another compound of the same skeleton can be
 *   laid on it, benzene's on cyclohexane. It is taken, and what the lengths say against its orders is given back (`lengths`, ./lengthsOff).
 * - **Refused**, in a sentence, the molecule as it was: a SMILES that cannot be read, one with other atoms, one whose atoms are joined
 *   in another way, one with other hydrogens, one of another configuration.
 */
import { aromaticForm, AROMATIC } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { aromaticIn } from "./perception/flatRings";
import { smallestRings } from "./perception/rings";
import { clearSenseAt, clearTurnAt, leaningSenseAt } from "./perception/stereo/from3d";
import { LEANS } from "./perception/stereo/geometry";
import { COORDINATION_BOND } from "./molecule";
import { lengthsOff, type Lengths } from "./lengthsOff";
import { orderFromLength } from "./ordersFromGeometry";
import { readSmiles, type SmilesRead } from "./smiles";
import { SmilesError, type Place } from "./smilesError";
import { ordinal, SmilesNotRead } from "./smilesWhy";
import { wantsHydrogens } from "./skeleton";
import { wholeMatch, type Match, type MatchGraph, type MatchHold } from "./wholeMatch";

export type OrdersAtom = { el: string; x: number; y: number; z: number };
export type OrdersBond = { a1: number; a2: number; order?: number };

/**
 * What a SMILES gives a molecule: each of its bonds, in their order, with the order it is given - a coordination bond's
 * (`COORDINATION_BOND`) `a1` the atom that lends its pair, as everywhere - and each of its atoms' formal charge; and the configurations
 * the SMILES writes that the molecule's places do not show clearly (`unclear`), in the order it writes them; and how its bonds' lengths
 * stand to those orders (`lengths`; ./lengthsOff `disagreement` says what is worth telling); and the atoms the SMILES gives hydrogens that
 * the molecule does not show there, though it shows others of the kind (`bare`, by `barer`).
 */
export type SmilesOrders = { bonds: { a1: number; a2: number; order: number }[]; charges: number[]; unclear: Unclear[]; bare: Bare[]; lengths: Lengths };

/** An atom of the molecule with fewer hydrogens (`has`) than the SMILES gives it (`given`). */
export type Bare = { atom: number; has: number; given: number };

/** A configuration a SMILES writes and the molecule's places do not show clearly: a centre, a double bond (its two ends) or an allene (its middle), by the molecule's atoms, and whether the places lean to the one written, to the opposite one, or to neither. */
export type Unclear = { kind: "centre" | "double" | "allene"; atoms: number[]; leans: "written" | "opposite" | "neither" };

/**
 * What a molecule is part of, where it is a ligand of an entry: the bonds of its atoms to others (`out`: its atom, and the other's name),
 * and what its atoms are called there (`name`: "C14"). For a molecule by itself, none.
 */
export type Round = { out: readonly { atom: number; to: string }[]; name: (atom: number) => string };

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

/**
 * What may account for a ligand having fewer atoms than its SMILES, told after how many of each: a carbon bonded to an atom outside the
 * ligand, whose bond took the place of a group of one atom (a sugar's OH, a halogen) that the SMILES still has; else atoms the entry does
 * not have, as one often lacks those its crystal did not show. Nothing, where the ligand has atoms the SMILES has not.
 */
function whyFewer(smiles: readonly string[], m: Folded, round: Round, called: string): string {
  const more = [...smiles];
  for (const el of m.el) {
    const i = more.indexOf(el);
    if (i < 0) return "";
    more.splice(i, 1);
  }
  const held = round.out.filter((b) => m.el[m.of.indexOf(b.atom)] === "C");
  if (held.length && more.length <= held.length && new Set(more).size === 1 && LEFT[more[0]]) {
    const each = held.map((b) => `${round.name(b.atom)} is bonded to ${b.to}`);
    const one = held.length === 1;
    return `. ${each.slice(0, -1).join(", ")}${one ? "" : " and "}${each[each.length - 1]}: write the SMILES without the ${LEFT[more[0]]} that ${one ? "this bond" : more.length === 1 ? "one of these bonds" : "these bonds"} replaced`;
  }
  return `. The entry may lack atoms of ${called}: write the SMILES of those it has`;
}

/** The groups of one heavy atom that a carbon loses as it is bonded to another molecule, by element, as a sentence names them. */
const LEFT: Record<string, string> = { O: "OH", F: "F", Cl: "Cl", Br: "Br", I: "I" };

/** The metals a SMILES writes as ions apart, by element: every one of that element with no bond. */
function ionsApart(s: Folded): Set<string> {
  const apart = new Set(s.el.filter((el) => metal.has(el)));
  for (const b of s.joined) for (const i of [b.a1, b.a2]) apart.delete(s.el[i]);
  return apart;
}

/**
 * The orders of a molecule's bonds and its atoms' charges, as `smiles` has them; `called`, what the molecule is called where it is
 * refused ("the ligand"); `round`, where it is one of an entry, what it is bonded to there. Throws `SmilesNotRead` where the SMILES cannot
 * be read, and `SmilesNotIts` where it is not the molecule's.
 */
export function ordersFromSmiles(atoms: readonly OrdersAtom[], bonds: readonly OrdersBond[], smiles: string, called = "the molecule", round?: Round): SmilesOrders {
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
  if (apart) throw new SmilesNotIts(`the SMILES is not ${called}'s: it has ${apart.smiles}, ${called} ${apart.molecule}${round ? whyFewer(s.el, m, round, called) : ""}`);

  // (a metal written as an ion apart, which the molecule has bonded: laid without those bonds)
  const apartIn = ionsApart(s);
  const toIon = m.joined.map((b) => apartIn.has(m.el[b.a1]) || apartIn.has(m.el[b.a2]));
  const mBonds = m.joined.flatMap((_, k) => (toIon[k] ? [] : [k]));

  const drawn = {
    atoms: s.of.map((i, k) => ({ el: read.atoms[i].el, hs: s.hs[k], ...(read.atoms[i].charge ? { charge: read.atoms[i].charge } : {}) })),
    bonds: s.joined.map((b, k) => ({ a: b.a1, b: b.a2, order: read.orders[s.bonds[k]] })),
  };
  const form = aromaticForm(drawn).bonds;
  const near = lengthsFit(form, atoms, m, mBonds);
  const graph = (f: Folded, among: readonly number[], hs: boolean): MatchGraph => ({ kinds: f.el.map((el, i) => (hs ? `${el} ${f.hs[i]}` : el)), bonds: among.map((k) => f.joined[k]) });
  const all = s.joined.map((_, k) => k);
  // (a bond to an atom outside it in place of a hydrogen the SMILES has, or not)
  const outside = m.of.map((i) => (round?.out ?? []).filter((b) => b.atom === i).length);
  const off = (i: number, k: number) => (hasHydrogens ? HYDROGEN_OFF * Math.max(m.hs[k] - s.hs[i], s.hs[i] - m.hs[k] - outside[k], 0) : 0);
  const way = (byHydrogens: boolean, holds: readonly MatchHold[]) => {
    const found = wholeMatch(graph(s, all, byHydrogens), graph(m, mBonds, byHydrogens), { atoms: off, bonds: near }, holds);
    if (!found.finished) throw new SmilesNotIts(`the SMILES could not be laid on ${called}: its atoms are too much alike`);
    return found.match;
  };
  const protonated = (match: Match) => protonatedAlike(read, s, m, match, { called, round, outside, lacks: lacksSome(s, m, match, outside, atoms, real.map((k) => bonds[k]), !!round) }, aromaticIn(drawn.atoms, drawn.bonds, smallestRings(s.of.length, s.joined.map((b) => [b.a1, b.a2] as const))));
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
  const weight = (x: Match) => x.atoms.reduce((sum, k, i) => sum + off(i, k), 0) + x.bonds.reduce((sum, k, i) => sum + near(i, k), 0);
  const best = weight(match);
  const fits = (x: Match | null): x is Match => !!x && weight(x) - best <= LENGTHS_PLAIN;
  if (turned(match).length) {
    const agreeing = way(!!exact, said);
    if (fits(agreeing)) match = agreeing;
    if (!exact && hasHydrogens) protonated(match);
    const other = turned(match);
    if (other.length) throw otherConfiguration(other, called);
  }
  // (what is not shown clearly, as it leans: laid so that it leans as written, where the rest allows it - which of two alike groups is which)
  const against = ({ atoms: on }: Match) => said.filter((c) => c.leans(on) === "opposite").length;
  if (against(match)) {
    const leaning = way(!!exact, [...said, ...said.map((c) => ({ run: c.run, holds: (on: readonly number[]) => c.leans(on) !== "opposite" }))]);
    if (fits(leaning) && !turned(leaning).length) match = leaning;
    if (!exact && hasHydrogens) protonated(match);
  }
  const { atoms: on } = match;
  const unclear = said.flatMap(({ kind, shown, leans }): Unclear[] => {
    const way = leans(on);
    return way ? [{ kind, atoms: shown.map((k) => m.of[on[k]]), leans: way }] : [];
  });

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
  const laid = form.map((b) => ({ a: m.of[laidOn[b.a]], b: m.of[laidOn[b.b]], order: b.order }));
  const lengths = lengthsOff(atoms.map((a, i) => ({ ...a, charge: charges[i] })), laid);
  const bare = barer(s, m, match, outside);
  return { bonds: given, charges, unclear, bare, lengths };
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
 * Whether a molecule that has some hydrogens lacks others, by the SMILES laid on it: carbons without some the SMILES has there whose
 * neighbours leave room for them (./skeleton `wantsHydrogens`) - in a ligand of an entry any, in a molecule by itself two hydrogens or
 * more. One alone may be a carbanion's, or a radical's, of a molecule that is whole; and a whole molecule beside a SMILES of a more
 * saturated one - benzene, cyclohexane's - has its carbons flat, no room on them.
 */
function lacksSome(s: Folded, m: Folded, match: Match, outside: readonly number[], atoms: readonly OrdersAtom[], bonds: readonly OrdersBond[], entry: boolean): boolean {
  const near = atoms.map(() => [] as number[]);
  for (const b of bonds) {
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  }
  const lacking = match.atoms.reduce((sum, k, i) => {
    const fewer = s.hs[i] - m.hs[k] - outside[k];
    return s.el[i] === "C" && fewer > 0 && wantsHydrogens(atoms, m.of[k], near[m.of[k]]) ? sum + fewer : sum;
  }, 0);
  return lacking >= (entry ? 1 : 2);
}

/** The elements whose hydrogens a file keeps that leaves out those on carbon, and that a molecule is protonated at. */
const PROTONATED = new Set(["N", "O", "S", "P"]);

/** Which of a structure's molecules each of its atoms is of, by the bonds that `count`: a number each. */
function moleculesOf(m: Folded, count: (b: Folded["joined"][number]) => boolean = () => true): number[] {
  const near = m.of.map(() => [] as number[]);
  for (const b of m.joined) {
    if (!count(b)) continue;
    near[b.a1].push(b.a2);
    near[b.a2].push(b.a1);
  }
  const of = m.of.map(() => -1);
  m.of.forEach((_, first) => {
    if (of[first] >= 0) return;
    of[first] = first;
    const edge = [first];
    while (edge.length) {
      for (const k of near[edge.pop()!]) {
        if (of[k] >= 0) continue;
        of[k] = first;
        edge.push(k);
      }
    }
  });
  return of;
}

/**
 * The N, O, S and P with fewer hydrogens than the SMILES gives them, in a molecule that shows some on such atoms - or all of its carbons':
 * a file that leaves out those on carbon alone would have them. Each molecule by its own, as the water of a crystal often has none where
 * the compound beside it has; and each ligand of a metal by its own. In the order the SMILES has them.
 */
function barer(s: Folded, m: Folded, match: Match, outside: readonly number[]): Bare[] {
  const ligand = moleculesOf(m, (b) => !metal.has(m.el[b.a1]) && !metal.has(m.el[b.a2]));
  const less = match.atoms.map((k, i) => s.hs[i] - m.hs[k] - outside[k]);
  const shows = new Set(ligand.filter((_, k) => PROTONATED.has(m.el[k]) && m.hs[k] > 0));
  const onCarbon = match.atoms.flatMap((k, i) => (s.el[i] === "C" && s.hs[i] > 0 ? [{ of: ligand[k], lacks: less[i] > 0 }] : []));
  for (const { of } of onCarbon) if (!onCarbon.some((c) => c.of === of && c.lacks)) shows.add(of);
  return match.atoms.flatMap((k, i) => (PROTONATED.has(s.el[i]) && less[i] > 0 && shows.has(ligand[k]) ? [{ atom: m.of[k], has: m.hs[k], given: s.hs[i] }] : []));
}

/**
 * Refuses a SMILES whose hydrogens are not the molecule's, which has its own: its charges, and so its electrons, would be another
 * molecule's. A file may leave out the hydrogens on carbon and keep the rest: on every carbon, or every one but an aromatic ring's
 * (`aromatic`, the SMILES's atoms in one); or it has some, here and there (`lacks`, by `lacksSome`). Then an atom that has fewer than the
 * SMILES's may have had them left out, and the SMILES's word is taken for them - but for one that has some, as many fewer as its plus
 * charge in the SMILES: a nitrogen, most often, there without its proton. One that has more than the SMILES's is always refused.
 */
function protonatedAlike(read: SmilesRead, s: Folded, m: Folded, match: Match, of: { called: string; round?: Round; outside: readonly number[]; lacks: boolean }, aromatic: ReadonlySet<number>): void {
  const { called, round, outside, lacks } = of;
  const its = match.atoms.map((k) => m.hs[k]);
  const less = match.atoms.map((k, i) => s.hs[i] - its[i] - outside[k]);
  const carbons = s.el.flatMap((el, i) => (el === "C" && s.hs[i] > 0 ? [i] : []));
  const leftOut = carbons.some((i) => less[i] > 0) && carbons.every((i) => its[i] === 0 || (aromatic.has(i) && less[i] <= 0));
  const proton = (i: number) => its[i] > 0 && less[i] === (read.atoms[s.of[i]].charge ?? 0);
  const wrong = s.of.flatMap((_, i) => (its[i] > s.hs[i] || (less[i] > 0 && !((leftOut || lacks) && !proton(i))) ? [i] : []));
  if (!wrong.length) return;
  // (the first in the text, one that is no carbon before a carbon: where a proton comes and goes - and in a molecule that lacks some, one with a hydrogen too many)
  const more = leftOut || lacks ? wrong.filter((x) => its[x] > s.hs[x]) : [];
  const among = more.length ? more : wrong;
  const i = among.find((x) => s.el[x] !== "C") ?? among[0];
  const h = (n: number) => `${n || "no"} H`;
  if (round && more.length) {
    const [atom, hydrogens] = [m.of[match.atoms[i]], m.own[match.atoms[i]].map(round.name)];
    throw new SmilesNotIts(
      `${called} has ${its[i]} H on its ${round.name(atom)} (${hydrogens.join(", ")}), and the SMILES ${h(s.hs[i])} there, on its ${ordinal(s.of[i] + 1)} atom, ${s.el[i]}. Write the SMILES with the hydrogens ${called} has`,
      read.places.atoms[s.of[i]],
    );
  }
  throw new SmilesNotIts(
    `the SMILES has other hydrogens than ${called}: its ${ordinal(s.of[i] + 1)} atom, ${s.el[i]}, has ${h(s.hs[i])} in the SMILES and ${h(its[i])} in ${called}. Write the SMILES protonated as ${called} is, with its charges`,
    read.places.atoms[s.of[i]],
  );
}

/**
 * A configuration the SMILES writes, as what is asked of the way it is laid: where in the text, what is there, and with which marks; the
 * atoms of the SMILES it is said by (`shown`: a centre, a double bond's two ends, an allene's middle), and, laid on places that do not show
 * it clearly, which way they lean (`leans`; null where they show it, or have nothing to).
 */
type ConfigurationSaid = MatchHold & { place: Place; named: string; marks: "@" | "/"; kind: Unclear["kind"]; shown: number[]; leans: (on: readonly number[]) => Unclear["leans"] | null };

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
    // (two hydrogens, one of them a deuterium, or a hydrogen and a lone pair: nothing the places of the others show)
    if (heavy.length < 3) return [];
    const moves = heavy.length < around.length ? around.length - 1 - around.indexOf(-1) : 0;
    const sense = moves % 2 ? -a.tetra.volume : a.tetra.volume;
    const seen = (on: readonly number[], by = clearSenseAt) => by(laid(on, centre), heavy.map((n) => laid(on, n)));
    const holds = (on: readonly number[]) => {
      const shown = seen(on);
      return shown === 0 || shown === sense;
    };
    const leans = (on: readonly number[]) => (seen(on) === 0 ? leaning(seen(on, leaningSenseAt), sense) : null);
    return [{ run: [centre], holds, leans, kind: "centre", shown: [centre], place: read.places.atoms[i], named: atomSaid(centre), marks: "@" }];
  });

  /** A run of double bonds from `ends[0]` to `ends[1]`, a group at each end: `way`, how the two stand (1, -1, or neither: 0), against how they are `written`, the other way round for each of the two that is the other group of its end. */
  const along = (ends: readonly number[], refs: readonly number[], way: (turn: ReturnType<typeof clearTurnAt>) => 1 | -1 | 0, written: 1 | -1) => {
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
    const sense = groups.filter((g) => g.turned).length % 2 ? -written : written;
    const seen = (on: readonly number[], least?: number) => {
      const [p, q] = groups.map((g) => {
        const hs = m.own[on[g.end]];
        return g.to != null ? laid(on, g.to) : hs.length === 1 ? placeOf(hs[0]) : null;
      });
      return p && q ? way(clearTurnAt(laid(on, from), laid(on, to), p, q, least)) : null;
    };
    const holds = (on: readonly number[]) => {
      const shown = seen(on);
      return !shown || shown === sense;
    };
    const leans = (on: readonly number[]) => (seen(on) === 0 ? leaning(seen(on, LEANS)!, sense) : null);
    return { run, holds, leans };
  };
  const cisTrans = (ends: readonly number[], refs: readonly number[], cis: boolean): ConfigurationSaid[] => {
    const found = along(ends, refs, ({ cis }) => (cis == null ? 0 : cis ? 1 : -1), cis ? 1 : -1);
    if (!found) return [];
    const { run } = found;
    const first = s.joined.findIndex((b) => run.slice(0, 2).every((i) => i === b.a1 || i === b.a2));
    const [p, q] = [...ends].sort((x, y) => x - y);
    const named = `its double bond${run.length > 2 ? "s" : ""} from its ${ordinal(p + 1)} atom, ${read.atoms[p].el}, to its ${ordinal(q + 1)}, ${read.atoms[q].el}`;
    return [{ ...found, kind: "double", shown: [p, q].map((i) => at.get(i)!), place: read.places.bonds[s.bonds[first]], named, marks: "/" }];
  };
  const doubles = read.bonds.flatMap((b) => (b.cisTrans ? cisTrans([b.a1, b.a2], b.cisTrans.refs, b.cisTrans.cis) : []));
  const runs = (read.cumulated ?? []).flatMap((c) => cisTrans(c.atoms, c.refs, c.cis));
  const axes = (read.axes ?? []).flatMap((x): ConfigurationSaid[] => {
    const found = along(x.atoms, x.refs, (turn) => turn.sense, x.sense);
    if (!found) return [];
    const middle = found.run[(found.run.length - 1) / 2];
    return [{ ...found, kind: "allene", shown: [middle], place: read.places.atoms[s.of[middle]], named: atomSaid(middle), marks: "@" }];
  });
  return [...centres, ...doubles, ...runs, ...axes].sort((p, q) => p.place.at - q.place.at);
}

/** Which way places that show a configuration unclearly lean (`way`, 0 neither), against the one `written`. */
const leaning = (way: number, written: number): Unclear["leans"] => (way === 0 ? "neither" : way === written ? "written" : "opposite");

/** Why a SMILES of another stereoisomer is refused: at the first place in its text that differs, how many more there are, and how its orders are given all the same. */
function otherConfiguration(other: readonly ConfigurationSaid[], called: string): SmilesNotIts {
  const [first, ...more] = other;
  const besides = more.length ? `, and ${more.length} other ${more.length === 1 ? "place" : "places"}` : "";
  const marks = [...(other.some((c) => c.marks === "@") ? ["@"] : []), ...(other.some((c) => c.marks === "/") ? ["/", "\\"] : [])];
  const listed = marks.length === 1 ? marks[0] : `${marks.slice(0, -1).join(", ")} and ${marks[marks.length - 1]}`;
  return new SmilesNotIts(`the SMILES is of another stereoisomer than ${called}. At ${first.named}${besides}, it writes the opposite configuration. To give the bond orders all the same, write it without ${listed}`, first.place);
}
