/**
 * Whether two sequences aligned (./align) are more alike than chance makes two such sequences (docs/WORKSPACE.md, *Superposition*): what
 * the chains of two PDB entries must be to be laid on each other by their sequences alone (./chainsOnto).
 *
 * - **Chance** is measured on the sequences themselves: one of the two is put in another order and aligned with the other again, over and
 *   over, and how the scores spread (E. J. Gumbel's extreme value distribution, by their mean and their standard deviation) says how
 *   often one as good would come (W. M. Fitch, J. Mol. Biol. 163, 171 (1983); S. F. Altschul and B. W. Erickson, Mol. Biol. Evol. 2, 526 (1985)).
 *   Whatever makes unrelated chains alike must stay in the shuffled one, or it is taken for kinship: what it is made of - a membrane
 *   protein's few kinds of residue -, which part of it is made of what - each window of ten put in order by itself, as W. R. Pearson and
 *   D. J. Lipman's (Proc. Natl. Acad. Sci. USA 85, 2444 (1988)) -, and what comes back in it - a coiled coil's sevens, a strand's twos, the
 *   chain's own repeat -, residues changing places only with those of the same phase. The two are related where chance gives less than one
 *   in a hundred by each of these (`BY_CHANCE`).
 * - **Not by one stretch alone**: a tag two constructs carry says nothing of what follows it. Where one stretch gives half of the score or more,
 *   of `STRETCH_FROM` residues to `STRETCH`, and is less than half of the shorter chain, the rest must be more alike than chance too.
 * - **Short chains** have too few residues to shuffle: there the share of the same residues itself must be more than two unrelated heptad
 *   helices ever have (`plainlyAlike`), and a chain that is wholly in the other goes on it.
 * - **Short nucleic acids**, of four letters: a run of the same letters too long to be there by chance; or, place by place, more of the
 *   same than chance gives (`samePlaces`). A strand that is its own partner in a duplex counts each pair of its bases once.
 *
 * The orders are drawn from numbers that follow from the sequences, so that two chains always get one answer, whichever is named first. Pure.
 */
import { alignedScore, CHANCE, score, type Alignment, type ChainKind } from "./align";

/** How often chance may give two chains as much alike, at the most, for them to be paired by their sequences. */
export const BY_CHANCE = 0.01;
/** Wholly in the other chain, so many residues are there by no chance: a run of five given residues comes once in 3.2 million places, and the largest entry has twelve thousand. */
const WHOLE = 5;
/** The least part of the shorter chain an alignment must pair: with no cost at the ends, a few residues alike by chance where two unrelated chains overlap would do otherwise. (A part in common at the end of one chain and the start of the other may be less, where it is plainly the same: `STRETCH` residues of it and `plainlyAlike`.) */
export const LEAST_PAIRED = 0.5;
/** Under so many residues in the shorter chain it is not shuffled: too few of one phase to change places. */
const SHUFFLED_FROM = 30;
/** Nucleotides: under so many in the shorter, one run of the same letters is asked for. */
const NUCLEOTIDES_SHUFFLED_FROM = 20;
/** The lengths from which, and under which, one stretch in common cannot alone make two chains alike, unless it is half of the shorter: a purification tag is six histidines at the least, and with a protease's site and a linker up to about thirty residues. */
const STRETCH_FROM = 6;
const STRETCH = 35;
/** How many orders are drawn of each kind; and the first so many, after which what is plain either way is not drawn further. */
const DRAWS = 60;
const FIRST_DRAWS = 12;
const PLAINLY = 1e-6;
const PLAINLY_NOT = 0.2;
/** Chains are shuffled by pieces of so many residues; what chance makes of the whole is taken to grow as their length: more than it does where it is not one kind of residue that makes them alike. */
const PIECE = 300;
/** The windows, and the periods, within which residues change places. */
const WINDOW = 10;
const PERIODS = [7, 2];

/** Euler's constant, in the distribution's mean. */
const EULER = 0.5772;

/** Numbers from 0 to 1 that follow from some letters (S. K. Park and K. W. Miller, Commun. ACM 31, 1192 (1988), by the multiplier 48271). */
function numbersFrom(letters: readonly string[]): () => number {
  let x = 1;
  for (const l of letters) for (let k = 0; k < l.length; k++) x = (x * 31 + l.charCodeAt(k)) % 2147483647;
  x = x || 1;
  return () => (x = (x * 48271) % 2147483647) / 2147483647;
}

/** Some letters in another order: those of each group of places among themselves. */
function shuffled(letters: readonly string[], groups: readonly (readonly number[])[], next: () => number): string[] {
  const out = [...letters];
  for (const places of groups) {
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[places[i]], out[places[j]]] = [out[places[j]], out[places[i]]];
    }
  }
  return out;
}

