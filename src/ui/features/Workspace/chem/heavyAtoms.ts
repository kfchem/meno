import type { HeavyAtoms } from "../../../../lib/chem/betweenSteps";
import { isElementSymbol } from "../../../../lib/roles/molblock";
import { labelsDrawnOut } from "./identityOf";
import { formulaRead } from "./nameLookup";
import type { Model } from "../store/types";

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

/** Each structure's atoms as last counted, by its first atom. */
const kept = new WeakMap<object, { part: Model; atoms: HeavyAtoms }>();

/** The same, a structure counted once while its atoms and bonds are the same ones, whatever else of the page moves. */
export function heavyAtomsKept(part: Model): HeavyAtoms {
  const same = <T>(p: readonly T[], q: readonly T[]) => p.length === q.length && p.every((x, i) => x === q[i]);
  const [first] = part.atoms;
  const known = first && kept.get(first);
  if (known && same(known.part.atoms, part.atoms) && same(known.part.bonds, part.bonds)) return known.atoms;
  const atoms = heavyAtoms(part);
  if (first) kept.set(first, { part, atoms });
  return atoms;
}
