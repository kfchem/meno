/**
 * Three long chains and one more group on one carbon - trioctylmethanol - drawn as a chemist lays them (docs/LAYOUT-2D.md, *Chains*): the two
 * longest level in one line through the carbon, a zigzag of 120 degrees, the third straight up from it and then level beside the one below
 * it, and the group - an OH, a methyl, a chlorine - beside the third, on the lattice too. It is trihexylmethane's drawing with the group
 * added. Without it the three grow out of a cross and each bends its own way.
 */
import type { Grown } from "./assemble";
import type { Molecule } from "./perceive";
import { byStructure } from "./ranks";

/** How many atoms the shorter two of the chains have at least: one of three is a group. */
const CHAIN_LEAST = 4;
/** How many atoms the line through the carbon has at least, the carbon with them: as long as a chain that runs through one with two ends (./mainChain `endsOnChain`). */
const LINE_LEAST = 9;

const HALF = Math.sqrt(3) / 2;

/** The atoms of the plain chain that starts at `first`, next to `from`, in order: unbranched, in no ring, all by single bonds between carbons but for its last atom; null where it is no such chain. */
function plainChain(mol: Molecule, from: number, first: number): number[] | null {
  const chain = [first];
  let before = from;
  for (let at = first; ; ) {
    const on = mol.neighbours[at].filter((b) => b !== before);
    if (on.length > 1 || mol.ringsOf[at].length || mol.tetra.has(at) || (on.length && mol.el[at] !== "C")) return null;
    if (!on.length) return chain;
    [before, at] = [at, on[0]];
    chain.push(at);
  }
}

/** The places of `piece`, bond length 1, where it is a carbon with three such chains and one atom more, given no configuration; null for any other. */
export function threeChainsLaid(mol: Molecule, piece: readonly number[]): Grown | null {
  const heads = piece.filter((a) => mol.neighbours[a].length > 2);
  if (heads.length !== 1) return null;
  const [centre] = heads;
  if (mol.el[centre] !== "C" || mol.neighbours[centre].length !== 4 || mol.tetra.has(centre) || mol.ringsOf[centre].length) return null;
  const mine = new Set(piece);
  if (mol.bonds.some((b) => mine.has(b.a) && b.order !== 1)) return null;
  const chains = mol.neighbours[centre].map((b) => plainChain(mol, centre, b));
  const like = byStructure(mol);
  const [one, two, three, end] = chains.flatMap((c) => (c ? [c] : [])).sort((p, q) => q.length - p.length || like(p[0], q[0]));
  if (!end || end.length !== 1 || three.length < CHAIN_LEAST || one.length + two.length + 1 < LINE_LEAST) return null;
  const pos: Grown = new Map([[centre, { x: 0, y: 0 }]]);
  // (the longest to the right with the third over it, so that the drawing is as wide as its longest line and no wider)
  one.forEach((a, i) => pos.set(a, { x: (i + 1) * HALF, y: i % 2 ? 0 : -0.5 }));
  two.forEach((a, i) => pos.set(a, { x: -(i + 1) * HALF, y: i % 2 ? 0 : -0.5 }));
  three.forEach((a, i) => pos.set(a, { x: i * HALF, y: i % 2 ? 1.5 : 1 }));
  pos.set(end[0], { x: -HALF, y: 0.5 });
  return pos;
}
