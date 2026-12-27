/** Structures drawn from their SMILES and laid side by side on one page, from the left, each with atoms and bonds of its own numbers. */
import type { Model } from "../ui/features/Workspace/store/types";
import { drawnFromSmiles } from "../ui/features/Workspace/utils/smilesDrawn";

/** The room between two of them, in bonds. */
const APART = 3;

export function laidApart(...smiles: string[]): Model[] {
  let [first, x] = [1, 0];
  return smiles.map((s) => {
    const m = drawnFromSmiles(s);
    const by = first - 1;
    const left = Math.min(...m.atoms.map((a) => a.x));
    const out: Model = {
      ...m,
      atoms: m.atoms.map((a) => ({ ...a, id: a.id + by, x: a.x - left + x })),
      bonds: m.bonds.map((b) => ({ ...b, id: b.id + by, a: b.a + by, b: b.b + by })),
    };
    first = Math.max(...out.atoms.map((a) => a.id), ...out.bonds.map((b) => b.id)) + 1;
    x = Math.max(...out.atoms.map((a) => a.x)) + APART;
    return out;
  });
}
