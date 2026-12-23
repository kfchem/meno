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
 *   alone is not to be trusted (B. Rost, Protein Eng. 12, 85 (1999)), and none is given (`LEAST_IDENTICAL`).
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
/** What two nucleotides score, alike and not. */
const NUCLEOTIDE = { same: 5, other: -4 };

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

/**
 * Two sequences aligned over their whole lengths at the best score: residues paired in order, a gap costing `GAP` but at the ends. Of
 * alignments as good, a pair goes before a gap, read from the end.
 */
export function aligned(kind: ChainKind, a: readonly string[], b: readonly string[]): Alignment {
  const [n, m] = [a.length, b.length];
  if (!n || !m) return { pairs: [], identical: 0, score: 0 };
  // (each letter once, and what each scores with each)
  const letters = [...new Set([...a, ...b])];
  const size = letters.length;
  const table = new Int8Array(size * size);
  letters.forEach((x, i) => letters.forEach((y, j) => (table[i * size + j] = score(kind, x, y))));
  const place = new Map(letters.map((x, i) => [x, i]));
  const s = Int32Array.from(a, (x) => place.get(x)!);
  const t = Int32Array.from(b, (x) => place.get(x)!);
  const NONE = -1e9;
  const width = m + 1;
  // (the best that ends at i, j: in a pair; in a gap in b, i alone; in a gap in a, j alone - and from which of the three it came)
  let pair = new Float64Array(width).fill(NONE);
  let alone = new Float64Array(width).fill(NONE);
  const beside = new Float64Array(width);
  pair[0] = 0;
  beside.fill(0);
  beside[0] = NONE;
  // (two bits each: the pair's, the gap in b's, the gap in a's)
  const from = new Uint8Array((n + 1) * width);
  const first = 0b101010;
  for (let j = 1; j <= m; j++) from[j] = first;
  for (let i = 1; i <= n; i++) {
    const nextPair = new Float64Array(width).fill(NONE);
    const nextAlone = new Float64Array(width).fill(NONE);
    const wasBeside = Float64Array.from(beside);
    // (a chain's first residues without a partner: no cost)
    nextAlone[0] = 0;
    beside[0] = NONE;
    from[i * width] = 0b010101;
    const row = s[i - 1] * size;
    const lastRow = i === n;
    for (let j = 1; j <= m; j++) {
      const [p, x, y] = [pair[j - 1], alone[j - 1], wasBeside[j - 1]];
      const best = Math.max(p, x, y);
      const byPair = p === best ? 0 : x === best ? 1 : 2;
      nextPair[j] = best + table[row + t[j - 1]];
      // (past the other chain's last residue: no cost)
      const [open, each] = j === m ? [0, 0] : [GAP.open, GAP.each];
      const [ap, ax, ay] = [pair[j] - open - each, alone[j] - each, wasBeside[j] - open - each];
      const bestAlone = Math.max(ap, ax, ay);
      const byAlone = ap === bestAlone ? 0 : ax === bestAlone ? 1 : 2;
      nextAlone[j] = bestAlone;
      const [open2, each2] = lastRow ? [0, 0] : [GAP.open, GAP.each];
      const [bp, bx, by] = [nextPair[j - 1] - open2 - each2, nextAlone[j - 1] - open2 - each2, beside[j - 1] - each2];
      const bestBeside = Math.max(bp, bx, by);
      const byBeside = bp === bestBeside ? 0 : bx === bestBeside ? 1 : 2;
      beside[j] = bestBeside;
      from[i * width + j] = byPair | (byAlone << 2) | (byBeside << 4);
    }
    pair = nextPair;
    alone = nextAlone;
  }
  const ends = [pair[m], alone[m], beside[m]];
  const best = Math.max(...ends);
  let state = ends.indexOf(best);
  const pairs: [number, number][] = [];
  let identical = 0;
  for (let i = n, j = m; i > 0 && j > 0; ) {
    const by = (from[i * width + j] >> (2 * state)) & 3;
    if (state === 0) {
      pairs.push([--i, --j]);
      if (a[i] === b[j]) identical++;
    } else if (state === 1) i--;
    else j--;
    state = by;
  }
  return { pairs: pairs.reverse(), identical, score: best };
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

/** Two chains aligned: which, and the backbone atoms of each pair of residues that has both - the first's, the second's - with the residues they are of. */
export type AlignedChains = { kind: ChainKind; chains: [Chain, Chain]; atoms: [number, number][]; residues: [number, number][]; aligned: number; identical: number };

/** The most a sequence can score with any other: each residue with its own kind. */
const most = (c: Chain) => c.letters.reduce((s, x) => s + score(c.kind, x, x), 0);

/**
 * The chains of two entries that align best, one of each: a protein's before a nucleic acid's, by score, the first in the entries' own
 * order of those that score alike. Null where no two go together: none of one kind, or, of the two that align best, under `LEAST_PAIRED`
 * of the shorter paired or under `LEAST_IDENTICAL` of the pairs identical. `only`, the residues of the second entry the chemist chose:
 * its chain is then the one most of them are of.
 */
export function alignedChains(a: ChainStructure, b: ChainStructure, only?: ReadonlySet<number>): AlignedChains | null {
  const [mine, all] = [chainsOf(a), chainsOf(b)];
  const chosen = (c: Chain) => c.residues.filter((r) => only!.has(r)).length;
  const theirs = only ? all.filter((c) => chosen(c) > 0).sort((p, q) => chosen(q) - chosen(p)).slice(0, 1) : all;
  for (const kind of ["protein", "nucleic"] as const) {
    // (the pairs that could score most first: one that cannot reach the best is not aligned at all)
    const tries = mine.flatMap((p, i) => theirs.flatMap((q, j) => (p.kind === kind && q.kind === kind ? [{ p, q, i, j, most: Math.min(most(p), most(q)) }] : [])));
    tries.sort((x, y) => y.most - x.most || x.i - y.i || x.j - y.j);
    const known = new Map<string, Alignment>();
    let best: { p: Chain; q: Chain; i: number; j: number; by: Alignment } | null = null;
    for (const { p, q, i, j, most: could } of tries) {
      if (best && could < best.by.score) break;
      const key = `${p.letters.join(" ")}|${q.letters.join(" ")}`;
      const by = known.get(key) ?? aligned(kind, p.letters, q.letters);
      known.set(key, by);
      if (!best || by.score > best.by.score || (by.score === best.by.score && (i < best.i || (i === best.i && j < best.j)))) best = { p, q, i, j, by };
    }
    if (!best) continue;
    const { p, q, by } = best;
    if (by.pairs.length < LEAST_PAIRED * Math.min(p.letters.length, q.letters.length) || by.identical < LEAST_IDENTICAL * by.pairs.length) continue;
    const both = by.pairs.filter(([i, j]) => p.trace[i] !== null && q.trace[j] !== null);
    return {
      kind,
      chains: [p, q],
      atoms: both.map(([i, j]) => [p.trace[i]!, q.trace[j]!]),
      residues: both.map(([i, j]) => [p.residues[i], q.residues[j]]),
      aligned: by.pairs.length,
      identical: by.identical,
    };
  }
  return null;
}
