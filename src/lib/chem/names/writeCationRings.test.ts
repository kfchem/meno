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
