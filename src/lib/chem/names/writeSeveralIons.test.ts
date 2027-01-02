import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;
const written = (smiles: string) => { const w = writeName(input(smiles)); return "name" in w ? [w.name, w.preferred] : w; };
type Case = [name: string, smiles: string];

/** Worked by hand from the rule named. Which parent is preferred hangs on the count of charges first (P-72.7 (a)): none is said to be preferred. */
const KINDS: Case[] = [
  // (an O- on a group of phosphorus is "oxido", P-72.6.2, cited by its letter)
  ["{[methoxy(oxido)phosphoryl]oxy}acetate", "COP(=O)([O-])OCC(=O)[O-]"],
  // (the acid of carbon before those of sulfur and phosphorus, P-41)
  ["{[oxido(2-sulfonatoethoxy)phosphoryl]oxy}acetate", "[O-]C(=O)COP(=O)([O-])OCCS(=O)(=O)[O-]"],
  // (beside cations, P-74.1.3)
  ["2-azaniumyl-3-{[methoxy(oxido)phosphoryl]oxy}propanoate", "COP(=O)([O-])OCC([NH3+])C(=O)[O-]"],
  // (an acid of phosphorus as the parent, the charge said behind it where "phosphate" leaves it open)
  ["4-oxidophenyl phosphate(3-)", "[O-]c1ccc(OP(=O)([O-])[O-])cc1"],
  ["(2-carboxylatoethyl)(methyl)phosphinate", "CP(=O)([O-])CCC(=O)[O-]"],
  // P-72.6.1: the prefix is the ending of the anion with "ato"
  ["4-(carbodithioato)-3-chlorobenzoate", "[S-]C(=S)c1ccc(cc1Cl)C(=O)[O-]"],
  ["{2-[(carbodithioato)amino]ethyl}carbamodithioate", "[S-]C(=S)NCCNC(=S)[S-]"],
  // P-14.5: "sulfanylidene" before "sulfido", though "sulfanyl" is before it
  ["2-methyl-4-sulfanylidene-6-sulfidoheptanoate", "[S-]C(C)CC(=S)CC(C)C(=O)[O-]"],
  ["4-sulfanylidene-4-sulfidobutanoate", "[S-]C(=S)CCC(=O)[O-]"],
  ["3-[(2-azaniumylethoxy)(oxido)phosphoryl]propanoate", "[O-]C(=O)CCP(=O)([O-])OCC[NH3+]"],
];
const CATIONS: Case[] = [
  // (more cations than anions, P-73.6, P-74.1.3; "diazaniumyl" would be a group of N-N, P-16.3.6)
  ["2,6-bis(azaniumyl)hexanoate", "[NH3+]CCCCC([NH3+])C(=O)[O-]"],
  ["(2S)-2,6-bis(azaniumyl)hexanoate", "[NH3+]CCCC[C@H]([NH3+])C(=O)[O-]"],
  ["3-[(3-azaniumylpropyl)azaniumyl]propanoate", "[NH3+]CCC[NH2+]CCC(=O)[O-]"],
  // (an acyl group on N+ is a group on azaniumyl, no amide)
  ["(acetylazaniumyl)acetate", "CC(=O)[NH2+]CC(=O)[O-]"],
  // (a ring with its charge and acids that are not on it: the anions as prefixes, P-72.6.1)
  ["7-(diethylamino)-3-(sulfonatomethyl)chromenylium", "CCN(CC)c1ccc2cc(CS(=O)(=O)[O-])c[o+]c2c1"],
];
const NITRIDES: Case[] = [
  // (P-72.2.2.1: of an amide the anion is an azanide with its acyl group)
  ["acetylazanide", "CC(=O)[NH-]"],
  ["acetyl(phenyl)azanide", "CC(=O)[N-]c1ccccc1"],
  ["(methanesulfonyl)(phenyl)azanide", "CS(=O)(=O)[N-]c1ccccc1"],
  // (in a ring "ide", senior to the =O, which are prefixes)
  ["2,5-dioxopyrrolidin-1-ide", "O=C1CCC(=O)[N-]1"],
  ["2,4,6-trioxo-1,3-diazinan-1-ide", "O=C1CC(=O)[N-]C(=O)N1"],
];

