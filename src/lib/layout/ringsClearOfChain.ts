/**
 * A side chain's ring on a peptide's main chain laid level, turned to the side where it has room (docs/LAYOUT-2D.md, *Reading order*,
 * peptides). Hung by one CH2 - phenylalanine's, tyrosine's, histidine's - the ring lies to the one side or the other of its residue: toward
 * the C end one of its carbons stands a bond straight above the next residue's N, with that N's H between the two, and another over that
 * residue's C=O; toward the N end it stands so over the C=O before it. The residue at the N end has no C=O before it: its ring goes there.
 *
 * A ring inside the chain that another ring or side chain sent toward the N end, the angle at its CH2 opened, comes nearer still to that C=O
 * (dermorphin's third residue, 0.60 of a bond from the O). It goes over to the next residue's N-H with every angle as it was, where it then
 * stands clear of that H as well (0.93), and stays where a proline or another side chain is in the way there.
 */
import * as ownMath from "../ownMath";
import { sideAtoms, type Grown } from "./assemble";
import { add, dist, dot, scale, sub, type Point } from "./geometry";
import type { Molecule } from "./perceive";

/** How near one of the ring's atoms and an atom it is not bonded to stand crowded, in bond lengths: a bond apart, as drawn, and a little more. */
const CROWDED = 1.25;
/** How much more room the other side must give it, in bond lengths, for it to be turned. */
const ROOMIER = 0.4;
/** Nearer than this to an atom, in bond lengths, the ring is nearer than any two atoms of a drawing on the lattice, which are a bond apart. */
const TOO_NEAR = 0.95;
/** How much more room it must then have on the other side, the H of an N there counted with the atoms. */
const CLEARER = 0.25;
/** How far from its N the H of an N-H is written, in bond lengths: above it or below it, away from its two bonds. */
const H_OFF = 0.67;

/** `p` on the other side of the line from `a` through `b`. */
function over(p: Point, a: Point, b: Point): Point {
  const ab = sub(b, a);
  const foot = add(a, scale(ab, dot(sub(p, a), ab) / dot(ab, ab)));
  return sub(scale(foot, 2), p);
}

/** Where the H of each N-H of these atoms is written: an N with two bonds that are not in one line. */
function writtenHs(mol: Molecule, atoms: readonly number[], pos: Grown): Point[] {
  return atoms.flatMap((n) => {
    if (mol.el[n] !== "N" || !mol.hs[n] || mol.neighbours[n].length !== 2) return [];
    const p = pos.get(n)!;
    const out = mol.neighbours[n].map((v) => sub(p, pos.get(v)!)).reduce(add);
    const l = ownMath.hypot(out.x, out.y);
    return l > 0.1 ? [add(p, scale(out, H_OFF / l))] : [];
  });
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
      const nearest = (way: (p: Point) => Point, to: readonly Point[]) => Math.min(...side.map((v) => way(at.get(v)!)).flatMap((p) => to.map((q) => dist(p, q))));
      const atoms = rest.map((v) => at.get(v)!);
      const turned = (p: Point) => over(p, at.get(alpha)!, at.get(beta)!);
      const now = nearest((p) => p, atoms);
      if (now >= CROWDED) continue;
      if (now < TOO_NEAR) {
        const written = [...atoms, ...writtenHs(mol, rest, at)];
        if (nearest(turned, written) < nearest((p) => p, written) + CLEARER) continue;
      } else if (nearest(turned, atoms) < now + ROOMIER) continue;
      const next: Grown = new Map(at);
      for (const v of side) next.set(v, turned(at.get(v)!));
      out = next;
    }
  }
  return out;
}
