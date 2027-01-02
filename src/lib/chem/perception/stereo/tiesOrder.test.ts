/** What a cage ties is the same in every order of its atoms and bonds: structures made here. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../../layout/smilesInput";
import { cipLabels, impossibleCentres } from "../../cip";
import type { IdentityInput } from "../../identity";
import { isomersOf } from "../../isomers";
import { tiesOf } from "./ties";

/** The structure with its bonds begun at another one each time, and every second time the other way round. */
const orders = (smiles: string): IdentityInput[] => {
  const m = smilesInput(smiles) as unknown as IdentityInput;
  return m.bonds.flatMap((_, k) => {
    const bonds = [...m.bonds.slice(k), ...m.bonds.slice(0, k)];
    return [{ ...m, bonds }, { ...m, bonds: [...bonds].reverse() }];
  });
};
const said = (m: IdentityInput) => {
  const bare = { ...m, atoms: m.atoms.map(({ tetra: _, ...a }) => a) };
  const counted = isomersOf(bare);
  return JSON.stringify([[...cipLabels(m).centres].sort(([p], [q]) => p - q), [...impossibleCentres(m)].sort((p, q) => p - q), "isomers" in counted ? counted.isomers.map((i) => i.text).sort() : counted]);
};

describe("the ties of a cage hang on no order of the bonds", () => {
  it.each([
    "C[C@@]12CCC3(CC1)CC2CO3",
    "C[C@@]12CC[C@]3(CC1)C[C@H]2CO3",
    "C[C@]12CC[C@@]3(CC1)C[C@H]2CO3",
    "O[C@@]12CC[C@]3(CC1)CO[C@H]2C3",
  ])("where the fourth group of a bridgehead leads to the other one as well: %s", (smiles) => {
    expect(new Set(orders(smiles).map(said)).size).toBe(1);
  });
  it("and where no other bridges turn the pair round, it stays tied", () => {
    for (const m of orders("C[C@]12CC[C@](F)(CC1)CC2")) expect(tiesOf(m).map((t) => [t.a, t.b])).toEqual([[1, 4]]);
  });
});
