/**
 * What stands inside a ring it is no part of, and what runs through one (docs/LAYOUT-2D.md, *A complex put down*): the OMs of a palladium
 * written within a phosphine's cyclohexyl, the Pd-O bond drawn over the ring's edge. Its letters may touch no line and still cannot be
 * read as they are meant. Asked by both measures a complex's drawing is picked by: ./namedWhereCrossed `liesOnItself`, ./labelsAtMetals.
 *
 * Pure: no DOM, no store.
 */
import { factsOf } from "../../../../lib/chem/perception/facts";
import { insidePolygon, segmentsCross } from "../../../../lib/layout/geometry";
import { isMetal } from "../../../../lib/layout/perceive";
import type { Model } from "../store/types";
import { readAs } from "./drawing";

type Pt = { x: number; y: number };

/** The largest ring that has nothing in it: a larger one, a macrocycle, is drawn round its metal, and round its own groups. */
export const LARGEST = 8;

/**
 * The rings of `m` nothing may stand in, by its atoms' places in it: each of at most `LARGEST` atoms, flat, with no metal in it and bound to
 * none by its face; and beside each the atoms that may, those of the rings it shares an atom with - a bridge's O seen within its cage.
 */
export function closedRings(m: Model): { ring: readonly number[]; own: ReadonlySet<number> }[] {
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  const facing = new Set(m.bonds.flatMap((b) => (b.endpoints ?? []).map((id) => at.get(id))));
  const bonds = m.bonds.filter((b) => !b.endpoints?.length).map((b) => ({ a: at.get(b.a)!, b: at.get(b.b)!, order: b.order }));
  const { rings, ringSystems } = factsOf({ atoms: m.atoms.map((a) => ({ el: readAs(a) })), bonds });
  return rings
    .filter((r) => r.length <= LARGEST && r.every((i) => m.atoms[i].z == null && !facing.has(i) && !isMetal(readAs(m.atoms[i]))))
    .map((ring) => ({ ring, own: new Set(ringSystems.find((s) => s.atoms.includes(ring[0]))?.atoms ?? ring) }));
}

/** Of `atoms`, by their places, those inside a ring of `rings` that is not their own, each with the ring. */
export function insideRings(at: readonly Pt[], atoms: readonly number[], rings: ReturnType<typeof closedRings>): { atom: number; ring: readonly number[] }[] {
  return rings.flatMap(({ ring, own }) => {
    const round = ring.map((i) => at[i]);
    return atoms.flatMap((atom) => (!own.has(atom) && insidePolygon(at[atom], round) ? [{ atom, ring }] : []));
  });
}

/** Of `bonds`, each by its ends' places, those that run over an edge of a ring of `rings` neither end is of, each with the edge. */
export function throughRings(at: readonly Pt[], bonds: readonly (readonly [number, number])[], rings: ReturnType<typeof closedRings>): { bond: readonly [number, number]; edge: [number, number] }[] {
  return rings.flatMap(({ ring }) =>
    bonds.flatMap((bond) => {
      if (bond.some((i) => ring.includes(i))) return [];
      const k = ring.findIndex((p, j) => segmentsCross(at[bond[0]], at[bond[1]], at[p], at[ring[(j + 1) % ring.length]]));
      return k < 0 ? [] : [{ bond, edge: [ring[k], ring[(k + 1) % ring.length]] as [number, number] }];
    }),
  );
}
