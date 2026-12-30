/** What is said of a complex put down from its SMILES: the stereocentres its ligands' donors really are, and none they only seem to be (lib/chem/perception/stereo/ties). */
import { expect, it, vi } from "vitest";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));
vi.mock("./cleanUp", () => ({ laidOut: async (m: unknown) => m }));

it.each([
  ["[Co(tacn)2]3+", "[Co+3]123456.[NH]17CC[NH]2CC[NH]3CC7.[NH]48CC[NH]5CC[NH]6CC8", null],
  ["the same, its bonds with charges", "[Co-3]123456.[NH+]17CC[NH+]2CC[NH+]3CC7.[NH+]48CC[NH+]5CC[NH+]6CC8", null],
  ["Gd(DOTA)", "[Gd-]12345678.N19(CC(=O)O5)CCN2(CC(=O)O6)CCN3(CC(=O)O7)CCN4(CC(=O)O8)CC9", null],
  ["[Co(tren)Cl2]+", "Cl[Co+]1234Cl.N1(CC[NH2]2)(CC[NH2]3)CC[NH2]4", null],
  ["[Ni(cyclam)]2+", "[Ni+2]1234.[NH]15CC[NH]2CCC[NH]3CC[NH]4CCC5", "4 stereocentres not specified"],
  ["the same, its bonds with charges", "[Ni-2]1234.[NH+]15CC[NH+]2CCC[NH+]3CC[NH+]4CCC5", "4 stereocentres not specified"],
  ["an N-methyl-1,2-diaminoethane on cobalt", "[NH3][Co+3]12([NH3])([NH3])[NH3].C[NH]1CC[NH2]2", "1 stereocentre not specified"],
])("%s", async (_name, smiles, said) => {
  const { structureFromSmiles } = await import("./fromSmiles");
  const { stereoOpenSaid } = await import("./openSaid");
  expect(stereoOpenSaid((await structureFromSmiles(smiles)).stereoOpen)).toBe(said);
});
