import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const first = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings[0].identity : r.stopped.said;
};

/** P-16.2: a space stands between the words of a name only, and an ending or a group is no word. Structures by hand. */
describe("a space inside one word, where no ester or salt can be meant", () => {
  it.each([
    ["ethyl benzene", "CCc1ccccc1"],
    ["1,4-dimethyl piperazine", "CN1CCN(C)CC1"],
    ["2-chloro ethanol", "OCCCl"],
    ["p-toluene sulfonic acid", "Cc1ccc(cc1)S(=O)(=O)O"],
    ["phenyl acetic acid", "OC(=O)Cc1ccccc1"],
    ["amino acetic acid", "NCC(=O)O"],
    ["4-nitro benzoic acid", "OC(=O)c1ccc(cc1)[N+](=O)[O-]"],
    ["methyl benzene sulfonate", "COS(=O)(=O)c1ccccc1"],
    ["methyl 4-amino benzoate", "COC(=O)c1ccc(N)cc1"],
    ["N-acetyl glycine", "CC(=O)NCC(=O)O"],
  ])("%s", (name, smiles) => expect(first(name)).toEqual(of(smiles)));

  it.each([
    ["phenyl acetate", "CC(=O)Oc1ccccc1"],
    ["methyl benzoate", "COC(=O)c1ccccc1"],
    ["ethyl methyl ether", "CCOC"],
  ])("leaves %s as it is", (name, smiles) => expect(first(name)).toEqual(of(smiles)));

  // (the acid's ester or the acid with the group: two compounds)
  it.each(["ethyl glycine", "methyl acetic acid", "phenyl benzoic acid"])("does not choose for %s", (name) => expect(first(name)).toContain("The name is not whole"));
});
