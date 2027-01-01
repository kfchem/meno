import { describe, expect, it, vi } from "vitest";
import { forgetLaidOut } from "../../../../lib/layout/engine";
import { MENO } from "../../../../lib/chem/style";
import { readSmiles } from "../../../../lib/chem/smiles";
import { laidOut } from "./cleanUp";

// A SMILES's single and double bonds as they are drawn: written out (a Kekule form), each bond as written; written aromatic, the reader's
// own Kekule form (lib/chem/perception/kekule, `readSmiles`'s `orders`). The one door lays the drawing out keeping every bond's order, and
// so does Clean-up after it. No plugin at hand: Meno's own path alone.

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/** Each bond's order, by its two atoms' places in the SMILES ("p-q:order", sorted). */
const orders = (m: { atoms: readonly { id: number }[]; bonds: readonly { a: number; b: number; order: number }[] }) => {
  const at = new Map(m.atoms.map((a, i) => [a.id, i]));
  return m.bonds.map((b) => [at.get(b.a)!, at.get(b.b)!].sort((p, q) => p - q).join("-") + `:${b.order}`).sort();
};

/** The orders a SMILES writes, by its atoms' places, as Meno's reader reads them. */
const written = (smiles: string) => {
  const read = readSmiles(smiles);
  return orders({ atoms: read.atoms.map((_, i) => ({ id: i })), bonds: read.bonds.map((b, k) => ({ a: b.a1, b: b.a2, order: read.orders[k] })) });
};

describe("a SMILES's double bonds", () => {
  it("written out, are drawn each where it is written - either Kekule form of a ring - and Clean-up keeps them", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    for (const smiles of [
      // (benzene's two forms; toluene's; pyridine's; naphthalene's two of three; anthracene; a fused N-ring; biphenyl)
      "C1=CC=CC=C1",
      "C1C=CC=CC=1",
      "CC1=CC=CC=C1",
      "CC1C=CC=CC=1",
      "C1=CC=NC=C1",
      "C1=CC2=CC=CC=C2C=C1",
      "C1=CC=C2C=CC=CC2=C1",
      "C1=CC=C2C=C3C=CC=CC3=CC2=C1",
      "C1=CN=C2C=CC=CC2=C1",
      "C1=CC=C(C=C1)C1=CC=CC=C1",
    ]) {
      const drawn = await structureFromSmiles(smiles, MENO);
      expect(orders(drawn), smiles).toEqual(written(smiles));
      expect(drawn.bonds.filter((b) => b.order === 2).length, smiles).toBe(smiles.split("=").length - 1);
      // (the Clean-up button on it: the same bonds)
      expect(orders(await laidOut(drawn, MENO)), smiles).toEqual(written(smiles));
    }
  });

  it("written aromatic, are drawn as the reader's own Kekule form - each carbon one double bond, an [nH] none - and Clean-up keeps it", { timeout: 120000 }, async () => {
    forgetLaidOut();
    const { structureFromSmiles } = await import("./fromSmiles");
    for (const smiles of ["c1ccccc1", "Cc1ccccc1", "c1ccc2ccccc2c1", "c1cc[nH]c1", "c1ccncc1", "c1cc2cc3ccc(cc4nc(cc5ccc(cc1n2)[nH]5)C=C4)[nH]3"]) {
      const drawn = await structureFromSmiles(smiles, MENO);
      expect(orders(drawn), smiles).toEqual(written(smiles));
      expect(orders(await laidOut(drawn, MENO)), smiles).toEqual(written(smiles));
    }
  });
});
