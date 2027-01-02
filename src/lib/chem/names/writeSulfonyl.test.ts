import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

const written = (smiles: string) => writeName(fromSmiles(smiles) as never);

/** Names put together by hand from the 2013 rules. */
describe("sulfonyl groups on an N of a ring", () => {
  // The group's word is P-65.3.2.2.2's. Whether the name of the ring or one of the sulfur is preferred is not said where no senior group decides (P-64.4.1), and neither is it here.
  it.each([
    ["CS(=O)(=O)N1CCCCC1", "1-(methanesulfonyl)piperidine"],
    ["O=S(=O)(c1ccccc1)N1CCNCC1", "1-(benzenesulfonyl)piperazine"],
    ["Cc1ccc(cc1)S(=O)(=O)N1CCCC1", "1-(4-methylbenzene-1-sulfonyl)pyrrolidine"],
    ["CS(=O)(=O)N1CCOCC1", "4-(methanesulfonyl)morpholine"],
    ["O=S(=O)(c1ccccc1)n1ccc2ccccc12", "1-(benzenesulfonyl)-1H-indole"],
    ["OC1CCN(CC1)S(=O)(=O)C", "1-(methanesulfonyl)piperidin-4-ol"],
    ["CC(=O)CCN1CCN(CC1)S(C)(=O)=O", "4-[4-(methanesulfonyl)piperazin-1-yl]butan-2-one"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: false }));

  it.each([
    ["CS(=O)(=O)N1CCC(C#N)CC1", "1-(methanesulfonyl)piperidine-4-carbonitrile"],
    ["O=S(=O)(N1CCCCC1)c1ccc(cc1)C(O)=O", "4-(piperidine-1-sulfonyl)benzoic acid"],
  ])("a senior group decides: %s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));

  it("two N on one sulfonyl group are not named", () => expect(written("O=S(=O)(N1CCCC1)N1CCCC1")).toHaveProperty("none"));
});

describe("esters whose group is held by an N of a ring (P-65.6.3.4.1)", () => {
  it.each([
    ["CC(=O)ON1C(=O)CCC1=O", "2,5-dioxopyrrolidin-1-yl acetate"],
    ["O=C(ON1C(=O)CCC1=O)c1ccccc1", "2,5-dioxopyrrolidin-1-yl benzoate"],
    ["BrCCCC(=O)ON1C(=O)CCC1=O", "2,5-dioxopyrrolidin-1-yl 4-bromobutanoate"],
    ["O=C(O)CCC(=O)ON1C(=O)CCC1=O", "4-[(2,5-dioxopyrrolidin-1-yl)oxy]-4-oxobutanoic acid"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));

  it("a sulfonic acid's is named so too, and one held by an N in no ring is not", () => {
    expect(written("CS(=O)(=O)ON1C(=O)CCC1=O")).toEqual({ name: "2,5-dioxopyrrolidin-1-yl methanesulfonate", preferred: true });
    expect(written("CC(=O)ON(C)C")).toMatchObject({ name: "O-acetyl-N,N-dimethylhydroxylamine", preferred: false });
  });
});
