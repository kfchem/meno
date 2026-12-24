/**
 * A cage inside a larger ring system: small rings bridged to one another - three atoms shared or more - that a large ring runs through,
 * halichondrin B's ketal of four rings on its ring of twenty-two. What the engine lays out as the cage is drawn alone (`cageBlock`):
 * the large ring cut open far from it, the cage and the small rings joined to it a ring system of their own. How it is drawn, and when
 * that drawing is kept, is the engine's (`cageAsAlone`, `givenWay`).
 */
import { sharesThreeAtoms } from "../chem/perception/rings";
import { key, orderOf, perceive, type Molecule } from "./perceive";

/** The most atoms a cage's own rings have; a larger one is a large ring, which runs through a cage and is none of it. */
const CAGE_RING_MOST = 8;

/** A molecule's rings of eight or fewer in cages, each the rings bridged to one another - three atoms shared or more, one through the next -, by their bonds (`key`). */
export function cagesOf(mol: Molecule): Set<string>[] {
  let cages: number[][][] = [];
  for (const ring of mol.rings) {
    if (ring.length > CAGE_RING_MOST) continue;
    const onto = cages.filter((cage) => cage.some((r) => sharesThreeAtoms(r, ring)));
    cages = [...cages.filter((cage) => !onto.includes(cage)), [ring, ...onto.flat()]];
  }
  return cages.map((cage) => new Set(cage.flatMap(bondsOf)));
}

/** A ring's bonds, each by its atoms (`key`). */
export function bondsOf(ring: readonly number[]): string[] {
  return ring.map((a, k) => key(a, ring[(k + 1) % ring.length]));
}

/** A cage and the small rings joined to it, their system's large ring cut open: the molecule so, and the ring system they are in it. */
export type CageBlock = { open: Molecule; block: number };

/** The cage in system `i` that the system's one large ring runs through, with the small rings joined to it, as a system of its own; null where there is none. */
export function cageBlock(mol: Molecule, i: number): CageBlock | null {
  const known = blocks.get(mol) ?? new Map<number, CageBlock | null>();
  blocks.set(mol, known);
  if (!known.has(i)) known.set(i, blockOf(mol, i));
  return known.get(i)!;
}

/** Each molecule's blocks (`cageBlock`), once worked out. */
const blocks = new WeakMap<Molecule, Map<number, CageBlock | null>>();

function blockOf(mol: Molecule, i: number): CageBlock | null {
  const rings = mol.systems[i].rings.map((r) => mol.rings[r]);
  const large = rings.filter((r) => r.length > CAGE_RING_MOST);
  if (large.length !== 1) return null;
  const small = rings.filter((r) => r.length <= CAGE_RING_MOST);
  const cage = cagesOf(mol).find((bonds) => small.filter((r) => bondsOf(r).every((b) => bonds.has(b))).length > 1);
  if (!cage) return null;
  const cut = farthestBond(mol, large[0], new Set(small.flat()));
  if (!cut) return null;
  const open = perceive({ ...mol.input, bonds: mol.input.bonds.filter((b) => key(b.a, b.b) !== cut) });
  const [inCage] = [...cage][0].split(",").map(Number);
  return { open, block: open.systems.findIndex((s) => s.atoms.includes(inCage)) };
}

/**
 * The bond a large ring is cut open at (by its atoms, `key`): of its single bonds between two atoms of no small ring and no stereocentre, the
 * one farthest from a small ring, so that nothing of the block is changed by it; null where there is none.
 */
function farthestBond(mol: Molecule, ring: readonly number[], inSmall: ReadonlySet<number>): string | null {
  const free = (a: number) => !inSmall.has(a) && !mol.input.atoms[a].tetra;
  const steps = new Map<number, number>();
  let round = [...inSmall];
  for (let step = 0; round.length; step++) {
    for (const a of round) steps.set(a, step);
    round = [...new Set(round.flatMap((a) => mol.neighbours[a]))].filter((a) => !steps.has(a));
  }
  let best: string | null = null;
  let most = 0;
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length];
    if (!free(a) || !free(b) || orderOf(mol, a, b) !== 1) return;
    const far = Math.min(steps.get(a)!, steps.get(b)!);
    if (far > most) [best, most] = [key(a, b), far];
  });
  return best;
}
