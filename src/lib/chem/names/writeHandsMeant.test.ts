/** Names of drawings that state some of their hands and leave others open (P-93.5.2.2, P-31.1.4.3.4). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const names = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "none" in w ? [] : w.names.map((n) => n.name);
};

describe("a drawing with some of its hands", () => {
  // (camphor as camphor trees have it: both bridgeheads R)
  const camphor = "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2";
  it.each([["1", "CC1(C)C2CC[C@@]1(C)C(=O)C2"], ["4", "CC1(C)[C@@H]2CCC1(C)C(=O)C2"], ["both", camphor]])("camphor with a wedge at %s has the name with both hands", (_, smiles) => {
    expect(names(smiles)).toEqual(["(1R,4R)-bornan-2-one", "(1R,4R)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-one"]);
    const read = readName(names(smiles)[1]);
    expect("readings" in read && read.readings[0].identity).toBe(identity(input(camphor)).text);
  });
  it("turns the other bridgehead with it", () => expect(names("CC1(C)C2CC[C@]1(C)C(=O)C2")[1]).toBe("(1S,4S)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-one"));

  // (one wedge on a ring whose other place is open says nothing: the same compound without it)
  it.each([
    ["C[C@H]1CCC(C)CC1", "1,4-dimethylcyclohexane"], ["O[C@H]1CCC(O)CC1", "cyclohexane-1,4-diol"],
    ["C[C@H]1CCC(=CC)CC1", "1-ethylidene-4-methylcyclohexane"], ["C/C=C1/CCC(C)CC1", "1-ethylidene-4-methylcyclohexane"],
  ])("leaves out a hand that says nothing: %s", (smiles, name) => expect(writeName(input(smiles))).toEqual({ name, preferred: true }));
  // (here the two hands drawn say how they stand to each other, and no letter can while the third is open)
  it("gives no name where a hand would be lost", () => expect(names("O[C@H](C(C)Cl)[C@H](C)Cl")).toEqual([]));
  it("names no cage that cannot be", () => expect(names("CC1(C)[C@H]2CC[C@@]1(C)C(=O)C2")).toEqual([]));
});
