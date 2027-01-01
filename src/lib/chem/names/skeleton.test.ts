import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { mayBeOne, skeletonOf } from "./skeleton";

const of = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const one = (a: string, b: string) => mayBeOne(skeletonOf(of(a)), skeletonOf(of(b)));

describe("structures told apart by their skeletons", () => {
  it.each([
    ["two Kekule structures", "Cc1ccccc1C", "CC1=CC=CC=C1C"],
    ["a nitro group drawn two ways", "C[N+](=O)[O-]", "CN(=O)=O"],
    ["another order of atoms", "OCC(C)CC", "CCC(C)CO"],
    ["two hands", "C[C@H](N)C(=O)O", "C[C@@H](N)C(=O)O"],
    ["hydrogens drawn as atoms", "CCO", "[H]C([H])([H])C([H])([H])O[H]"],
  ])("%s may be one compound", (_, a, b) => expect(one(a, b)).toBe(true));
  it.each([
    ["a double bond one place on", "CCCCC=CCCCCCCCC(=O)O", "CCCCCC=CCCCCCCC(=O)O"],
    ["a methyl one place on", "CC(C)CCCCCO", "CCC(C)CCCCO"],
    ["an oxygen for a sulfur", "CCOCC", "CCSCC"],
  ])("%s is another compound, as its identity says", (_, a, b) => {
    expect(one(a, b)).toBe(false);
    expect(identity(of(a)).text).not.toBe(identity(of(b)).text);
  });
});
