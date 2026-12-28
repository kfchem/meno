/**
 * One structure in 3D laid on another (docs/WORKSPACE.md, *Superposition*): the one rigid move - a turn and a shift, never a reflection,
 * never a change of shape - that brings atoms of one as near as any can to their partners in the other, and how near that is.
 *
 * - **The move**: the least sum of squared distances (./rigidFit `fitted`), so that a structure and its mirror image are never laid on each
 *   other as if they were one: two enantiomers that are mirror images as they stand are refused, and said to be so.
 * - **Which atom is which**: by their bonds, for molecules (./pairing); by their sequences, for the chains of PDB entries (./chainsOnto); or as
 *   the chemist paired them.
 * - **What is said**: the RMSD, always over exactly the pairs the fit is of, and with their number. In a molecule nothing is left out but
 *   hydrogens, which are taken only where they are asked for, and water that stands by itself. In a chain, pairs that lie further than
 *   `APART` from each other are left out - of a protein whose one domain has turned, the larger is laid on its like (./stillPart) -, and the
 *   number over every pair aligned is given beside it.
 *
 * The coordinates given are never changed: what comes back is the move. Pure.
 */
import { chainRuns, isWater } from "./biopolymer";
import { chainsOnto, type AlignedChains, type ChainKind, type ChainStructure } from "./chainsOnto";
import type { Kinship } from "./kinship";
import type { Differing } from "./pairedUnits";
import { boundAlike, comesFirst, heldOtherwise, SHARED_MOST_ATOMS, type PairedBy, type PairedStructure } from "./pairing";
import { fitted, fixesTurn, rmsdOver, type Point, type RigidMove } from "./rigidFit";
import { fittedWithin } from "./stillPart";

/** How far apart a chain's paired atoms lie, at most, to be kept in its fit, in ångströms. */
export const APART = 2;
/** So many pairs of two chains come that near at once by chance, whatever their shapes: of two walks of 12 to 400 steps as long as a chain's, folded up as closely, no more than this many in 99 of 100. A part no larger, and less than half of the pairs, is nothing to lay them by. */
const NEAR_BY_CHANCE = 12;
/** The RMSD within which a molecule lies on another's mirror image, in ångströms, for the two to be said to be mirror images - where no turn brings them as near. */
export const MIRRORED = 0.1;

/** A structure as superposing reads it: a molecule's atoms and bonds, and what a PDB entry says of its chains (`biopolymer`; `chainOrders`, whether the orders of their bonds are given). */
export type Superposed = PairedStructure & ChainStructure & { chainOrders?: string };

/** What a superposition was made by: the same atoms in both; the same but for where hydrogens and double bonds are - tautomers'; the part they share; their sequences; the atoms the chemist paired. */
export type Basis = "same" | "skeleton" | "shared" | "sequence" | "picked";

export type Superposition = {
  /** Carries the structure that moves onto the one that stays. */
  move: RigidMove;
  /** The atoms the fit is of: each of the one that moves, and its partner in the one that stays. */
  pairs: [number, number][];
  /** Pairs the fit is not of, as `pairs`: atoms that correspond but were not chosen; in a chain, those left out for lying further apart than `APART`. */
  rest: [number, number][];
  /** The root-mean-square distance between the atoms of `pairs`, laid on each other, in ångströms. */
  rmsd: number;
  basis: Basis;
  /** False where there were more ways to pair the atoms than were tried: another could lie nearer, or another part in common be larger. */
  searched: boolean;
  /** Of the one that stays, what the other holds the other way round, where there is any (./pairedUnits `Differing`): its centres; its double bonds, cis in the one and trans in the other; its allenes' axes; its metals whose donors stand in another arrangement. */
  opposite?: number[];
  doubles?: number[][];
  axes?: number[][];
  metals?: number[];
  /** And what could not be told: the metals where donors stand too far from any ideal shape to say whether they are arranged alike (./donorShape). */
  metalsUntold?: number[];
  /** The crowded biaryls, helicenes and trans double bonds in rings of eight or nine that are turned opposite ways in the two, or in one of them too flat to say: Meno does not read their hands, and these were not compared (./unreadHands). */
  handsUntold?: number[][];
  /** The two are mirror images of each other as they stand, with none of these the other way round: reflected, the one would lie on the other within `MIRRORED`, and turned it does not. Whether they are conformers of one compound is not said: a helicene's hand is among what is not read. */
  mirror?: true;
  /**
   * Chains': their kind and ids - the one that moves first; of several, "A, B" -, how many residues were paired and how many of them are
   * identical; `numbered` where they were paired by their numbers in the entries and not by their sequences; `fold` where their sequences
   * do not show them to be related and only their folds are alike: how near these are, from 0.5 to 1 (./foldFit) - of several, the least -, and `foldOf`, of
   * several, which of them, by their places in `ids`; `doubt` where
   * their sequences are alike and do not show them to be related: "repeats", only in stretches that repeat themselves, as unrelated coiled coils
   * and collagens are; "ends", only at their ends, as two that carry a tag are; "short", so short that chance makes as much alike; `along` where they are
   * chains of repeats that lie as well on each other one or more repeats along: in how many other ways; whether the fit is of their backbone
   * atoms or of the atoms chosen; the number of pairs and the RMSD over them before any was left out (`APART`); and `far` where
   * no more come so near at once than do by chance (`NEAR_BY_CHANCE`): the fit is over every pair, however far, and this is how many do - 0
   * where not even three.
   */
  chains?: { kind: ChainKind; ids: [string, string]; aligned: number; identical: number; numbered?: true; fold?: number; foldOf?: number[]; doubt?: Exclude<Kinship, "sure">; along?: number; over: "backbone" | "chosen"; all: { n: number; rmsd: number }; far?: number };
};

