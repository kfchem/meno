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
 *   others (`aromaticForm`) is weighed as one and a half, however the SMILES was written, and so is one by which a charge or an unpaired
 *   electron spreads (`lengthsFit`). Of atoms alike the one written to bind a metal is laid where the molecule has the metal
 *   (./metalSites). What the file does not tell all the same - which of two amines has the plus charge, which end of a chain is the
 *   radical's - is given back (`elsewhere`).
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
 *   bonds, each ligand's atom lending its pair: the charges are the SMILES's, and add up as it wrote them. The carbon of a carboxylate
 *   that both its oxygens hold to a sodium is near it by no bond of its own, and not bonded to it (`leftOut`); an atom at a bond's length
 *   from a metal stays bonded, and is given back where the SMILES has no electrons there for the bond (`against`; ./metalSites `bondAt`).
 *   Two metals near each other that the SMILES writes apart stay bonded, and are given back (`contacts`). Like metals of different
 *   charges written so have theirs by the anions bonded to each, FeCl2 and FeCl3 side by side (`statesLaid`); where these do not tell, one
 *   way whatever the order of the text. Either way it is given back which has which (`states`), as the SMILES does not say.
 * - **Unpaired electrons.** Those the SMILES writes, by hydrogens fewer than its atom's valence leaves room for, as a drawn structure's
 *   are read (./perception/hydrogens `radicalWritten`). An atom bonded to a metal shares its one with it, in a single bond (`shared`):
 *   zinc and two [CH3] are dimethylzinc, as zinc's ion and two [CH3-] are, with no electron unpaired. A carbene's or a nitrene's two are the
 *   pair it lends the metal; in no bond they are a singlet's where an atom beside the carbon has a pair to give it, an N-heterocyclic
 *   carbene's, as on the page, and else taken as a triplet's; what bonds and hydrogens it has beside them is given with it (`valences`), since its element does not say it.
 * - **Lengths that are another compound's.** Where the molecule has no hydrogens a SMILES of another compound of the same skeleton can be
 *   laid on it, benzene's on cyclohexane. It is taken, and what the lengths say against its orders is given back (`lengths`, ./lengthsOff).
 * - **Refused**, in a sentence, the molecule as it was: a SMILES that cannot be read, one with other atoms, one whose atoms are joined
 *   in another way, one with other hydrogens, one of another configuration.
 */
import { aromaticForm, AROMATIC } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { aromaticIn } from "./perception/flatRings";
import { isQuadruple } from "./perception/graph";
import { radicalWritten, type Radical } from "./perception/hydrogens";
import { electronsBonded, lonePairsAt, pairedAsDrawn } from "./perception/lonePairs";
import { smallestRings } from "./perception/rings";
import { clearSenseAt, clearTurnAt, leaningSenseAt } from "./perception/stereo/from3d";
import { LEANS } from "./perception/stereo/geometry";
import { COORDINATION_BOND } from "./molecule";
import { lengthsOff, type Lengths } from "./lengthsOff";
import { bondAt, metalCost, oxidesAt, oxideTold, shortestOf, sitesOf, type Shortest, type Written } from "./metalSites";
import { orderFromLength } from "./ordersFromGeometry";
import { hydrogensOf, valenceSums } from "./protonation";
import { readSmiles, type SmilesRead } from "./smiles";
import { pageCounts } from "./smilesCounts";
import { SmilesError, type Place } from "./smilesError";
import { ordinal, SmilesNotRead } from "./smilesWhy";
import { wantsHydrogens } from "./skeleton";
import { classesIn, wholeMatch, type Match, type MatchGraph, type MatchHold } from "./wholeMatch";

export type OrdersAtom = { el: string; x: number; y: number; z: number };
export type OrdersBond = { a1: number; a2: number; order?: number };

/**
 * What a SMILES gives a molecule: each of its bonds, in their order, with the order it is given - a coordination bond's
 * (`COORDINATION_BOND`) `a1` the atom that lends its pair, as everywhere; a quadruple bond of order 3, and said so (./perception/graph `isQuadruple`); `NO_BOND`, where the two are not bonded - and each of its atoms'
 * formal charge and unpaired electrons. Beside them what is to be known of them, by the molecule's atoms:
 *
 * - `unclear`: the configurations the SMILES writes that the molecule's places do not show clearly, in the order it writes them;
 * - `lengths`: how its bonds' lengths stand to those orders (./lengthsOff `disagreement` says what is worth telling);
 * - `bare`: the atoms the SMILES gives hydrogens that the molecule does not show there, though it shows others of the kind (`barer`);
 * - `states`: like metals whose charges the SMILES does not tie to one or the other, with the charge each is given, and whether by the anions bonded to each (`statesLaid`);
 * - `leftOut`: a metal and an atom near it with nothing to lend, whose bond is left out; `against`: those whose bond stays, though the SMILES has nothing for it there;
 * - `contacts`: two metals whose bond stays, that the SMILES writes apart;
 * - `shared`: an atom the SMILES writes with an unpaired electron, and the metal it shares it with, in the single bond between them;
 * - `valences`: how many bonds and hydrogens an atom that lends a metal a pair has beside it, where its element and charge do not say so: 2, a carbene's carbon, and one of carbon monoxide written [C]=O; and so of an adduct's two atoms joined by a plain line, 4 of Me3P-BH3's phosphorus and 4 of its boron;
 * - `elsewhere`: charges and unpaired electrons that alike groups could as well have, or that a metal has put where the lengths would not (`elsewhereAsWell`);
 * - `arranged`: the metals whose ligands' arrangement the SMILES writes, which is not compared; `isotopes`, whether it writes any.
 */
