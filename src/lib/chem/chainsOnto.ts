/**
 * Which chain of one PDB entry goes on which of another, and which residue on which: what the chains are laid on each other by
 * (./superpose; docs/WORKSPACE.md, *Superposition*).
 *
 * - **By their sequences**, aligned (./align): every two chains are looked at for a stretch in common, and those with the best are aligned.
 * - **What an alignment is worth**: it follows the sequence, not the fold. Under about a quarter of the pairs identical an alignment by
 *   sequence alone is not to be trusted (B. Rost, Protein Eng. 12, 85 (1999)), and none is given (`LEAST_IDENTICAL`). The shorter the
 *   chains, the more alike they must be for that not to be chance: an alignment is given only where two sequences of these lengths that
 *   have nothing to do with each other would score as much less than once in a hundred times (`BY_CHANCE`) - S. Karlin and S. F. Altschul,
 *   Proc. Natl. Acad. Sci. USA 87, 2264 (1990); with gaps, S. F. Altschul et al., Nucleic Acids Res. 25, 3389 (1997). For under `SHORT`
 *   residues that is no measure: they are paired where every pair is identical, or, two short chains, by the numbers their entries give them.
 *
 * Pure.
 */
import { aligned, bestStretch, CHANCE, score, type Alignment, type ChainKind } from "./align";
import { chainRuns, type Biopolymer } from "./biopolymer";

export type { ChainKind };

/** How often chance may give as good a score, at the most, for two chains to be paired by their sequences. */
const BY_CHANCE = 0.01;
/** Under so many residues paired, an alignment is given only where all of them are identical. */
const SHORT = 10;

/**
 * The amino acid's letter a residue's name stands for: the twenty standard ones; the residues made from one of them that entries hold most
 * often, as the wwPDB's Chemical Component Dictionary names each one's parent; and the names a molecular dynamics program gives a
 * standard one by its protonation (histidine's HID, HIE and HIP or HSD, HSE and HSP; CYX, CYM, ASH, GLH, LYN).
 */
const AMINO_ACIDS: Record<string, string> = {
  ALA: "A", ARG: "R", ASN: "N", ASP: "D", CYS: "C", GLN: "Q", GLU: "E", GLY: "G", HIS: "H", ILE: "I",
  LEU: "L", LYS: "K", MET: "M", PHE: "F", PRO: "P", SER: "S", THR: "T", TRP: "W", TYR: "Y", VAL: "V",
  MSE: "M", FME: "M", SEP: "S", SAC: "S", TPO: "T", PTR: "Y", TYS: "Y", HYP: "P", CSO: "C", CSD: "C", CME: "C", OCS: "C", CSX: "C",
  CAS: "C", SEC: "C", KCX: "K", MLY: "K", M3L: "K", MLZ: "K", ALY: "K", LLP: "K", PYL: "K", PCA: "Q", CGU: "E", NEP: "H", HIC: "H",
  HID: "H", HIE: "H", HIP: "H", HSD: "H", HSE: "H", HSP: "H", CYX: "C", CYM: "C", ASH: "D", GLH: "E", LYN: "K",
};

/** The nucleotide's letter a residue's name stands for, T for U: the standard ones, and those made from one that entries hold most often, by their parents. */
const NUCLEOTIDES: Record<string, string> = {
  A: "A", C: "C", G: "G", U: "T", DA: "A", DC: "C", DG: "G", DT: "T", DU: "T", I: "I", DI: "I",
  PSU: "T", H2U: "T", "5MU": "T", "4SU": "T", OMU: "T", "5MC": "C", OMC: "C", "1MA": "A", "6MZ": "A", "2MG": "G", M2G: "G", "7MG": "G", OMG: "G",
};

/** A residue as an alignment reads it: its letter, or where it has none, its name. */
const letterOf = (kind: ChainKind, name: string): string => (kind === "protein" ? AMINO_ACIDS : NUCLEOTIDES)[name] ?? name;

/** A chain as an alignment reads it: its id, its kind, its residues by their place in the entry's list, each one's letter, and its backbone atom - an alpha carbon, a phosphorus - where the entry has it. */
export type Chain = { id: string; kind: ChainKind; residues: number[]; letters: string[]; trace: (number | null)[] };

/** What the chains are read from: an entry's atoms, and what it says of them. */
export type ChainStructure = { atoms: readonly { el: string; x: number; y: number; z: number }[]; biopolymer?: Biopolymer };

/**
 * An entry's chains, each a protein's or a nucleic acid's residues in order, gaps in it passed over: those its ribbons are drawn of (./biopolymer
 * `chainRuns`) - and the nucleotide before a run's first, which an entry often gives without its phosphorus, so that it has a partner by
 * its letter and none to fit.
 */
