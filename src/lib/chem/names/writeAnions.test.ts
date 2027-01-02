import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;
const ids = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };

/** Worked by hand, with the rule. */
const SAID: [name: string, smiles: string, rule: string][] = [
  // a hydron gone from carbon: the chain or ring that has the charge is the parent, every group before it (P-72.7, P-41)
  ["2-oxobutan-1-ide", "CCC(=O)[CH2-]", "P-72.2.2.1"],
  ["3,5-dioxoheptan-4-ide", "CCC(=O)[CH-]C(=O)CC", "P-72.2.2.1"],
  ["1,3-dioxo-1,3-dipropoxypropan-2-ide", "CCCOC(=O)[CH-]C(=O)OCCC", "P-72.2.2.1"],
  ["2-oxocyclopentan-1-ide", "O=C1CCC[CH-]1", "P-72.2.2.1"],
  ["1-nitropropan-1-ide", "CC[CH-][N+](=O)[O-]", "P-72.2.2.1"],
  ["(ethanesulfonyl)methanide", "CCS(=O)(=O)[CH2-]", "P-72.2.2.1"],
  ["1-cyanoethan-1-ide", "C[CH-]C#N", "P-72.2.2.1"],
  // the other hydrogen of the pair beside the charge's place (P-72.2.2.1.1, P-14.7); a ring with more hydro has all of it before its name
  ["pyridin-1(2H)-ide", "C1=CC=C[N-]C1", "P-72.2.2.1.1"],
  ["3-methylpyridin-1(4H)-ide", "CC1=C[N-]C=CC1", "P-72.2.2.1.1"],
  ["quinolin-1(4H)-ide", "C1=C[N-]c2ccccc2C1", "P-72.2.2.1.1"],
  ["1,2,3,6-tetrahydropyridin-1-ide", "C1=CCC[N-]C1", "P-72.2.2.1"],
  ["3-methylcyclopenta-2,4-dien-1-ide", "CC1=C[CH-]C=C1", "P-72.2.2.1"],
  ["6-methyl-1H-inden-1-ide", "Cc1ccc2C=C[CH-]c2c1", "P-72.2.2.1"],
  ["9-methyl-9H-fluoren-9-ide", "C[C-]1c2ccccc2-c2ccccc12", "P-72.2.2.1"],
  ["4-ethylbenzen-1-ide", "CCc1cc[c-]cc1", "P-72.2.2.1"],
  // on nitrogen, by the hydride, with the acyl groups of imidic and carbonic acids
  ["butanimidoylazanide", "CCCC(=N)[NH-]", "P-65.1.7.2.2"],
  ["ethyl(N-ethylpropanimidoyl)azanide", "CCC(=NCC)[N-]CC", "P-65.1.7.2.2"],
  ["(benzenecarboximidoyl)(methyl)azanide", "C[N-]C(=N)c1ccccc1", "P-65.1.7.2.2"],
  ["ethyl(N'-ethyl-N,N-dimethylcarbamimidoyl)azanide", "CCN=C(N(C)C)[N-]CC", "P-66.4.1.2.1.3"],
  ["ethyl(propoxycarbonyl)azanide", "CCCOC(=O)[N-]CC", "P-65.6.3.2.3"],
  ["hydroxy(propanoyl)azanide", "CCC(=O)[N-]O", "P-72.2.2.2.4"],
  // on the oxygen of a hydroxylamine, an oxime, a hydroxamic acid and an aci-nitro compound
  ["(butan-2-ylidene)aminoxide", "CCC(C)=N[O-]", "P-72.2.2.2.2"],
  ["propanoylaminoxide", "CCC(=O)N[O-]", "P-72.2.2.2.2"],
  ["propylideneazinate", "CCC=[N+]([O-])[O-]", "P-67.1.6"],
  ["(butan-2-ylidene)azinate", "CCC(C)=[N+]([O-])[O-]", "P-67.1.6"],
  // on the chalcogen of an acid, whose word has the charge behind it where groups are on it and hydrogen could be
  ["O-propyl carbonothioate(1-)", "CCCOC(=O)[S-]", "P-65.6.3.3.5"],
  ["O,O-dipropyl phosphorothioate(1-)", "CCCOP(=O)([S-])OCCC", "P-67.1.3.2"],
  ["O,O-dimethyl phosphorodithioate(1-)", "COP(=S)([S-])OC", "P-67.1.3.2"],
  ["O-propyl phosphorothioate(2-)", "CCCOP([O-])(=O)[S-]", "P-67.1.3.2"],
  ["diethylphosphinodithioate", "CCP(CC)(=S)[S-]", "P-67.1.3.2"],
  ["propaneselenoate", "CCC(=O)[Se-]", "P-72.2.2.2.1.1"],
  ["propane-1-sulfonothioate", "CCCS(=O)(=O)[S-]", "P-72.2.2.2.1.1"],
  ["4-methylbenzene-1-selenolate", "Cc1ccc([Se-])cc1", "P-72.2.2.2.2"],
  // a hydride ion added to boron
  ["trifluoro(4-methylphenyl)boranuide", "F[B-](F)(F)c1ccc(C)cc1", "P-72.3"],
  ["tris(propanoyloxy)boranuide", "CCC(=O)O[BH-](OC(=O)CC)OC(=O)CC", "P-72.3"],
];
/** The kinds that a marked example or a plain sentence has, with no atom as senior that can have the charge as well. */
const PREFERRED: [name: string, smiles: string, rule: string][] = [
  ["methanide", "[CH3-]", "P-72.2.1"],
  ["pentan-1-ide", "CCCC[CH2-]", "P-72.2.2.1"],
  ["but-1-yn-1-ide", "CCC#[C-]", "P-72.2.2.1"],
  ["cyclopenta-2,4-dien-1-ide", "c1cc[cH-]c1", "P-72.2.1"],
  ["dipropylphosphanide", "CCC[P-]CCC", "P-72.2.2.1"],
  ["diethylaminoxide", "CCN(CC)[O-]", "P-72.2.2.2.2"],
  ["tetraethylboranuide", "CC[B-](CC)(CC)CC", "P-72.3"],
  ["tetraphenylboranuide", "c1ccc([B-](c2ccccc2)(c2ccccc2)c2ccccc2)cc1", "P-72.3"],
];