/**
 * Why there is no superposition. "no place": a coordinate of theirs is no number. "too few in common": fewer than three atoms bonded alike
 * in both, hydrogens counted only where the two are one constitution. "too few chosen": fewer than three atoms were, or of chains whose residues differ, fewer
 * than three residues. "not in the other": of those chosen, the other has fewer than three. "ligand and residues": a ligand's atoms were
 * chosen with fewer than three residues of a chain, and the two go by different things. "in a line": three atoms or more, and all in a
 * line, so that no one turn is the best. "mirror images": two compounds that are, by a centre or an axis they hold the other way round.
 * "sequences unlike": no two of their chains go together, by their sequences, their folds or their numbers. "not all compared": none was found, and not all there is could be looked through - more chains than can all be aligned (./chainsOnto), or a
 * piece larger than a part in common is looked for in (./pairing).
 */
export type NoSuperposition = { none: "no place" | "too few in common" | "too few chosen" | "not in the other" | "ligand and residues" | "in a line" | "mirror images" | "sequences unlike" | "not all compared" };

const residuesInChains = (s: Superposed) => new Set(s.biopolymer ? chainRuns(s.biopolymer, s.atoms).flatMap((r) => r.residues) : []);
const hasChains = (s: Superposed) => residuesInChains(s).size > 0;

const HYDROGENS: ReadonlySet<string> = new Set(["H", "D", "T"]);

/** The atoms of water standing by itself: an entry's by its residues' names; a molecule's, each O without a charge that is bonded to two hydrogens and nothing else, or to nothing, and those hydrogens - with one it is a hydroxide, whose charge an XYZ file does not give. */
function waterAtoms(s: Superposed): Set<number> {
  const bp = s.biopolymer;
  if (bp) return new Set(s.atoms.flatMap((_, i) => (isWater(bp.residues[bp.residueOf[i]]) ? [i] : [])));
  const near = s.atoms.map((): number[] => []);
  for (const { a1, a2 } of s.bonds) {
    near[a1].push(a2);
    near[a2].push(a1);
  }
  const out = new Set<number>();
  s.atoms.forEach((a, i) => {
    if (a.el !== "O" || a.charge || near[i].length % 2 || near[i].length > 2 || !near[i].every((h) => HYDROGENS.has(s.atoms[h].el) && near[h].length === 1)) return;
    for (const j of [i, ...near[i]]) out.add(j);
  });
  return out;
}

/**
 * The atoms that go by their bonds: a molecule's; of an entry, those that are not a chain's, which its sequence pairs - its ligands and
 * ions. The water about them is left out: nothing says which is which in the other, and there are more ways to pair them than can be tried.
 * It takes part where there is nothing else, or (`water`) where it alone is chosen.
 */
function boundAtoms(s: Superposed, water = false): number[] {
  const wet = waterAtoms(s);
  const all = s.atoms.map((_, i) => i);
  if (water || (!s.biopolymer && wet.size === all.length)) return all.filter((i) => wet.has(i));
  const inChain = residuesInChains(s);
  return all.filter((i) => !wet.has(i) && !inChain.has(s.biopolymer?.residueOf[i] ?? -1));
}

