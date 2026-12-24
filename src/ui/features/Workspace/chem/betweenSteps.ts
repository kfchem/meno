/**
 * Which step a structure drawn between two arrows is of, as far as the atoms on the page say it (docs/ATOM-MAPPING.md, *Beside the
 * page's other arrows*): in A -> B + X -> C, X is what the first step made beside B, or what the second needs beside it. The heavy
 * atoms drawn are counted. Pure, and only of what is drawn: a reagent in words has no atoms here, so most of what it leaves cannot be
 * told from what the next step is given - that is `either`, to be said, and never settled here.
 */
import { metal } from "../../../../lib/chem/perception/elements";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { labelsDrawnOut } from "./identityOf";
import { formulaRead } from "./nameLookup";
import type { Model } from "../store/types";

/** How many of each element a structure has, its hydrogens left out. */
export type HeavyAtoms = ReadonlyMap<string, number>;

const HYDROGEN = new Set(["H", "D", "T"]);

/** A structure's heavy atoms, its labels drawn out (OMe, Ph, Boc) or read as a formula (CO2, N2); a label that stands for no atoms (R) counted as it is written. */
export function heavyAtoms(part: Model): HeavyAtoms {
  const out = new Map<string, number>();
  const add = (el: string, n: number) => {
    if (!HYDROGEN.has(el)) out.set(el, (out.get(el) ?? 0) + n);
  };
  for (const { el } of labelsDrawnOut(part).atoms) {
    const formula = isElementSymbol(el) ? null : formulaRead(el);
    if (formula) for (const [of, n] of formula.counts) add(of, n);
    else add(el, 1);
  }
  return out;
}

/** Several structures' heavy atoms together. */
export function together(...of: readonly HeavyAtoms[]): HeavyAtoms {
  const out = new Map<string, number>();
  for (const one of of) for (const [el, n] of one) out.set(el, (out.get(el) ?? 0) + n);
  return out;
}

const has = (of: HeavyAtoms, el: string) => of.get(el) ?? 0;
const count = (of: HeavyAtoms) => [...of.values()].reduce((sum, n) => sum + n, 0);
/** The atoms two have in common. */
const shared = (p: HeavyAtoms, q: HeavyAtoms): HeavyAtoms => new Map([...p].map(([el, n]) => [el, Math.min(n, has(q, el))] as const).filter(([, n]) => n > 0));
/** What `of` has over and above `less`. */
const over = (of: HeavyAtoms, less: HeavyAtoms): HeavyAtoms => new Map([...of].map(([el, n]) => [el, n - has(less, el)] as const).filter(([, n]) => n > 0));

/** How much of a structure the atoms `from` could make: 1 for all of it. */
export const shareOf = (structure: HeavyAtoms, from: HeavyAtoms): number => (structure.size ? count(shared(structure, from)) / count(structure) : 0);

/** Whether two structures have the very same atoms. */
export const alike = (p: HeavyAtoms, q: HeavyAtoms): boolean => p.size === q.size && [...p].every(([el, n]) => has(q, el) === n);

/** Whether a structure's heavy atoms are oxygens alone: a water, or a hydroxide's. An O may come from the air, or from words. */
const water = (of: HeavyAtoms) => of.size > 0 && [...of.keys()].every((el) => el === "O");

/** Two steps with structures between their arrows, by the heavy atoms of what is drawn. */
export type Steps = {
  /** What stands before the first step's arrow, each by itself; `unsure`, what may be there only as the step before left it. */
  from: readonly HeavyAtoms[];
  unsure?: readonly HeavyAtoms[];
  /** What is drawn over and under the first step's arrow, and the next one's: each by itself. */
  over: readonly HeavyAtoms[];
  overNext: readonly HeavyAtoms[];
  /** What the next step gives; null where nothing is drawn after it. */
  gives: HeavyAtoms | null;
};

const HALOGENS = new Set(["F", "Cl", "Br", "I"]);
/** Whether a structure may be what takes a group off in the next step: an acid, a water, an alcohol, an amine - small, and of no other element. */
const carriesOff = (of: HeavyAtoms) => count(of) <= 7 && [...of.keys()].every((el) => el === "C" || el === "N" || el === "O" || HALOGENS.has(el));