export type SmilesOrders = {
  bonds: { a1: number; a2: number; order: number; quadruple?: true }[];
  charges: number[];
  radicals: (Radical | undefined)[];
  valences: (number | undefined)[];
  unclear: Unclear[];
  bare: Bare[];
  lengths: Lengths;
  states: States[];
  leftOut: { metal: number; atom: number }[];
  against: { metal: number; atom: number }[];
  contacts: [number, number][];
  shared: { metal: number; atom: number }[];
  elsewhere: Elsewhere[];
  arranged: number[];
  isotopes: boolean;
};

/** The order of a bond the molecule was given by its atoms' distance, and has not. */
export const NO_BOND = 0;

/** Charges alike (`has`: 1, -2), or unpaired electrons, on one kind of group: the atoms they are put on (`on`), and those of the groups alike that could as well have them (`or`). With `metals`, these decided it, the others being at metals too, or, `against`, though the lengths speak for the others; `on` is then those of the atoms that are bonded to them. */
export type Elsewhere = { has: number | Radical; on: number[]; or: number[]; metals?: number[]; against?: boolean };

/** Like metals of different charges, by their atoms, each with the charge it is given; `byAnions`, whether the anions bonded to them say which has which. */
export type States = { of: { atom: number; charge: number }[]; byAnions: boolean };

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
/** How much worse the coordinates fit a way with a charge elsewhere for them to tell where it is: of a phenol and a phenolate alike, the C-O of the one 0.1 angstroms the longer. */
const LENGTHS_TELL = 0.5;
/** How much two places at metals differ for it to be said that the metals decided between them: by 0.1 angstroms, or by the kind of metal (`sitesOf`, ./metalSites). */
const METALS_TELL = 0.3;
/** How much better they fit a way with a charge elsewhere than the one a metal decided for, to speak against it: an acid's C-O of 1.21 and 1.32 angstroms at the metal, and 1.25 and 1.26 on the group alike that is at none. */
const LENGTHS_AGAINST = 0.25;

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
 * Why a SMILES whose atoms are the molecule's but for hydrogens that are atoms by themselves in one of the two alone (`folded`) is not the
 * molecule's: a diborane's two that each bridge its borons, written B.B; a hydride written apart from the metal it is bonded to; one that
 * is bonded to nothing in the file. Null, where other atoms differ, or none do.
 */
function hydrogensApart(s: Folded, m: Folded, atoms: readonly OrdersAtom[], bonds: readonly OrdersBond[], called: string, round?: Round): string | null {
  const heavy = (f: Folded) => f.el.filter((el) => el !== "H");
  const own = (f: Folded) => f.el.length - heavy(f).length;
  if (own(s) === own(m) || elementsApart(heavy(s), heavy(m))) return null;
  const nameOf = (i: number) => (round ? round.name(i) : `${atoms[i].el}${i + 1}`);
  const hs = m.of.flatMap((i, k) => (m.el[k] === "H" ? [{ i, to: bonds.flatMap((b) => (b.a1 === i ? [b.a2] : b.a2 === i ? [b.a1] : [])) }] : []));
  const bridges = hs.find((h) => h.to.length > 1);
  if (own(m) > own(s) && bridges) return `${nameOf(bridges.i)} is bonded to ${bridges.to.map(nameOf).join(" and to ")} in ${called}, and a SMILES gives a hydrogen one bond only. If one of them is only a close contact, delete it; if not, no SMILES can give the bond orders of ${called}`;
  const free = hs.find((h) => !h.to.length);
  if (own(m) > own(s) && free) return `${nameOf(free.i)} is bonded to nothing in ${called}, and every hydrogen of the SMILES to an atom. Add its bond, or write it apart in the SMILES: [H+], [H-] or [H]`;
  return own(m) > own(s) ? null : `the SMILES has a hydrogen by itself, and ${called} has each on an atom. Write it on the atom it is bonded to: a hydride as [CoH] or [AlH4-]`;
}

