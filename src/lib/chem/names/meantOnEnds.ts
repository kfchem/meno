import type { IdentityInput } from "../identity";

/** Whether a phosphorus between two others of a row P-O-P has an ester's group. */
function esterBetween({ atoms, bonds }: IdentityInput): boolean {
  const near = atoms.map((_, i) => bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const over = (p: number, el: string) => near[p].filter((o) => atoms[o].el === "O" && near[o].some((x) => x !== p && atoms[x].el === el)).length;
  return atoms.some((a, p) => a.el === "P" && over(p, "P") > 1 && over(p, "C") > 0);
}

/**
 * The readings of a name in which the esters of a triphosphate are on its ends, where there are any: a group said without a place is meant there,
 * as in the rules' own "5'-(tetrahydrogen triphosphate)" (P-106.2).
 */
export function onEnds<T extends { input: IdentityInput }>(readings: T[]): T[] {
  const ends = readings.length > 1 ? readings.filter((r) => !esterBetween(r.input)) : readings;
  return ends.length ? ends : readings;
}
