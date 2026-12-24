/**
 * The stretches of a sequence that repeat themselves or are of few kinds of residues, and by which period: what makes unrelated chains alike, and
 * so is no sign by itself that two are related (./kinship; docs/WORKSPACE.md, *Superposition*). Four kinds:
 *
 * - **Of few kinds**: windows of so little information as unrelated letters seldom have, and what goes on from them with little more (J. C.
 *   Wootton and S. Federhen, Comput. Chem. 17, 149 (1993), whose windows these are): runs of one residue, linkers.
 * - **Repeated by a short period** of up to fifteen residues: where a sequence is more like itself so many residues on than chance makes it,
 *   for what it is made of - collagen's threes, a telomere's sixes, silk. Longer repeats, of twenty and more residues, are folds of
 *   their own, and what two chains of them have in common says something.
 * - **Heptads**: greasy residues at the first and the fourth place of seven, others between, over more turns than chance gives (A. D. McLachlan
 *   and M. Stewart, J. Mol. Biol. 98, 293 (1975)): coiled coils, whichever residues they are made of.
 * - **Runs of guanines**, four or more of three or longer, with one to seven nucleotides between two (J. L. Huppert and S. Balasubramanian, Nucleic
 *   Acids Res. 33, 2908 (2005)): what folds into stacked quartets; and the cytidines of the strand opposite.
 *
 * Pure.
 */
import { CHANCE, score, type ChainKind } from "./align";

/**
 * Windows of so many residues, their information in bits: at `few` or under, a window is of few kinds; and it goes on through the windows beside it
 * at `little` or under. Wootton and Federhen's own bounds for proteins, 2.2 and 2.5, mark half of a membrane helix and 3 residues in 100 of known folds; with these it
 * is 15 in 100 and 1 in 200, and a histidine tag, a linker and a run are still marked. Of nucleotides, of which there are four, one in 1000 unrelated windows of thirty
 * has as little, and one in 100 as goes on; of strands of three guanines and a loop by turns, every second.
 */
const FEW_KINDS = { protein: { window: 12, few: 1.9, little: 2.2 }, nucleic: { window: 30, few: 1.57, little: 1.71 } } as const;
/** The longest period looked for. */
const LONGEST_PERIOD = 15;
/** How often chance may mark a stretch in a chain, at the most: a wrong mark costs a pair of relatives little, one missed takes a repeat for kinship. */
const MARKED_BY_CHANCE = 0.01;

/** The stretches of places whose values add up to `least` or more, each from where its sum begins to where it is greatest, given up where it falls by as much again. */
function stretches(n: number, value: (place: number) => number, least: number, mark: (from: number, to: number) => void): void {
  let [sum, from, best, to] = [0, 0, 0, 0];
  const close = () => {
    if (best >= least) mark(from, to);
    [sum, best] = [0, 0];
  };
  for (let i = 0; i < n; i++) {
    if (sum <= 0) {
      close();
      from = i;
    }
    sum += value(i);
    if (sum > best) [best, to] = [sum, i + 1];
    else if (sum <= best - least) {
      close();
      i = Math.max(i, to);
    }
  }
  close();
}

/** Windows of few kinds of residues. */
function ofFewKinds(kind: ChainKind, letters: readonly string[], mark: (from: number, to: number) => void): void {
  const { window, few, little } = FEW_KINDS[kind];
  const bits: number[] = [];
  for (let i = 0; i + window <= letters.length; i++) {
    const count = new Map<string, number>();
    for (let k = i; k < i + window; k++) count.set(letters[k], (count.get(letters[k]) ?? 0) + 1);
    bits.push([...count.values()].reduce((s, c) => s - (c / window) * Math.log2(c / window), 0));
  }
  for (let i = 0; i < bits.length; ) {
    let [to, found] = [i, false];
    while (to < bits.length && bits[to] <= little) found = bits[to++] <= few || found;
    if (found) mark(i, to - 1 + window);
    i = Math.max(to, i + 1);
  }
}

