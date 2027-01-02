import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(smilesInput(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : `refused: ${r.stopped.said}`;
};
/** Each name by the rule beside it, its structures worked out by hand from what the rule says each affix stands for. */
const all = (rows: [string, ...string[]][]) => it.each(rows)("%s", (name, ...smiles) => expect(read(name)).toEqual(smiles.map(key)));

describe("carboxylic acids with their oxygens replaced", () => {
  // =N-NH2 for =O, P-65.1.3.2.1, with S and Se for the O of the OH beside it, P-65.1.5.1
  all([
    ["pentanehydrazonic acid", "CCCCC(=NN)O"],
    ["cyclopentanecarbohydrazonic acid", "C1CCCC1C(=NN)O"],
    ["pentanedihydrazonic acid", "OC(=NN)CCCC(=NN)O"],
    ["pentanehydrazonothioic acid", "CCCCC(=NN)S"],
    ["thiophene-2-carboximidoselenoic acid", "S1C=CC=C1C(=N)[SeH]"],
    ["methyl butanehydrazonate", "CCCC(=NN)OC"],
  ]);
  // two kinds of chalcogen: the letter is that of the hydrogen's atom, and without it both are given
  all([
    ["pentaneselenothioic S-acid", "CCCCC(=[Se])S"],
    ["pentaneselenothioic Se-acid", "CCCCC(=S)[SeH]"],
    ["pentaneselenothioic acid", "CCCCC(=[Se])S", "CCCCC(=S)[SeH]"],
    ["pentanediselenoic acid", "CCCCC(=[Se])[SeH]"],
    ["butanetelluroic O-acid", "CCCC(=[Te])O"],
    ["Se-methyl propaneselenoate", "CCC(=O)[Se]C"],
  ]);
  // the peroxy acids, P-65.1.5.3: the first letter is the atom on the carbon
  all([
    ["pentane(thioperoxoic) OS-acid", "CCCCC(=O)OS"],
    ["cyclopentanecarbo(thioperoxoic) SO-acid", "C1CCCC1C(=O)SO"],
    ["furan-2-carboperoxothioic acid", "O1C=CC=C1C(=S)OO"],
    ["OS-ethyl propane(thioperoxoate)", "CCC(=O)OSCC"],
    ["SO-methyl furan-2-(carbothioperoxoate)", "O1C=CC=C1C(=O)SOC"],
  ]);
});

describe("sulfonic and sulfinic acids, and those of selenium and tellurium, with their oxygens replaced", () => {
  // P-65.3.1.2 to P-65.3.1.5
  all([
    ["ethanesulfonoperoxoic acid", "CCS(=O)(=O)OO"],
    ["propane-2-sulfonothioic O-acid", "CC(C)S(=O)(=S)O"],
    ["propane-2-sulfonothioic S-acid", "CC(C)S(=O)(=O)S"],
    ["ethanesulfinimidic acid", "CCS(=N)O"],
    ["pyridine-3-sulfonodiimidic acid", "N1=CC=CC(=C1)S(=N)(=N)O"],
    ["ethanesulfonohydrazonic acid", "CCS(=O)(=NN)O"],
    ["thiophene-2-selenonohydrazonimidothioic acid", "S1C=CC=C1[Se](=NN)(=N)S"],
    ["N-hydroxyethanesulfonimidic acid", "CCS(=O)(=NO)O"],
    ["OS-ethyl methanesulfono(thioperoxoate)", "CS(=O)(=O)OSCC"],
  ]);
});

describe("their acyl groups, and the acids as groups", () => {
  // P-65.1.7.2.2, P-65.3.2.2.2, P-65.2.1.5, P-65.2.1.6, P-65.3.2.1
  all([
    ["propaneselenoyl chloride", "CCC(=[Se])Cl"],
    ["cyclohexanecarbohydrazonoyl chloride", "C1CCCCC1C(=NN)Cl"],
    ["thiophene-2-selenonothioyl chloride", "S1C=CC=C1[Se](=O)(=S)Cl"],
    ["3-(hydroxycarbonothioyl)benzoic acid", "OC(=O)C1=CC(=CC=C1)C(=S)O"],
    ["methyl 3-(ethoxysulfinothioyl)benzoate", "COC(=O)C1=CC(=CC=C1)S(=S)OCC"],
    ["3-(C-hydroxycarbonimidoyl)benzoic acid", "OC(=O)C1=CC(=CC=C1)C(=N)O"],
    ["3-(C,N-dihydroxycarbonimidoyl)benzoic acid", "OC(=O)C1=CC(=CC=C1)C(=NO)O"],
    ["3-(C-hydroxycarbonohydrazonoyl)benzoic acid", "OC(=O)C1=CC(=CC=C1)C(=NN)O"],
    ["3-(ethylcarbonimidoyl)benzoic acid", "OC(=O)C1=CC(=CC=C1)C(=N)CC"],
    ["3-(thiocarboxy)propanoic acid", "OC(=O)CCC(=O)S", "OC(=O)CCC(=S)O"],
    ["3-(dithiocarboxy)benzoic acid", "OC(=O)C1=CC(=CC=C1)C(=S)S"],
    ["4-(trithiosulfo)benzoic acid", "OC(=O)C1=CC=C(C=C1)S(=S)(=S)S"],
    ["4-selenonobutanoic acid", "OC(=O)CCC[Se](=O)(=O)O"],
  ]);
  it("is no group between two others with something on its nitrogen alone", () => {
    expect(read("3-(N-ethylcarbonimidoyl)benzoic acid")).toMatch(/^refused/);
  });
  it("leaves a place open that the rule calls unknown", () => {
    expect(read("3-(dithiocarbonoperoxoyl)benzoic acid")).toMatch(/^refused/);
  });
});

describe("carbonic and carbamic acid with their oxygens replaced", () => {
  // P-65.2.1.2 to P-65.2.1.5
  all([
    ["carbonofluoridic acid", "OC(=O)F"],
    ["carbonochloridothioic O-acid", "OC(=S)Cl"],
    ["carbonochloridimidothioic acid", "SC(=N)Cl"],
    ["carbonocyanidic acid", "OC(=O)C#N"],
    ["ethyl carbonisothiocyanatidate", "CCOC(=O)N=C=S"],
    ["carbonodiperoxoic acid", "OOC(=O)OO"],
    ["carbono(thioperoxoic) OS-acid", "OC(=O)OS"],
    ["carbonohydrazonodithioic acid", "SC(=NN)S"],
    ["carbamoselenoic acid", "NC(=O)[SeH]", "NC(=[Se])O"],
    ["O-methyl carbamoselenoate", "NC(=[Se])OC"],
    ["Se,Se-dimethyl carbonodiselenoate", "C[Se]C(=O)[Se]C"],
    ["carbamimido(thioperoxoic) OS-acid", "NC(=N)OS"],
    ["3-carbonobromidoylbenzoic acid", "OC(=O)C1=CC(=CC=C1)C(=O)Br"],
    ["4-carbonocyanidothioylbenzoic acid", "OC(=O)C1=CC=C(C=C1)C(=S)C#N"],
  ]);
  it("does not say on which atom one group is where no letter does", () => {
    expect(read("phenyl carbonochloridothioate")).toMatch(/^refused/);
  });
});

describe("anhydrides with other chalcogens in them", () => {
  // the class name says what holds the two acyl groups, the acids' names what their =O is: P-65.7.3, P-65.7.4; cyanic and phosphinous acid as in P-65.7.2
  all([
    ["butanethioic anhydride", "CCCC(=S)OC(=S)CCC"],
    ["acetic butanethioic anhydride", "CC(=O)OC(=S)CCC"],
    ["butanethioic propanethioic thioanhydride", "CCCC(=S)SC(=S)CC"],
    ["propanoic selenoanhydride", "CCC(=O)[Se]C(=O)CC"],
    ["benzoic butanethioic telluroanhydride", "C1=CC=CC=C1C(=O)[Te]C(=S)CCC"],
    ["propanoic dithioperoxyanhydride", "CCC(=O)SSC(=O)CC"],
    ["propanoic thioperoxyanhydride", "CCC(=O)SOC(=O)CC"],
    ["cyanic propanoic anhydride", "CCC(=O)OC#N"],
    ["benzoic diethylphosphinous anhydride", "C1=CC=CC=C1C(=O)OP(CC)CC"],
  ]);
  it("does not choose which of two acids is on the sulfur of a thioperoxyanhydride, nor take a hydrogen of sulfur", () => {
    expect(read("benzoic propanoic thioperoxyanhydride")).toMatch(/^refused/);
    expect(read("propanedithioic anhydride")).toMatch(/^refused/);
  });
});

describe("groups and acids of cyanic acid, and longer carbonic acids", () => {
  // P-65.2.2, P-65.2.3
  all([
    ["4-(thiocyanato)butanoic acid", "OC(=O)CCCSC#N"],
    ["4-cyanatotoluene", "CC1=CC=C(C=C1)OC#N"],
    ["(selenocyanato)acetic acid", "OC(=O)C[Se]C#N"],
    ["peroxycyanic acid", "N#COO"],
    ["dithioperoxycyanic acid", "N#CSS"],
    ["tricarbonic acid", "OC(=O)OC(=O)OC(=O)O"],
    ["tetracarbonic acid", "OC(=O)OC(=O)OC(=O)OC(=O)O"],
  ]);
});

describe("words the new endings could be taken into", () => {
  all([
    ["hexanedithioic acid", "CCCCCC(=S)S"],
    ["Se-methylselenocysteine", "C[Se]CC(N)C(=O)O"],
    ["S-methyl N,N-dimethylcarbamothioate", "CSC(=O)N(C)C"],
    ["methyl benzenecarboperoxoate", "COOC(=O)C1=CC=CC=C1"],
    ["4-isothiocyanatobenzoic acid", "OC(=O)C1=CC=C(C=C1)N=C=S"],
    ["methyl thiocyanate", "CSC#N"],
    ["acetic propanoic anhydride", "CC(=O)OC(=O)CC"],
    ["benzoic peroxyanhydride", "C1=CC=CC=C1C(=O)OOC(=O)C1=CC=CC=C1"],
    ["4-(N-hydroxypropanimidoyl)benzoic acid", "OC(=O)C1=CC=C(C=C1)C(CC)=NO"],
    ["4-(N,S-dimethylsulfonimidoyl)benzoic acid", "OC(=O)C1=CC=C(C=C1)S(C)(=O)=NC"],
  ]);
});
