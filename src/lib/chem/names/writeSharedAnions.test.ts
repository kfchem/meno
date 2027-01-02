import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import type { IdentityInput } from "../identity";
import { writeName } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;

/**
 * Worked by hand. An anion whose charge an atom no less senior can have as well (P-72.7 (d): N before O before S) is two structures for Meno, one for each drawing, and has
 * the name of each; the rules say of neither that it is the ion's.
 */
const BOTH: [name: string, smiles: string, kind: string][] = [
  ["N-propylpyridin-2-aminide", "CCC[N-]c1ccccn1", "P-72.2.2.2.3"],
  ["2-(propylimino)-1,2-dihydropyridin-1-ide", "CCCN=C1C=CC=C[N-]1", "P-72.2.2.1"],
  ["N-ethylbutanimidate", "CCCC([O-])=NCC", "P-72.2.2.2.1.1"],
  ["butanoyl(ethyl)azanide", "CCCC(=O)[N-]CC", "P-72.2.2.2.4"],
  ["4-propanoylphenoxide", "CCC(=O)c1ccc([O-])cc1", "P-72.2.2.2.2"],
  ["3-methyl-4-nitrophenoxide", "Cc1cc([O-])ccc1[N+](=O)[O-]", "P-72.2.2.2.2"],
  ["4-cyano-3-methylphenoxide", "Cc1cc([O-])ccc1C#N", "P-72.2.2.2.2"],
  ["6-methylpyridine-2-thiolate", "Cc1cccc([S-])n1", "P-72.2.2.2.2"],
  ["5-methyl-1-phenyl-1H-pyrazol-3-aminide", "Cc1cc([NH-])nn1c1ccccc1", "P-72.2.2.2.3"],
];
/** The same ions' like, where no such atom is reached: the charge at the other place on the ring, on an atom less senior only, or on the two of one acid (P-72.2.2.2.1.1). */
const ONE: [name: string, smiles: string][] = [
  ["3-propanoylphenoxide", "CCC(=O)c1cccc([O-])c1"],
  ["3-nitrophenoxide", "[O-]c1cccc([N+](=O)[O-])c1"],
  ["4-propylphenoxide", "CCCc1ccc([O-])cc1"],
  ["4-propylbenzene-1-thiolate", "CCCc1ccc([S-])cc1"],
  ["N-ethylpropan-1-aminide", "CCC[N-]CC"],
  ["4-nitrobenzoate", "[O-]C(=O)c1ccc([N+](=O)[O-])cc1"],
  ["butanethioate", "CCCC(=O)[S-]"],
  ["butanethioate", "CCCC([O-])=S"],
];

describe("names of anions whose charge another atom can have", () => {
  it.each(BOTH)("%s has the name of its drawing, %s, and is not said to be preferred (%s)", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it.each(ONE)("%s is said to be preferred, %s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: true }));
  // (one ion, drawn with its charges on O, on S and on one of each: P-72.2.2.2.1.1)
  it.each([
    ["pentanebis(thioate)", "[S-]C(=O)CCCC(=O)[S-]", "[O-]C(=S)CCCC([O-])=S", "[S-]C(=O)CCCC([O-])=S"],
    ["diethylcarbamothioate", "CCN(CC)C(=O)[S-]", "CCN(CC)C([O-])=S"],
    ["sodium 3-oxopentanethioate", "[Na+].CCC(=O)CC(=O)[S-]", "[Na+].CCC(=O)CC([O-])=S"],
  ])("%s is the name of each drawing", (name, first, ...others) => {
    const said = writeName(input(first));
    expect(said).toMatchObject({ name });
    for (const other of others) expect(writeName(input(other))).toEqual(said);
  });
  it("so beside a cation", () => {
    expect(writeName(input("[Na+].CCC[N-]c1ccccn1"))).toEqual({ name: "sodium N-propylpyridin-2-aminide", preferred: false });
    expect(writeName(input("[Na+].CCCc1ccc([O-])cc1"))).toEqual({ name: "sodium 4-propylphenoxide", preferred: true });
  });
  // (both drawings of the ring's double bonds)
  it.each(["CCCc1ccc([NH-])nc1", "CCCC1=CC=C([NH-])N=C1", "CCCC1=CN=C([NH-])C=C1"])("%s has one name", (smiles) => expect(writeName(input(smiles))).toEqual({ name: "5-propylpyridin-2-aminide", preferred: false }));
});

describe("the place of a ring's negative charge", () => {
  // (low before "hydro" and the groups: P-14.4 (c), P-72.5.2)
  it.each([
    ["2,4-dioxo-5-propylimidazolidin-1-ide", "CCCC1[N-]C(=O)NC1=O"],
    ["2,5-dioxo-4-propylimidazolidin-1-ide", "CCCC1NC(=O)[N-]C1=O"],
    ["4-ethyl-2,6-dioxo-1,2,3,6-tetrahydropyrimidin-1-ide", "CCc1cc(=O)[n-]c(=O)[nH]1"],
  ])("%s", (name, smiles) => expect(writeName(input(smiles))).toMatchObject({ name }));
});

describe("two O- on one N+", () => {
  // (an azinate, which is senior to a ketone and an alcohol, P-41, P-72.7: never the name of the neutral parent)
  it.each([
    ["(butan-2-ylidene)azinate", "CCC(C)=[N+]([O-])[O-]"],
    ["(3-methyl-6-oxocyclohexa-2,4-dien-1-ylidene)azinate", "CC1=CC(=[N+]([O-])[O-])C(=O)C=C1"],
    ["(4-hydroxybutan-2-ylidene)azinate", "OCCC(C)=[N+]([O-])[O-]"],
  ])("%s, %s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
});

it("an acid's ion with a row of three O is only not named", () => expect(writeName(input("CC(=O)OO[O-]"))).toHaveProperty("none"));

describe("several ions whose names have brackets of their own (P-16.5.4)", () => {
  it.each([
    ["calcium bis[4-(3-carboxypropanoyl)benzoate]", "[Ca+2].OC(=O)CCC(=O)c1ccc(C(=O)[O-])cc1.OC(=O)CCC(=O)c1ccc(C(=O)[O-])cc1", true],
    ["calcium bis[butanoyl(ethyl)azanide]", "[Ca+2].CCCC(=O)[N-]CC.CCCC(=O)[N-]CC", false],
    ["bis[2-(dimethylamino)-N,N,N-trimethylethan-1-aminium] sulfate", "C[N+](C)(C)CCN(C)C.C[N+](C)(C)CCN(C)C.[O-]S(=O)(=O)[O-]", true],
    ["calcium bis(3-carboxypropanoate)", "[Ca+2].OC(=O)CCC(=O)[O-].OC(=O)CCC(=O)[O-]", true],
  ])("%s", (name, smiles, preferred) => expect(writeName(input(smiles))).toEqual({ name, preferred }));
});