export function chainsOf(s: ChainStructure): Chain[] {
  const bp = s.biopolymer;
  if (!bp) return [];
  const chains = new Map<string, Chain>();
  for (const run of chainRuns(bp, s.atoms)) {
    const id = bp.residues[run.residues[0]].chain;
    const key = `${run.kind}|${id}`;
    const chain = chains.get(key) ?? { id, kind: run.kind, residues: [], letters: [], trace: [] };
    const add = (r: number, atom: number | null) => {
      chain.residues.push(r);
      chain.letters.push(letterOf(run.kind, bp.residues[r].name));
      chain.trace.push(atom);
    };
    const before = run.residues[0] - 1;
    if (run.kind === "nucleic" && before >= 0 && bp.residues[before].chain === id && NUCLEOTIDES[bp.residues[before].name] && !chain.residues.includes(before)) add(before, null);
    run.residues.forEach((r, k) => add(r, run.trace[k]));
    chains.set(key, chain);
  }
  return [...chains.values()];
}

/** The least part of an alignment's pairs that must be identical for it to be given (Rost, above). */
const LEAST_IDENTICAL = 0.25;
/** The least part of the shorter chain an alignment must pair: with no cost at the ends, a few residues alike by chance where two unrelated chains overlap would do otherwise. */
const LEAST_PAIRED = 0.5;

/** Two chains paired: which, and the backbone atoms of each pair of residues that has both - the first's, the second's - with the residues they are of; how many residues were paired and how many of them are identical; `numbered` where they were paired by their numbers in the entries and not by their sequences. */
export type AlignedChains = { kind: ChainKind; chains: [Chain, Chain]; atoms: [number, number][]; residues: [number, number][]; aligned: number; identical: number; numbered?: true };

/** The most a sequence can score with any other: each residue with its own kind. */
const most = (c: Chain) => c.letters.reduce((s, x) => s + score(c.kind, x, x), 0);

/** A pairing that scores at least so much of the best one's is of chains as much alike: a dimer's two, one of them with a loop its entry lacks. */
const AS_ALIKE = 0.9;
/** The most places compared in alignments, a residue of the one with a residue of the other, over all chains: past it, the pairs of chains left are not aligned, and that is said. (Two entries as large as the PDB format's 99,999 atoms allow, of chains all different, stay within it.) */
const MOST_PLACES = 1.6e8;
/** The most places looked at before that; past it, the same. */
const MOST_LOOKED = 1e9;
/** A stretch in common so far above chance (./align `bestStretch`) leaves no doubt: one in a million times would chance give it. */
const PLAIN = Math.log(1e6);

/** A sequence aligned with itself. */
const itself = (c: Chain): Alignment => ({ pairs: c.letters.map((_, i) => [i, i]), identical: c.letters.length, score: most(c) });

/** Whether two sequences aligned are worth pairing by (the header says how): `among`, how many ways two residues of all the chains compared can be put together. */
function worth(kind: ChainKind, p: Chain, q: Chain, by: Alignment, among: number): boolean {
  const n = by.pairs.length;
  if (n < LEAST_PAIRED * Math.min(p.letters.length, q.letters.length) || by.identical < LEAST_IDENTICAL * n) return false;
  if (n < SHORT && by.identical < n) return false;
  const { lambda, k } = CHANCE[kind];
  return k * among * Math.exp(-lambda * by.score) <= BY_CHANCE || (n === p.letters.length && n === q.letters.length && by.identical === n);
}

/** Two chains' residues paired, by their places in each. */
function pairedAs(p: Chain, q: Chain, pairs: readonly (readonly [number, number])[], numbered = false): AlignedChains {
  const both = pairs.filter(([i, j]) => p.trace[i] !== null && q.trace[j] !== null);
  return {
    kind: p.kind,
    chains: [p, q],
    atoms: both.map(([i, j]) => [p.trace[i]!, q.trace[j]!]),
    residues: both.map(([i, j]) => [p.residues[i], q.residues[j]]),
    aligned: pairs.length,
    identical: pairs.filter(([i, j]) => p.letters[i] === q.letters[j]).length,
    ...(numbered ? { numbered } : {}),
  };
}

