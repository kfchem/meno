/**
 * Which residue of one chain is which of another, by their sequences: what the chains of two PDB entries are laid on each other by
 * (./superpose; docs/WORKSPACE.md, *Superposition*).
 *
 * - **The alignment** is global (S. B. Needleman and C. D. Wunsch, J. Mol. Biol. 48, 443 (1970)), a gap costing more to open than to go on
 *   (O. Gotoh, J. Mol. Biol. 162, 705 (1982)), and none at either end of either chain: an entry often lacks a chain's first and last
 *   residues, and those of a longer chain have no partner to miss.
 * - **Amino acids** are scored by BLOSUM62 (S. Henikoff and J. G. Henikoff, Proc. Natl. Acad. Sci. USA 89, 10915 (1992)), in its half-bits;
 *   nucleotides alike or not, T and U as one.
 * - **What it is worth**: it follows the sequence, not the fold. Under about a quarter of the pairs identical an alignment by sequence
 *   alone is not to be trusted (B. Rost, Protein Eng. 12, 85 (1999)), and none is given (`LEAST_IDENTICAL`). The shorter the chains, the
 *   more alike they must be for that not to be chance: an alignment is given only where two sequences of these lengths that have nothing
 *   to do with each other would score as much less than once in a hundred times (`BY_CHANCE`) - S. Karlin and S. F. Altschul, Proc. Natl.
 *   Acad. Sci. USA 87, 2264 (1990); with gaps, S. F. Altschul et al., Nucleic Acids Res. 25, 3389 (1997). For under `SHORT` residues that
 *   is no measure: they are paired where every pair is identical, or, two short chains, by the numbers their entries give them.
 *
 * Pure.
 */
import { chainRuns, type Biopolymer } from "./biopolymer";

export type ChainKind = "protein" | "nucleic";

/** Which way BLOSUM62's rows and columns run. */
const LETTERS = "ARNDCQEGHILKMFPSTWYV";

/** BLOSUM62 (Henikoff and Henikoff, above), its lower half by rows, in the order of `LETTERS`. */
const BLOSUM62 = [
  [4],
  [-1, 5],
  [-2, 0, 6],
  [-2, -2, 1, 6],
  [0, -3, -3, -3, 9],
  [-1, 1, 0, 0, -3, 5],
  [-1, 0, 0, 2, -4, 2, 5],
  [0, -2, 0, -1, -3, -2, -2, 6],
  [-2, 0, 1, -1, -3, 0, 0, -2, 8],
  [-1, -3, -3, -3, -1, -3, -3, -4, -3, 4],
  [-1, -2, -3, -4, -1, -2, -3, -4, -3, 2, 4],
  [-1, 2, 0, -1, -3, 1, 1, -2, -1, -3, -2, 5],
  [-1, -1, -2, -3, -1, 0, -2, -3, -2, 1, 2, -1, 5],
  [-2, -3, -3, -3, -2, -3, -3, -3, -1, 0, 0, -3, 0, 6],
  [-1, -2, -2, -1, -3, -1, -1, -2, -2, -3, -3, -1, -2, -4, 7],
  [1, -1, 1, 0, -1, 0, 0, 0, -1, -2, -2, 0, -1, -2, -1, 4],
  [0, -1, 0, -1, -1, -1, -1, -2, -2, -1, -1, -1, -1, -2, -1, 1, 5],
  [-3, -3, -4, -4, -2, -2, -3, -2, -2, -3, -2, -3, -1, 1, -4, -3, -2, 11],
  [-2, -2, -2, -3, -2, -1, -2, -3, 2, -1, -1, -2, -1, 3, -3, -2, -2, 2, 7],
  [0, -3, -3, -3, -1, -2, -2, -3, -3, 3, 1, -2, 1, -1, -2, -2, 0, -3, -1, 4],
];

/** What two amino acids, by their letters, score against each other in BLOSUM62; null, a letter it has no row for. */
export function blosum62(a: string, b: string): number | null {
  const [i, j] = [LETTERS.indexOf(a), LETTERS.indexOf(b)];
  if (a.length !== 1 || b.length !== 1 || i < 0 || j < 0) return null;
  return BLOSUM62[Math.max(i, j)][Math.min(i, j)];
}

