/** For the tests of MMFF94's types and charges: a molecule from its SMILES, its hydrogens atoms after its own, and the same with its atoms in another order. */
import { smilesInput } from "../../../layout/smilesInput";
import { hydrogenCounts } from "../../perception/hydrogens";
import type { MmffMolecule } from "./molecule";

export function moleculeOf(smiles: string): MmffMolecule {
  const { atoms, bonds } = smilesInput(smiles) as unknown as { atoms: { el: string; charge?: number; hs?: number }[]; bonds: { a: number; b: number; order: number }[] };
  const counted = hydrogenCounts(atoms, bonds);
  const hydrogens = atoms.flatMap((a, i) => Array.from({ length: a.hs ?? counted[i] }, () => i));
  return {
    atoms: [...atoms.map(({ el, charge }) => ({ el, ...(charge ? { charge } : {}) })), ...hydrogens.map(() => ({ el: "H" }))],
    bonds: [...bonds.map(({ a, b, order }) => ({ a, b, order })), ...hydrogens.map((i, k) => ({ a: i, b: atoms.length + k, order: 1 }))],
  };
}

/** The molecule with atom `order[k]` in place `k`, its bonds last first and turned. */
export function reordered({ atoms, bonds }: MmffMolecule, order: readonly number[]): MmffMolecule {
  const to = new Map(order.map((i, k) => [i, k]));
  return { atoms: order.map((i) => atoms[i]), bonds: [...bonds].reverse().map((b) => ({ a: to.get(b.b)!, b: to.get(b.a)!, order: b.order })) };
}
