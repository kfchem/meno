import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

const written = (smiles: string) => {
  const w = writeName(fromSmiles(smiles) as never);
  return "name" in w ? w.name : w.none;
};
const all = (names: Record<string, string>) => expect(Object.fromEntries(Object.keys(names).map((s) => [s, written(s)]))).toEqual(names);

describe("the sides of a C=N or N=N whose nitrogen is a group's own", () => {
  it("stand before the group that the nitrogen names (P-91.2.1.1, P-93.4.2)", () => {
    all({
      "OC1=CC=C(C=C1)/N=C/C1=CC=CC=C1": "4-[(E)-benzylideneamino]phenol",
      "OC1=CC=C(C=C1)/N=C\\C1=CC=CC=C1": "4-[(Z)-benzylideneamino]phenol",
      "OC1=CC=C(C=C1)N=CC1=CC=CC=C1": "4-(benzylideneamino)phenol",
      "OC(=O)CO/N=C/C1=CC=CC=C1": "{[(E)-benzylideneamino]oxy}acetic acid",
      "OC(=O)C1=CC=C(C=C1)/N=N/C1=CC=CC=C1": "4-[(E)-phenyldiazenyl]benzoic acid",
      "OC(=O)CC/C=N/N=C/C1=CC=CC=C1": "(4E)-4-[(E)-benzylidenehydrazinylidene]butanoic acid",
    });
  });
  it("stand before the whole name where the nitrogen is its ending's, without a number", () => {
    all({
      "O=C(N/N=C/C1=CC=CC=C1)C1=CC=NC=C1": "(E)-N'-benzylidenepyridine-4-carbohydrazide",
      "N/C(=N\\O)C1=CC=CC=C1": "(Z)-N'-hydroxybenzenecarboximidamide",
    });
  });
  it("are not said where the letter could be taken for a double bond of the chain or ring", () => {
    expect(written("N/C(=N\\O)C1=NNC2=CC=CC=C2N(C)C1=O")).not.toMatch(/imidamide/);
    expect(written("N/C(=N\\O)C1CC=CCC1")).not.toMatch(/imidamide/);
  });
  it("have no number on guanidine, whose carbon has none (P-66.4.1.2.1)", () => {
    all({ "CCCN/C(N)=N/C#N": "(E)-N''-cyano-N-propylguanidine" });
  });
});

describe("the places on hydrazinyl (P-14.3.4.4)", () => {
  it("are said where a group could be on either nitrogen, and then the group's own place too", () => {
    all({
      "OC(=O)C1=CC=C(C=C1)NNC": "4-(2-methylhydrazin-1-yl)benzoic acid",
      "OC(=O)C1=CC=C(C=C1)N(C)N": "4-(1-methylhydrazin-1-yl)benzoic acid",
      "OC(=O)C1=CC=C(C=C1)N(C)N=C(C)C": "4-[1-methyl-2-(propan-2-ylidene)hydrazin-1-yl]benzoic acid",
    });
  });
  it("are not where there is no other place", () => {
    all({
      "OC(=O)C1=CC=C(C=C1)NN": "4-hydrazinylbenzoic acid",
      "OC(=O)C1=CC=C(C=C1)NN=CC": "4-(ethylidenehydrazinyl)benzoic acid",
      "OC(=O)C1=CC=C(C=C1)N/N=C/C1=CC=CC=C1": "4-[(E)-benzylidenehydrazinyl]benzoic acid",
      "OC(=O)CC(C)=NNC1=CC=CC=C1": "3-(phenylhydrazinylidene)butanoic acid",
    });
  });
});

describe("an amidine", () => {
  it("comes after an amide of a carboxylic acid and before those of sulfur acids and of carbonic acid (Table 4.4, 16 to 19; P-41)", () => {
    all({
      "CNS(=O)(=O)C1=CC=C(C=C1)C(=N)N": "4-(methylsulfamoyl)benzene-1-carboximidamide",
      "NC(=O)NCCCCC(=N)N": "5-(carbamoylamino)pentanimidamide",
      "NC(=O)CCCCC(=N)N": "6-amino-6-iminohexanamide",
    });
  });
});
