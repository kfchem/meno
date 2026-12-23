/**
 * What two sequences aligned (./align) say of whether their chains go together (docs/WORKSPACE.md, *Superposition*), for the chains of two PDB
 * entries to be laid on each other by (./chainsOnto): that they are related ("sure"), being more alike than chance makes two such
 * sequences, and not by a repeat or a tag; that they are alike only where they repeat themselves ("repeats"), or only at their ends ("ends");
 * that they are so short that chance makes as much alike ("short"); or nothing.
 *
 * - **Chance** is measured on the sequences themselves: one of the two is put in another order and aligned with the other again, over and
 *   over, and how the scores spread (E. J. Gumbel's extreme value distribution, by their mean and their standard deviation) says how
 *   often one as good would come (W. M. Fitch, J. Mol. Biol. 163, 171 (1983); S. F. Altschul and B. W. Erickson, Mol. Biol. Evol. 2, 526 (1985)).
 *   Whatever makes unrelated chains alike must stay in the shuffled one, or it is taken for kinship: what it is made of - a membrane
 *   protein's few kinds of residue -, which part of it is made of what - each window of ten put in order by itself, as W. R. Pearson and
 *   D. J. Lipman's (Proc. Natl. Acad. Sci. USA 85, 2444 (1988)) -, and what comes back in it, residues changing places only with those of the
 *   same phase - a coiled coil's sevens, collagen's threes, a strand's twos -, and within windows of 28, for a chain may be one in a part of
 *   it only; which of it is greasy - within the same windows, residues changing places only with those as greasy: a helix bundle's order -; and
 *   so by any other period it repeats itself by, in the part where it does. The two are more alike than chance where it gives less than one
 *   in a hundred by each of these (`BY_CHANCE`).
 * - **Not by repeats**: the residues in stretches that repeat themselves or are of few kinds (./repeatedStretches) are put aside, and what is
 *   left must be more alike than chance by itself. Two coiled coils have a heptad in common, whatever else they have or have not.
 * - **Nor by a tag**: a stretch in common at an end of both chains, or one at each end, is put aside as well (`taggedAlike`), and what is
 *   left, too short to be shuffled between two tags, is asked place by place; and where one stretch anywhere gives half of the score or
 *   more, of `STRETCH_FROM` residues to `STRETCH`, and is less than half of the shorter chain, the rest must be more alike than chance too.
 * - **One chain in two entries**, a few of its residues changed or unseen (`NEARLY`): more of the same than places of one phase have by
 *   chance. That goes for a repeat as well: a coiled coil on its own mutant is one.
 * - **Short chains** have too few residues to shuffle: of those there must be more the same, place by place, than two unrelated chains have,
 *   or two unrelated heptad helices where they may be parts of these; the share that only the second kind has is "short" as well.
 * - **Short nucleic acids**, of four letters: a run of the same letters too long to be there by chance; or, place by place, more of the
 *   same than chance gives (`samePlaces`). A strand that is its own partner in a duplex counts each pair of its bases once.
 *
 * The orders are drawn from numbers that follow from the sequences, so that two chains always get one answer, whichever is named first. Pure.
 */
import { alignedScore, CHANCE, score, UNTOLD, type Alignment, type ChainKind } from "./align";
import { GREASY, likeHeptads, repeatedIn } from "./repeatedStretches";