/** What a gap costs to open and, beside it, for each residue it passes, in BLOSUM62's units: of the pairs of costs for which gapped scores by this matrix still tell related sequences from chance (S. F. Altschul and W. Gish, Methods Enzymol. 266, 460 (1996)). */
const GAP = { open: 11, each: 1 };

/** What a residue BLOSUM62 has no row for scores with one of its own name, and with any other. */
const UNKNOWN = { same: 5, other: -1 };
/** What two nucleotides score, alike and not; and a gap between them. */
const NUCLEOTIDE = { same: 5, other: -4 };
const GAPS = { protein: GAP, nucleic: { open: 10, each: 6 } } as const;

/** How the best score of two unrelated sequences spreads, for these scores and costs of a gap: the values for them in NCBI's BLAST (blast_stat.c), which is in the public domain. Chance gives a score S or more `k` m n exp(-`lambda` S) times, between m and n residues. */
const CHANCE = { protein: { lambda: 0.267, k: 0.041 }, nucleic: { lambda: 0.163, k: 0.068 } } as const;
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

/** What two residues, as `letterOf` reads them, score. */
function score(kind: ChainKind, a: string, b: string): number {
  if (kind === "nucleic") return a === b ? NUCLEOTIDE.same : NUCLEOTIDE.other;
  return blosum62(a, b) ?? (a === b ? UNKNOWN.same : UNKNOWN.other);
}

/** Two sequences aligned: the pairs, as places in the one and the other, in order; how many of them are identical; and the score. */
export type Alignment = { pairs: [number, number][]; identical: number; score: number };

/** Two sequences as numbers, each letter's one, and what each of these scores with each. */
function tabled(kind: ChainKind, a: readonly string[], b: readonly string[]) {
  const letters = [...new Set([...a, ...b])];
  const size = letters.length;
  const table = new Int32Array(size * size);
  letters.forEach((x, i) => letters.forEach((y, j) => (table[i * size + j] = score(kind, x, y))));
  const place = new Map(letters.map((x, i) => [x, i]));
  return { s: Int32Array.from(a, (x) => place.get(x)!), t: Int32Array.from(b, (x) => place.get(x)!), table, size };
}

const NONE = -1e9;

/**
 * Two sequences aligned over their whole lengths at the best score: residues paired in order, a gap costing its kind's (`GAPS`) but at the
 * ends. Of alignments as good, a pair goes before a gap, read from the end.
 */
export function aligned(kind: ChainKind, a: readonly string[], b: readonly string[]): Alignment {
  const [n, m] = [a.length, b.length];
  if (!n || !m) return { pairs: [], identical: 0, score: 0 };
  // (two bits each: the pair's, the gap in b's, the gap in a's)
  const from = new Uint8Array((n + 1) * (m + 1));
  const ends = scored(kind, a, b, from);
  const best = Math.max(...ends);
  let state = ends.indexOf(best);
  const pairs: [number, number][] = [];
  let identical = 0;
  for (let i = n, j = m; i > 0 && j > 0; ) {
    const by = (from[i * (m + 1) + j] >> (2 * state)) & 3;
    if (state === 0) {
      pairs.push([--i, --j]);
      if (a[i] === b[j]) identical++;
    } else if (state === 1) i--;
    else j--;
    state = by;
  }
  return { pairs: pairs.reverse(), identical, score: best };
}

