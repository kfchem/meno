/** The descriptors of a drawn structure, worked out when they are first asked for; none to ask where no configuration is drawn. */
import type { IdentityInput } from "../identity";
import { cipLabels } from "./index";

export type Descriptors = { atoms: Map<number, string>; bonds: Map<number, string> };

export function descriptorsAsked(input: IdentityInput): (() => Descriptors) | undefined {
  const atoms = input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
  const bonds = input.bonds.flatMap((b, i) => (b.stereo ? [i] : []));
  if (!atoms.length && !bonds.length) return undefined;
  let made: Descriptors | undefined;
  return () => {
    if (made) return made;
    const read = cipLabels(input, { centres: atoms, bonds, axes: [], cumulated: [] });
    const said = (of: typeof read.centres) => new Map([...of].flatMap(([i, r]) => ("label" in r && typeof r.label === "string" ? [[i, r.label] as const] : [])));
    return (made = { atoms: said(read.centres), bonds: said(read.bonds) });
  };
}