/** How often chance may give two chains as much alike, at the most, for them to be paired by their sequences. */
export const BY_CHANCE = 0.01;
/** Under so many residues nothing is said of two chains that are not one and the same. Five of them wholly in the other are no chance: a run of five given ones comes once in 3.2 million places, and the largest entry has twelve thousand; five nucleotides, once in a thousand, may be. */
const WHOLE = 5;
/** The least part of the shorter chain an alignment must pair: with no cost at the ends, a few residues alike by chance where two unrelated chains overlap would do otherwise. (A part in common at the end of one chain and the start of the other may be less, where it is plainly the same: `STRETCH` residues of it and `plainlyAlike`.) */
export const LEAST_PAIRED = 0.5;
/** So much of the shorter chain paired, and so much of that the same, is one chain in two entries, some of its residues changed or unseen - unless chance makes that of what both repeat. */
const NEARLY = 0.9;
/** Under so many residues in the shorter chain it is not shuffled: too few of one phase to change places. */
const SHUFFLED_FROM = 30;
/** Nucleotides: under so many in the shorter, one run of the same letters is asked for. */
const NUCLEOTIDES_SHUFFLED_FROM = 20;
/** The lengths from which, and under which, one stretch in common cannot alone make two chains alike, unless it is half of the shorter: a purification tag is six histidines at the least, and with a protease's site and a linker up to about thirty residues. */
const STRETCH_FROM = 6;
const STRETCH = 35;
/** Such a stretch is at an end with so few residues before it, or after. */
const NEAR_AN_END = 10;
/** Tags at both ends together: the most an expression vector in common use gives is 34 residues before a protein and 13 after it. */
const BOTH_ENDS = 50;
/** How many orders are drawn of each kind; and the first so many, after which what is plain either way is not drawn further. */
const DRAWS = 60;
const FIRST_DRAWS = 12;
const PLAINLY = 1e-6;
const PLAINLY_NOT = 0.2;
/** Chains are shuffled by pieces of so many residues; what chance makes of the whole is taken to grow as their length: more than it does where it is not one kind of residue that makes them alike. */
const PIECE = 300;
/** The windows within which residues change places; and the periods, beside the chains' own, those of one phase within windows of four of these or of four heptads. */
const WINDOW = 10;
const PERIODS = [7, 3, 2];
const HOLDS = 28;
/** How often chance may give a chain its own repeat, at the most. One missed makes two chains of it kin, and one too many costs little. */
const REPEATS_BY_CHANCE = 0.1;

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

/** A strand in another order of its runs of one letter, each run kept whole: guanines come in threes and fours. */
function runsShuffled(letters: readonly string[], next: () => number): string[] {
  const runs = letters.reduce<string[][]>((s, x) => (s.length && s[s.length - 1][0] === x ? s[s.length - 1].push(x) : s.push([x]), s), []);
  const told = runs.flatMap((r, i) => (r[0] === UNTOLD ? [] : [i]));
  for (let i = told.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [runs[told[i]], runs[told[j]]] = [runs[told[j]], runs[told[i]]];
  }
  return runs.flat();
}

/** The places of a chain of `n` in groups, by what each place is put to. */
function grouped(n: number, by: (place: number) => number): number[][] {
  const out: number[][] = [];
  for (let k = 0; k < n; k++) (out[by(k)] ??= []).push(k);
  return out.filter((places) => places);
}

/** The period a chain repeats itself by, if chance would not give it, and the part of it that does: how far on it is most like itself, over a stretch without a gap; where that is under four times as long, by a half or a third of it, if it is as much alike by that: the period of two repeats is a period too. Null where it does not. */
function repeatOf(kind: ChainKind, letters: readonly string[]): { period: number; from: number; to: number } | null {
  const { lambda, k } = CHANCE[kind];
  const by = [{ period: 0, from: 0, to: 0, sum: 0 }];
  for (let period = 1; period <= letters.length / 2; period++) {
    const best = { period, from: 0, to: 0, sum: 0 };
    for (let [i, from, sum] = [period, 0, 0]; i < letters.length; i++) {
      if (sum <= 0) [sum, from] = [0, i - period];
      sum += score(kind, letters[i], letters[i - period]);
      if (sum > best.sum) Object.assign(best, { from, to: i + 1, sum });
    }
    by.push(best);
  }
  const best = by.reduce((x, y) => (y.sum > x.sum ? y : x));
  if (k * letters.length ** 2 * Math.exp(-lambda * best.sum) > REPEATS_BY_CHANCE) return null;
  const few = best.to - best.from < 4 * best.period;
  return (few && [3, 2].map((parts) => by[best.period / parts]).find((x) => x && x.sum >= best.sum / 2)) || best;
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

/** How often two residues of one chain are the same; those of one phase, where it has a period. */
function sameWithin(letters: readonly string[], period = 1): number {
  const told = grouped(letters.length, (i) => i % period).map((places) => places.map((i) => letters[i]).filter((x) => x !== UNTOLD));
  const all = told.reduce((s, some) => s + some.length, 0);
  return told.reduce((s, some) => {
    const each = [...some.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>()).values()];
    return some.length < 2 ? s : s + ((some.length / all) * each.reduce((t, k) => t + k * (k - 1), 0)) / (some.length * (some.length - 1));
  }, 0);
}