/**
 * What may account for a ligand having fewer atoms than its SMILES, told after how many of each: a carbon, P or S bonded to an atom outside the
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
  const held = round.out.filter((b) => LEAVES.has(m.el[m.of.indexOf(b.atom)]));
  if (held.length && more.length <= held.length && new Set(more).size === 1 && LEFT[more[0]]) {
    const each = held.map((b) => `${round.name(b.atom)} is bonded to ${b.to}`);
    const one = held.length === 1;
    return `. ${each.slice(0, -1).join(", ")}${one ? "" : " and "}${each[each.length - 1]}: write the SMILES without the ${LEFT[more[0]]} that ${one ? "this bond" : more.length === 1 ? "one of these bonds" : "these bonds"} replaced`;
  }
  return `. The entry may lack atoms of ${called}: write the SMILES of those it has`;
}

/** The elements that lose a group as they are bonded to another molecule: a sugar's carbon its OH, a phosphoryl's P, a sulfonyl's S its fluorine. */
const LEAVES = new Set(["C", "P", "S"]);
/** The groups of one heavy atom so lost, by element, as a sentence names them. */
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
  const nowhere = atoms.findIndex((a) => ![a.x, a.y, a.z].every(Number.isFinite));
  if (nowhere >= 0) throw new SmilesNotIts(`${round ? round.name(nowhere) : `${atoms[nowhere].el}${nowhere + 1}`} of ${called} has no place: its coordinates are no numbers`);
  const real = bonds.flatMap((b, k) => (b.order === HYDROGEN_BOND ? [] : [k]));
  const m = folded(
    atoms,
    real.map((k) => bonds[k]),
    atoms.map(() => 0),
  );
  const hasHydrogens = atoms.some((a) => a.el === "H");
  const s = folded(read.atoms, read.bonds, read.hydrogens, hasHydrogens);

  const apart = elementsApart(s.el, m.el);
  const hydrogens = hydrogensApart(s, m, atoms, real.map((k) => bonds[k]), called, round);
  if (hydrogens) throw new SmilesNotIts(hydrogens);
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
  const { unpaired, paired: inPair, byLine, lends, own, open, line } = electronsOf(read);
  const written = s.of.map((i, k): Written => ({ el: s.el[k], charge: read.atoms[i].charge ?? 0, hs: s.hs[k], radical: unpaired(i, 0), lends: lends[i], own: own[i], open: open[i], line: line[i] }));
  const near = lengthsFit(form, written, atoms, m, mBonds);
  // (an atom told by its hydrogens: every one, none, or all but carbon's, which a file may leave out)
  type Told = "all" | "none" | "but carbon's";
  const graph = (f: Folded, among: readonly number[], hs: Told): MatchGraph => ({ kinds: f.el.map((el, i) => (hs === "all" || (hs !== "none" && el !== "C") ? `${el} ${f.hs[i]}` : el)), bonds: among.map((k) => f.joined[k]) });
  const all = s.joined.map((_, k) => k);
  // (a bond to an atom outside it in place of a hydrogen the SMILES has, or not; an atom written short of one: there, of alike ones)
  const outside = m.of.map((i) => (round?.out ?? []).filter((b) => b.atom === i).length);
  // (what binds a metal, at the metals written apart)
  const isMetal = (k: number) => metal.has(m.el[k]);
  const toMetal = m.joined.flatMap(({ a1, a2 }, k) => (toIon[k] && isMetal(a1) !== isMetal(a2) ? [isMetal(a1) ? { atom: a2, ion: a1 } : { atom: a1, ion: a2 }] : []));
  const ionCharge = (el: string) => {
    const each = written.flatMap((w) => (w.el === el ? [w.charge] : []));
    return each.reduce((sum, q) => sum + q, 0) / each.length;
  };
  const places = m.of.map((i) => atoms[i]);
  const metalBonds = toMetal.map((b) => ({ atom: b.atom, metal: atoms[m.of[b.ion]], charge: ionCharge(m.el[b.ion]) }));
  const shortest = shortestOf(places, metalBonds);
  const joined = new Set(mBonds.flatMap((k) => [m.joined[k].a1, m.joined[k].a2]));
  const alone = m.el.flatMap((el, k) => (el === "O" && !joined.has(k) ? [k] : []));
  const sites = sitesOf(places, metalBonds, classesIn({ kinds: m.el, bonds: mBonds.map((k) => m.joined[k]) }), oxidesAt(shortest, alone, written.filter(isOxide).length, written.filter((w) => w.el === "O" && w.charge === -1 && w.hs === 1).length));
  const atMetal = metalCost(written, sites);
  // (the same, whatever the metal and its bond: only whether there is one)
  const atAny = metalCost(written, sites.map((site) => (site == null ? null : 0)));
  const off = (i: number, k: number) => HYDROGEN_OFF * (hasHydrogens ? Math.max(m.hs[k] - s.hs[i], s.hs[i] - m.hs[k] - outside[k], 0) : unpaired(s.of[i], 0) && !outside[k] ? 1 : 0);
  const both: Cost = (i, k) => off(i, k) + atMetal(i, k);
  const laidAs = (byHydrogens: Told, holds: readonly MatchHold[], cost: Cost) => wholeMatch(graph(s, all, byHydrogens), graph(m, mBonds, byHydrogens), { atoms: cost, bonds: near }, holds);
  const way = (byHydrogens: Told, holds: readonly MatchHold[]) => {
    const found = laidAs(byHydrogens, holds, both);
    if (!found.finished) throw new SmilesNotIts(`the SMILES could not be laid on ${called}: its atoms are too much alike`);
    return found.match;
  };
  const protonated = (match: Match) => protonatedAlike(read, s, m, match, { called, round, outside, lacks: lacksSome(s, m, match, outside, atoms, real.map((k) => bonds[k]), !!round) }, aromaticIn(drawn.atoms, drawn.bonds, smallestRings(s.of.length, s.joined.map((b) => [b.a1, b.a2] as const))));
  // (each atom with the hydrogens the SMILES says, first: most often it has)
  const exact = hasHydrogens ? way("all", []) : null;
  let told: Told = exact ? "all" : "none";
  let match = exact ?? way(told, []);
  if (!match) {
    const [has, its] = [s.joined.length, mBonds.length];
    throw new SmilesNotIts(`the SMILES is not ${called}'s: its atoms are the same, but joined in another way${has === its ? "" : ` - by ${has} ${has === 1 ? "bond" : "bonds"}, ${called}'s by ${its}`}`);
  }
  if (!exact && hasHydrogens) {
    try {
      protonated(match);
    } catch (e) {
      // (of very many molecules alike each is laid on the first it can be, whatever its hydrogens: told by those the file has)
      const by = way("but carbon's", []);
      if (!by) throw e;
      told = "but carbon's";
      match = by;
      protonated(match);
    }
  }

  const said = configurationsSaid(read, s, atoms, m);
  const turned = ({ atoms: on }: Match) => said.filter((c) => !c.holds(on));
  const weight = (x: Match) => x.atoms.reduce((sum, k, i) => sum + off(i, k), 0) + x.bonds.reduce((sum, k, i) => sum + near(i, k), 0);
  const best = weight(match);
  const fits = (x: Match | null): x is Match => !!x && weight(x) - best <= LENGTHS_PLAIN;
  if (turned(match).length) {
    const agreeing = way(told, said);
    if (fits(agreeing)) match = agreeing;
    if (!exact && hasHydrogens) protonated(match);
    const other = turned(match);
    if (other.length) throw otherConfiguration(other, called);
  }
  // (what is not shown clearly, as it leans: laid so that it leans as written, where the rest allows it - which of two alike groups is which)
  const against = ({ atoms: on }: Match) => said.filter((c) => c.leans(on) === "opposite").length;
  if (against(match)) {
    const leaning = way(told, [...said, ...said.map((c) => ({ run: c.run, holds: (on: readonly number[]) => c.leans(on) !== "opposite" }))]);
    if (fits(leaning) && !turned(leaning).length) match = leaning;
    if (!exact && hasHydrogens) protonated(match);
  }
  const { atoms: on } = match;
  const unclear = said.flatMap(({ kind, shown, leans }): Unclear[] => {
    const way = leans(on);
    return way ? [{ kind, atoms: shown.map((k) => m.of[on[k]]), leans: way }] : [];
  });

  const again = (besides: Cost) => laidAs(told, said, (i, k) => both(i, k) + besides(i, k)).match;
  const others = elsewhereAsWell({ written, s, m, match, off, weight, atMetal, atAny, held: toMetal, shortest }, again);
  const { on: laidOn, states } = statesLaid(read, s, m, match.atoms, apartIn);
  const charges = atoms.map(() => 0);
  laidOn.forEach((k, i) => (charges[m.of[k]] = read.atoms[s.of[i]].charge ?? 0));
  const given: SmilesOrders["bonds"] = bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order === HYDROGEN_BOND ? HYDROGEN_BOND : 1 }));
  match.bonds.forEach((k, j) => {
    const [mine, its] = [real[m.bonds[mBonds[k]]], s.bonds[j]];
    const from = read.bonds[its];
    given[mine] = from.coordination ? lentFrom(given[mine], m.of[laidOn[s.of.indexOf(from.a1)]]) : { ...given[mine], order: read.orders[its], ...(isQuadruple(from) ? { quadruple: true as const } : {}) };
  });
  // (an ion's bonds in the molecule: its ligand's atom lends each its pair, where it has one)
  const radicals: (Radical | undefined)[] = atoms.map(() => undefined);
  const hasOn: number[] = [];
  laidOn.forEach((k, i) => {
    hasOn[k] = i;
    // (short of a hydrogen where it is bonded to an atom outside: in place of that hydrogen, no electron unpaired)
    radicals[m.of[k]] = unpaired(s.of[i], outside[k]);
  });
  const beside = s.of.map(() => [] as number[]);
  for (const b of s.joined) {
    beside[b.a1].push(b.a2);
    beside[b.a2].push(b.a1);
  }
  const holds = new Set(toMetal.map((b) => `${b.atom} ${b.ion}`));
  const leftOut: SmilesOrders["leftOut"] = [];
  const disagree: SmilesOrders["against"] = [];
  const contacts: SmilesOrders["contacts"] = [];
  // (the atoms whose unpaired electrons are in a bond to a metal: a carbene's two, the pair it lends; one, shared with the nearest metal)
  const paired = new Set<number>();
  const sharing = new Map<number, { bond: number; metal: number; far: number }>();
  m.joined.forEach((_, k) => {
    if (!toIon[k]) return;
    const mine = real[m.bonds[k]];
    const { a1, a2 } = bonds[mine];
    if (metal.has(atoms[a1].el) && metal.has(atoms[a2].el)) return void contacts.push([a1, a2]);
    const [ion, donor] = metal.has(atoms[a1].el) ? [a1, a2] : [a2, a1];
    const { a1: p, a2: q } = m.joined[k];
    const [at, by] = isMetal(p) ? [q, p] : [p, q];
    const round = [...beside[hasOn[at]].map((i) => atoms[m.of[laidOn[i]]]), ...m.own[at].map((i) => atoms[i])];
    const is = bondAt(written[hasOn[at]], atoms[donor], atoms[ion], round, beside[hasOn[at]].some((i) => holds.has(`${laidOn[i]} ${by}`)));
    if (is === "near") {
      given[mine] = { ...given[mine], order: NO_BOND };
      leftOut.push({ metal: ion, atom: donor });
      return;
    }
    given[mine] = lentFrom(given[mine], donor);
    if (is === "against") disagree.push({ metal: ion, atom: donor });
    const radical = radicals[m.of[at]];
    if (radical === "doublet") {
      const far = Math.hypot(atoms[ion].x - atoms[donor].x, atoms[ion].y - atoms[donor].y, atoms[ion].z - atoms[donor].z);
      if (far < (sharing.get(donor)?.far ?? Infinity)) sharing.set(donor, { bond: mine, metal: ion, far });
    } else if (radical) paired.add(donor);
  });
  for (const [atom, { bond }] of sharing) {
    given[bond] = { a1: bonds[bond].a1, a2: bonds[bond].a2, order: 1 };
    paired.add(atom);
  }
  for (const atom of paired) radicals[atom] = undefined;
  // (a carbene's two in no bond: a pair, a singlet, where an atom beside it says so)
  laidOn.forEach((k, i) => radicals[m.of[k]] === "triplet" && inPair(s.of[i]) && (radicals[m.of[k]] = "singlet"));
  const shared = [...sharing].map(([atom, { metal }]) => ({ metal, atom })).sort((p, q) => p.atom - q.atom);
  // (an atom that lends a pair, or one of the two of a pair lent by a plain line, Me3P-BH3's: its other bonds and its hydrogens as the SMILES has them, where its element, its charge and its unpaired electrons leave it others)
  const valences: (number | undefined)[] = atoms.map(() => undefined);
  const covalent = s.of.map(() => 0);
  s.joined.forEach((b, k) => {
    if (!read.bonds[s.bonds[k]].coordination) for (const i of [b.a1, b.a2]) covalent[i] += read.orders[s.bonds[k]];
  });
  const lending = new Set(given.flatMap((b) => (b.order === COORDINATION_BOND ? [b.a1] : [])));
  laidOn.forEach((k, i) => {
    const atom = m.of[k];
    const sum = covalent[i] + (sharing.has(atom) && s.el[i] === "C" ? 1 : 0);
    if ((lending.has(atom) || byLine.has(s.of[i])) && !outside[k] && hydrogensOf({ el: s.el[i], charge: charges[atom], radical: radicals[atom] }, sum) !== s.hs[i]) valences[atom] = sum + s.hs[i];
  });
  // (a metal's hydrides, which nothing else says of it, where the molecule has no hydrogens and is to be given them: its bonds, as its
  //  hydrogens are counted by, and those of the SMILES; where it has some, none can be put on, and they are said - `barer`)
  const hydrides = hasHydrogens ? [] : laidOn.flatMap((k, i) => (metal.has(s.el[i]) && s.hs[i] > 0 && !outside[k] ? [{ atom: m.of[k], h: s.hs[i] }] : []));
  if (hydrides.length) {
    const sums = valenceSums(atoms.map((a, i) => ({ el: a.el, charge: charges[i], radical: radicals[i] })), given.filter((b) => b.order !== NO_BOND && b.order !== HYDROGEN_BOND));
    for (const { atom, h } of hydrides) valences[atom] = Math.round(sums[atom]) + h;
  }
  // (an atom that is not bonded to the metal it lies near is no other place at a metal)
  const apartFrom = new Set(leftOut.flatMap(({ atom }) => (lending.has(atom) || sharing.has(atom) ? [] : [atom])));
  const elsewhere = others.flatMap((x) => {
    const or = x.metals && !x.against ? x.or.filter((atom) => !apartFrom.has(atom)) : x.or;
    return or.length ? [{ ...x, or }] : [];
  });
  const laid = form.map((b) => ({ a: m.of[laidOn[b.a]], b: m.of[laidOn[b.b]], order: b.order }));
  // (an atom whose unpaired electrons are in a bond to a metal: its other bonds are as short as they were)
  const lengths = lengthsOff(atoms.map((a, i) => ({ ...a, charge: charges[i], radical: radicals[i] ?? paired.has(i) })), laid);
  const bare = barer(s, m, match, outside);
  const at = new Map(s.of.map((i, k) => [i, k]));
  const arranged = [...new Set([...(read.arrangements ?? []).map((x) => x.metal), ...read.marks.flatMap((x) => (metal.has(read.atoms[x.atom].el) ? [x.atom] : []))])].flatMap((i) => (at.has(i) ? [m.of[laidOn[at.get(i)!]]] : []));
  return { bonds: given, charges, radicals, valences, unclear, bare, lengths, states, leftOut, against: disagree, contacts, shared, elsewhere, arranged, isotopes: read.atoms.some((a) => a.isotope) };
}

