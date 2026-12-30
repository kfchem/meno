/**
 * A side chain's ring on a peptide's main chain laid level, turned to the side where it has room (docs/LAYOUT-2D.md, *Reading order*,
 * peptides). Hung by one CH2 - phenylalanine's, tyrosine's, histidine's - the ring lies to the one side or the other of its residue: toward
 * the C end one of its carbons stands a bond straight above the next residue's N, with that N's H between the two, and another over that
 * residue's C=O; toward the N end it stands so over the C=O before it. The residue at the N end has no C=O before it: its ring goes there.
 */
import { sideAtoms, type Grown } from "./assemble";
import { add, dist, dot, scale, sub, type Point } from "./geometry";
import type { Molecule } from "./perceive";

/** How near one of the ring's atoms and an atom it is not bonded to stand crowded, in bond lengths: a bond apart, as drawn, and a little more. */
const CROWDED = 1.25;
/** How much more room the other side must give it, in bond lengths, for it to be turned. */
const ROOMIER = 0.4;

/** `p` on the other side of the line from `a` through `b`. */
function over(p: Point, a: Point, b: Point): Point {
  const ab = sub(b, a);
  const foot = add(a, scale(ab, dot(sub(p, a), ab) / dot(ab, ab)));
  return sub(scale(foot, 2), p);
}

/**
 * The drawing with each such ring that stands crowded turned over the bond it hangs by, where the other side gives it more room, or null
 * where none is. `chain`: the main chain laid level (assemble `levelChainOf`); `held`: atoms that may not be moved.
 */
export function ringsClearOfChain(mol: Molecule, piece: readonly number[], chain: readonly number[], pos: Grown, held: (atoms: readonly number[]) => boolean): Grown | null {
  const onChain = new Set(chain);
  let out: Grown | null = null;
  for (const alpha of chain) {
    if (!mol.residues.has(alpha) || mol.ringsOf[alpha].length) continue;
    for (const beta of mol.neighbours[alpha]) {
      if (onChain.has(beta) || mol.ringsOf[beta].length || mol.neighbours[beta].length !== 2) continue;
      const hung = mol.neighbours[beta].find((v) => v !== alpha)!;
      if (!mol.ringsOf[hung].length) continue;
      const side = sideAtoms(mol, beta, hung);
      if (held(side)) continue;
      const moved = new Set([...side, alpha, beta]);
      const rest = piece.filter((v) => !moved.has(v));
      const at = out ?? pos;
      const room = (way: (p: Point) => Point) => Math.min(...side.map((v) => way(at.get(v)!)).flatMap((p) => rest.map((v) => dist(p, at.get(v)!))));
      const turned = (p: Point) => over(p, at.get(alpha)!, at.get(beta)!);
      const now = room((p) => p);
      if (now >= CROWDED || room(turned) < now + ROOMIER) continue;
      const next: Grown = new Map(at);
      for (const v of side) next.set(v, turned(at.get(v)!));
      out = next;
    }
  }
  return out;
}