/** The places of a chain of `n` in groups, by what each place is put to. */
function grouped(n: number, by: (place: number) => number): number[][] {
  const out: number[][] = [];
  for (let k = 0; k < n; k++) (out[by(k)] ??= []).push(k);
  return out;
}

/** The period a chain repeats itself by, if chance would not give it: how far on it is most like itself, over a stretch without a gap. 0 where it does not. */
function periodOf(kind: ChainKind, letters: readonly string[]): number {
  const { lambda, k } = CHANCE[kind];
  let [best, at] = [0, 0];
  for (let on = 1; on <= letters.length / 2; on++) {
    let sum = 0;
    for (let i = on; i < letters.length; i++) {
      sum = Math.max(0, sum + score(kind, letters[i], letters[i - on]));
      if (sum > best) [best, at] = [sum, on];
    }
  }
  return k * letters.length ** 2 * Math.exp(-lambda * best) <= BY_CHANCE ? at : 0;
}

/** How often chance gives a score as good, by scores drawn from it: `scale`, how many times as long the chains are as those drawn. */
function chanceOf(reached: number, scale: number, draw: () => number): number {
  const drawn: number[] = [];
  for (;;) {
    for (const until = drawn.length ? DRAWS : FIRST_DRAWS; drawn.length < until; ) drawn.push(draw());
    const mean = drawn.reduce((s, x) => s + x, 0) / drawn.length;
    const off = Math.sqrt(drawn.reduce((s, x) => s + (x - mean) ** 2, 0) / (drawn.length - 1));
    const lambda = Math.PI / (Math.sqrt(6 * scale) * Math.max(off, 0.5));
    const p = -Math.expm1(-Math.exp(-lambda * (reached - mean * scale) - EULER));
    if (drawn.length === DRAWS || p < PLAINLY || p > PLAINLY_NOT) return p;
  }
}

/** The longest run of the same letters two sequences have in common. */
function longestRun(a: readonly string[], b: readonly string[]): number {
  let best = 0;
  let before = new Int32Array(b.length + 1);
  for (const x of a) {
    const row = new Int32Array(b.length + 1);
    b.forEach((y, j) => {
      if (x === y) best = Math.max(best, (row[j + 1] = before[j] + 1));
    });
    before = row;
  }
  return best;
}

/** How often two residues, one of each chain, are the same by chance: as often as two of four nucleotides, or of the amino acids as nature has them; and more where the chains are of few kinds, as often as two residues of one chain are. */
function sameByChance(kind: ChainKind, a: readonly string[], b: readonly string[]): number {
  const within = (some: readonly string[]) => {
    const each = [...new Set(some)].map((x) => some.filter((y) => y === x).length);
    return some.length < 2 ? 0 : each.reduce((s, k) => s + k * (k - 1), 0) / (some.length * (some.length - 1));
  };
  return Math.max(kind === "nucleic" ? 0.25 : 0.06, Math.sqrt(within(a) * within(b)));
}

const PARTNER: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
/** Whether a strand is its own partner: read backwards, each base the one its own pairs with. */
const ownPartner = (letters: readonly string[]) => letters.every((x, k) => PARTNER[x] === letters[letters.length - 1 - k]);

/** How often chance gives as many of the same residues at places paired one by one, without a search (the binomial distribution); of two strands each its own partner in a duplex, wholly paired, the pairs of bases counted. */
export function samePlaces(kind: ChainKind, a: readonly string[], b: readonly string[], pairs: readonly (readonly [number, number])[]): number {
  const p = sameByChance(kind, a, b);
  const same = pairs.filter(([i, j]) => a[i] === b[j]).length;
  const halved = kind === "nucleic" && pairs.length === a.length && a.length === b.length && ownPartner(a) && ownPartner(b) ? 2 : 1;
  const n = pairs.length / halved;
  if (p === 1) return 1;
  let [each, sum] = [(1 - p) ** n, 0];
  for (let k = 0; k <= n; k++) {
    if (k >= same / halved) sum += each;
    each *= ((n - k) / (k + 1)) * (p / (1 - p));
  }
  return Math.min(1, sum);
}

/** Of an alignment's pairs, the stretch without a gap that holds the most of the same residues, those that differ in it taken off: from which pair, and to before which. */
function denseStretch(a: readonly string[], b: readonly string[], pairs: Alignment["pairs"]): [number, number] {
  let [sum, start, best] = [0, 0, 0];
  let out: [number, number] = [0, 0];
  pairs.forEach(([i, j], k) => {
    if (k && (i !== pairs[k - 1][0] + 1 || j !== pairs[k - 1][1] + 1)) sum = 0;
    if (sum <= 0) [sum, start] = [0, k];
    sum += a[i] === b[j] ? 1 : -3;
    if (sum > best) [best, out] = [sum, [start, k + 1]];
  });
  return out;
}