/**
 * What a SMILES's atoms have of electrons beside their bonds: those `unpaired`, by its hydrogens (`radicalWritten`) and the bonds an atom
 * has to atoms `outside` the SMILES, each in place of one, and whether a carbene's two are a pair (`paired`: ./perception/lonePairs
 * `pairedAsDrawn`); the atoms that lend or take a pair by a plain line (`byLine`: ./perception/plainPair); whether an atom has a pair to lend a metal (`lends`) - one of its `own`, a
 * lone pair or a carbene's two electrons, or that of a double or triple bond between carbons or of the bond of H2; whether, with none, it has an orbital a
 * metal can bond to (`open`) - its pi bond's, a carbocation's or a borane's empty one; and whether it has two pi bonds, in a line (`line`).
 */
function electronsOf(read: SmilesRead): { unpaired: (i: number, outside: number) => Radical | undefined; paired: (i: number) => boolean; byLine: ReadonlySet<number>; lends: boolean[]; own: boolean[]; open: boolean[]; line: boolean[] } {
  const atoms = read.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) }));
  const bonds = read.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: read.orders[k], ...(isQuadruple(b) ? { quadruple: true } : {}), ...(b.coordination ? { coordination: true } : {}) }));
  const { hs: counted, pairs } = pageCounts(read, atoms, bonds);
  const written = atoms.map((a, i) => ({ ...a, hs: read.hydrogens[i] }));
  const taken = electronsBonded(written, bonds);
  const shared = new Set(bonds.flatMap((b) => ((b.order > 1 && atoms[b.a].el === "C" && atoms[b.b].el === "C") || (atoms[b.a].el === "H" && atoms[b.b].el === "H") ? [b.a, b.b] : [])));
  // (one unpaired electron is no pair; a carbene's two are counted as one)
  const own = atoms.map((a, i) => lonePairsAt(a.el, a.charge ?? 0, taken[i], 0) > 0);
  const pi = atoms.map(() => 0);
  for (const b of bonds) for (const i of b.coordination ? [] : [b.a, b.b]) pi[i] += b.order - 1;
  return {
    unpaired: (i, outside) => radicalWritten(read.atoms[i].hs, counted[i] - outside),
    paired: (i) => pairedAsDrawn(i, written, bonds),
    byLine: new Set(pairs.flatMap(({ donor, taker, told }) => (told ? [donor, taker] : []))),
    lends: own.map((has, i) => has || shared.has(i)),
    own,
    open: atoms.map((a, i) => (PI.has(a.el) && pi[i] > 0) || (a.el === "C" && (a.charge ?? 0) > 0) || (a.el === "B" && !a.charge && taken[i] < 4)),
    line: pi.map((n) => n > 1),
  };
}

