/** Which pairs of a ring system stand on either face of the rest whatever else it holds (./ringRoom `partedBy`): by hand. What the other rules there leave out or keep is held where it is counted (./isomersKnown.test). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import type { IdentityInput } from "./identity";
import { partedBy } from "./ringRoom";

const parted = (smiles: string, u: number, v: number) => {
  const g = smilesInput(smiles) as unknown as IdentityInput;
  return partedBy(g, g.atoms.map((_, k) => k), u, v);
};

describe("a bonded pair whose removal parts its ring system", () => {
  it.each([
    // (atoms by their places in the SMILES)
    ["norbornene oxide's two epoxide carbons: the oxygen alone on one side", "C1CC2CC1C1OC21", 5, 7, true],
    ["decalin's two joining carbons: a chain of four on each side", "C1CCC2CCCCC2C1", 3, 8, true],
    ["norbornane's C2 and C3: the rest hangs together", "C1CC2CCC1C2", 0, 1, false],
    ["norbornane's two bridgeheads: not bonded to each other", "C1CC2CCC1C2", 2, 5, false],
    ["cubane's edge: the other six hang together", "C12C3C4C1C5C2C3C45", 0, 1, false],
  ])("%s", (_name, smiles, u, v, is) => {
    expect(parted(smiles, u, v)).toBe(is);
  });
});
