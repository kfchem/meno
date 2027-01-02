/** Fused rings whose own places stand without brackets, or are not said, and rows of like rings before the place of an ending. Each structure is worked out by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

describe("places of a fused ring's atoms without brackets (P-25.3.1.3)", () => {
  it.each([
    ["3-methyl-1,2,4-triazolo[4,3-a]pyridine", "Cc1nnc2ccccn12"],
    ["1,3-dioxolo[4,5-g]quinoline", "C1Oc2cc3cccnc3cc2O1"],
    // (before the last ring too)
    ["6H-1,3-dioxolo[4,5-g]-1-benzopyran", "C1Oc2cc3C=CCOc3cc2O1"],
    ["thieno[2,3-d]-1,3-thiazole", "c1cc2scnc2s1"],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
});

describe("places that are not said, where one way alone fits what is", () => {
  it.each([
    // (4 and 5 are both carbon in 1,2,3-triazole only)
    ["3-methyltriazolo[4,5-d]pyrimidine", "Cn1nnc2cncnc12"],
    ["dithiolo[4,3-b]pyrrol-5(4H)-one", "O=C1C=C2SSC=C2N1"],
    // (the side d is between two carbons in 1,2,3-triazine only)
    ["3,7-dihydro-4H-imidazo[4,5-d]triazin-4-one", "O=C1NN=Nc2[nH]cnc12"],
    // (a ring that is one only)
    ["9-methyl-9H-imidazo[1,2-a]benzimidazole", "CN1c2ccccc2n2ccnc12"],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

  it.each(["triazolo[1,5-a]pyridine", "dioxolo[4,5-b]pyridine", "5H-furo[3,2-g]benzopyran"])("does not read %s, which can be two", (name) =>
    expect(read(name)).toContain("needs the places of its atoms"),
  );
});

describe("rows of like rings before the place of an ending (P-28.2.1, P-29.3.5)", () => {
  it.each([
    ["(4-methoxy-2,2'-bipyridin-6-yl)methanol", "OCc1cc(OC)cc(-c2ccccn2)n1"],
    ["2-(2,2'-bithiophen-5-yl)pyridine", "c1ccnc(c1)-c1ccc(-c2cccs2)s1"],
    ["4-(2,2'-bi-1,3-thiazol-4-yl)phenol", "Oc1ccc(cc1)-c1csc(n1)-c1nccs1"],
    ["2,3-dihydro-2'H,4H-2,6'-bichromen-4-one", "O=C1CC(Oc2ccccc12)-c1ccc2OCC=Cc2c1"],
    // (the hydrogen said with the ring's name is on each)
    ["2,2'-bi-1H-benzimidazole", "c1ccc2[nH]c(nc2c1)-c1nc2ccccc2[nH]1"],
    ["1'-methyl-2,5'-bi-1H-benzimidazole", "Cn1cnc2cc(ccc12)-c1nc2ccccc2[nH]1"],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
});