/** How often two residues, one of each chain, are the same by chance: as often as two of four nucleotides, or of the amino acids as nature has them; and more where the chains are of few kinds, as often as two residues of one chain are. */
const sameByChance = (kind: ChainKind, a: readonly string[], b: readonly string[]): number => Math.max(kind === "nucleic" ? 0.25 : 0.06, Math.sqrt(sameWithin(a) * sameWithin(b)));

/** The same of two chains of repeats that lie in one phase: a coiled coil's sevens, collagen's threes, their own. */
const sameInPhase = (kind: ChainKind, a: readonly string[], b: readonly string[]): number =>
  Math.max(sameByChance(kind, a, b), ...[7, 3, repeatOf(kind, a)?.period ?? 0, repeatOf(kind, b)?.period ?? 0].filter((p) => p && 4 * p <= Math.min(a.length, b.length)).map((p) => Math.sqrt(sameWithin(a, p) * sameWithin(b, p))));

/** How often chance gives `same` or more of `n` pairs alike, each as often as `p` (the binomial distribution). */
function soMany(same: number, n: number, p: number): number {
  if (p >= 1) return 1;
  // (from the logarithm: of many pairs, the first is under the least number there is)
  let [each, sum] = [n * Math.log(1 - p), 0];
  for (let k = 0; k <= n; k++) {
    if (k >= same) sum += Math.exp(each);
    each += Math.log(((n - k) / (k + 1)) * (p / (1 - p)));
  }
  return Math.min(1, sum);
}

const PARTNER: Record<string, string> = { A: "T", T: "A", G: "C", C: "G" };
/** Whether a strand is its own partner: read backwards, each base the one its own pairs with. */
const ownPartner = (letters: readonly string[]) => letters.every((x, k) => PARTNER[x] === letters[letters.length - 1 - k]);

/** How often chance gives as many of the same residues at places paired one by one, without a search (the binomial distribution); of two strands each its own partner in a duplex, wholly paired, the pairs of bases counted. */
export function samePlaces(kind: ChainKind, a: readonly string[], b: readonly string[], pairs: readonly (readonly [number, number])[], p = sameByChance(kind, a, b)): number {
  const same = pairs.filter(([i, j]) => a[i] === b[j]).length;
  const halved = kind === "nucleic" && pairs.length === a.length && a.length === b.length && ownPartner(a) && ownPartner(b) ? 2 : 1;
  return soMany(same / halved, pairs.length / halved, p);
}

/** How often chance gives two short strands as long a run of the same letters, which can begin at so many places in each, or as many at the same places: the less often of the two. */
function strandsByChance(a: readonly string[], b: readonly string[]): number {
  const run = longestRun(a, b);
  // (C and G by turns are the same at every second place, or at none: halfway between that and what they are made of)
  const p = Math.max(sameByChance("nucleic", a, b), Math.sqrt(((sameWithin(a) + sameWithin(a, 2)) * (sameWithin(b) + sameWithin(b, 2))) / 4));
  const byRun = (a.length - run + 1) * (b.length - run + 1) * p ** run;
  return a.length === b.length ? Math.min(byRun, samePlaces("nucleic", a, b, a.map((_, k) => [k, k] as const), p)) : byRun;
}

