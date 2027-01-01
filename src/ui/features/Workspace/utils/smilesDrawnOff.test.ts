import { describe, expect, it, vi } from "vitest";
import { layout2D, type LayoutInput } from "../../../../lib/layout/engine";

// The first drawing of a SMILES typed, pasted, made by a step or found by its name, laid out on the engine's worker (chem/layOut
// `layOut`) - never on the page's thread, where a large structure (Daptomycin's first layout is seconds long) would hold it.

const asked: LayoutInput[] = [];
vi.mock("../chem/layOut", async (original) => ({
  ...((await original()) as object),
  layOut: async (input: LayoutInput) => (asked.push(input), layout2D(input)),
}));

describe("a SMILES's first drawing, off the page's thread (drawnFromSmilesOff)", () => {
  it("is laid out by the engine's worker, the same drawing as on the thread; refused where it is not read", async () => {
    const { drawnFromSmiles, drawnFromSmilesOff } = await import("./smilesDrawn");
    for (const smiles of ["CC(=O)Oc1ccccc1C(=O)O", "C[C@H](N)C(=O)O", "[CH3:1][O]"]) {
      asked.length = 0;
      expect(await drawnFromSmilesOff(smiles, "flat", true)).toEqual(drawnFromSmiles(smiles, "flat", true));
      expect(asked).toHaveLength(1);
    }
    await expect(drawnFromSmilesOff("C1CC")).rejects.toThrow();
  });
});