/** The elements whose double bonds are pi bonds that a metal can face; a sulfone's S and a phosphate's P have none. */
const PI = new Set(["B", "C", "N", "O"]);

/** How much more charge the anions bonded to one metal have than those to another, to say which of the two has the higher charge. */
const ANIONS_PLAIN = 0.5;

/**
 * Like metals written as ions apart (`apartIn`) with different charges, each laid on one of the molecule's (`on`, as the match has them):
 * laid again, the higher charge on the one bonded to more anions - each ligand's charge, a nitro group's two making none, shared alike by
 * the metals it is bonded to - and, of two that have as many, on the first in the molecule. `states`, by element: which is given which,
 * and whether the anions tell every two of different charges apart.
 */
function statesLaid(read: SmilesRead, s: Folded, m: Folded, on: readonly number[], apartIn: ReadonlySet<string>): { on: number[]; states: SmilesOrders["states"] } {
  const laid = [...on];
  const states: SmilesOrders["states"] = [];
  const charge = (i: number) => read.atoms[s.of[i]].charge ?? 0;
  const ions = [...apartIn].map((el) => s.el.flatMap((e, i) => (e === el ? [i] : [])).sort((p, q) => charge(q) - charge(p))).filter((is) => charge(is[0]) !== charge(is[is.length - 1]) && new Set(is.map((i) => s.hs[i])).size === 1);
  if (!ions.length) return { on: laid, states };
  const isMetal = (k: number) => metal.has(m.el[k]);
  const ligand = moleculesOf(m, (b) => !isMetal(b.a1) && !isMetal(b.a2));
  const minus = new Map<number, number>();
  on.forEach((k, i) => minus.set(ligand[k], (minus.get(ligand[k]) ?? 0) - charge(i)));
  const holds = new Map<number, Set<number>>();
  for (const { a1, a2 } of m.joined) if (isMetal(a1) !== isMetal(a2)) {
    const [ion, donor] = isMetal(a1) ? [a1, a2] : [a2, a1];
    holds.set(ligand[donor], (holds.get(ligand[donor]) ?? new Set()).add(ion));
  }
  const anions = m.of.map(() => 0);
  for (const [of, metals] of holds) for (const k of metals) anions[k] += (minus.get(of) ?? 0) / metals.size;
  for (const is of ions) {
    const ks = is.map((i) => on[i]).sort((p, q) => anions[q] - anions[p] || m.of[p] - m.of[q]);
    is.forEach((i, n) => (laid[i] = ks[n]));
    const byAnions = is.every((i, n) => n === 0 || charge(i) === charge(is[n - 1]) || anions[ks[n - 1]] - anions[ks[n]] >= ANIONS_PLAIN);
    states.push({ of: is.map((i, n) => ({ atom: m.of[ks[n]], charge: charge(i) })).sort((p, q) => p.atom - q.atom), byAnions });
  }
  return { on: laid, states };
}

