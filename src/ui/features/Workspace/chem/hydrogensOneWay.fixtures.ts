import type { Molecule3D } from "../store/types";
import { ownSmilesPlaced } from "./fromSmiles";

/** Carbon or silicon with three heavy neighbours and single bonds alone: a corner of its own, not flat. */
const OUT_OF_PLANE = 0.5;

/**
 * A SMILES's heavy atoms in 3D, its orders known and no hydrogen there: laid out as Meno lays them out, `length` angstroms to a bond, each
 * saturated atom of three neighbours raised out of their plane (`flat`: left in it), one and the next to either side.
 */
export async function bareOf(id: number, smiles: string, { flat = false, length = 1.45 }: { flat?: boolean; length?: number } = {}): Promise<Molecule3D> {
  const drawn = await ownSmilesPlaced(smiles);
  const at = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const bonds = drawn.bonds.map((b) => ({ a1: at.get(b.a)!, a2: at.get(b.b)!, order: b.order }));
  const [a, b] = bonds.length ? [drawn.atoms[bonds[0].a1], drawn.atoms[bonds[0].a2]] : [];
  const scale = a && b ? length / Math.hypot(a.x - b.x, a.y - b.y) : 1;
  const steps: number[] = drawn.atoms.map((_, i) => (i ? -1 : 0));
  for (let round = 0; round < steps.length; round++)
    for (const { a1, a2 } of bonds) for (const [p, q] of [[a1, a2], [a2, a1]]) if (steps[p] >= 0 && steps[q] < 0) steps[q] = steps[p] + 1;
  const raised = (i: number) => {
    const its = bonds.filter((x) => x.a1 === i || x.a2 === i);
    return !flat && its.length === 3 && its.every((x) => x.order === 1) && ["C", "Si"].includes(drawn.atoms[i].el);
  };
  return {
    id,
    atoms: drawn.atoms.map((x, i) => ({ el: x.el, x: x.x * scale, y: x.y * scale, z: raised(i) ? (steps[i] % 2 ? -1 : 1) * OUT_OF_PLANE : 0, ...(x.charge ? { charge: x.charge } : {}) })),
    bonds,
    at: { x: 0, y: 0 },
  } as Molecule3D;
}
