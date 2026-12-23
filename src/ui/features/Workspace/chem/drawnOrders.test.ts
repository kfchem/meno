import { describe, expect, it } from "vitest";
import { identityText, type IdentityInput } from "../../../../lib/chem/identity";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { styleOf } from "../../../../lib/chem/style";
import { measured } from "../../../../testing/timeouts";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { drawnWritten } from "./drawnSmiles";
import { smilesDrawing, withoutStereoOpen } from "./fromSmiles";

/**
 * A structure drawn is written as SMILES with every configuration its drawing states, whichever order it was drawn in: its atoms and
 * bonds, as the page holds them, in 200 other orders. The text read back is the compound drawn.
 */
const ORDERS = 200;

const compound = (smiles: string) => identityText(smilesInput(smiles) as IdentityInput);

/** `model` with its atoms and its bonds in the `k`th order, each as it is: the same drawing, drawn in another order. */
function drawnInOrder(model: Model, k: number): Model {
  let state = k * 2654435761;
  const below = (n: number) => {
    state = (Math.imul(state ^ (state >>> 15), 2246822519) + 1) >>> 0;
    return state % n;
  };
  const mixed = <T>(xs: readonly T[]): T[] => {
    const out = [...xs];
    for (let i = out.length - 1; i > 0; i--) {
      const j = below(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return { ...model, atoms: mixed(model.atoms), bonds: mixed(model.bonds) };
}

describe("a structure drawn in any order is written with its small rings' and cages' centres", () => {
  const style = styleOf(createWorkspaceDocument().getState().style);
  it.each([
    ["1-chloro-2-methylaziridine, its methyl and Cl on two sides of the ring", "C[C@H]1[N@](Cl)C1"],
    ["and on one side", "C[C@H]1[N@@](Cl)C1"],
    ["1-chloro-2,2-dimethylaziridine", "C1[N@](Cl)C1(C)C"],
    ["an oxaziridine", "CC1(CC)[N@](C)O1"],
    ["a diaziridine with one of its N given", "C[N@](N1C)C1(C)CC"],
    ["Troger's base", "C([N@](C1)c2ccc(C)cc23)[N@](C3)c4ccc(C)cc41"],
    ["quinine", "C=C[C@H]1CN2CC[C@H]1C[C@H]2[C@@H](O)c1ccnc2ccc(OC)cc12"],
    ["a phosphirane", "C[C@H]1[P@](C)C1"],
    ["a sulfoxide", "C[S@](=O)CC"],
    ["a ring's sulfonium", "C[C@H]1[S@+](C)CCC1"],
    ["a sulfoxide beside an aziridine", "C[S@](=O)CC.C[C@H]1[N@](Cl)C1"],
  ])("%s: %s", { timeout: measured(3_000) }, async (_, smiles) => {
    const model = withoutStereoOpen(await smilesDrawing(smiles, style)) as Model;
    const is = compound(smiles);
    for (let k = 0; k <= ORDERS; k++) {
      const { smiles: text, left } = drawnWritten(k ? drawnInOrder(model, k) : model);
      expect(left, text).toBe(false);
      expect(compound(text), text).toBe(is);
    }
  });
});