/** What it costs to lay an atom of the SMILES on one of the molecule's, by their places. */
type Cost = (i: number, k: number) => number;

/** How long ways with a charge elsewhere are looked for in one molecule, by the square of its atoms for each: some 80 ways of 50 atoms, 5 of 200, a moment for either. Past this it is said that it could be there, but for what the two atoms alone tell. */
const MOST_AGAIN = 200_000;
/** What it costs that a charge, or an unpaired electron, goes from an atom at a metal to one at none, at the least (`metalCost`, ./metalSites, whatever the metal): more than a hydrogen more or less there. */
const LEAVES_METAL = 2;
/** An oxygen written with both its charges, an oxide's. */
const isOxide = (w: Written) => w.el === "O" && w.charge === -2;
/** What it costs to lay an atom where it is not to be: more than hydrogens too many or too few (`HYDROGEN_OFF`) of any molecule can, less than a configuration not kept. */
const NOT_HERE = 1e5;

/**
 * The charges and unpaired electrons that are put on one of several groups alike, where nothing says on which: an acid beside its anion
 * on the two arms of a citrate, an ammonium beside an amine, one end of butane a radical. Alike are atoms of one element that stand alike
 * among the rest, whatever their bonds' orders, hydrogens and charges; one has a hydrogen more than the other, so that it is another
 * molecule in the same places. (Not a carboxylate's own two oxygens, which differ by no hydrogen.) On another group the charge is on
 * whichever of its atoms fits best: of an acid held to a metal by its C=O, that oxygen, not its OH's. The file tells the two apart where the
 * SMILES laid with the charge there (`laid`, at a cost besides) fits it plainly worse (`weight`, `LENGTHS_TELL`): by the hydrogens it has
 * (`off`, what an atom costs on another by them), the lengths of its bonds, or the configurations the SMILES writes. So does a metal, where
 * the charge goes from an atom at one (`held`, the atoms bonded to them; `atAny`) to a group at none; that is given back only where the
 * lengths would have the charge on the other (`against`, `LENGTHS_AGAINST`). Where both groups are at metals, by however many atoms each,
 * which has it is by what the metals are and how near (`atMetal`), and the other is given back whatever they say: with the metals, where
 * these decided (`METALS_TELL`), and then of the atoms with the charges those bonded to them. An oxide alone is told from a water at the
 * same kind of metal by its bond (`oxideTold`, by `shortest`).
 */
