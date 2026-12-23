/**
 * One structure in 3D laid on another (docs/WORKSPACE.md, *Superposition*): the one rigid move - a turn and a shift, never a reflection,
 * never a change of shape - that brings atoms of one as near as any can to their partners in the other, and how near that is.
 *
 * - **The move**: the least sum of squared distances (./rigidFit `fitted`), so that a structure and its mirror image are never laid on each
 *   other as if they were one: two enantiomers that are mirror images as they stand are refused, and said to be so.
 * - **Which atom is which**: by their bonds, for molecules (./pairing); by their sequences, for the chains of PDB entries (./align); or as
 *   the chemist paired them.
 * - **What is said**: the RMSD, always over exactly the pairs the fit is of, and with their number. In a molecule nothing is left out but
 *   hydrogens (which are taken only where they are asked for). In a chain, pairs that lie further than `APART` from each other are left
 *   out, and the number over every pair aligned is given beside it.
 *
 * The coordinates given are never changed: what comes back is the move. Pure.
 */
import { alignedChains, type AlignedChains, type ChainKind, type ChainStructure } from "./align";
import { chainRuns, isWater } from "./biopolymer";
import type { Differing } from "./pairedUnits";
import { boundAlike, comesFirst, SHARED_MOST_ATOMS, type PairedStructure } from "./pairing";
import { apart, carried, fitted, fixesTurn, rmsdOver, type Fit, type Point, type RigidMove } from "./rigidFit";

/** How far apart a chain's paired atoms lie, at most, to be kept in its fit, in ångströms. */
export const APART = 2;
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
  /** The two are mirror images of each other as they stand, with none of these the other way round: reflected, the one would lie on the other within `MIRRORED`, and turned it does not. Whether they are conformers of one compound is not said: a helicene's hand is among what is not read. */
  mirror?: true;
  /** Chains': their kind and ids - the one that moves first -, how many residues were aligned and how many of them are identical; whether the fit is of their backbone atoms or of the atoms chosen; and the RMSD over every pair before any was left out (`APART`). */
  chains?: { kind: ChainKind; ids: [string, string]; aligned: number; identical: number; over: "backbone" | "chosen"; all: { n: number; rmsd: number } };
};

/**
 * Why there is no superposition. "no place": a coordinate of theirs is no number. "too few in common": fewer than three atoms, or none, of
 * one kind bonded alike in both, hydrogens aside. "too few chosen": fewer than three atoms were, or of chains whose residues differ, fewer
 * than three residues. "not in the other": of those chosen, the other has fewer than three. "ligand and residues": a ligand's atoms were
 * chosen with fewer than three residues of a chain, and the two go by different things. "in a line": three atoms or more, and all in a
 * line, so that no one turn is the best. "mirror images": two compounds that are, by a centre or an axis they hold the other way round.
 * "sequences unlike": no two of their chains are.
 */
export type NoSuperposition = { none: "no place" | "too few in common" | "too few chosen" | "not in the other" | "ligand and residues" | "in a line" | "mirror images" | "sequences unlike" };

/** The most times a chain's fit is made anew with other pairs left out. */
const MOST_ROUNDS = 100;

/**
 * A fit over the pairs that lie within `most` of each other once it is made: every pair fitted first, those further apart left out, and
 * again, each time over all of the pairs - one left out comes back where the new fit brings it near - until the pairs kept are those the
 * fit itself brings within `most`. Where they never settle, the largest set met; where too few are left to fix a turn, every pair.
 */