/** An entry read as any other molecule is, by its bonds, its chains among them: each bonded piece of at most as many atoms as `other` has, or as a shared part is looked for among; and whether there are larger ones. */
function byItsBonds(s: Superposed, other: Superposed): { s: Superposed; atoms: number[]; larger: boolean } {
  const bp = s.biopolymer;
  if (!bp || !hasChains(s)) return { s, atoms: boundAtoms(s), larger: false };
  const most = Math.max(SHARED_MOST_ATOMS, heavy(other));
  const piece = s.atoms.map((_, i) => i);
  const root = (i: number): number => {
    while (piece[i] !== i) i = piece[i] = piece[piece[i]];
    return i;
  };
  for (const { a1, a2 } of s.bonds) piece[root(a1)] = root(a2);
  const size = new Map<number, number>();
  s.atoms.forEach((a, i) => a.el !== "H" && size.set(root(i), (size.get(root(i)) ?? 0) + 1));
  const atoms = s.atoms.flatMap((_, i) => (isWater(bp.residues[bp.residueOf[i]]) || (size.get(root(i)) ?? 0) > most ? [] : [i]));
  // (the orders of a chain's bonds: an entry gives none)
  return { s: s.chainOrders ? s : { ...s, bondOrders: "unknown" }, atoms, larger: [...size.values()].some((n) => n > most) };
}

const heavy = (s: Pick<Superposed, "atoms">) => s.atoms.filter((a) => a.el !== "H").length;

/** The atoms of one structure laid on their partners in another as the chemist paired them: `pairs`, each an atom of the one that moves and one of the one that stays. Every pair counts. */
export function superposedPairs(moves: Pick<Superposed, "atoms">, stays: Pick<Superposed, "atoms">, pairs: readonly (readonly [number, number])[]): Superposition | NoSuperposition {
  const [from, to] = [pairs.map(([i]) => moves.atoms[i]), pairs.map(([, j]) => stays.atoms[j])];
  if (!placed(from) || !placed(to)) return { none: "no place" };
  if (pairs.length < 3) return { none: "too few chosen" };
  if (!fixesTurn(from) || !fixesTurn(to)) return { none: "in a line" };
  const fit = fitted(from, to);
  return { move: moveOf(fit), pairs: pairs.map(([i, j]) => [i, j]), rest: [], rmsd: rmsdOver(fit, from, to), basis: "picked", searched: true };
}

/** Whether every one of some atoms has a place: three numbers. */
const placed = (atoms: readonly Point[]) => atoms.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z));

const moveOf = ({ q, from, to }: RigidMove): RigidMove => ({ q, from, to });

/** One molecule laid on another by their bonds (./pairing) - by their hydrogens too, where the other atoms are too few to fix a turn, or in a line, and the two are one constitution -, over `on` alone - atoms of the one that stays - where the chemist chose some; of entries, by their ligands, or by all that is bonded in them, their chains too (`chains`: and at least so many atoms in common). */
function superposedMolecules(moves: Superposed, stays: Superposed, on?: readonly number[], chains?: number): Superposition | NoSuperposition {
  if (on && on.length < 3) return { none: "too few chosen" };
  const water = !!on && waterAtoms(stays).has(on[0]);
  const its = (s: Superposed) => ({ s, atoms: boundAtoms(s, water), larger: false });
  const [one, two] = chains !== undefined ? [byItsBonds(moves, stays), byItsBonds(stays, moves)] : [its(moves), its(stays)];
  [moves, stays] = [one.s, two.s];
  const work = { untried: one.larger || two.larger };
  let by: PairedBy = { first: one.atoms, second: two.atoms, on, least: chains, work };
  let paired = boundAlike(moves, stays, by);
  const turns = (pairs: Superposition["pairs"]) => fixesTurn(pairs.map(([i]) => moves.atoms[i])) && fixesTurn(pairs.map(([, j]) => stays.atoms[j]));
  if (!on && !(paired && turns(paired.pairs))) {
    const all = boundAlike(moves, stays, { ...by, hydrogens: true });
    if (all && turns(all.pairs)) [by, paired] = [{ ...by, hydrogens: true }, all];
  }
  if (!paired || paired.pairs.length < 3) return { none: work.untried ? "not all compared" : on ? "not in the other" : "too few in common" };
  const laid = superposedPairs(moves, stays, paired.pairs);
  if ("none" in laid) return laid;
  // (mirror images: asked of the whole of one constitution that a turn leaves apart, the reflected one's atoms paired anew. With a centre or an axis the other way round the two are enantiomers, and refused; without, they are laid as near as they go)
  let mirror = false;
  if (!on && paired.basis === "same" && laid.rmsd > MIRRORED) {
    const reflected = (s: Superposed) => ({ ...s, atoms: s.atoms.map((a) => ({ ...a, x: -a.x })) });
    // (the same of the two, whichever moves)
    const [a, b] = comesFirst(moves, stays) ? [reflected(moves), stays] : [moves, reflected(stays)];
    const again = boundAlike(a, b, by);
    const other = again && superposedPairs(a, b, again.pairs);
    mirror = !!other && !("none" in other) && other.rmsd <= MIRRORED;
  }
  const { opposite, doubles, axes, metals, metalsUntold, handsUntold } = paired;
  if (mirror && [opposite, doubles, axes, metals].some((those) => those.length)) return { none: "mirror images" };
  const otherwise = Object.fromEntries(Object.entries({ opposite, doubles, axes, metals, metalsUntold, handsUntold }).filter(([, those]) => those.length)) as Partial<Differing>;
  return { ...laid, rest: paired.rest, basis: paired.basis, searched: paired.searched, ...otherwise, ...(mirror ? { mirror } : {}) };
}

