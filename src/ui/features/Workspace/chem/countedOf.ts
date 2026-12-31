/** A structure's stereoisomers by Meno's count, its AND and OR groups turned as wholes, in one answer whether it has any or none (lib/chem/isomers): what the worker is asked (./decidingWorker). */
import type { IdentityInput } from "../../../../lib/chem/identity";
import { isomersOf, isomersOfGroups, type Stereoisomer } from "../../../../lib/chem/isomers";

/** What was counted: each stereoisomer - of a structure with groups, of each way of turning them, the one as drawn first - and what is left out of the count; or that there are more ways than are tried; or why it is not counted. */
export type CountedIsomers = { isomers: Stereoisomer[]; leftOut: string[] } | { tooMany: number } | { notCounted: string };

export function countedOf(input: IdentityInput, groups: readonly (readonly number[])[]): CountedIsomers {
  if (!groups.length) {
    const found = isomersOf(input);
    return "isomers" in found ? { isomers: found.isomers, leftOut: found.leftOut } : found;
  }
  const found = isomersOfGroups(input, groups);
  return "ways" in found ? { isomers: found.ways.flatMap((w) => w.isomers), leftOut: found.leftOut } : found;
}