describe("names of anions of no neutral class", () => {
  it.each(SAID)("%s, not said to be preferred: %s (%s)", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it.each(PREFERRED)("%s: %s (%s)", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: true }));
  it.each([...SAID, ...PREFERRED])("%s is read back", (name, smiles) => expect(ids(name)).toContain(identity(input(smiles)).text));
  // (one ion of a thio acid of carbon or phosphorus, whichever atom its charge is drawn on)
  it.each([
    ["CCCOC(=O)[S-]", "CCCOC([O-])=S"],
    ["CCCOP(=O)([S-])OCCC", "CCCOP([O-])(=S)OCCC"],
    ["CCCOP([O-])(=O)[S-]", "CCCOP([O-])([O-])=S"],
    ["CCC(=O)[Se-]", "CCC([O-])=[Se]"],
  ])("%s has the name of %s", (one, other) => expect(writeName(input(other))).toEqual(writeName(input(one))));
  // (each drawing of the double bonds of a ring, whose own C=N is no group beside the charge)
  it.each([
    ["[(pyridin-2-yl)methylidene]azinate", "c1ccnc(c1)C=[N+]([O-])[O-]", "C1=CC=NC(=C1)C=[N+]([O-])[O-]", "C1C=CN=C(C=1)C=[N+]([O-])[O-]"],
    ["[1-(pyridin-2-yl)ethylidene]aminoxide", "CC(=N[O-])c1ccccn1", "CC(=N[O-])C1=CC=CC=N1", "CC(=N[O-])C1C=CC=CN=1"],
    ["methyl[N-(pyridin-2-yl)methanimidoyl]azanide", "C[N-]C=Nc1ccccn1", "C[N-]C=NC1=CC=CC=N1", "C[N-]C=NC1C=CC=CN=1"],
    ["nitro(pyridin-2-yl)methanide", "[O-][N+](=O)[CH-]c1ccccn1", "[O-][N+](=O)[CH-]C1=CC=CC=N1", "[O-][N+](=O)[CH-]C1C=CC=CN=1"],
  ])("%s", (name, ...drawings) => { for (const smiles of drawings) expect(writeName(input(smiles))).toEqual({ name, preferred: false }); });
  // (an enolate is the alcohol's anion where its charge is on oxygen, P-72.2.2.2.2)
  it("an enolate has the name of its drawing", () => expect(writeName(input("CCC([O-])=C"))).toEqual({ name: "but-1-en-2-olate", preferred: false }));
  // (a carbanion and an acid's anion in one, an ylide, two N in a row: not settled)
  it.each(["[CH2-]CC([O-])=O", "C[S+](C)[CH2-]", "C[N-]N(C)C", "CC[S-].[CH3-]"])("%s has no name", (smiles) => expect(writeName(input(smiles))).toHaveProperty("none"));
});

