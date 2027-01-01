/** For the tests of MMFF94: a molecule from its SMILES (../places.fixtures), and the same with its atoms in another order. */
import type { FieldMolecule } from "../field";

export { moleculeOf } from "../places.fixtures";

/** The molecule with atom `order[k]` in place `k`, its bonds last first and turned. */
export function reordered({ atoms, bonds }: FieldMolecule, order: readonly number[]): FieldMolecule {
  const to = new Map(order.map((i, k) => [i, k]));
  return { atoms: order.map((i) => atoms[i]), bonds: [...bonds].reverse().map((b) => ({ a: to.get(b.b)!, b: to.get(b.a)!, order: b.order })) };
}