/** Of an alignment's pairs, the stretch without a gap that holds the most of the same residues, those that differ in it taken off: from which pair, and to before which. */
function denseStretch(a: readonly string[], b: readonly string[], pairs: Alignment["pairs"]): [number, number] {
  let [sum, start, best] = [0, 0, 0];
  let out: [number, number] = [0, 0];
  pairs.forEach(([i, j], k) => {
    if (k && (i !== pairs[k - 1][0] + 1 || j !== pairs[k - 1][1] + 1)) sum = 0;
    if (sum <= 0) [sum, start] = [0, k];
    if (a[i] !== UNTOLD && b[j] !== UNTOLD) sum += a[i] === b[j] ? 1 : -3;
    if (sum > best) [best, out] = [sum, [start, k + 1]];
  });
  return out;
}

/** Which residues of two chains are of stretches in common at the ends of both that are short enough to be tags: at the start, at the end, or both. None, where under `WHOLE` residues would be left beside them, or the two are longer than tags are together. */
function taggedAlike(a: readonly string[], b: readonly string[], pairs: Alignment["pairs"]): [boolean[], boolean[]] {
  // (from each pair near the end, as far as the stretch holds the more of the same residues, without a gap)
  const atEnd = (step: 1 | -1): Alignment["pairs"] => {
    const [those, last] = step === 1 ? [pairs, null] : [[...pairs].reverse(), [a.length - 1, b.length - 1]];
    const inside = ([i, j]: readonly [number, number]) => Math.max(last ? last[0] - i : i, last ? last[1] - j : j);
    let [most, out]: [number, Alignment["pairs"]] = [0, []];
    for (let k = 0; k < those.length && inside(those[k]) < NEAR_AN_END; k++) {
      for (let [to, sum] = [k, 0]; to < those.length && (to === k || (sum > 0 && those[to][0] === those[to - 1][0] + step && those[to][1] === those[to - 1][1] + step)); to++) {
        sum += a[those[to][0]] === b[those[to][1]] ? 1 : -3;
        if (sum > most) [most, out] = [sum, those.slice(k, to + 1)];
      }
    }
    return out.length >= STRETCH_FROM && out.length < STRETCH ? out : [];
  };
  const tags = [...atEnd(1), ...atEnd(-1)];
  const out: [boolean[], boolean[]] = [a.map(() => false), b.map(() => false)];
  if (tags.length < BOTH_ENDS && tags.length <= Math.min(a.length, b.length) - WHOLE) for (const [i, j] of tags) out[0][i] = out[1][j] = true;
  return out;
}

/** The least share of the same residues that unrelated chains of `n` do not reach: of two heptad helices drawn as coiled coils are made, 36 in 100 are the same, and 99 in 100 such pairs stay under 71 % at 14 residues, 62 at 21, 57 at 28, 58 at 33 and 55 at 40; this is as much or more, and at any length 60: of two coiled coils made of few kinds of residues, 53 in 100 are. */
const plainlyAlike = (n: number) => Math.max(0.6, IN_HEPTADS + 1.35 / Math.sqrt(n));
/** Two residues of two unrelated heptad helices, one place in the heptad: the same so often; and of two made of four kinds of residue. */
const IN_HEPTADS = 0.36;
const IN_HEPTADS_OF_FEW = 0.53;
/** Such are taken to be those of which two residues of one chain are the same as often as this: of any peptide of ten, one in thirty is. */
const FEW_KINDS = 0.15;
/** Two residues at one place that is not chosen, of any two chains: the same by chance less often than this. */
const AT_A_PLACE = 0.15;