/** The pairings of one entry's chains with another's that are worth it, each with its score; and whether every two were compared, within `MOST_PLACES` of `work`. */
function worthPairing(a: ChainStructure, b: ChainStructure, mine: readonly Chain[], theirs: readonly Chain[], work: { places: number; looked: number }): { found: { by: AlignedChains; score: number }[]; searched: boolean } {
  let searched = true;
  for (const kind of ["protein", "nucleic"] as const) {
    const [ps, qs] = [mine, theirs].map((cs) => cs.filter((c) => c.kind === kind));
    // (of the sequences there are, each once: a second copy of a chain is no second chance)
    const residues = (cs: readonly Chain[]) => [...new Map(cs.map((c) => [c.letters.join(" "), c.letters.length])).values()].reduce((s, n) => s + n, 0);
    const among = residues(ps) * residues(qs);
    // (every two looked at, and those with the best stretch in common aligned first, one name on the same before others)
    const [first, second] = [ps, qs].map((cs) => cs.map((c) => c.letters.join(" ")));
    const looked = new Map<string, number>();
    const tries = ps.flatMap((p, i) =>
      qs.map((q, j) => {
        const key = `${first[i]}|${second[j]}`;
        if (!looked.has(key)) {
          const same = first[i] === second[j];
          if (!same) work.looked += p.letters.length * q.letters.length;
          looked.set(key, same ? Infinity : work.looked > MOST_LOOKED ? -Infinity : bestStretch(kind, p.letters, q.letters));
        }
        return { p, q, key, look: looked.get(key)!, most: Math.min(most(p), most(q)) };
      }),
    );
    tries.sort((x, y) => (x.look === y.look ? 0 : y.look - x.look) || y.most - x.most || Number(y.p.id === y.q.id) - Number(x.p.id === x.q.id));
    const known = new Map<string, Alignment>();
    const found: { by: AlignedChains; score: number }[] = [];
    let best = 0;
    let plain = false;
    const nothing = Math.log(looked.size);
    for (const { p, q, key, look, most: could } of tries) {
      // (one that cannot reach nearly the best; and, where two have a stretch in common that is no chance, one whose best is as good as chance gives among so many)
      if (could < AS_ALIKE * best || (plain && look < nothing && look > -Infinity)) continue;
      if (!known.has(key)) {
        const places = look === Infinity ? 0 : p.letters.length * q.letters.length;
        if (look === -Infinity || work.places + places > MOST_PLACES) {
          searched = false;
          continue;
        }
        work.places += places;
        known.set(key, places ? aligned(kind, p.letters, q.letters) : itself(p));
      }
      const by = known.get(key)!;
      if (!worth(kind, p, q, by, among)) continue;
      best = Math.max(best, by.score);
      plain ||= look >= PLAIN;
      found.push({ by: pairedAs(p, q, by.pairs), score: by.score });
    }
    if (found.length) return { found, searched };
  }
  // (two short chains - peptides - of other residues, numbered alike)
  const numbers = (s: ChainStructure, c: Chain) => new Map(c.residues.map((r, k) => [`${s.biopolymer!.residues[r].seq} ${s.biopolymer!.residues[r].iCode}`, k]));
  const found = mine.flatMap((p) =>
    theirs.flatMap((q) => {
      if (p.kind !== q.kind || p.letters.length >= SHORT || q.letters.length >= SHORT) return [];
      const [one, two] = [numbers(a, p), numbers(b, q)];
      const pairs = [...one].flatMap(([number, i]): [number, number][] => (two.has(number) ? [[i, two.get(number)!]] : []));
      const inOrder = pairs.every(([, j], k) => !k || j > pairs[k - 1][1]);
      return inOrder && pairs.length === Math.min(one.size, two.size) ? [{ by: pairedAs(p, q, pairs, true), score: pairs.length }] : [];
    }),
  );
  return { found, searched };
}

/**
 * Which chain of one entry goes on which of another: the two that align best, a protein's before a nucleic acid's - and, with residues of
 * the second chosen (`only`), one for each chain that has any of them. Where several chains of the first are as much alike (`AS_ALIKE`), as
 * a dimer's are, all of them, for the fit to choose from: those of the same name as the chain they go on alone, where there are any. In the
 * order they are to be taken in: for each chain of the second, its own list. Empty where no two go together.
 */
export function chainsOnto(a: ChainStructure, b: ChainStructure, only?: ReadonlySet<number>): { each: AlignedChains[][]; searched: boolean } {
  const [mine, all] = [chainsOf(a), chainsOf(b)];
  const chosen = (c: Chain) => c.residues.filter((r) => only!.has(r)).length;
  const alike = (found: readonly { by: AlignedChains; score: number }[]) => {
    const best = Math.max(...found.map((x) => x.score));
    const near = found.filter((x) => x.score >= AS_ALIKE * best).map((x) => x.by);
    const named = near.filter(({ chains: [p, q] }) => p.id === q.id);
    return named.length ? named : near;
  };
  const work = { places: 0, looked: 0 };
  if (!only) {
    const { found, searched } = worthPairing(a, b, mine, all, work);
    return { each: found.length ? [alike(found)] : [], searched };
  }
  const theirs = all.filter((c) => chosen(c) > 0).sort((p, q) => chosen(q) - chosen(p));
  const by = theirs.map((q) => worthPairing(a, b, mine, [q], work));
  return { each: by.flatMap(({ found }) => (found.length ? [alike(found)] : [])), searched: by.every((x) => x.searched) };
}

/** The two chains of two entries that go together (`chainsOnto`): of several as much alike, the first. Null where none do. */
export const alignedChains = (a: ChainStructure, b: ChainStructure, only?: ReadonlySet<number>): AlignedChains | null => chainsOnto(a, b, only).each[0]?.[0] ?? null;