/** The best scores of two sequences aligned whole, ending in a pair, in a gap in `b` and in one in `a`; and, written into `from`, which of the three each step came from. */
function scored(kind: ChainKind, a: readonly string[], b: readonly string[], from?: Uint8Array): [number, number, number] {
  const [n, m] = [a.length, b.length];
  const { s, t, table, size } = tabled(kind, a, b);
  const { open, each } = GAPS[kind];
  const first = open + each;
  const width = m + 1;
  // (the best that ends at i, j: in a pair; in a gap in b, i alone; in a gap in a, j alone. One row, each place read before it is written)
  const pair = new Int32Array(width).fill(NONE);
  const alone = new Int32Array(width).fill(NONE);
  const beside = new Int32Array(width);
  pair[0] = 0;
  beside[0] = NONE;
  if (from) for (let j = 1; j <= m; j++) from[j] = 0b101010;
  for (let i = 1; i <= n; i++) {
    const row = s[i - 1] * size;
    const openA = i === n ? 0 : first;
    const eachA = i === n ? 0 : each;
    // (of the place across the corner, and of the one before in this row. A chain's first residues without a partner: no cost)
    let acrossPair = pair[0], acrossAlone = alone[0], acrossBeside = beside[0];
    let leftPair = NONE, leftAlone = 0, leftBeside = NONE;
    pair[0] = NONE;
    alone[0] = 0;
    beside[0] = NONE;
    if (from) from[i * width] = 0b010101;
    for (let j = 1; j <= m; j++) {
      const upPair = pair[j], upAlone = alone[j], upBeside = beside[j];
      const best = Math.max(acrossPair, acrossAlone, acrossBeside);
      // (past the other chain's last residue: no cost)
      const openB = j === m ? 0 : first;
      const eachB = j === m ? 0 : each;
      const downPair = upPair - openB, downAlone = upAlone - eachB, downBeside = upBeside - openB;
      const down = Math.max(downPair, downAlone, downBeside);
      const rightPair = leftPair - openA, rightAlone = leftAlone - openA, rightBeside = leftBeside - eachA;
      const right = Math.max(rightPair, rightAlone, rightBeside);
      if (from) from[i * width + j] = (acrossPair === best ? 0 : acrossAlone === best ? 1 : 2) | ((downPair === down ? 0 : downAlone === down ? 1 : 2) << 2) | ((rightPair === right ? 0 : rightAlone === right ? 1 : 2) << 4);
      acrossPair = upPair;
      acrossAlone = upAlone;
      acrossBeside = upBeside;
      pair[j] = leftPair = best + table[row + t[j - 1]];
      alone[j] = leftAlone = down;
      beside[j] = leftBeside = right;
    }
  }
  return [pair[m], alone[m], beside[m]];
}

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
/** The most places compared, a residue of the one with a residue of the other, over all chains: past it, the pairs of chains left are not tried, and that is said. */
const MOST_PLACES = 1.5e8;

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

/** The pairings of one entry's chains with another's that are worth it, each with its score; and whether every two were tried, within `MOST_PLACES` of `work`. */
function worthPairing(a: ChainStructure, b: ChainStructure, mine: readonly Chain[], theirs: readonly Chain[], work: { places: number }): { found: { by: AlignedChains; score: number }[]; searched: boolean } {
  let searched = true;
  for (const kind of ["protein", "nucleic"] as const) {
    const [ps, qs] = [mine, theirs].map((cs) => cs.filter((c) => c.kind === kind));
    // (of the sequences there are, each once: a second copy of a chain is no second chance)
    const residues = (cs: readonly Chain[]) => [...new Map(cs.map((c) => [c.letters.join(" "), c.letters.length])).values()].reduce((s, n) => s + n, 0);
    const among = residues(ps) * residues(qs);
    // (the pairs that could score most first, one name on the same before others: one that cannot reach nearly the best is not aligned at all)
    const tries = ps.flatMap((p) => qs.map((q) => ({ p, q, most: Math.min(most(p), most(q)) })));
    tries.sort((x, y) => y.most - x.most || Number(y.p.id === y.q.id) - Number(x.p.id === x.q.id));
    const known = new Map<string, Alignment>();
    const found: { by: AlignedChains; score: number }[] = [];
    let best = 0;
    for (const { p, q, most: could } of tries) {
      if (could < AS_ALIKE * best) break;
      const key = `${p.letters.join(" ")}|${q.letters.join(" ")}`;
      if (!known.has(key)) {
        if (work.places > MOST_PLACES) {
          searched = false;
          break;
        }
        work.places += p.letters.length * q.letters.length;
        known.set(key, aligned(kind, p.letters, q.letters));
      }
      const by = known.get(key)!;
      if (!worth(kind, p, q, by, among)) continue;
      best = Math.max(best, by.score);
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
  const work = { places: 0 };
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