/**
 * What two chains' sequences say of them: that they are related (`sure`); that they are alike, and only where they repeat themselves, as unrelated
 * ones are too (`repeats`), or at their ends, as two that carry one tag are (`ends`); or that chance makes as much alike of chains so short (`short`).
 */
export type Kinship = "sure" | "repeats" | "ends" | "short";

/** Two sequences aligned, some of their residues untold, and what the pairs of the others score. */
type Aligned = { a: readonly string[]; b: readonly string[]; pairs: Alignment["pairs"]; score: number };

/** How often chance gives such a score, by the residues' own statistics (./align `CHANCE`), before what these two chains are made of is asked. */
const expected = (kind: ChainKind, reached: number, among: number) => CHANCE[kind].k * among * Math.exp(-CHANCE[kind].lambda * reached);

/** Whether two sequences are more alike than chance makes them, by the residues told (the header says how). */
function alike(kind: ChainKind, { a, b, pairs, score: reached }: Aligned, among: number, compared: number, work: { drawn: number }): boolean {
  const told = pairs.filter(([i, j]) => a[i] !== UNTOLD && b[j] !== UNTOLD);
  const n = told.length;
  const [ofA, ofB] = [a, b].map((x) => x.filter((l) => l !== UNTOLD).length);
  const shorter = Math.min(ofA, ofB);
  if (n < WHOLE) return false;
  if (kind === "nucleic" && shorter < NUCLEOTIDES_SHUFFLED_FROM) {
    // (they are looked at in two ways: by a run, and by most of the places the same)
    return ofA === a.length && ofB === b.length && 2 * strandsByChance(a, b) * compared <= BY_CHANCE;
  }
  const { lambda } = CHANCE[kind];
  const next = numbersFrom([...a, "|", ...b]);
  const drawn = (one: readonly string[], two: readonly string[]) => {
    work.drawn += one.length * two.length;
    return alignedScore(kind, one, two);
  };
  const [from, to] = denseStretch(a, b, pairs);
  const its = pairs.slice(from, to).reduce((s, [i, j]) => s + score(kind, a[i], b[j]), 0);
  if (to - from >= STRETCH_FROM && to - from < Math.min(STRETCH, shorter / 2) && its >= reached / 2) {
    const rest = (letters: readonly string[], side: 0 | 1) => letters.filter((_, i) => i < pairs[from][side] || i > pairs[to - 1][side]).slice(0, 2 * PIECE);
    const [x, y] = [rest(a, 0), rest(b, 1)];
    const every = [x.map((_, i) => i)];
    if (chanceOf(alignedScore(kind, x, y), 1, () => drawn(shuffled(x, every, next), y)) > BY_CHANCE) return false;
  }
  if (kind === "protein") {
    if (shorter < SHUFFLED_FROM) return ofA === a.length && ofB === b.length && shortByChance(a, b, pairs) * compared <= BY_CHANCE;
    if (told.filter(([i, j]) => a[i] === b[j]).length >= plainlyAlike(n) * n && expected(kind, reached, among) <= BY_CHANCE) return true;
  }
  const [x, y] = [pieceOf(a, told.map(([i]) => i)), pieceOf(b, told.map(([, j]) => j))];
  // (the longer one's further length: so many more places to begin at)
  const [scale, other] = [ofA / x.told, ofB / y.told];
  const further = Math.log(Math.max(1, other / scale)) / lambda;
  const byWindow = (i: number) => Math.floor(i / WINDOW);
  const inPhase = (p: number) => {
    const within = Math.max(HOLDS, 4 * p);
    return (i: number) => Math.floor(i / within) * p + ((i % within) % p);
  };
  // (where a chain repeats itself, by its phase; beside that, by windows)
  const own = [x, y].map(({ letters }) => repeatOf(kind, letters));
  const inPart = own.map((repeat, side) => {
    if (!repeat) return byWindow;
    const phase = inPhase(repeat.period);
    return (i: number) => (i >= repeat.from && i < repeat.to ? [x, y][side].letters.length + phase(i - repeat.from) : byWindow(i));
  });
  const periods = [...new Set([...PERIODS, ...own.flatMap((repeat) => (repeat ? [repeat.period] : []))])];
  // (what is greasy stays greasy: where in a chain its membrane's helices are, and the side of a helix it buries)
  const greasy = [x, y].map(({ letters }) => (i: number) => 2 * Math.floor(i / HOLDS) + (GREASY.has(letters[i]) ? 1 : 0));
  const ways = [[byWindow, byWindow], ...(kind === "protein" ? [greasy] : []), ...periods.map((p) => [inPhase(p), inPhase(p)]), [() => 0, () => 0], ...(own.some((repeat) => repeat) ? [inPart] : [])];
  const orders = ways.map((way) => {
    const [one, two] = [x.letters, y.letters].map((letters, side) => grouped(letters.length, way[side]).map((places) => places.filter((i) => letters[i] !== UNTOLD)));
    return [() => shuffled(x.letters, one, next), () => shuffled(y.letters, two, next)] as const;
  });
  if (kind === "nucleic") orders.push([() => runsShuffled(x.letters, next), () => runsShuffled(y.letters, next)]);
  return orders.every(([one, two]) => chanceOf(reached - further, scale, () => (next() < 0.5 ? drawn(one(), y.letters) : drawn(x.letters, two()))) * compared <= BY_CHANCE);
}