/** The atoms chosen in a chain, each with the atom of its name in the residue its own is aligned with: null where one has none, its residue's partner being another kind of residue, or where only backbone atoms were chosen, which stand for their residues. */
function byName(moves: Superposed, stays: Superposed, on: readonly number[], by: Pick<AlignedChains, "atoms" | "residues">): [number, number][] | null {
  const [mine, theirs] = [moves.biopolymer!, stays.biopolymer!];
  const partner = new Map(by.residues.map(([i, j]) => [j, i]));
  const backbone = new Set(by.atoms.map(([, j]) => j));
  if (on.every((j) => backbone.has(j))) return null;
  const at = new Map<string, number>();
  mine.names.forEach((name, i) => {
    const key = `${mine.residueOf[i]} ${name}`;
    if (!at.has(key)) at.set(key, i);
  });
  const pairs: [number, number][] = [];
  for (const j of on) {
    const r = partner.get(theirs.residueOf[j]);
    const i = r === undefined || mine.residues[r].name !== theirs.residues[theirs.residueOf[j]].name ? undefined : at.get(`${r} ${theirs.names[j]}`);
    if (i === undefined) return null;
    pairs.push([i, j]);
  }
  return pairs;
}

/** The most ways of putting chains that are alike on each other whose fits are compared. */
const MOST_FITS = 60;
/** Two ways of putting a chain of repeats on another lie as well as each other where the one brings nearly as many pairs near as the other, and as near: in parts of its number, and in angstroms. */
const AS_MANY = 0.95;
const AS_WELL = 0.25;

/**
 * One entry laid on another by a chain of each (./chainsOnto): over the backbone atoms - alpha carbons, phosphorus - of the residues
 * aligned, those left out that lie further than `APART` from each other. With atoms chosen (`on`), none left out: over those very atoms,
 * where the residues they are of are the same in both, each by its name; otherwise over the backbone atoms of their residues - in every
 * chain that has any of them, each on a chain of its own. Where several chains are as much alike and none has the other's name, or a chain
 * of repeats goes on another in several ways, the ones that lie nearest.
 */
function superposedChains(moves: Superposed, stays: Superposed, on?: readonly number[]): Superposition | NoSuperposition {
  const chosen = on && new Set(on.map((i) => stays.biopolymer!.residueOf[i]));
  const { each, searched } = chainsOnto(moves, stays, chosen);
  if (!each.length) return { none: searched ? "sequences unlike" : "not all compared" };
  const [first, ...rest] = each;
  const ways = first.slice(0, MOST_FITS).map((one) => [one, ...partnersBeside(moves, stays, one, rest)]);
  const laid = (way: readonly AlignedChains[], among = 1) => laidBy(moves, stays, way, on, chosen, among);
  type Laid = { way: AlignedChains[]; by: Superposition };
  let best: Laid | undefined;
  const every: Laid[] = [];
  let none: NoSuperposition | undefined;
  const near = (by: Superposition) => by.chains!.far ?? by.pairs.length;
  for (const way of ways) {
    const by = laid(way, ways.length);
    if ("none" in by) none ??= by;
    else {
      every.push({ way, by });
      if (!best || near(by) > near(best.by) || (near(by) === near(best.by) && by.rmsd < best.by.rmsd - 1e-6)) best = { way, by };
    }
  }
  if (!best) return none!;
  // (the one taken looked at as closely as if it had been the only one)
  const by = ways.length > 1 ? laid(best.way) : best.by;
  if ("none" in by) return by;
  const { way: taken, by: its } = best;
  const same = (one: AlignedChains, other: AlignedChains) => one.chains.every((c, k) => c === other.chains[k]);
  const along = every.filter(({ way, by: x }) => way !== taken && same(way[0], taken[0]) && near(x) >= AS_MANY * near(its) && x.rmsd <= its.rmsd + AS_WELL).length;
  return { ...by, searched: searched && first.length <= MOST_FITS, chains: { ...by.chains!, ...(along ? { along } : {}) } };
}