const ALKALI = new Set(["Li", "Na", "K", "Rb", "Cs"]);
/**
 * Whether a structure is a base, a hydride, an organometallic or a metal, that a step uses up and none gives off: a metal's or a boron's,
 * with no halogen but on a metal bearing carbon (MeMgBr). `left`, what the step before had left over: a boron with oxygen, or an oxide of
 * a metal other than an alkali's, may be what became of its own (B(OH)3, MnO2), and a carboxylate, or a salt of another element, too.
 */
function usedUp(of: HeavyAtoms, left: HeavyAtoms): boolean {
  const els = [...of.keys()];
  const metals = els.filter((el) => el === "B" || metal.has(el));
  if (!metals.length || !els.every((el) => metals.includes(el) || "CNO".includes(el) || HALOGENS.has(el))) return false;
  if (els.some((el) => HALOGENS.has(el))) return has(of, "C") > 0 && !has(of, "O") && !of.has("B");
  if (has(of, "O") >= 2 && has(of, "C") >= 2) return false;
  return !has(of, "O") || !metals.some((el) => !ALKALI.has(el) && has(left, el));
}
/** Whether a structure is an alkali metal's halide: what a step leaves of a halide it started from. */
const halideOf = (of: HeavyAtoms) => (of.size === 2 && [...of.keys()].some((el) => ALKALI.has(el)) ? [...of.keys()].find((el) => HALOGENS.has(el)) : undefined);

/** Whether a structure looks like what gave a product the atoms it is `short` of: much of it, or a halogen (SOCl2, PBr3). */
const gaveTo = (one: HeavyAtoms, short: HeavyAtoms) => shareOf(one, short) >= GOES_IN || [...one.keys()].some((el) => HALOGENS.has(el) && has(short, el));
/** A structure's atoms but for its oxygens and halogens. */
const frame = (of: HeavyAtoms): HeavyAtoms => new Map([...of].filter(([el]) => el !== "O" && !HALOGENS.has(el)));
/** Whether a structure is what became of one that went in - of a reagent, or of all that the starting materials had left over: an oxygen or a halogen more or less (PPh3's oxide, a carbodiimide's urea, NBS's succinimide, a silyl ether's fluoride). */
const becameOf = (x: HeavyAtoms, of: readonly HeavyAtoms[], left: HeavyAtoms) => count(frame(x)) >= 4 && !over(frame(x), left).size && of.some((one) => alike(frame(one), frame(x)));

/** The most structures beside `main` tried in every combination for a step's balance. */
const TRIED = 6;
/** How much of a structure goes into what the next step gives, for it to be plainly that step's: MeI's C, the aryl of a boronic acid. */
const GOES_IN = 0.4;
/** How much of a structure what went in must hold, for it to look like what that step gives though another stands nearer the arrow. */
export const LIKE = 0.6;

const combinations = <T,>(of: readonly T[]): T[][] => of.slice(0, TRIED).reduce<T[][]>((all, one) => [...all, ...all.map((some) => [...some, one])], [[]]);

/**
 * Whether a step's atoms are the same before and after: every heavy atom - an O less before, an ester's or a halide's hydrolysis with its
 * water in words, but where a water is among what it gives; and one or two of a halogen more before, its acid left out (SOCl2's SO2 drawn,
 * the HCl not).
 */
function balances(before: HeavyAtoms, after: readonly HeavyAtoms[]): boolean {
  const all = together(...after);
  const o = has(before, "O") - has(all, "O");
  return (o === 0 || (o === -1 && !after.some(water))) && [...new Set([...before.keys(), ...all.keys()])].every((el) => {
    const more = has(before, el) - has(all, el);
    return el === "O" || more === 0 || (o === 0 && HALOGENS.has(el) && (more === 1 || more === 2));
  });
}

/** What may have gone into the first step, by what of the unsure did: each without what is over its arrow, and with it. */
const wentIn = ({ from, unsure = [], over: onIt }: Steps): HeavyAtoms[][] => combinations(unsure).map((some) => (onIt.length ? [together(...from, ...some), together(...from, ...some, ...onIt)] : [together(...from, ...some)]));