/** In how many ways the gaps in a pairing can be set: each at any pair, as long as it is or less, in either chain. */
const waysOfGaps = (pairs: Alignment["pairs"]): number => pairs.reduce((s, [i, j], k) => (k ? s * Math.max(1, 2 * pairs.length * Math.abs(i - pairs[k - 1][0] - (j - pairs[k - 1][1]))) : s), 1);

/**
 * How often chance gives as many of the same residues to a few pairs, too few to be shuffled, laid in one way (the binomial
 * distribution). One in twelve is the same by chance, or as many as in what they are made of; `AT_A_PLACE` is on the safe side. Where both may be a
 * part of a heptad helix, too short to be told as one, it is as many as in two of these.
 */
function chanceAtPlaces(a: readonly string[], b: readonly string[], pairs: Alignment["pairs"]): number {
  if (pairs.length < WHOLE) return 1;
  const [x, y] = [pairs.map(([i]) => a[i]), pairs.map(([, j]) => b[j])];
  const same = sameByChance("protein", x, y);
  const helices = same >= FEW_KINDS ? IN_HEPTADS_OF_FEW : likeHeptads(x) && likeHeptads(y) ? IN_HEPTADS : 0;
  return soMany(x.filter((l, k) => l === y[k]).length, x.length, Math.max(AT_A_PLACE, same, helices));
}

/** The same of two short chains, over every way of laying one along the other that pairs so many residues, and of setting the gaps. */
function shortByChance(a: readonly string[], b: readonly string[], pairs: Alignment["pairs"]): number {
  const same = pairs.filter(([i, j]) => a[i] === b[j]).length;
  return (a.length + b.length - 2 * same + 1) * waysOfGaps(pairs) * chanceAtPlaces(a, b, pairs);
}

/** Of a sequence, `PIECE` residues around the middle of the places given; of those untold, no more than `WINDOW` in a row. */
function pieceOf(letters: readonly string[], places: readonly number[]): { letters: string[]; told: number } {
  let row = 0;
  const kept = letters.flatMap((l, i) => ((row = l === UNTOLD ? row + 1 : 0) <= WINDOW ? [i] : []));
  const middle = places[places.length >> 1];
  const at = kept.findIndex((i) => i >= middle);
  const start = Math.max(0, Math.min(kept.length - PIECE, at - PIECE / 2));
  const piece = kept.slice(start, start + PIECE).map((i) => letters[i]);
  return { letters: piece, told: piece.filter((l) => l !== UNTOLD).length };
}

