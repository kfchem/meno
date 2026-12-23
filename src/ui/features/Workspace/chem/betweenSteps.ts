/**
 * Which step a structure drawn between two arrows is of, as the atoms on the page say it (docs/ATOM-MAPPING.md, *Beside the page's
 * other arrows*): in A -> B + X -> C, X is what the first step made beside B, or what the second needs beside it. Its heavy atoms are
 * counted, as drawn: what the first step had and B does not hold; what C holds and B does not bring. Pure, and only of what is drawn:
 * a reagent in words has no atoms here, and an O may come from water or air drawn nowhere.
 */
import { labelsDrawnOut } from "./identityOf";
import type { Model } from "../store/types";

/** How many of each element a structure has, its hydrogens left out. */
export type HeavyAtoms = ReadonlyMap<string, number>;

const HYDROGEN = new Set(["H", "D", "T"]);

/** A structure's heavy atoms, its labels drawn out (OMe, Ph, Boc); a label that stands for no atoms (R) counted as it is written. */
export function heavyAtoms(part: Model): HeavyAtoms {
  const out = new Map<string, number>();
  for (const { el } of labelsDrawnOut(part).atoms) if (!HYDROGEN.has(el)) out.set(el, (out.get(el) ?? 0) + 1);
  return out;
}

/** Several structures' heavy atoms together. */
export function together(...of: readonly HeavyAtoms[]): HeavyAtoms {
  const out = new Map<string, number>();
  for (const one of of) for (const [el, n] of one) out.set(el, (out.get(el) ?? 0) + n);
  return out;
}

/** How much of a structure the atoms `from` could make: 1 for all of it. */
export function shareOf(structure: HeavyAtoms, from: HeavyAtoms): number {
  let all = 0;
  let had = 0;
  for (const [el, n] of structure) {
    all += n;
    had += Math.min(n, from.get(el) ?? 0);
  }
  return all ? had / all : 0;
}

const has = (of: HeavyAtoms, el: string) => of.get(el) ?? 0;
/** Whether two structures have the very same atoms. */
export const alike = (p: HeavyAtoms, q: HeavyAtoms): boolean => p.size === q.size && [...p].every(([el, n]) => has(q, el) === n);

/** The two steps a structure stands between: what is drawn of each, and `main`, the structure that goes on from the one to the next. */
export type Steps = {
  /** What stands before the first step's arrow, and what is drawn over it: each by itself. */
  from: readonly HeavyAtoms[];
  over: readonly HeavyAtoms[];
  main: HeavyAtoms;
  /** What stands before the next step's arrow beside `main`, and what is written over it. */
  beside: HeavyAtoms;
  overNext: HeavyAtoms;
  /** What the next step gives; null where nothing is drawn after it. */
  gives: HeavyAtoms | null;
};

/**
 * Which step `x` is of, standing between two arrows beside `main`:
 * - `made`: the first step made it. What went into that step has its atoms over and above `main`'s, and the next does not need them - or
 *   they are all that the first step had over, to a water, and not all that the next one needs. Never one with the very atoms of a
 *   structure that went in: that is the same again, for the next step.
 * - `starts`: the next step starts from it. The first had no atoms to make it of, and what the next gives has atoms like its.
 * - `either`: the first could have made it and the next needs it; or the first made `main` of atoms that are not drawn, and so perhaps
 *   this too: the drawing does not say.
 * - `neither`: the first could not have made it, and the next does not need it: a reagent, as it stands before the next arrow.
 */
export function stepOf(x: HeavyAtoms, { from, over, main, beside, overNext, gives }: Steps): "made" | "starts" | "either" | "neither" {
  // (hydrogen alone: no atom counted here says anything of it)
  if (!x.size) return "either";
  const row = together(...from);
  const all = together(row, ...over);
  const others = [...new Set([x, all, main, gives ?? new Map<string, number>()].flatMap((of) => [...of.keys()]))].filter((el) => el !== "O");
  // (told by its atoms other than O, where it has any)
  const water = [...x.keys()].every((el) => el === "O");
  const told = water ? ["O"] : others.filter((el) => x.has(el));
  const covers = (had: HeavyAtoms) => told.every((el) => has(had, el) - has(main, el) >= has(x, el));
  const balanced = [row, all].some((had) => {
    const o = has(had, "O") - has(main, "O") - has(x, "O");
    return others.every((el) => has(had, el) - has(main, el) === has(x, el)) && (o === 0 || o === -1);
  });
  // (what is written over the next arrow may bring what it needs, or may be only its solvent)
  const needs = (el: string, also?: HeavyAtoms) => (gives ? Math.max(0, has(gives, el) - has(main, el) - has(beside, el) - (also ? has(also, el) : 0)) : 0);
  // (a water taken up shows where the next step has lost atoms, gained none, and has as many O: an ester's hydrolysis)
  const takesWater = water && !!gives && has(gives, "O") >= has(main, "O") && others.every((el) => has(gives, el) <= has(main, el)) && others.some((el) => has(gives, el) < has(main, el));
  const needed = takesWater || told.some((el) => needs(el) > 0);
  // (`main` made of more than stood before the arrow, of what is over it or in words: an O may have come with that)
  const more = others.some((el) => has(main, el) > has(row, el));
  if (![...from, ...over].some((one) => alike(one, x)) && covers(all)) {
    // (an O of a solvent makes no water)
    if (!needed) return water && !balanced && !covers(row) ? "either" : "made";
    // (its like only in what is written over the arrow, a solvent's N or C: the next step's need says more)
    if (!balanced && !covers(row)) return water && more ? "either" : "starts";
    return balanced && [...others, ...told].some((el) => needs(el, overNext) > has(x, el)) ? "made" : "either";
  }
  // (an O may come from the air, or from what is in words; and so may all of it, where what went on holds atoms drawn nowhere)
  const unseen = others.some((el) => has(main, el) > has(all, el));
  if (needed) return water && more ? "either" : "starts";
  return water || unseen ? "either" : "neither";
}