describe("ions with charges on groups of several kinds", () => {
  for (const [said, cases] of [["anions of two kinds", KINDS], ["cations beside anions", CATIONS], ["a charge on nitrogen", NITRIDES]] as const)
    it.each(cases)(`${said}: %s`, (name, smiles) => {
      expect(written(smiles)).toEqual([name, false]);
      const r = readName(name);
      expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(input(smiles)).text]);
    });
  // (two N in a row are hydrazine, P-68.3.1.2, whose ion is not written: no azanide with an amino group on it)
  it("gives no azanide to an ion of hydrazine", () => expect(writeName(input("CC(=O)[N-]NC(C)=O"))).toHaveProperty("none"));
  it("the anion of a sugar's phosphate by the sugar's name (P-102.5.6.1.2)", () => {
    const w = writeNames(smilesInput("O=P([O-])([O-])OC[C@H]1OC(O)(COP(=O)([O-])[O-])[C@@H](O)[C@@H]1O") as unknown as IdentityInput);
    expect("names" in w && w.names!.map((n) => [n.name, n.preferred])).toContainEqual(["1,6-di-O-phosphonato-D-fructofuranose", false]);
  });
});

describe("like rings with a charge each about one group (P-73.5.1.1)", () => {
  it.each([
    ["C[n+]1ccccc1CCc1cccc[n+]1C", "2,2'-(ethane-1,2-diyl)bis(1-methylpyridin-1-ium)"],
    ["CC[n+]1cc(C)ccc1CCCc1ccc(C)c[n+]1CC", "2,2'-(propane-1,3-diyl)bis(1-ethyl-5-methylpyridin-1-ium)"],
    ["c1cc[n+](cc1)CCC[n+]1ccccc1.[Br-].[Br-]", "1,1'-(propane-1,3-diyl)bis(pyridin-1-ium) dibromide"],
    ["C[N+]1(CCCC[N+]2(C)CCOCC2)CCOCC1", "4,4'-(butane-1,4-diyl)bis(4-methylmorpholin-4-ium)"],
    ["c1cc[n+](cc1)Cc1cc(C[n+]2ccccc2)cc(C[n+]2ccccc2)c1", "1,1',1''-[benzene-1,3,5-triyltris(methylene)]tris(pyridin-1-ium)"],
    ["C[n+]1ccn(c1)CCCn1cc[n+](C)c1", "1,1'-(propane-1,3-diyl)bis(3-methyl-1H-imidazol-3-ium)"],
    // (drawn with the charge beside the middle it is the same ion, and has the same name)
    ["Cn1cc[n+](c1)CCC[n+]1ccn(C)c1", "1,1'-(propane-1,3-diyl)bis(3-methyl-1H-imidazol-3-ium)"],
    // (parts that are not alike, and a ring with no charge)
    ["C[n+]1ccc(CCc2cc[n+](CC)cc2)cc1", "1-ethyl-4-[2-(1-methylpyridin-1-ium-4-yl)ethyl]pyridin-1-ium"],
    ["C[n+]1ccccc1CCc1ccncc1", "1-methyl-2-[2-(pyridin-4-yl)ethyl]pyridin-1-ium"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual([name, false]));
});

it.each(["[S-]C(=O)c1ccc(cc1Cl)C(=O)[O-]", "[O-]C(=S)c1ccc(cc1Cl)C(=O)[O-]"])("%s: a monothio acid's ion is one, whichever atom has the charge (P-72.6.1, P-72.2.2.2.1.1)", (smiles) =>
  expect(written(smiles)).toEqual(["4-(carbothioato)-3-chlorobenzoate", false]));

describe("anions of two kinds beside their cations, each a word in the order of the alphabet as cations are (P-65.6.2.1), and not said to be preferred", () => {
  it.each([
    ["C[N+](C)(C)CCCC[N+](C)(C)C.[Cl-].[Br-]", "N1,N1,N1,N4,N4,N4-hexamethylbutane-1,4-bis(aminium) bromide chloride"],
    ["[Cl-].[NH3+]CC[NH3+].CC([O-])=O", "ethane-1,2-bis(aminium) acetate chloride"],
    ["C[n+]1ccc(CCc2cccc[n+]2C)cc1.[Cl-].[Br-]", "1-methyl-2-[2-(1-methylpyridin-1-ium-4-yl)ethyl]pyridin-1-ium bromide chloride"],
  ])("%s", (smiles, name) => {
    expect(written(smiles)).toEqual([name, false]);
    const r = readName(name);
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(input(smiles)).text]);
  });
  it("has no name for what may be two salts", () => expect(writeName(input("C[N+](C)(C)C.CC[NH3+].[Cl-].[Br-]"))).toHaveProperty("none"));
  // (the charges are to cancel with the numbers that are said)
  it.each(["sodium bromide chloride", "ethane-1,2-bis(aminium) dichloride iodide"])("does not read %s", (name) => expect(readName(name)).toHaveProperty("stopped"));
});