/**
 * Whether the first step gives `main` and the structure `rest[i]`, and none or more of the others beside it, every heavy atom told -
 * `made`, for each - and whether it is told so whatever of the unsure went in: `whole`.
 */
function madeWith(main: HeavyAtoms, rest: readonly HeavyAtoms[], steps: Steps): { made: boolean[]; whole: boolean } {
  const went = [...steps.from, ...(steps.unsure ?? []), ...steps.over];
  // (never one with the very atoms of a structure that went in: that is the same again)
  const may = rest.flatMap((x, i) => (x.size && !went.some((one) => alike(one, x)) ? [i] : []));
  const some = combinations(may).filter((of) => of.length);
  const told = wentIn(steps).map((before) => some.filter((of) => before.some((had) => balances(had, [main, ...of.map((i) => rest[i])]))));
  const made = new Set(told.flat(2));
  return { made: rest.map((_, i) => made.has(i)), whole: told.every((of) => of.length > 0) };
}

/**
 * Of the structures between two arrows, the one that goes on from the first step to the next: the first given, nearest the arrow's
 * point - or another that holds more of what went in: a by-product drawn first, the two all that the step gives, atom for atom, and the
 * other far more of what the next gives; the first with an atom that went in nowhere, and the other with none, or far more of what
 * went in; or the first a small one - the carbon monoxide or methanol the next step takes in - and the other holds far more of what
 * stood in the row itself, not over its arrow: most of its own atoms, or most of the row's. `doubt` where another looks like what the
 * step gives as much as the first does, or more.
 */
export function goesOn(between: readonly HeavyAtoms[], steps: Steps): { at: number; doubt: boolean } {
  const [first, ...rest] = between;
  const went = [...steps.from, ...(steps.unsure ?? []), ...steps.over];
  const had = together(...went);
  const held = (x: HeavyAtoms) => count(shared(x, had));
  const goesIn = (x: HeavyAtoms) => (steps.gives ? count(shared(x, steps.gives)) : held(x));
  const more = rest.map((x, i) => ({ x, at: i + 1 })).filter(({ x }) => held(x) > held(first));
  const whole = more.find(({ x, at }) => goesIn(x) >= 2 * count(first) && madeWith(x, between.filter((_, i) => i !== at), steps).made[0]);
  if (whole) return { at: whole.at, doubt: false };
  const better = more.filter(({ x }) => shareOf(x, had) > shareOf(first, had));
  // (a small one written first, of which there is as much in anything, and one with most of its atoms from the row itself, or most of
  //  the row's in it - the triflate of a phenol: not a reagent's oxide)
  const row = together(...steps.from, ...(steps.unsure ?? []));
  const ofRow = (x: HeavyAtoms) => shareOf(x, row) >= LIKE || shareOf(row, x) >= LIKE;
  const like = more.find(({ x }) => held(x) >= 2 * held(first) && (shareOf(x, had) >= LIKE || shareOf(row, x) >= LIKE));
  const inRow = like && ofRow(like.x) && count(shared(like.x, row)) >= 2 * held(first) ? like : undefined;
  const other = better.find(({ x }) => shareOf(x, had) === 1 || held(x) >= 2 * held(first)) ?? inRow;
  return { at: other?.at ?? 0, doubt: better.length > 0 || !!like };
}

/**
 * Which step each structure between two arrows beside `main` is of:
 * - `made`: the first step made it. What went in is `main` and it, heavy atom for heavy atom, and the next step neither gives atoms like
 *   its nor loses any, which it might carry off (a methanol an acetate, an acid a Boc); or it is the alkali halide of a halogen lost,
 *   what became of a reagent (`becameOf`), or a water the next step has no need of.
 * - `starts`: the next step starts from it. Much of it goes into what that step gives, and what the first had left over is not that; or
 *   the first is told whole, and it has nothing of what was left over; or it is what a step uses up, and none gives off (`usedUp`).
 * - `either`: the first could have made it, or made `main` of atoms that are not drawn, and so perhaps this too: the drawing does not
 *   say.
 * - `neither`: the first had no atoms for it, and the next gives none of it: a reagent, or what a reagent in words has left.
 */
