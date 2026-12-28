/**
 * Which residue of one sequence is which of another: what the chains of two PDB entries are paired by (./chainsOnto).
 *
 * - **The alignment** is global (S. B. Needleman and C. D. Wunsch, J. Mol. Biol. 48, 443 (1970)), a gap costing more to open than to go on
 *   (O. Gotoh, J. Mol. Biol. 162, 705 (1982)), and none at either end of either chain: an entry often lacks a chain's first and last
 *   residues, and those of a longer chain have no partner to miss.
 * - **Amino acids** are scored by BLOSUM62 (S. Henikoff and J. G. Henikoff, Proc. Natl. Acad. Sci. USA 89, 10915 (1992)), in its half-bits;
 *   nucleotides alike or not, T and U as one.
 * - **A look before that** (`bestStretch`): the best stretch of two sequences without a gap, which takes a third of the time and leads to
 *   the relatives among many.
 *
 * Pure.
 */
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
export const CHANCE = { protein: { lambda: 0.267, k: 0.041 }, nucleic: { lambda: 0.163, k: 0.068 } } as const;

/** In the place of a residue that is to say nothing: it scores nothing with any. */
export const UNTOLD = "";

/** What two residues score, each by its letter, or where it has none, its name. */
export function score(kind: ChainKind, a: string, b: string): number {
  if (a === UNTOLD || b === UNTOLD) return 0;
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

/** The score of two sequences aligned (`aligned`), without the alignment. */
export const alignedScore = (kind: ChainKind, a: readonly string[], b: readonly string[]): number => (a.length && b.length ? Math.max(...scored(kind, a, b)) : 0);

/**
 * Two sequences aligned over their whole lengths at the best score: residues paired in order, a gap costing its kind's (`GAPS`) but at the
 * ends. Of alignments as good, a pair goes before a gap, read from the end. `barred`: pairs not to be made - a residue of `a` and one of
 * `b`, at (i + 1)(length of b + 1) + j + 1 - so that the next best way beside others is found (M. S. Waterman and M. Eggert, J. Mol. Biol.
 * 197, 723 (1987)).
 */
export function aligned(kind: ChainKind, a: readonly string[], b: readonly string[], barred?: Uint8Array): Alignment {
  const [n, m] = [a.length, b.length];
  if (!n || !m) return { pairs: [], identical: 0, score: 0 };
  // (two bits each: the pair's, the gap in b's, the gap in a's)
  const from = new Uint8Array((n + 1) * (m + 1));
  const ends = scored(kind, a, b, from, barred);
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

/** The best scores of two sequences aligned whole, ending in a pair, in a gap in `b` and in one in `a`; and, written into `from`, which of the three each step came from; no pair made that is `barred`. */
function scored(kind: ChainKind, a: readonly string[], b: readonly string[], from?: Uint8Array, barred?: Uint8Array): [number, number, number] {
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
      pair[j] = leftPair = barred && barred[i * width + j] ? NONE : best + table[row + t[j - 1]];
      alone[j] = leftAlone = down;
      beside[j] = leftBeside = right;
    }
  }
  return [pair[m], alone[m], beside[m]];
}

/** How the best score of a stretch without a gap spreads by chance, for these scores and residues as often as they are in nature (as `CHANCE`; the amino acids' of Altschul and Gish, above). */
const WITHOUT_GAPS = { protein: { lambda: 0.3176, k: 0.134 }, nucleic: { lambda: 0.192, k: 0.173 } } as const;

/** How far above chance the best stretch of two sequences is that has no gap: the logarithm of one over how many as good chance gives between two of these lengths. */
export function bestStretch(kind: ChainKind, a: readonly string[], b: readonly string[]): number {
  const [n, m] = [a.length, b.length];
  const { s, t, table, size } = tabled(kind, a, b);
  const rows = s.map((x) => x * size);
  let best = 0;
  for (let apart = 1 - n; apart < m; apart++) {
    const to = Math.min(n, m - apart);
    let sum = 0;
    for (let i = Math.max(0, -apart); i < to; i++) {
      sum += table[rows[i] + t[i + apart]];
      // (never under nothing: 0 where it is negative)
      sum &= ~(sum >> 31);
      best = Math.max(best, sum);
    }
  }
  const { lambda, k } = WITHOUT_GAPS[kind];
  return lambda * best - Math.log(k * n * m);
}
