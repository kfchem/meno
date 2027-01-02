// What version 0.1.39 itself wrote of twelve small cages - worked out by its own source, not by this one's search that follows no tie - is
// still each one's own here: the identity's text, a record's key, and what a molecule in 3D says of its drawing.
import { describe, expect, it } from "vitest";
import { hashed, identity, identityUntied } from "../../../../lib/chem/identity";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import type { Model } from "../store/types";
import { drawnHash } from "../workflow/entries";
import { readDrawn } from "./copyPaste";
import { linkOf } from "./drawnLink";
import { tiesSettled } from "./tiesSettled";

/** Each cage: its name, how it is drawn, and the hash of its identity's text and its record's key as 0.1.39 wrote them. */
const WRITTEN: [name: string, smiles: string, text: string, of: string][] = [
  ["1-chloro-4-methylbicyclo[2.2.2]octane, plain", "CC12CCC(Cl)(CC1)CC2", "5ecbf934c82e8c46", "qawchg"],
  ["the same, one bridgehead drawn", "C[C@]12CCC(Cl)(CC1)CC2", "8c712cb4199295ce", "qawchg"],
  ["norbornane, plain", "C1CC2CCC1C2", "21ac23a3adb0732b", "9ccecj"],
  ["norbornene, plain", "C1=CC2CCC1C2", "f31b1f4a7dd296f4", "1vgbfii"],
  ["norbornene, one bridgehead drawn", "C1=C[C@H]2CCC1C2", "f4d1a51beb90ca3d", "1vxfeor"],
  ["camphor, plain", "CC1(C)C2CCC1(C)C(=O)C2", "926f2e05e39c6567", "14mow05"],
  ["camphor, one bridgehead drawn", "CC1(C)[C@@H]2CCC1(C)C(=O)C2", "135b9bdb3239292f", "5dcyqj"],
  ["adamantane", "C1C2CC3CC1CC(C2)C3", "23f13f4bff0ee3bf", "9z0nrf"],
  ["a radical: nortropane N-oxyl", "[O]N1C2CCC1CC2", "08631d13c0e11f63", "2brz0z"],
  ["in a complex: quinuclidine on a square platinum", "Cl[Pt](Cl)([NH3])N12CCC(CC1)CC2", "0460787f57d07e65", "17pvun"],
  ["norbornane's 2-ol, its carbinol drawn", "O[C@H]1CC2CCC1C2", "5b990fd1a17334cf", "pey1u9"],
  ["quinine", "COc1ccc2nccc([C@@H](O)[C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)c2c1", "358327f35ec167d3", "euipkj"],
];
const idsOf = (m: Model) => m.atoms.map((a) => a.id);
/** What a file of then that holds `cage`, a record `of` it and a molecule in 3D made from it says of the two once it is read. */
const opened = (cage: Model, of: string, drawnAs = "") => {
  const file = { ...cage, sets: [{ members: [{ structure: idsOf(cage), record: { of } }] }], molecules3d: [{ drawnFrom: idsOf(cage), drawnAs }] };
  const now = tiesSettled(file, readDrawn) as unknown as typeof file;
  return { of: now.sets[0].members[0].record.of, drawnAs: now.molecules3d[0].drawnAs };
};

describe.each(WRITTEN)("%s, in a file of version 0.1.39", (_, smiles, text, of) => {
  const cage = drawnFromSmiles(smiles);

  it("has the identity written then, letter for letter, as it is now or with no tie followed", () => {
    const input = smilesInput(smiles);
    expect([identity(input), identityUntied(input)].map((x) => x && hashed(x.text))).toContain(text);
  });

  it("is what its record is of; with a hydrogen fluoride beside it it is not", () => {
    expect(opened(cage, of).of).toBe(drawnHash(cage, idsOf(cage)));
    const other = drawnFromSmiles(`F.${smiles}`);
    expect(opened(other, of).of).toBe(of);
    expect(drawnHash(other, idsOf(other))).not.toBe(of);
  });
});

describe("a molecule in 3D made in version 0.1.39 from norbornene with one bridgehead drawn", () => {
  const HALF = "C1=C[C@H]2CCC1C2";
  const half = drawnFromSmiles(HALF);
  const drawnAs = "2;;1:C:0:,2:C:0:,3:C:0:,4:C:0:,5:C:0:,6:C:0:,7:C:0:,|,1-2:2:none,1-6:1:none,2-3:1:none,3-4:1:none,3-7:1:none,4-5:1:none,5-6:1:none,6-7:1:none,|,c3:-1";
  const link = (model: Model) => linkOf({ drawnFrom: idsOf(half), drawnAs: opened(model, "", drawnAs).drawnAs }, model);

  it("is its drawing's still", () => {
    expect(linkOf({ drawnFrom: idsOf(half), drawnAs }, half)).toBe("changed");
    expect(link(half)).toBe("live");
  });

  it("is not that of the cage changed since", () => {
    expect(link({ ...half, atoms: half.atoms.map((a, i) => (i === 4 ? { ...a, el: "O" } : a)) })).toBe("changed");
    expect(link({ ...half, bonds: half.bonds.map((b) => (b.order === 2 ? { ...b, order: 1 } : b)) })).toBe("changed");
  });
});