/** Stretches more like themselves some residues on than chance makes them. */
function ofOnePeriod(kind: ChainKind, letters: readonly string[], mark: (from: number, to: number, period: number) => void): void {
  const n = letters.length;
  const count = [...letters.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())];
  // (what two of its residues score, wherever they are: more, in a chain of few kinds, than in others)
  const mean = count.reduce((s, [x, k]) => s + count.reduce((t, [y, l]) => t + k * l * score(kind, x, y), 0), 0) / n ** 2;
  const more = Math.max(0, mean - MEAN[kind]);
  const { lambda, k } = CHANCE[kind];
  const least = Math.log((k * LONGEST_PERIOD * n) / MARKED_BY_CHANCE) / lambda;
  for (let on = 1; on <= Math.min(LONGEST_PERIOD, n - 1); on++) {
    stretches(n - on, (i) => score(kind, letters[i], letters[i + on]) - more, least, (from, to) => mark(from, to + on, on));
  }
}
/** What two unrelated residues score on average, of the kinds and as often as nature has them. */
const MEAN = { protein: -0.95, nucleic: -1.75 } as const;

const RUNS = [/G{3,}(?:.{1,7}?G{3,}){3,}/g, /C{3,}(?:.{1,7}?C{3,}){3,}/g];
/** Runs of guanines, or of cytidines. */
function ofRuns(letters: readonly string[], mark: (from: number, to: number) => void): void {
  const strand = letters.map((x) => (x.length === 1 ? x : "-")).join("");
  for (const runs of RUNS) for (const found of strand.matchAll(runs)) mark(found.index, found.index + found[0].length);
}

export const GREASY: ReadonlySet<string> = new Set(["L", "I", "V", "M", "F", "Y", "W"]);
export const HEPTAD = 7;
/** At the first and the fourth place of a heptad four in five are greasy, at the others one in ten; alanine, common at both, says nothing. */
const AT_CORE = 0.8;
const BESIDE = 0.1;

/** How far each residue speaks for heptads that begin so many places on, and not for any other chain with so many greasy residues: the logarithm of how much oftener it is there. */
function asHeptad(letters: readonly string[], share: number): (first: number) => (place: number) => number {
  return (first) => (i) => {
    if (letters[i] === "A") return 0;
    const at = (i + first) % HEPTAD;
    const greasy = at === 0 || at === 3 ? AT_CORE : BESIDE;
    return GREASY.has(letters[i]) ? Math.log(greasy / share) : Math.log((1 - greasy) / (1 - share));
  };
}
const greasyShare = (letters: readonly string[]) => letters.filter((x) => GREASY.has(x)).length / Math.max(1, letters.filter((x) => x !== "A").length);
const FRAMES = Array.from({ length: HEPTAD }, (_, k) => k);

/** Stretches of heptads, and the place in its heptad of the residue each begins with. */
function ofHeptads(letters: readonly string[], mark: (from: number, to: number, first: number) => void): void {
  const value = asHeptad(letters, Math.min(0.6, Math.max(0.2, greasyShare(letters))));
  const least = Math.log((HEPTAD * 0.2 * letters.length) / MARKED_BY_CHANCE);
  for (const first of FRAMES) stretches(letters.length, value(first), least, (from, to) => mark(from, to, (from + first) % HEPTAD));
}

/** Whether a few residues may well be a part of a heptad helix, too few to be told as one: they speak more for that than for a chain of any residues, a third of which are greasy; of under two heptads, as much is enough. */
export const likeHeptads = (letters: readonly string[]): boolean =>
  FRAMES.some((first) => letters.reduce((s, _, i) => s + asHeptad(letters, 1 / 3)(first)(i), 0) > (letters.length < 2 * HEPTAD ? 0 : 1));

/** A residue's stretch that repeats itself: its `period` - 1 in one of few kinds of residues, or of runs, with no period of its own; 0 where it is in none -, and the residue's `place` in that. */
export type Repeated = { period: number; place: number };

/** For each residue of a sequence, the stretch it is in. Of two, the heptads, or else that of the shorter period; of two of heptads, which a residue too many or too few sets off from each other, the one behind. */
export function repeatedIn(kind: ChainKind, letters: readonly string[]): Repeated[] {
  const out: Repeated[] = letters.map(() => ({ period: 0, place: 0 }));
  const mark = (from: number, to: number, period: number, first = from % period) => {
    for (let i = from; i < to; i++) if (out[i].period <= 1 || period === HEPTAD) out[i] = { period, place: (i - from + first) % period };
  };
  ofFewKinds(kind, letters, (from, to) => mark(from, to, 1));
  ofOnePeriod(kind, letters, mark);
  if (kind === "protein") ofHeptads(letters, (from, to, first) => mark(from, to, HEPTAD, first));
  else ofRuns(letters, (from, to) => mark(from, to, out[from].period || 1));
  return out;
}
