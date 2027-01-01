import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const of = (smiles: string) => identity(smilesInput(smiles) as never).text;
/** The first reading of each name is the structure beside it, worked out by hand from the rule. */
const reads = (rows: readonly (readonly [string, string])[]) =>
  it.each(rows)("%s", (name, smiles) => {
    const r = readName(name);
    if ("stopped" in r) throw new Error(r.stopped.said);
    expect(r.readings[0].identity).toBe(of(smiles));
  });
const refused = (name: string) => expect("stopped" in readName(name), name).toBe(true);

describe("oxygen across two places of any parent, and one more bond between two (P-31.1.4.2.4, P-31.1.4.3.4)", () => {
  reads([
    ["2,3-epoxybutane", "CC1OC1C"],
    ["(2R,3R)-2,3-epoxybutane", "C[C@H]1O[C@@H]1C"],
    ["1,2-epoxyoct-7-ene", "C1OC1CCCCC=C"],
    ["1,3-epoxycyclohexane", "C1CC2CC(C1)O2"],
    ["4-(2,3-epoxypropoxy)phenol", "Oc1ccc(OCC2CO2)cc1"],
    ["5,6-epoxyhexanoic acid", "OC(=O)CCCC1CO1"],
    ["1,4-dihydro-1,4-epoxynaphthalene", "C1=CC2OC1c1ccccc12"],
    ["2,3-didehydrobutanoic acid", "CC=CC(=O)O"],
    ["2,3-didehydroalanine", "C=C(N)C(=O)O"],
  ]);
  it("is refused on an atom with a double bond", () => ["1,4-epoxynaphthalene", "1,2-epoxyprop-1-ene", "2,3-didehydrobut-2-ene"].forEach(refused));
});

describe("a group of one place, its own places before the words run together (P-16.5.1.1)", () => {
  reads([
    ["(2-naphthalenyloxy)acetic acid", "OC(=O)COc1ccc2ccccc2c1"],
    ["4-(1-naphthalenylamino)phenol", "Oc1ccc(Nc2cccc3ccccc23)cc1"],
    ["1,3-benzodioxol-5-ylmethanol", "OCc1ccc2OCOc2c1"],
    ["4-[(1,3-benzodioxol-5-ylmethyl)amino]phenol", "Oc1ccc(NCc2ccc3OCOc3c2)cc1"],
    ["1-propylamine", "CCCN"],
    ["2-propylamine", "CC(C)N"],
    // (a place that is the ring's stays so)
    ["2-propylphenol", "CCCc1ccccc1O"],
    ["(4-methylphenyl)methanol", "OCc1ccc(C)cc1"],
  ]);
  it("is refused where the group has no such place", () => refused("2-methylamine"));
});

describe("oximes, hydrazones and hydroxamic acids (P-68.3.1, P-65.1.3.4)", () => {
  reads([
    ["benzaldoxime", "ON=Cc1ccccc1"],
    ["pyridine-2-aldoxime", "ON=Cc1ccccn1"],
    ["octanaldoxime", "CCCCCCCC=NO"],
    ["methyl ethyl ketoxime", "CCC(C)=NO"],
    ["(E)-butanal oxime", "CCC/C=N/O"],
    ["(1Z)-ethanal oxime", "C/C=N\\O"],
    ["(Z)-acetophenone oxime", "C/C(=N/O)c1ccccc1"],
    ["acetone O-methyloxime", "CC(C)=NOC"],
    ["acetone O-methyl oxime", "CC(C)=NOC"],
    ["acetone phenylhydrazone", "CC(C)=NNc1ccccc1"],
    ["cyclohexanone (2,4-dinitrophenyl)hydrazone", "C1CCCCC1=NNc1ccc([N+](=O)[O-])cc1[N+](=O)[O-]"],
    ["acetone thiosemicarbazone", "CC(C)=NNC(N)=S"],
    ["acetohydroxamic acid", "CC(=O)NO"],
    ["N-methylacetohydroxamic acid", "CC(=O)N(C)O"],
    ["4-methoxyphenylacetohydroxamic acid", "ONC(=O)Cc1ccc(OC)cc1"],
    ["pyridine-3-carbohydroxamic acid", "ONC(=O)c1cccnc1"],
  ]);
});

describe("thioamides, older group words and an acid's anion", () => {
  reads([
    ["thiophene-3-carbothioamide", "NC(=S)c1ccsc1"],
    ["ethanethioamide", "CC(N)=S"],
    ["4-(2-pyrimidyl)phenol", "Oc1ccc(cc1)c1ncccn1"],
    ["2-(ethylenimino)ethanol", "OCCN1CC1"],
    ["decanoic acid anion", "CCCCCCCCCC(=O)[O-]"],
    ["ethanesulfonic acid anion", "CCS(=O)(=O)[O-]"],
  ]);
});