/**
 * What two sequences, aligned, say of whether their chains go together (the header says how): null, nothing. `among`, how many ways two
 * residues of all the chains compared can be put together, and `compared`, how many pairs of sequences are: of many, one is alike by
 * chance. `work.drawn` is told how many places of alignments were gone through for it.
 */
export function akin(kind: ChainKind, first: readonly string[], second: readonly string[], by: Alignment, among = first.length * second.length, compared = 1, work = { drawn: 0 }): Kinship | null {
  const n = by.pairs.length;
  const shorter = Math.min(first.length, second.length);
  const gaps = waysOfGaps(by.pairs);
  const whole = by.identical === n && n === shorter && gaps === 1;
  if (whole && first.length === second.length) return "sure";
  if (n < WHOLE) return null;
  // (so many places in the longer ones to begin at, and beside this the ways below)
  if ((whole || kind === "nucleic" || shorter >= SHUFFLED_FROM) && n >= NEARLY * shorter && by.identical >= NEARLY * n && 2 * (among / shorter) * gaps * soMany(by.identical, n, sameInPhase(kind, first, second)) <= BY_CHANCE) return "sure";
  if (n < LEAST_PAIRED * shorter && !(n >= STRETCH && by.identical >= plainlyAlike(n) * n)) return null;
  if ((kind === "protein" || shorter >= NUCLEOTIDES_SHUFFLED_FROM) && expected(kind, by.score, among) > 1) return whole ? "short" : null;
  // (one order for both, whichever is named first)
  const turned = first.length > second.length || (first.length === second.length && first.join(" ") > second.join(" "));
  const [a, b] = turned ? [second, first] : [first, second];
  const pairs = turned ? by.pairs.map(([i, j]): [number, number] => [j, i]) : by.pairs;
  /** The two with the residues marked untold; and whether they are still alike. */
  const alikeWithout = (marked: readonly (readonly boolean[])[]) => {
    const untold = pairs.filter(([i, j]) => marked[0][i] || marked[1][j]);
    const [x, y] = untold.length ? [a, b].map((letters, side) => letters.map((l, i) => (marked[side][i] ? UNTOLD : l))) : [a, b];
    return alike(kind, { a: x, b: y, pairs, score: by.score - untold.reduce((s, [i, j]) => s + score(kind, a[i], b[j]), 0) }, among, compared, work);
  };
  const none = [a, b].map((x) => x.map(() => false));
  const tags = kind === "protein" ? taggedAlike(a, b, pairs) : none;
  const repeats = [repeatedIn(kind, a), repeatedIn(kind, b)];
  const either = tags.map((some, side) => some.map((x, i) => x || repeats[side][i]));
  const repeating = repeats.some((some) => some.includes(true));
  if (alikeWithout(either) && (!repeating || alikeWithout(none))) return "sure";
  // (what lies between two ends that are alike has one place to be laid at, but for gaps)
  const between = pairs.filter(([i, j]) => !either[0][i] && !either[1][j]);
  if (tags[0].includes(true) && waysOfGaps(between) * chanceAtPlaces(a, b, between) * compared <= BY_CHANCE) return "sure";
  if (pairs.some(([i, j]) => repeats[0][i] || repeats[1][j]) && (whole || alikeWithout(tags))) return "repeats";
  if (whole || (kind === "nucleic" && shorter < NUCLEOTIDES_SHUFFLED_FROM && strandsByChance(a, b) * compared <= BY_CHANCE)) return "short";
  if (kind === "nucleic") return null;
  const plainly = by.identical >= plainlyAlike(n) * n && expected(kind, by.score, among) <= BY_CHANCE;
  if (shorter >= SHUFFLED_FROM) return tags[0].includes(true) && plainly && alikeWithout(none) ? "ends" : null;
  return !plainly ? null : tags[0].includes(true) ? "ends" : "short";
}