/** For each further chain chosen, the one it goes on where the first pair of chains is laid on each other: of those not yet taken, the nearest - so that of two copies of a complex each chain gets the partner that stands where it does. */
function partnersBeside(moves: Superposed, stays: Superposed, one: AlignedChains, rest: readonly AlignedChains[][]): AlignedChains[] {
  const ends = (atoms: AlignedChains["atoms"]): [Point[], Point[]] => [atoms.map(([i]) => moves.atoms[i]), atoms.map(([, j]) => stays.atoms[j])];
  const [from, to] = ends(one.atoms);
  const fit = rest.length && fixesTurn(from) && fixesTurn(to) ? fitted(from, to) : null;
  const taken = new Set([one.chains[0]]);
  return rest.flatMap((candidates) => {
    const free = candidates.filter((c) => !taken.has(c.chains[0]) && c.atoms.length);
    if (!free.length) return [];
    // (a few residues along the chain say where it stands)
    const some = ({ atoms }: AlignedChains) => ends(atoms.filter((_, k) => k % Math.ceil(atoms.length / 12) === 0));
    const far = fit ? free.map((c) => rmsdOver(fit, ...some(c))) : [0];
    const next = free[far.indexOf(Math.min(...far))];
    taken.add(next.chains[0]);
    return [next];
  });
}

/** Chains laid on each other, each on its partner, in one move; told of in the order the entry that stays lists them. `among`: how many such ways are looked at, to take one. */
function laidBy(moves: Superposed, stays: Superposed, pairs: readonly AlignedChains[], on?: readonly number[], chosen?: ReadonlySet<number>, among = 1): Superposition | NoSuperposition {
  const chains = [...pairs].sort((a, b) => a.chains[1].residues[0] - b.chains[1].residues[0]);
  const by = { atoms: chains.flatMap((c) => c.atoms), residues: chains.flatMap((c) => c.residues) };
  const named = on && byName(moves, stays, on, by);
  const atoms = named ?? by.atoms.filter((_, k) => !chosen || chosen.has(by.residues[k][1]));
  if (atoms.length < 3) {
    if (!chosen) return { none: "too few in common" };
    const [inChain, partnered] = [residuesInChains(stays), new Set(by.residues.map(([, r]) => r))];
    if ([...chosen].some((r) => !inChain.has(r) && !isWater(stays.biopolymer!.residues[r]))) return { none: "ligand and residues" };
    return { none: [...chosen].some((r) => inChain.has(r) && !partnered.has(r)) ? "not in the other" : "too few chosen" };
  }
  const [from, to] = [atoms.map(([i]) => moves.atoms[i]), atoms.map(([, j]) => stays.atoms[j])];
  if (!fixesTurn(from) || !fixesTurn(to)) return { none: "in a line" };
  const whole = fitted(from, to);
  const all = { n: atoms.length, rmsd: rmsdOver(whole, from, to) };
  const part = chosen ? null : fittedWithin(from, to, APART, among);
  const within = part && (part.kept.length > NEAR_BY_CHANCE || 2 * part.kept.length >= atoms.length) ? part : null;
  const { fit, kept } = within ?? { fit: whole, kept: atoms.map((_, k) => k) };
  const pick = (ps: readonly Point[]) => kept.map((k) => ps[k]);
  const isKept = new Set(kept);
  const ids = (side: 0 | 1) => chains.map((c) => c.chains[side].id).join(", ");
  const sum = (of: (c: AlignedChains) => number) => chains.reduce((s, c) => s + of(c), 0);
  const doubt = chains.map((c) => c.doubt).find((d) => d);
  const byFold = chains.flatMap((c, k) => (c.fold !== undefined ? [k] : []));
  return {
    move: moveOf(fit),
    pairs: kept.map((k) => atoms[k]),
    rest: atoms.filter((_, k) => !isKept.has(k)),
    rmsd: within ? rmsdOver(fit, pick(from), pick(to)) : all.rmsd,
    basis: "sequence",
    searched: true,
    chains: {
      kind: chains[0].kind,
      ids: [ids(0), ids(1)],
      aligned: sum((c) => c.aligned),
      identical: sum((c) => c.identical),
      ...(chains.some((c) => c.numbered) ? { numbered: true as const } : {}),
      ...(byFold.length ? { fold: Math.min(...byFold.map((k) => chains[k].fold!)), ...(chains.length > 1 ? { foldOf: byFold } : {}) } : {}),
      ...(doubt ? { doubt } : {}),
      over: named ? "chosen" : "backbone",
      all,
      ...(!chosen && !within ? { far: part?.kept.length ?? 0 } : {}),
    },
  };
}

