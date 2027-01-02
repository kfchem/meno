import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { smilesInput } from "../../layout/smilesInput";
import type { IdentityInput } from "../identity";
import { writeName, writeNames } from "./write";

/** Worked by hand from the rule named, before the program was asked. The last column: whether it is said to be the preferred name. */
const WRITTEN: [name: string, smiles: string, preferred: boolean][] = [
  // (the ring with the charge is the parent, though another is senior as a neutral one: P-73.7 (a))
  ["1-methyl-4-(quinolin-3-yl)piperidin-1-ium", "C[NH+]1CCC(CC1)c1cnc2ccccc2c1", false],
  // (the hydrogen of this purine is on the nitrogen beside C5: N7)
  ["1,1-dimethyl-4-(7H-purin-6-yl)piperidin-1-ium", "C[N+]1(C)CCC(CC1)c1ncnc2nc[nH]c12", false],
  ["4-(1-benzofuran-2-yl)-1,1-dimethylpiperidin-1-ium", "C[N+]1(C)CCC(CC1)c1cc2ccccc2o1", true],
  // (a charge on the oxygen or sulfur of a ring: P-73.3.2)
  ["2,6-dimethylpyrylium", "Cc1cccc(C)[o+]1", true],
  ["4-phenylthiopyrylium", "c1ccccc1-c1cc[s+]cc1", true],
  ["3,5,7-trihydroxy-2-(4-hydroxyphenyl)chromenylium", "Oc1ccc(cc1)-c1[o+]c2cc(O)cc(O)c2cc1O", false],
  ["2,6-dimethylpyrylium", "CC1=CC=CC(C)=[O+]1", true],
  ["6-chloroisochromenylium", "Clc1ccc2c[o+]ccc2c1", false],
  ["2-methylthiochromenylium", "Cc1ccc2ccccc2[s+]1", false],
  ["3-hydroxy-9-methylxanthylium", "Cc1c2ccccc2[o+]c2cc(O)ccc12", false],
];

describe("cations whose charge is on an atom of a ring", () => {
  // (the page asks for all the names of a structure, those of its class first: asked before any other, so that what the class writers leave behind shows)
  it.each(WRITTEN)("%s, among all names of the structure as the app reads it", (name, smiles, preferred) => {
    expect(writeNames(smilesInput(smiles) as unknown as IdentityInput)).toMatchObject({ names: expect.arrayContaining([{ name, preferred, kind: "systematic" }]) });
  });
  it.each(WRITTEN)("%s", (name, smiles, preferred) => {
    expect(writeName(fromSmiles(smiles) as unknown as IdentityInput)).toMatchObject({ name, preferred });
  });
});

describe("the charge of a ring has the low place before the groups (P-73.5.3.2), behind the indicated hydrogen (P-14.4 (b), (c))", () => {
  it.each([
    ["Clc1ccnc[n+]1C", "6-chloro-1-methylpyrimidin-1-ium"],
    ["C[n+]1c2cc(Cl)ccc2nc2ccccc12", "3-chloro-5-methylphenazin-5-ium"],
    ["CC1C[NH2+]CCN1", "3-methylpiperazin-1-ium"],
    // (one place of a ring that is alike all round is left out without the charge, and said with it)
    ["C[n+]1ccncc1", "1-methylpyrazin-1-ium"],
    ["Cc1c[nH+]ccn1", "3-methylpyrazin-1-ium"],
    ["C[n+]1cncnc1", "1-methyl-1,3,5-triazin-1-ium"],
    ["C[n+]1cnc2c(c1)ncn2C", "1,9-dimethyl-9H-purin-1-ium"],
  ])("%s", (smiles, name) => expect(writeName(smilesInput(smiles) as never)).toMatchObject({ name }));
});

describe("a zwitterion's charge on its ring has the low place before the anion on it (P-74.1.2)", () => {
  it.each([
    ["C[n+]1cnccc1C(=O)[O-]", "1-methylpyrimidin-1-ium-6-carboxylate"],
    ["C[n+]1cncc(Cl)c1C(=O)[O-]", "5-chloro-1-methylpyrimidin-1-ium-6-carboxylate"],
    ["C[n+]1ccncc1S(=O)(=O)[O-]", "1-methylpyrazin-1-ium-2-sulfonate"],
    ["C[n+]1cccc(C(=O)[O-])c1", "1-methylpyridin-1-ium-3-carboxylate"],
  ])("%s", (smiles, name) => expect(writeName(smilesInput(smiles) as never)).toMatchObject({ name, preferred: true }));
  // (the indicated hydrogen comes first, P-14.4 (b))
  it("but not before the indicated hydrogen", () => expect(writeName(smilesInput("Cn1cc(C(=O)[O-])[n+](C)c1") as never)).toMatchObject({ name: "1,3-dimethyl-1H-imidazol-3-ium-4-carboxylate" }));
});

describe("a ring's charge beside one on a group", () => {
  it("has the low place before the ending (P-73.5.3.2)", () => expect(writeName(smilesInput("C[n+]1ccc2c(c1)ccnc2[N+](C)(C)C") as never)).toMatchObject({ name: "N,N,N,2-tetramethyl-2,6-naphthyridin-2-ium-5-aminium" }));
  it("and the amines between two rings that hold all the charges have none; the parent is the ring with the lower places (P-73.7 (d), P-45.2.2)", () => {
    const name = "1-methyl-2-({2-[(1-methylpyridin-1-ium-4-yl)amino]ethyl}amino)pyridin-1-ium";
    for (const s of ["C[n+]1ccc(NCCNc2cccc[n+]2C)cc1", "C[n+]1ccccc1NCCNc1cc[n+](C)cc1", "CN1C=CC(=[NH+]CCNc2cccc[n+]2C)C=C1"]) expect(writeName(smilesInput(s) as never)).toMatchObject({ name, preferred: false });
  });
});
