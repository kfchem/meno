/**
 * A ring, a chain or a double bond bound to a metal at its middle, drawn as the same compound is by hand: a line from the metal to each of
 * its atoms in place of the one to its middle (lib/chem/perception/faceOn reads both as one). For a text that has bonds between two atoms
 * alone, a SMILES: ferrocene has the one text however it is drawn.
 */
import { metalSign } from "../../../../lib/chem/labelOnBonds";
import { metal as anyMetal } from "../../../../lib/chem/perception/elements";
import type { Bond, Model } from "../store/types";
import { readAs } from "./drawing";

/** Why a bond to the middle of several atoms has no SMILES, in a sentence's end. */
export const MIDDLE_WHY = "a bond to the middle of several atoms has a SMILES only where a metal is bound to all of them";

/**
 * `m` with each such bond as lines to its atoms, its star gone; the atoms keep their order, and the lines stand where the bond stood. Left as it is: a bond to some one of several atoms (ATTACH=ANY), one with no metal at its end, and one to an
 * atom that is not in `m`.
 */
export function linesToMiddles(m: Model): Model {
  if (!m.bonds.some((b) => b.endpoints?.length)) return m;
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  // (a metal's sign too: M, PdL2)
  const metal = (id: number) => at.has(id) && (anyMetal.has(readAs(at.get(id)!)) || metalSign(at.get(id)!.el));
  const stars = new Set<number>();
  let next = Math.min(0, ...m.bonds.map((b) => b.id)) - 1;
  const bonds = m.bonds.flatMap((b): Bond[] => {
    if (!b.endpoints?.length || b.attach === "any") return [b];
    const [star, end] = at.get(b.a)?.el === "*" ? [b.a, b.b] : [b.b, b.a];
    if (at.get(star)?.el !== "*" || !metal(end) || !b.endpoints.every((e) => at.has(e))) return [b];
    stars.add(star);
    return b.endpoints.map((e) => ({ id: next--, a: end, b: e, order: 1 }));
  });
  for (const b of bonds) for (const id of [b.a, b.b]) stars.delete(id);
  return { ...m, atoms: m.atoms.filter((a) => !stars.has(a.id)), bonds };
}

/** Whether a drawing has a bond to the middle of several atoms that `linesToMiddles` leaves. */
export const middleLeft = (m: Model): boolean => m.bonds.some((b) => b.endpoints?.length);
