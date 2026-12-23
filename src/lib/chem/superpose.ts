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
import { boundAlike, otherWayRound, type PairedStructure } from "./pairing";
import { apart, carried, fitted, fixesTurn, rmsdOver, type Fit, type Point, type RigidMove } from "./rigidFit";

/** How far apart a chain's paired atoms lie, at most, to be kept in its fit, in ångströms. */
export const APART = 2;
/** The RMSD within which a molecule lies on another's mirror image, in ångströms, for the two to be said to be mirror images - where no turn brings them as near. */
export const MIRRORED = 0.1;

/** A structure as superposing reads it: a molecule's atoms and bonds, and what a PDB entry says of its chains (`biopolymer`). */
export type Superposed = PairedStructure & ChainStructure;

/** What a superposition was made by: the same atoms in both; the part they share; their sequences; the atoms the chemist paired. */
export type Basis = "same" | "shared" | "sequence" | "picked";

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
  /** Centres of the one that stays that the other holds the other way round, where there are any. */
  opposite?: number[];
  /** Double bonds of the one that stays whose groups the other has on the other side - two E/Z isomers -, each as its two atoms, where there are any. */
  doubles?: [number, number][];
  /** The one is the other's mirror image with no centre the other way round - two conformers, as a rule: reflected, it would lie on it within `MIRRORED`, and turned it does not. */
  mirror?: true;
  /** Chains': their kind and ids - the one that moves first -, how many residues were aligned and how many of them are identical; whether the fit is of their backbone atoms or of the atoms chosen; and the RMSD over every pair before any was left out (`APART`). */
  chains?: { kind: ChainKind; ids: [string, string]; aligned: number; identical: number; over: "backbone" | "chosen"; all: { n: number; rmsd: number } };
};

/** Why there is no superposition: nothing in common to go by; the atoms to go by are fewer than three, or in a line, so that no one turn is the best; two compounds that are mirror images; two chains too unlike in sequence. */
export type NoSuperposition = { none: "nothing in common" | "in a line" | "mirror images" | "sequences unlike" };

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

/** The atoms of an entry that are neither a chain's, which its sequence pairs, nor water's: its ligands and ions. Every atom, of a molecule that has no chains. */
export function boundAtoms(s: Superposed): number[] | undefined {
  const bp = s.biopolymer;
  if (!bp) return undefined;
  const inChain = new Set(chainRuns(bp, s.atoms).flatMap((r) => r.residues));
  return s.atoms.flatMap((_, i) => (inChain.has(bp.residueOf[i]) || isWater(bp.residues[bp.residueOf[i]]) ? [] : [i]));
}

/** The atoms of one structure laid on their partners in another as the chemist paired them: `pairs`, each an atom of the one that moves and one of the one that stays. Every pair counts. */
export function superposedPairs(moves: Pick<Superposed, "atoms">, stays: Pick<Superposed, "atoms">, pairs: readonly (readonly [number, number])[]): Superposition | NoSuperposition {
  const [from, to] = [pairs.map(([i]) => moves.atoms[i]), pairs.map(([, j]) => stays.atoms[j])];
  if (!fixesTurn(from) || !fixesTurn(to)) return { none: "in a line" };
  const fit = fitted(from, to);
  return { move: moveOf(fit), pairs: pairs.map(([i, j]) => [i, j]), rest: [], rmsd: rmsdOver(fit, from, to), basis: "picked", searched: true };
}

const moveOf = ({ q, from, to }: RigidMove): RigidMove => ({ q, from, to });

/** One molecule laid on another by their bonds (./pairing), over `on` alone - atoms of the one that stays - where the chemist chose some. */
function superposedMolecules(moves: Superposed, stays: Superposed, on?: readonly number[]): Superposition | NoSuperposition {
  const by = { first: boundAtoms(moves), second: boundAtoms(stays), on };
  const paired = boundAlike(moves, stays, by);
  if (!paired) return { none: "nothing in common" };
  const laid = superposedPairs(moves, stays, paired.pairs);
  if ("none" in laid) return laid;
  // (mirror images: asked of the whole of one constitution that a turn leaves apart, the reflected one's atoms paired anew. With centres the other way round the two are enantiomers, and refused; without, conformers of one compound as a rule, which are laid as near as they go)
  let mirror = false;
  if (!on && paired.basis === "same" && laid.rmsd > MIRRORED) {
    const reflected = { ...moves, atoms: moves.atoms.map((a) => ({ ...a, x: -a.x })) };
    const again = boundAlike(reflected, stays, by);
    const other = again && superposedPairs(reflected, stays, again.pairs);
    mirror = !!other && !("none" in other) && other.rmsd <= MIRRORED;
  }
  if (mirror && paired.opposite.length) return { none: "mirror images" };
  const { doubles } = otherWayRound(moves, stays, [...paired.pairs, ...paired.rest], by);
  return {
    ...laid,
    rest: paired.rest,
    basis: paired.basis,
    searched: paired.searched,
    ...(paired.opposite.length ? { opposite: paired.opposite } : {}),
    ...(doubles.length ? { doubles } : {}),
    ...(mirror ? { mirror } : {}),
  };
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
  const [from, to] = [atoms.map(([i]) => moves.atoms[i]), atoms.map(([, j]) => stays.atoms[j])];
  if (!fixesTurn(from) || !fixesTurn(to)) return { none: "in a line" };
  const every = rmsdOver(fitted(from, to), from, to);
  const { fit, kept } = fittedWithin(from, to, chosen ? Infinity : APART);
  const pick = (ps: readonly Point[]) => kept.map((k) => ps[k]);
  const within = new Set(kept);
  return {
    move: moveOf(fit),
    pairs: kept.map((k) => atoms[k]),
    rest: atoms.filter((_, k) => !within.has(k)),
    rmsd: rmsdOver(fit, pick(from), pick(to)),
    basis: "sequence",
    searched: true,
    chains: { kind: by.kind, ids: [by.chains[0].id, by.chains[1].id], aligned: by.aligned, identical: by.identical, over: named ? "chosen" : "backbone", all: { n: atoms.length, rmsd: every } },
  };
}

/**
 * One structure laid on another: `moves` on `stays`, by what the two have in common. The chains of two PDB entries go by their sequences;
 * everything else by its bonds, an entry's ligands and ions among them. `on`, atoms of the one that stays the chemist chose: the fit is
 * over those and their partners, and the rest is carried along - a ligand's atoms chosen go by the ligand, the chains' by their residues.
 */
export function superposed(moves: Superposed, stays: Superposed, on?: readonly number[]): Superposition | NoSuperposition {
  const hasChains = (s: Superposed) => !!s.biopolymer && chainRuns(s.biopolymer, s.atoms).length > 0;
  if (hasChains(moves) && hasChains(stays)) {
    const bound = on && new Set(boundAtoms(stays));
    if (!on || on.some((i) => !bound!.has(i))) return superposedChains(moves, stays, on);
  }
  return superposedMolecules(moves, stays, on);
}

/** Several structures, each laid on the one that stays by itself: no mean of them is made, which no file would hold. */
export const superposedEach = (moves: readonly Superposed[], stays: Superposed): (Superposition | NoSuperposition)[] => moves.map((m) => superposed(m, stays));
