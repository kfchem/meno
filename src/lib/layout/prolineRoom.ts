/**
 * Room round the prolines of a peptide's main chain laid level (docs/LAYOUT-2D.md, *Reading order*, peptides). A proline's ring stands on
 * the side away from the C=O's beside it - the side the residue before it hangs its side chain on, a zigzag's step away. A ring or a
 * label at the end of that side chain, drawn on toward the proline as it is beside any other residue, comes half a bond from the
 * proline's ring: clear of every bond by the measure's faults (a label on a bond, 0.4 of a bond, metrics `LABEL_ON_BOND`), and read as a
 * clash all the same (angiotensin II's histidine, its ring N 0.48 of a bond from its proline's bond). It is counted here, on such a chain
 * alone, so that the side chain is turned away.
 */
import { onProlineRing, type Grown } from "./assemble";
import { add, angleOf, dir, dist, dot, scale, sub, type Point } from "./geometry";
import { hydrogenWritten } from "./metrics";
import { hydrogenSpot } from "./names";
import type { Molecule } from "./perceive";

/** How near a proline's ring another ring's atom or a label may lie, in bond lengths: as near as two labels may before they crowd (metrics `crowdedLabels`). */
const PROLINE_ROOM = 0.8;

/** How far a point lies from the bond between two others. */
function toBond(p: Point, a: Point, b: Point): number {
  const ab = sub(b, a);
  const along = dot(sub(p, a), ab) / dot(ab, ab);
  return dist(p, add(a, scale(ab, Math.min(1, Math.max(0, along)))));
}

/**
 * How many atoms of a drawing crowd a proline's ring on a peptide's main chain (`chain`, assemble `levelChainOf`): each atom of another
 * ring, and each label - by its symbol, or by its H where the drawing writes it - nearer than `PROLINE_ROOM` to one of the ring's bonds.
 * Null where the chain runs through no proline's ring.
 */
export function crowdingProlines(mol: Molecule, piece: readonly number[], chain: readonly number[]): ((pos: Grown) => number) | null {
  const rings = chain.flatMap((a) => {
    const r = mol.residues.get(a);
    return r && onProlineRing(mol, r) ? [mol.rings[mol.ringsOf[a][0]]] : [];
  });
  if (!rings.length) return null;
  const labelled = (v: number) => (mol.el[v] !== "C" && mol.el[v] !== "*") || mol.charge[v] !== 0;
  const others = piece.filter((v) => labelled(v) || mol.systemOf[v] >= 0);
  return (pos) => {
    const crowds = (v: number) => {
      const at = pos.get(v)!;
      const ink = [at];
      if (labelled(v) && mol.hs[v] > 0 && mol.neighbours[v].length) {
        const ways = mol.neighbours[v].map((w) => dir(angleOf(sub(pos.get(w)!, at))));
        ink.push(add(at, hydrogenWritten(hydrogenSpot(ways, mol.input.atoms[v]?.labelSide), mol.hs[v])));
      }
      return rings.some((ring) => !ring.includes(v) && ring.some((a, i) => ink.some((p) => toBond(p, pos.get(a)!, pos.get(ring[(i + 1) % ring.length])!) < PROLINE_ROOM)));
    };
    return others.filter(crowds).length;
  };
}