describe("the words of an anion in the order of the alphabet (P-14.5)", () => {
  // (the H of a place, a configuration before a group and "tert" do not count)
  it.each([
    ["(tert-butoxycarbonyl)(1H-indol-3-yl)azanide", "CC(C)(C)OC(=O)[N-]C1=CNC2=CC=CC=C12"],
    ["ethanimidoyl(1H-indol-3-yl)azanide", "CC(=N)[N-]C1=CNC2=CC=CC=C12"],
    ["(1H-indol-3-yl)(propoxycarbonyl)azanide", "CCCOC(=O)[N-]C1=CNC2=CC=CC=C12"],
    ["carbamimidoyl[(2R)-2-hydroxypropyl]azanide", "NC(=N)[N-]C[C@@H](C)O"],
    ["calcium tert-butoxide chloride", "[Ca+2].CC(C)(C)[O-].[Cl-]"],
    ["calcium tert-butoxide ethoxide", "[Ca+2].CC(C)(C)[O-].CC[O-]"],
  ])("%s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
});

describe("words of an anion with the same letters: the lower places first (P-14.5.4), whichever is drawn first", () => {
  it.each([
    ["(N,N-dimethylcarbamimidoyl)(N,N'-dimethylcarbamimidoyl)azanide", "CN(C)C(=N)[N-]C(=NC)NC", "CNC(=NC)[N-]C(=N)N(C)C"],
    ["calcium butan-1-aminide butan-2-aminide", "[Ca+2].CCCC[NH-].CCC(C)[NH-]", "[Ca+2].CCC(C)[NH-].CCCC[NH-]"],
  ])("%s", (name, ...drawn) => expect(drawn.map((smiles) => writeName(input(smiles)))).toEqual(drawn.map(() => ({ name, preferred: false }))));
});

describe("their salts", () => {
  it.each([
    ["sodium O,O-dipropyl phosphorothioate", "[Na+].CCCOP(=O)([S-])OCCC", false],
    ["potassium O-propyl carbonodithioate", "[K+].CCCOC(=S)[S-]", false],
    ["calcium bis(O,O-dimethyl phosphorodithioate)", "[Ca+2].COP(=S)([S-])OC.COP(=S)([S-])OC", false],
    ["magnesium bis(cyclopenta-2,4-dien-1-ide)", "[Mg+2].[CH-]1C=CC=C1.[CH-]1C=CC=C1", false],
    ["sodium 3,5-dioxoheptan-4-ide", "[Na+].CCC(=O)[CH-]C(=O)CC", false],
    ["sodium triethylboranuide", "[Na+].CC[BH-](CC)CC", true],
    // (beside a metal the carbon is as often bonded to it, and the compound's name another: P-69)
    ["lithium pentan-1-ide", "[Li+].CCCC[CH2-]", false],
  ])("%s", (name, smiles, preferred) => expect(writeName(input(smiles))).toEqual({ name, preferred }));
});

describe("anions read by their names", () => {
  it.each([
    ["methylsilanuide", "C[SiH4-]"],
    ["tetramethylphosphanuide", "C[P-](C)(C)C"],
    ["1,1-dimethylborinan-1-uide", "C[B-]1(C)CCCCC1"],
    ["cyclopentadienide", "[CH-]1C=CC=C1"],
    ["pentamethylcyclopentadienide", "CC1=C(C)[C-](C)C(C)=C1C"],
    ["sodium tetraphenylborate", "[Na+].c1ccc([B-](c2ccccc2)(c2ccccc2)c2ccccc2)cc1"],
    ["lithium triflimide", "[Li+].FC(F)(F)S(=O)(=O)[N-]S(=O)(=O)C(F)(F)F"],
    ["potassium ethyl xanthate", "[K+].CCOC(=S)[S-]"],
    ["lithium phenylacetylide", "[Li+].[C-]#Cc1ccccc1"],
  ])("%s", (name, smiles) => expect(ids(name)).toEqual([identity(input(smiles)).text]));
});

describe("the older word for an oxide of an amine is never read as an ion of hydroxylamine", () => {
  // (P-62.5: an amine with three groups takes "N-oxide"; beside the name of a base "aminoxide" is that oxide, not a salt of hydroxylamine)
  it.each(["atropine aminoxide", "trimethylamine aminoxide", "N-methylmorpholine aminoxide", "dimethylethylaminoxide", "diphenylmethylaminoxide", "dimethyldodecylaminoxide"])("%s is not read", (name) =>
    expect(readName(name)).toHaveProperty("stopped"));
  it.each([
    ["sodium aminoxide", "[Na+].N[O-]"],
    ["diethylaminoxide", "CCN(CC)[O-]"],
    ["(diphenylmethyl)aminoxide", "[O-]NC(C1=CC=CC=C1)C1=CC=CC=C1"],
    ["tert-butyl(methyl)aminoxide", "CC(C)(C)N(C)[O-]"],
    ["2-hydroxyethylaminoxide", "OCCN[O-]"],
  ])("%s is", (name, smiles) => expect(ids(name)).toEqual([identity(input(smiles)).text]));
});

describe("the anions of amino acids (P-103.2.4.2)", () => {
  it.each([
    ["glycinate", "NCC([O-])=O"],
    ["L-alaninate", "C[C@H](N)C([O-])=O"],
    ["sodium L-alaninate", "[Na+].C[C@H](N)C([O-])=O"],
  ])("%s", (name, smiles) => expect(writeNames(input(smiles))).toMatchObject({ names: [{ name, preferred: false }, { preferred: false }] }));
});

describe("a hydride ion is added only to an atom that has a place for it (P-72.3)", () => {
  // (carbon, nitrogen and oxygen hold no fifth pair: what the name would mean is no ion)
  it.each(["methanuide", "1H-inden-1-uide", "benzen-1-uide", "azanuide", "oxidanuide"])("%s is not read", (name) => expect(readName(name)).toHaveProperty("stopped"));
  it.each([["sulfanuide", "[SH3-]"], ["phosphanuide", "[PH4-]"], ["boranuide", "[BH4-]"]])("%s is", (name, smiles) => expect(ids(name)).toEqual([identity(input(smiles)).text]));
});