export function stepsOf(main: HeavyAtoms, rest: readonly HeavyAtoms[], steps: Steps): ("made" | "starts" | "either" | "neither")[] {
  const { from, unsure = [], over: onIt, overNext, gives } = steps;
  // (`whole`: the first step told with one or more of these, so that it had no atoms for another)
  const { made: exact, whole } = madeWith(main, rest, steps);
  const row = together(...from, ...unsure);
  const all = together(row, ...onIt);
  // (over the arrow stand solvents and bases too, whose carbon is nobody's: one gives what much of it is, or a halogen)
  const sure = [...onIt].sort((p, q) => shareOf(q, over(main, together(...from))) - shareOf(p, over(main, together(...from)))).reduce((had, one) => (gaveTo(one, over(main, had)) ? together(had, one) : had), together(...from));
  const leftInRow = over(row, main);
  const left = over(all, main);
  // (a halogen goes to a metal or a base as well, a sodium to any acid: nothing told by them)
  const loses = !!gives && [...main.keys()].some((el) => el !== "O" && !HALOGENS.has(el) && !metal.has(el) && has(gives, el) < has(main, el));
  // (every atom of `main` drawn before it, and something drawn that changed: a step with all its reagents in words shows none)
  const went = [...from, ...unsure, ...onIt];
  const told = over(main, sure).size === 0 && (!alike(main, together(...from)) || onIt.length > 0);
  const noO = (of: HeavyAtoms) => over(of, new Map([["O", Infinity]]));
  return rest.map((x, i) => {
    // (hydrogen alone: no atom counted here says anything of it)
    if (!x.size) return "either";
    // (two the same between the steps, one made and one put in: their atoms do not say which)
    if (rest.some((y, j) => j !== i && alike(x, y))) return "either";
    if (usedUp(x, left)) return "starts";
    const beside = together(main, ...rest.filter((_, j) => j !== i && !exact[j]));
    const gained = gives ? over(gives, beside) : new Map<string, number>();
    if (exact[i]) {
      // (what the next step takes in may be drawn over its arrow: one much of which it gives, not its solvent)
      const brought = together(...overNext.filter((one) => gaveTo(noO(one), noO(gained))));
      // (and it is needed only where it makes up all that is still wanting: a step that takes in more takes it from what is not drawn)
      const wanting = over(water(x) ? gained : noO(gained), brought);
      const needed = shared(x, wanting).size > 0 && over(wanting, x).size === 0;
      return needed || (loses && carriesOff(x)) ? "either" : "made";
    }
    const halide = halideOf(x);
    if (halide && has(leftInRow, halide) && !has(gained, halide)) return "made";
    if (whole) return "starts";
    if (water(x)) {
      // (a step takes a water in for an oxygen, or to take a group or a metal off)
      if (gives && !has(gained, "O") && !loses && ![...main.keys()].some((el) => metal.has(el) && has(gives, el) < has(main, el))) return "made";
      return told && !has(left, "O") && !!gives && (has(gained, "O") > 0 || has(gives, "O") >= has(main, "O")) ? "starts" : "either";
    }
    if (gaveTo(x, gained)) {
      // (with an element that nothing drawn before the first step has - the Cl of a silyl chloride after a silyl ether is taken off)
      if (told && [...x.keys()].some((el) => isElementSymbol(el) && el !== "C" && el !== "O" && !has(all, el))) return "starts";
      const goesIn = noO(shared(x, gained));
      return goesIn.size && over(goesIn, leftInRow).size ? "starts" : "either";
    }
    if (told && [...x.keys()].every(isElementSymbol) && ![...x.keys()].some((el) => el !== "C" && has(left, el))) return "starts";
    if (becameOf(x, [...onIt, leftInRow], left) && !went.some((one) => alike(one, x))) return "made";
    return over(main, all).size || !over(noO(x), left).size ? "either" : "neither";
  });
}
