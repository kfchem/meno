import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

const written = (smiles: string) => writeName(fromSmiles(smiles) as never);

/** Names put together by hand from the 2013 rules. */
describe("like rings joined in a row, hydrogenated in part (P-31.2.3.3.5, P-54.3)", () => {
  it.each([
    ["C1CCCNC1c1ccccn1", "1,2,3,4,5,6-hexahydro-2,2'-bipyridine"],
    ["C1=CC=C(CC1)c1ccccc1", "2,3-dihydro-1,1'-biphenyl"],
    ["C1CCCCN1c1ccccn1", "3,4,5,6-tetrahydro-2H-1,2'-bipyridine"],
    ["C1COCC1c1ccco1", "2',3',4',5'-tetrahydro-2,3'-bifuran"],
    ["CN1CCCC1c1ccc[nH]1", "1-methyl-2,3,4,5-tetrahydro-1H,1'H-2,2'-bipyrrole"],
    // (the places in one row, 3 before 5', P-31.1.4.2.4: not each ring's together)
    ["O1CC=CC1C1CC=CO1", "2,2',3,5'-tetrahydro-2,2'-bifuran"],
    ["C1C=Cc2ccccc2C1c1ccc2CCCCc2c1", "1,2,5',6',7',8'-hexahydro-1,2'-binaphthalene"],
    ["NC1CCN(CC1)c1ncccc1", "3,4,5,6-tetrahydro-2H-[1,2'-bipyridin]-4-amine"],
    ["C1CNCCC1c1ccnc(c1)-c1ccncc1", "3^1,3^2,3^3,3^4,3^5,3^6-hexahydro-1^4,2^2:2^4,3^4-terpyridine"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));
});

describe("hydro before a row of rings in its brackets, with no hyphen between, as a group has none there (P-16.2.4.1, P-62.2.4.1.2)", () => {
  it.each([
    ["OC(=O)C1CC=CC=C1c1ccccc1", "2,3-dihydro[1,1'-biphenyl]-2-carboxylic acid"],
    ["Nc1ccc(nc1)C1CCCNC1", "1',2',3',4',5',6'-hexahydro[2,3'-bipyridin]-5-amine"],
    ["Cc1cc(N)ccc1-c1ccccc1", "2-methyl[1,1'-biphenyl]-4-amine"],
    // (after an indicated hydrogen the hyphen stays)
    ["NC1CCN(CC1)c1ncccc1", "3,4,5,6-tetrahydro-2H-[1,2'-bipyridin]-4-amine"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));
});

describe("like rings with no name as a row, each by its own name, never said to be preferred (P-54.3)", () => {
  it.each([
    ["C1CCCC=C1C1CCCCC1", "1-cyclohexylcyclohex-1-ene"],
    ["C1CC=CC1C1=CCCC1", "1-(cyclopent-2-en-1-yl)cyclopent-1-ene"],
    ["C1CCCCC1c1ccc(-c2ccccc2)cc1", "4-cyclohexyl-1,1'-biphenyl"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: false }));
  it("benzene with cyclohexane", () => expect(written("C1CCCCC1c1ccccc1")).toEqual({ name: "cyclohexylbenzene", preferred: true }));
});

// (the rules show such names as preferred on amines and imines outside rings only)
describe("oxides of a ring's nitrogen, never said to be preferred (P-62.5, P-74.2.1.2)", () => {
  it.each([
    ["[O-][n+]1ccccc1", "pyridine 1-oxide"],
    ["[O-][n+]1cccc2ccccc21", "quinoline 1-oxide"],
    ["C[N+]1([O-])CCOCC1", "4-methylmorpholine 4-oxide"],
    ["Cc1cnc(C)c[n+]1[O-]", "2,5-dimethylpyrazine 1-oxide"],
    ["[O-][N+]12CCC(CC1)CC2", "1-azabicyclo[2.2.2]octane 1-oxide"],
    ["CC1(C)CCC=[N+]1[O-]", "2,2-dimethyl-3,4-dihydro-2H-pyrrole 1-oxide"],
    ["[O-][n+]1ccccc1-c1ccccn1", "2,2'-bipyridine 1-oxide"],
    // (the oxide before every class: an acid, an alcohol or an amine is a prefix)
    ["OC(=O)c1ccc[n+]([O-])c1", "3-carboxypyridine 1-oxide"],
    ["OCCc1cc[n+]([O-])cc1", "4-(2-hydroxyethyl)pyridine 1-oxide"],
    ["OC(=O)c1ccc(-c2cc[n+]([O-])cc2)cc1", "4-(4-carboxyphenyl)pyridine 1-oxide"],
    ["[O-][n+]1cc[n+]([O-])c2ccccc21", "quinoxaline 1,4-dioxide"],
    ["Cc1cccn[n+]1[O-]", "3-methylpyridazine 2-oxide"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: false }));
  it.each([
    ["CC[N+](C)(C)[O-]", "N,N-dimethylethanamine N-oxide"],
    ["CC(C)=[N+](C)[O-]", "N-methylpropan-2-imine N-oxide"],
  ])("outside rings: %s", (smiles, name) => expect(written(smiles)).toEqual({ name, preferred: true }));
  it("two that are not in one parent are not named", () => expect(written("[O-][n+]1ccccc1CCCCc1cccc[n+]1[O-]")).toHaveProperty("none"));
});
