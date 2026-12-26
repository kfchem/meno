import { reactionText } from "../../../../lib/chem/reactionMap";
import { readSmiles } from "../../../../lib/chem/smiles";

/** What a SMILES is, however its atoms are ordered: two of one molecule, protonated alike, give the same text. */
export function smilesMeaningKey(smiles: string): string {
  const { atoms, bonds } = readSmiles(smiles);
  const on = atoms.flatMap((a, i) => Array.from({ length: a.hs ?? 0 }, () => i));
  const m = {
    atoms: [...atoms.map((a) => ({ el: a.el, x: 0, y: 0, z: 0, charge: a.charge ?? 0 })), ...on.map(() => ({ el: "H", x: 0, y: 0, z: 0 }))],
    bonds: [...bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })), ...on.map((i, k) => ({ a1: i, a2: atoms.length + k, order: 1 }))],
  };
  return reactionText(m, m);
}