/**
 * One structure laid on another: `moves` on `stays`, by what the two have in common. The chains of two PDB entries go by their sequences;
 * everything else by its bonds, an entry's ligands and ions among them - and its chains too, where a molecule whose file says nothing of
 * chains is wholly one of them, or where they are too short to go by their backbones. `on`, atoms of the one that stays the chemist chose: the fit is over those and their
 * partners, and the rest is carried along - a ligand's atoms chosen go by the ligand, the chains' by their residues. Water takes no part
 * unless it is all there is, or all that is chosen.
 */
export function superposed(moves: Superposed, stays: Superposed, on?: readonly number[]): Superposition | NoSuperposition {
  if (!placed(moves.atoms) || !placed(stays.atoms)) return { none: "no place" };
  // (water chosen with other atoms: the others)
  const wet = on && waterAtoms(stays);
  if (on?.some((i) => !wet!.has(i))) on = on.filter((i) => !wet!.has(i));
  if (!hasChains(moves) || !hasChains(stays)) {
    const by = superposedMolecules(moves, stays, on);
    if (!hasChains(moves) && !hasChains(stays)) return by;
    // (a molecule on an entry: by a ligand of it - or by its chains, where the one is wholly in the other: a peptide whose file says nothing of chains)
    const [entry, other] = hasChains(moves) ? [moves, stays] : [stays, moves];
    if (!on && "pairs" in by && by.pairs.length === heavy(other)) return by;
    const whole = Math.min(heavy(other), heavy({ atoms: byItsBonds(entry, other).atoms.map((i) => entry.atoms[i]) }));
    const all = superposedMolecules(moves, stays, on, whole);
    if ("pairs" in all && all.pairs.length >= (on ? on.length : whole) && !("pairs" in by && by.pairs.length >= all.pairs.length)) return all;
    return "none" in by && "none" in all && all.none === "not all compared" ? all : by;
  }
  const bound = on && new Set(boundAtoms(stays));
  if (on?.every((i) => bound!.has(i))) return superposedMolecules(moves, stays, on);
  const laid = superposedChains(moves, stays, on);
  return !on && "none" in laid && laid.none === "too few in common" ? superposedMolecules(moves, stays, on, 3) : laid;
}

/**
 * What a structure holds otherwise than the one it is laid on (`Differing`, by the atoms of the one that stays), their atoms paired as
 * `pairs` say, by what the two are now: in other frames than they were laid in, or changed since. Read among the atoms that go by their
 * bonds - or among all that is bonded, where a chain's are paired so.
 */
export function heldNow(moves: Superposed, stays: Superposed, pairs: readonly (readonly [number, number])[]): Differing {
  const each = [moves, stays].map((s, side) => {
    const bound = boundAtoms(s);
    const has = new Set(bound);
    return pairs.every((p) => has.has(p[side])) ? { s, atoms: bound } : byItsBonds(s, side ? moves : stays);
  });
  return heldOtherwise(each[0].s, each[1].s, pairs, { first: each[0].atoms, second: each[1].atoms });
}

/** Several structures, each laid on the one that stays by itself: no mean of them is made, which no file would hold. */
export const superposedEach = (moves: readonly Superposed[], stays: Superposed): (Superposition | NoSuperposition)[] => moves.map((m) => superposed(m, stays));