export function fittedWithin(from: readonly Point[], to: readonly Point[], most = APART): { fit: Fit; kept: number[] } {
  const every = from.map((_, i) => i);
  const over = (kept: readonly number[]) =>
    fitted(
      kept.map((i) => from[i]),
      kept.map((i) => to[i]),
    );
  let kept = every;
  let fit = over(kept);
  const seen = new Set<string>();
  let largest: number[] = [];
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const next = every.filter((i) => apart(carried(fit, from[i]), to[i]) <= most);
    if (!fixesTurn(next.map((i) => from[i])) || !fixesTurn(next.map((i) => to[i]))) return { fit: over(every), kept: every };
    const said = next.join();
    if (said === kept.join()) return { fit, kept };
    if (next.length > largest.length) largest = next;
    if (seen.has(said)) break;
    seen.add(said);
    kept = next;
    fit = over(kept);
  }
  return { fit: over(largest), kept: largest };
}

const residuesInChains = (s: Superposed) => new Set(s.biopolymer ? chainRuns(s.biopolymer, s.atoms).flatMap((r) => r.residues) : []);
const hasChains = (s: Superposed) => residuesInChains(s).size > 0;

/** The atoms of an entry that are neither a chain's, which its sequence pairs, nor water's: its ligands and ions. Every atom, of a molecule that has no chains. */
function boundAtoms(s: Superposed): number[] | undefined {
  const bp = s.biopolymer;
  if (!bp) return undefined;
  const inChain = residuesInChains(s);
  return s.atoms.flatMap((_, i) => (inChain.has(bp.residueOf[i]) || isWater(bp.residues[bp.residueOf[i]]) ? [] : [i]));
}

/** An entry read as any other molecule is, by its bonds, its chains among them: each bonded piece of at most as many atoms as `other` has, or as a shared part is looked for among. */
function byItsBonds(s: Superposed, other: Superposed): { s: Superposed; atoms?: number[] } {
  const bp = s.biopolymer;
  if (!bp || !hasChains(s)) return { s, atoms: boundAtoms(s) };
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
  return { s: s.chainOrders ? s : { ...s, bondOrders: "unknown" }, atoms };
}

const heavy = (s: Pick<Superposed, "atoms">) => s.atoms.filter((a) => a.el !== "H").length;

/** The atoms of one structure laid on their partners in another as the chemist paired them: `pairs`, each an atom of the one that moves and one of the one that stays. Every pair counts. */
export function superposedPairs(moves: Pick<Superposed, "atoms">, stays: Pick<Superposed, "atoms">, pairs: readonly (readonly [number, number])[]): Superposition | NoSuperposition {
  const [from, to] = [pairs.map(([i]) => moves.atoms[i]), pairs.map(([, j]) => stays.atoms[j])];
  if (!placed(from) || !placed(to)) return { none: "no place" };
  if (pairs.length < 3) return { none: "too few chosen" };
  if (!fixesTurn(from) || !fixesTurn(to)) return { none: "in a line" };
  const fit = fitted(from, to);
  return { move: moveOf(fit), pairs: pairs.map(([i, j]) => [i, j]), rmsd: rmsdOver(fit, from, to), basis: "picked", searched: true };
}

/** Whether every one of some atoms has a place: three numbers. */
const placed = (atoms: readonly Point[]) => atoms.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z));

const moveOf = ({ q, from, to }: RigidMove): RigidMove => ({ q, from, to });

/** One molecule laid on another by their bonds (./pairing), over `on` alone - atoms of the one that stays - where the chemist chose some; of entries, by their ligands, or by all that is bonded in them, their chains too (`chains`: and at least so many atoms in common). */
function superposedMolecules(moves: Superposed, stays: Superposed, on?: readonly number[], chains?: number): Superposition | NoSuperposition {
  if (on && on.length < 3) return { none: "too few chosen" };
  const [one, two] = chains !== undefined ? [byItsBonds(moves, stays), byItsBonds(stays, moves)] : [moves, stays].map((s) => ({ s, atoms: boundAtoms(s) }));
  [moves, stays] = [one.s, two.s];
  const by = { first: one.atoms, second: two.atoms, on, least: chains };
  const paired = boundAlike(moves, stays, by);
  if (!paired || paired.pairs.length < 3) return { none: on ? "not in the other" : "too few in common" };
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
  const { opposite, doubles, axes, metals } = paired;
  const otherwise = Object.fromEntries(Object.entries({ opposite, doubles, axes, metals }).filter(([, those]) => those.length)) as Partial<Differing>;
  if (mirror && Object.keys(otherwise).length) return { none: "mirror images" };
  return { ...laid, basis: paired.basis, searched: paired.searched, ...otherwise, ...(mirror ? { mirror } : {}) };
}

