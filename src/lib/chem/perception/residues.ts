/**
 * The main chain of a peptide, as far as it is read so far: at an alpha carbon, which neighbour carries the backbone on from the one it is
 * reached by - from its N to its carbonyl carbon, from its carbonyl carbon to its N - so that the side chain branches off it. The carbonyl
 * carbon is an acid's (`isAcidCarbonyl`, ./acyls): an amide's, an ester's, an acid's. A residue is known only where its alpha carbon is
 * reached from its N or its carbonyl carbon, not from its side chain.
 */
import type { ChemGraph } from "./graph";
import { isAcidCarbonyl, type Acyls } from "./acyls";

/**
 * Where `a` is a carbon reached from `from`, the one of `among` (its other neighbours, in the order asked) that carries a peptide's
 * backbone on: from an N, the first that is an acid's carbonyl carbon; from an acid's carbonyl carbon, the first N. Null for any other.
 */
export function backboneOnward(g: ChemGraph, acyls: Acyls, a: number, from: number, among: readonly number[]): number | null {
  const el = (i: number) => g.atoms[i]?.el;
  if (el(a) !== "C") return null;
  if (el(from) === "N") return among.find((c) => isAcidCarbonyl(acyls.get(c))) ?? null;
  if (isAcidCarbonyl(acyls.get(from))) return among.find((c) => el(c) === "N") ?? null;
  return null;
}