/** The least share of the same residues that unrelated chains of `n` do not reach: of two heptad helices drawn as coiled coils are made, 36 in 100 are the same, and 99 in 100 such pairs stay under 71 % at 14 residues, 62 at 21, 57 at 28, 58 at 33 and 55 at 40; this is as much or more, and at any length 60: of two coiled coils made of few kinds of residues, 53 in 100 are. */
const plainlyAlike = (n: number) => Math.max(0.6, 0.36 + 1.35 / Math.sqrt(n));

/**
 * Whether two sequences, aligned, are of chains that go together (the header says how). `among`, how many ways two residues of all the
 * chains compared can be put together, and `compared`, how many pairs of sequences are: of many, one is alike by chance. `work.drawn` is
 * told how many places of alignments were gone through for it.
 */
export function akin(kind: ChainKind, first: readonly string[], second: readonly string[], by: Alignment, among = first.length * second.length, compared = 1, work = { drawn: 0 }): boolean {
  const n = by.pairs.length;
  const shorter = Math.min(first.length, second.length);
  if (n === shorter && by.identical === n && (n >= WHOLE || first.length === second.length)) return true;
  const plainly = by.identical >= plainlyAlike(n) * n;
  if (n < WHOLE || (n < LEAST_PAIRED * shorter && !(n >= STRETCH && plainly))) return false;
  if (kind === "nucleic" && shorter < NUCLEOTIDES_SHUFFLED_FROM) {
    const p = sameByChance(kind, first, second);
    const run = longestRun(first, second);
    // (so many places in each such a run can begin at)
    if ((first.length - run + 1) * (second.length - run + 1) * p ** run * compared <= BY_CHANCE) return true;
    return first.length === second.length && samePlaces(kind, first, second, first.map((_, k) => [k, k] as const)) * compared <= BY_CHANCE;
  }
  const { lambda, k } = CHANCE[kind];
  const expected = k * among * Math.exp(-lambda * by.score);
  if (expected > 1) return false;
  // (one order for both, whichever is named first)
  const turned = first.length > second.length || (first.length === second.length && first.join(" ") > second.join(" "));
  const [a, b] = turned ? [second, first] : [first, second];
  const pairs = turned ? by.pairs.map(([i, j]): [number, number] => [j, i]) : by.pairs;
  const next = numbersFrom([...a, "|", ...b]);
  const drawn = (one: readonly string[], two: readonly string[]) => {
    work.drawn += one.length * two.length;
    return alignedScore(kind, one, two);
  };
  const [from, to] = denseStretch(a, b, pairs);
  const its = pairs.slice(from, to).reduce((s, [i, j]) => s + score(kind, a[i], b[j]), 0);
  if (to - from >= STRETCH_FROM && to - from < Math.min(STRETCH, shorter / 2) && its >= by.score / 2) {
    const rest = (letters: readonly string[], side: 0 | 1) => letters.filter((_, i) => i < pairs[from][side] || i > pairs[to - 1][side]).slice(0, 2 * PIECE);
    const [x, y] = [rest(a, 0), rest(b, 1)];
    const every = [x.map((_, i) => i)];
    if (chanceOf(alignedScore(kind, x, y), 1, () => drawn(shuffled(x, every, next), y)) > BY_CHANCE) return false;
  }
  if (plainly && expected <= BY_CHANCE) return true;
  if (shorter < SHUFFLED_FROM && kind === "protein") return false;
  const piece = (letters: readonly string[], side: 0 | 1) => {
    const middle = Math.round((pairs[0][side] + pairs[n - 1][side]) / 2);
    const start = Math.max(0, Math.min(letters.length - PIECE, middle - PIECE / 2));
    return letters.slice(start, start + PIECE);
  };
  const [x, y] = [piece(a, 0), piece(b, 1)];
  // (the longer one's further length: so many more places to begin at)
  const further = Math.log(Math.max(1, b.length / y.length / (a.length / x.length))) / lambda;
  const ways: ((place: number) => number)[] = [() => 0, (i) => Math.floor(i / WINDOW), ...[...new Set([...PERIODS, periodOf(kind, x), periodOf(kind, y)])].filter((p) => p).map((p) => (i: number) => i % p)];
  return ways.every((way) => {
    const [one, two] = [grouped(x.length, way), grouped(y.length, way)];
    const draw = () => (next() < 0.5 ? drawn(shuffled(x, one, next), y) : drawn(x, shuffled(y, two, next)));
    return chanceOf(by.score - further, a.length / x.length, draw) * compared <= BY_CHANCE;
  });
}