function elsewhereAsWell(
  { written, s, m, match, off, weight, atMetal, atAny, held, shortest }: { written: readonly Written[]; s: Folded; m: Folded; match: Match; off: Cost; weight: (x: Match) => number; atMetal: Cost; atAny: Cost; held: readonly { atom: number; ion: number }[]; shortest: Shortest },
  laid: (besides: Cost) => Match | null,
): Elsewhere[] {
  const { atoms: on } = match;
  const says = written.flatMap((w, i) => (metal.has(w.el) ? [] : [...(w.charge ? [{ i, has: w.charge }] : []), ...(w.radical ? [{ i, has: w.radical }] : [])]));
  if (!says.length) return [];
  const alike = classesIn({ kinds: s.el, bonds: s.joined });
  const beside = s.of.map(() => [] as number[]);
  for (const b of s.joined) {
    beside[b.a1].push(b.a2);
    beside[b.a2].push(b.a1);
  }
  // (the group an atom is of, by the atom that bears it: a carboxylate's or a phosphate's oxygens', their C or P; else the atom itself)
  const group = (i: number) => (beside[i].length === 1 && beside[beside[i][0]].filter((j) => alike[j] === alike[i]).length > 1 ? beside[i][0] : i);
  const best = weight(match);
  const atOne = new Set(held.map((b) => b.atom));
  const by = new Map<string, { has: number | Radical; is: number[] }>();
  for (const { i, has } of says) {
    const key = `${alike[i]} ${has}`;
    by.set(key, { has, is: [...(by.get(key)?.is ?? []), i] });
  }
  let again = 0;
  // (what it costs that two atoms change places, by themselves; and that the others stand as `x` has them)
  const changed = (cost: Cost, c: number, o: number) => cost(c, on[o]) + cost(o, on[c]) - cost(c, on[c]) - cost(o, on[o]);
  const moved = (cost: Cost, x: Match) => x.atoms.reduce((sum, k, i) => sum + cost(i, k) - cost(i, on[i]), 0);
  return [...by.values()].flatMap(({ has, is }): Elsewhere[] => {
    const its = (i: number) => (typeof has === "number" ? written[i].charge === has : written[i].radical === has);
    // (of two charges of one sign, the smaller of the two is no other place for itself: it is said of the larger)
    const less = (w: Written) => (typeof has === "number" ? w.charge * Math.sign(has) < Math.abs(has) : !w.radical || (has === "triplet" && w.radical === "doublet"));
    const [as, decided, against] = [0, 1, 2].map(() => ({ here: new Set<number>(), there: new Set<number>() }));
    // (another place, by how much worse the lengths fit it, and what it costs by the metals, by `atAny` and by `atMetal`, `both` groups being at one or not: where it is said, if it is)
    const place = (worse: number, any: number, by: number, both: boolean) => {
      if (worse > LENGTHS_TELL) return null;
      if (any > LEAVES_METAL && !both) return worse < -LENGTHS_AGAINST ? against : null;
      if (by <= METALS_TELL) return as;
      return worse < -LENGTHS_AGAINST ? against : decided;
    };
    const others = written.flatMap((w, o) => (alike[o] === alike[is[0]] && less(w) ? [o] : []));
    const members = (g: number) => written.flatMap((_, i) => (alike[i] === alike[is[0]] && group(i) === g ? [i] : []));
    // (how many of these charges each group has)
    const load = written.map((_, g) => is.filter((i) => group(i) === g).length);
    const isHeld = (g: number) => members(g).some((i) => atOne.has(on[i]));
    // (the places that lose their charges and those that have them then; where metals decided, those at a metal)
    const say = (said: typeof as | null, here: readonly number[], there: readonly number[]) => {
      if (!said) return;
      const those = said === as ? here : here.filter((k) => atOne.has(k));
      const to = those.length ? said : as;
      (those.length ? those : here).forEach((k) => to.here.add(k));
      there.forEach((k) => to.there.add(k));
    };
    const tried = new Set<string>();
    for (const c of is) {
      for (const o of others) {
        // (no other molecule; told already; the hydrogens of the file say no)
        if (written[o].hs === written[c].hs || [as, decided].some((x) => x.here.has(on[c]) && x.there.has(on[o])) || changed(off, c, o) >= HYDROGEN_OFF / 2) continue;
        const [from, to] = [group(c), group(o)];
        // (another group, once: one that has as many of these charges is no other place for them)
        if (from !== to && (load[to] >= load[from] || tried.has(`${from} ${to}`))) continue;
        tried.add(`${from} ${to}`);
        if (isOxide(written[c]) && written[o].hs === 2 && !written[o].charge && oxideTold(shortest, on[c], on[o])) continue;
        const both = from === to ? atOne.has(on[c]) && atOne.has(on[o]) : isHeld(from) && isHeld(to);
        // (two atoms by themselves have nothing else to tell them apart)
        const alone = !beside[c].length && !beside[o].length;
        if (alone || (again += on.length ** 2) > MOST_AGAIN) {
          const costs = (i: number) => changed(off, c, i) + changed(atMetal, c, i);
          const near = (from === to ? [o] : members(to)).filter((i) => !its(i)).sort((p, q) => costs(p) - costs(q))[0];
          say(place(changed(off, c, near), changed(atAny, c, near), changed(atMetal, c, near), both), [on[c]], [on[near]]);
          continue;
        }
        // (none of these charges where this one is, and one of them where it could be; of two groups, one with as many as this has there, and none such here)
        const besides: Cost = from === to ? (i, k) => ((k === on[c] && its(i)) || (k === on[o] && !its(i)) ? NOT_HERE : 0) : (i, k) => ((k === on[from] && load[i] === load[from]) || (k === on[to] && load[i] !== load[from]) ? NOT_HERE : 0);
        const other = laid(besides);
        if (!other || other.atoms.some((k, i) => besides(i, k) === NOT_HERE)) continue;
        const said = place(weight(other) - best, moved(atAny, other), moved(atMetal, other), both);
        if (from === to) {
          say(said, [on[c]], [on[o]]);
          continue;
        }
        // (the places of the one group that lose their charges, those at a metal first, and those of the other that have them then)
        const [was, now] = [members(from).filter(its).map((i) => on[i]), members(other.atoms.indexOf(on[to])).filter(its).map((i) => other.atoms[i])];
        const [before, after] = [is.map((i) => on[i]), is.map((i) => other.atoms[i])];
        const free = (k: number) => (atOne.has(k) ? 0 : 1);
        const changing = (ks: readonly number[], kept: readonly number[]) => ks.filter((k) => !kept.includes(k)).sort((p, q) => free(p) - free(q) || m.of[p] - m.of[q]).slice(0, load[from] - load[to]);
        // (a third group may have come where the first was, with charges on the same atoms: then those that are lost anywhere)
        const lost = changing(was, after);
        say(said, lost.length ? lost : changing(before, after), changing(now, before));
      }
    }
    const atoms = (ks: Iterable<number>) => [...new Set(ks)].map((k) => m.of[k]).sort((p, q) => p - q);
    const metals = ({ here }: typeof as) => atoms(held.flatMap((b) => (here.has(b.atom) ? [b.ion] : [])));
    return [
      ...(as.there.size ? [{ has, on: atoms(as.here), or: atoms(as.there) }] : []),
      ...(decided.there.size ? [{ has, on: atoms(decided.here), or: atoms(decided.there), metals: metals(decided) }] : []),
      ...(against.there.size ? [{ has, on: atoms(against.here), or: atoms(against.there), metals: metals(against), against: true }] : []),
    ];
  });
}

