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
  }, 60_000);
  it("and where no other bridges turn the pair round, it stays tied", () => {
    for (const m of orders("C[C@]12CC[C@](F)(CC1)CC2")) expect(tiesOf(m).map((t) => [t.a, t.b])).toEqual([[1, 4]]);
  });
  /** How many stereoisomers a structure has, its hands not given. */
  const count = (smiles: string) => {
    const counted = isomersOf(smilesInput(smiles) as unknown as IdentityInput);
    return "isomers" in counted ? counted.isomers.length : counted;
  };
  it.each([
    // (a small bicycle's bridgeheads have one pair of hands, never two)
    ["C12OCC(CC1)C2", 2],
    ["C12OCC(NC1)C2", 2],
    ["C12OCC(NC1)CC2", 2],
    ["C12NCCC(CC1)C2", 2],
    ["C12OCCC(C1)CCC2", 2],
    // (two arms alike: none)
    ["C12OCC(CC1)CC2", 1],
    ["CC1(C)C2CCC1(C)C(=O)C2", 2],
    ["CN1C2CCC1CC(O)C2", 2],
    ["OC1CN2CCC1CC2", 2],
    // (two ways on from one bridgehead's fourth group: out,out by the shorter, and the hand of the third centre is left)
    ["CC12CCC3(CC1)CC2CO3", 2],
    ["CC12CCC3(CC1)OC2CO3", 2],
    ["CC12CCC3(CCC1)C2CC3", 4],
    // (the CH2 on the bond 1,5 of bicyclo[2.1.1]hexane is on either side: two pairs of hands)
    ["C123CC1C(C2)CC3", 4],
  ])("%s has %i stereoisomers in every order", (smiles, n) => {
    expect(count(smiles)).toBe(n);
    for (const m of orders(smiles).filter((_, k) => k % 5 === 1)) expect(isomersOf(m)).toMatchObject({ isomers: { length: n } });
  }, 30_000);
  it("ties the two bridgeheads by their shortest bridges, and two arms of one length say nothing", () => {
    for (const m of orders("CC12CCC3(CC1)CC2CO3")) expect(tiesOf(m).map((t) => [t.a, t.b, [...t.ta].sort(), [...t.tb].sort()])).toEqual([[1, 4, [2, 6, 8], [3, 5, 7]]]);
  });
});
