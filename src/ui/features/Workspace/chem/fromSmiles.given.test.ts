import { describe, expect, it, vi } from "vitest";
import { MENO } from "../../../../lib/chem/style";
import { readStereo } from "../../../../lib/layout/drawn";
import { drawingOf } from "./drawing";

/**
 * A SMILES's allene axis and butatriene's cis or trans, through `structureFromSmiles` itself - what Quick Add and a paste call - read by
 * Meno's own reader and laid out by its engine, no plugin at hand: nothing stood in for.
 */
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

describe("structureFromSmiles, for a SMILES with an allene's axis or a cumulene's cis or trans", () => {
  it("draws the allene with the axis the SMILES says - each handedness its own - and does not say its axis is left open", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const senses: number[] = [];
    for (const smi of ["OC(C)=[C@]=C(Cl)C", "OC(C)=[C@@]=C(Cl)C"]) {
      const drawn = await structureFromSmiles(smi, MENO);
      const d = drawingOf(drawn);
      const axes = readStereo(d.atoms, d.bonds).axes;
      expect(axes, smi).toHaveLength(1);
      senses.push(axes[0].sense);
      expect(drawn.stereoOpen, smi).toBeUndefined();
    }
    expect(senses[0]).toBe(-senses[1]);
  });

  it("draws a butatriene cis where the SMILES says cis and trans where it says trans, and does not say its cis or trans is left open", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    for (const [smi, cis] of [["C/C=C=C=C/C", false], ["C/C=C=C=C\\C", true]] as const) {
      const drawn = await structureFromSmiles(smi, MENO);
      const d = drawingOf(drawn);
      expect(readStereo(d.atoms, d.bonds).cumulated.map((x) => x.cis), smi).toEqual([cis]);
      expect(drawn.stereoOpen, smi).toBeUndefined();
    }
  });
});

describe("structureFromSmiles draws what Meno's reader reads, with the reader's own bond orders and hydrogens", () => {
  it("porphine and a boratabenzene, written aromatic: each drawn, every atom and bond, its H's where the text puts them", async () => {
    const { structureFromSmiles } = await import("./fromSmiles");
    const { readSmiles } = await import("../../../../lib/chem/smiles");
    for (const smi of ["c1cc2cc3ccc(cc4nc(cc5ccc(cc1n2)[nH]5)C=C4)[nH]3", "[bH-]1ccccc1"]) {
      const read = readSmiles(smi);
      const drawn = await structureFromSmiles(smi, MENO);
      expect(drawn.atoms.map((a) => a.el), smi).toEqual(read.atoms.map((a) => a.el));
      expect(drawn.bonds.map((b) => b.order), smi).toEqual(read.orders);
      expect(drawn.asCame, smi).toBeUndefined();
      // (the H's each atom holds as the page counts them: the reader's)
      const d = drawingOf(drawn);
      expect(d.atoms.map((a) => a.hs ?? 0), smi).toEqual(read.hydrogens);
    }
  });
});