/** The atoms chosen in a chain, each with the atom of its name in the residue its own is aligned with: null where one has none, its residue's partner being another kind of residue, or where only backbone atoms were chosen, which stand for their residues. */
function byName(moves: Superposed, stays: Superposed, on: readonly number[], by: AlignedChains): [number, number][] | null {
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

/**
 * One entry laid on another by a chain of each (./align): over the backbone atoms - alpha carbons, phosphorus - of the residues aligned, those
 * left out that lie further than `APART` from each other. With atoms chosen (`on`), none left out: over those very atoms, where the residues
 * they are of are the same in both, each by its name; otherwise over the backbone atoms of their residues.
 */
function superposedChains(moves: Superposed, stays: Superposed, on?: readonly number[]): Superposition | NoSuperposition {
  const chosen = on && new Set(on.map((i) => stays.biopolymer!.residueOf[i]));
  const by = alignedChains(moves, stays, chosen);
  if (!by) return { none: "sequences unlike" };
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
  const every = rmsdOver(fitted(from, to), from, to);
  const { fit, kept } = fittedWithin(from, to, chosen ? Infinity : APART);
  const pick = (ps: readonly Point[]) => kept.map((k) => ps[k]);
  return {
    move: moveOf(fit),
    pairs: kept.map((k) => atoms[k]),
    rmsd: rmsdOver(fit, pick(from), pick(to)),
    basis: "sequence",
    searched: true,
    chains: { kind: by.kind, ids: [by.chains[0].id, by.chains[1].id], aligned: by.aligned, identical: by.identical, over: named ? "chosen" : "backbone", all: { n: atoms.length, rmsd: every } },
  };
}

/**
 * One structure laid on another: `moves` on `stays`, by what the two have in common. The chains of two PDB entries go by their sequences;
 * everything else by its bonds, an entry's ligands and ions among them - and its chains too, where a molecule whose file says nothing of
 * chains is wholly one of them, or where they are too short to go by their backbones. `on`, atoms of the one that stays the chemist chose: the fit is over those and their
 * partners, and the rest is carried along - a ligand's atoms chosen go by the ligand, the chains' by their residues.
 */
export function superposed(moves: Superposed, stays: Superposed, on?: readonly number[]): Superposition | NoSuperposition {
  if (!placed(moves.atoms) || !placed(stays.atoms)) return { none: "no place" };
  if (!hasChains(moves) || !hasChains(stays)) {
    const by = superposedMolecules(moves, stays, on);
    if (!hasChains(moves) && !hasChains(stays)) return by;
    // (a molecule on an entry: by a ligand of it - or by its chains, where the one is wholly in the other: a peptide whose file says nothing of chains)
    const [entry, other] = hasChains(moves) ? [moves, stays] : [stays, moves];
    if (!on && "pairs" in by && by.pairs.length === heavy(other)) return by;
    const whole = Math.min(heavy(other), heavy({ atoms: byItsBonds(entry, other).atoms!.map((i) => entry.atoms[i]) }));
    const all = superposedMolecules(moves, stays, on, whole);
    return "pairs" in all && all.pairs.length >= (on ? on.length : whole) && !("pairs" in by && by.pairs.length >= all.pairs.length) ? all : by;
  }
  const bound = on && new Set(boundAtoms(stays));
  if (on?.every((i) => bound!.has(i))) return superposedMolecules(moves, stays, on);
  const laid = superposedChains(moves, stays, on);
  return !on && "none" in laid && laid.none === "too few in common" ? superposedMolecules(moves, stays, on, 3) : laid;
}