/** A bond as a coordination bond, its pair lent by `donor`, one of its two atoms. */
const lentFrom = (b: { a1: number; a2: number }, donor: number) => ({ a1: donor, a2: b.a1 === donor ? b.a2 : b.a1, order: COORDINATION_BOND });

/** The elements an anion beside them shares its charge with, by a bond shorter than a single one: an ylide's P or S. */
const THIRD_ROW = new Set(["P", "S", "As", "Se"]);

type FormBonds = readonly { a: number; b: number; order: number }[];

/**
 * How ill a bond of the SMILES (by its place in its aromatic `form`) fits one of the molecule (among `mBonds`), by the molecule's
 * length: the square of the order it reads as less the SMILES's - one and a half for an aromatic bond, and for a single one over which a
 * charge or an unpaired electron spreads. A phenolate's C-O is shorter than a phenol's, a nitroxide's N-O than a hydroxylamine's. Nothing,
 * where the elements' radii say no order.
 */
function lengthsFit(form: FormBonds, written: readonly Written[], atoms: readonly OrdersAtom[], m: Folded, mBonds: readonly number[]): (a: number, b: number) => number {
  const double = new Set(form.flatMap((b) => (b.order > 1 ? [b.a, b.b] : [])));
  // (to a double bond beside it; an anion's to the plus charge of a P or S, an ylide's; of an unpaired electron, or a carbocation, to a neighbour's lone pair)
  const spreads = (from: number, to: number) => {
    const [w, other] = [written[from], written[to]];
    const lacks = !!w.radical || (w.el === "C" && w.charge > 0);
    return ((w.charge < 0 || lacks) && double.has(to)) || (w.charge < 0 && other.charge > 0 && THIRD_ROW.has(other.el)) || (lacks && other.lends && other.el !== "C");
  };
  const orders = form.map((b) => (b.order === AROMATIC || (b.order === 1 && (spreads(b.a, b.b) || spreads(b.b, b.a))) ? 1.5 : b.order));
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
 * the compound beside it has; and each ligand of a metal by its own. And a metal without the hydrides the SMILES gives it, in a molecule
 * that has hydrogens anywhere: none can be put on it then. In the order the SMILES has them.
 */
function barer(s: Folded, m: Folded, match: Match, outside: readonly number[]): Bare[] {
  const ligand = moleculesOf(m, (b) => !metal.has(m.el[b.a1]) && !metal.has(m.el[b.a2]));
  const less = match.atoms.map((k, i) => s.hs[i] - m.hs[k] - outside[k]);
  const shows = new Set(ligand.filter((_, k) => PROTONATED.has(m.el[k]) && m.hs[k] > 0));
  const onCarbon = match.atoms.flatMap((k, i) => (s.el[i] === "C" && s.hs[i] > 0 ? [{ of: ligand[k], lacks: less[i] > 0 }] : []));
  for (const { of } of onCarbon) if (!onCarbon.some((c) => c.of === of && c.lacks)) shows.add(of);
  const some = m.hs.some((h) => h > 0);
  return match.atoms.flatMap((k, i) => (less[i] > 0 && (metal.has(s.el[i]) ? some : PROTONATED.has(s.el[i]) && shows.has(ligand[k])) ? [{ atom: m.of[k], has: m.hs[k], given: s.hs[i] }] : []));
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
  // (what the ligand was before it reacted: a double bond of the SMILES at whose atom, or beside it, the ligand is bonded to a residue)
  const held = round && heldAt(read, s, m, match, i, round, aromatic);
  if (held) {
    throw new SmilesNotIts(
      `${held}: write the SMILES as it is bonded. Its ${ordinal(s.of[i] + 1)} atom, ${s.el[i]}, has ${h(s.hs[i])} there and ${h(its[i])} in ${called}`,
      read.places.atoms[s.of[i]],
    );
  }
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

/** An atom's bond to a residue that the SMILES has a double or triple bond at - not an aromatic ring's (`aromatic`), which has it still - that atom's own (`i`, the SMILES's) or of its neighbour by that bond: "C20 is bonded to SG of CYS 797". Null, where there is none. */
function heldAt(read: SmilesRead, s: Folded, m: Folded, match: Match, i: number, round: Round, aromatic: ReadonlySet<number>): string | null {
  const beside = s.joined.flatMap((b, k) => (read.orders[s.bonds[k]] > 1 && (b.a1 === i || b.a2 === i) && !(aromatic.has(b.a1) && aromatic.has(b.a2)) ? [b.a1 === i ? b.a2 : b.a1] : []));
  if (!beside.length) return null;
  const at = [i, ...beside].map((j) => m.of[match.atoms[j]]);
  const held = round.out.find((b) => at.includes(b.atom));
  return held ? `${round.name(held.atom)} is bonded to ${held.to}` : null;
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
