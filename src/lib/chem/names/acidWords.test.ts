import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(smilesInput(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [`${name}: ${r.stopped.said}`];
};

/** The name in use, the systematic name, and the structure worked out from that by hand. */
const NAMES: [string, string, string][] = [
  ["valeric acid", "pentanoic acid", "CCCCC(=O)O"],
  ["caproamide", "hexanamide", "CCCCCC(=O)N"],
  ["capronitrile", "hexanenitrile", "CCCCCC#N"],
  ["ethyl caprylate", "ethyl octanoate", "CCCCCCCC(=O)OCC"],
  ["capric acid", "decanoic acid", "CCCCCCCCCC(=O)O"],
  ["isovaleraldehyde", "3-methylbutanal", "CC(C)CC=O"],
  ["pivalamide", "2,2-dimethylpropanamide", "CC(C)(C)C(=O)N"],
  ["oleamide", "(9Z)-octadec-9-enamide", "CCCCCCCC/C=C\\CCCCCCCC(=O)N"],
  ["crotonic acid", "(2E)-but-2-enoic acid", "C/C=C/C(=O)O"],
  ["cis-crotonic acid", "(2Z)-but-2-enoic acid", "C/C=C\\C(=O)O"],
  ["tiglic acid", "(2E)-2-methylbut-2-enoic acid", "C/C=C(C)/C(=O)O"],
  ["angelic acid", "(2Z)-2-methylbut-2-enoic acid", "C/C=C(C)\\C(=O)O"],
  ["sorbic acid", "(2E,4E)-hexa-2,4-dienoic acid", "C/C=C/C=C/C(=O)O"],
  ["citraconic acid", "(2Z)-2-methylbut-2-enedioic acid", "OC(=O)/C(C)=C\\C(=O)O"],
  ["mesaconic acid", "(2E)-2-methylbut-2-enedioic acid", "OC(=O)/C(C)=C/C(=O)O"],
  ["itaconic acid", "2-methylidenebutanedioic acid", "OC(=O)C(=C)CC(=O)O"],
  ["azelaic acid", "nonanedioic acid", "OC(=O)CCCCCCCC(=O)O"],
  ["diethyl sebacate", "diethyl decanedioate", "CCOC(=O)CCCCCCCCC(=O)OCC"],
  ["N,N'-dimethyladipamide", "N1,N6-dimethylhexanediamide", "CNC(=O)CCCCC(=O)NC"],
  ["3-nitrophthalonitrile", "3-nitrobenzene-1,2-dicarbonitrile", "N#Cc1cccc([N+](=O)[O-])c1C#N"],
  ["methyl levulinate", "methyl 4-oxopentanoate", "CC(=O)CCC(=O)OC"],
  ["glyoxylic acid", "oxoacetic acid", "O=CC(=O)O"],
  ["glycolamide", "2-hydroxyacetamide", "OCC(=O)N"],
  ["nicotinamide", "pyridine-3-carboxamide", "NC(=O)c1cccnc1"],
  ["6-methylpicolinic acid", "6-methylpyridine-2-carboxylic acid", "Cc1cccc(n1)C(=O)O"],
  ["1-methylpipecolic acid", "1-methylpiperidine-2-carboxylic acid", "CN1CCCCC1C(=O)O"],
  ["ethyl isonipecotate", "ethyl piperidine-4-carboxylate", "CCOC(=O)C1CCNCC1"],
  ["N-acetylanthranilic acid", "2-acetamidobenzoic acid", "CC(=O)Nc1ccccc1C(=O)O"],
  ["propyl gallate", "propyl 3,4,5-trihydroxybenzoate", "CCCOC(=O)c1cc(O)c(O)c(O)c1"],
  ["5-bromovanillic acid", "3-bromo-4-hydroxy-5-methoxybenzoic acid", "COc1cc(cc(Br)c1O)C(=O)O"],
  ["syringaldehyde", "4-hydroxy-3,5-dimethoxybenzaldehyde", "COc1cc(C=O)cc(OC)c1O"],
  ["orsellinic acid", "2,4-dihydroxy-6-methylbenzoic acid", "Cc1cc(O)cc(O)c1C(=O)O"],
  ["ethyl caffeate", "ethyl (2E)-3-(3,4-dihydroxyphenyl)prop-2-enoate", "CCOC(=O)/C=C/c1ccc(O)c(O)c1"],
  ["(E)-ferulic acid", "(2E)-3-(4-hydroxy-3-methoxyphenyl)prop-2-enoic acid", "OC(=O)/C=C/c1ccc(O)c(OC)c1"],
  ["sinapic acid", "(2E)-3-(4-hydroxy-3,5-dimethoxyphenyl)prop-2-enoic acid", "OC(=O)/C=C/c1cc(OC)c(O)c(OC)c1"],
  ["p-coumaric acid", "(2E)-3-(4-hydroxyphenyl)prop-2-enoic acid", "OC(=O)/C=C/c1ccc(O)cc1"],
  ["4-aminohippuric acid", "N-(4-aminobenzoyl)glycine", "Nc1ccc(cc1)C(=O)NCC(=O)O"],
  ["5-fluoroorotic acid", "5-fluoro-2,6-dioxo-1,2,3,6-tetrahydropyrimidine-4-carboxylic acid", "OC(=O)C1=C(F)C(=O)NC(=O)N1"],
  ["tropic acid", "3-hydroxy-2-phenylpropanoic acid", "OCC(C(=O)O)c1ccccc1"],
  ["mandelonitrile", "hydroxy(phenyl)acetonitrile", "N#CC(O)c1ccccc1"],
  ["sulfanilic acid", "4-aminobenzenesulfonic acid", "Nc1ccc(cc1)S(=O)(=O)O"],
  ["N1-phenylsulfanilamide", "4-amino-N-phenylbenzenesulfonamide", "Nc1ccc(cc1)S(=O)(=O)Nc1ccccc1"],
  ["N4-acetylsulfanilamide", "N-(4-sulfamoylphenyl)acetamide", "CC(=O)Nc1ccc(cc1)S(=O)(=O)N"],
  ["N-acetyltaurine", "2-acetamidoethane-1-sulfonic acid", "CC(=O)NCCS(=O)(=O)O"],
  ["5,5-diphenylhydantoin", "5,5-diphenylimidazolidine-2,4-dione", "O=C1NC(=O)NC1(c1ccccc1)c1ccccc1"],
  ["5,5-diethylbarbituric acid", "5,5-diethyl-1,3-diazinane-2,4,6-trione", "CCC1(CC)C(=O)NC(=O)NC1=O"],
  ["2-methyl-1,4-naphthoquinone", "2-methylnaphthalene-1,4-dione", "CC1=CC(=O)c2ccccc2C1=O"],
  ["S-methylglutathione", "L-gamma-glutamyl-S-methyl-L-cysteinylglycine", "N[C@@H](CCC(=O)N[C@@H](CSC)C(=O)NCC(=O)O)C(=O)O"],
  ["O-acetyl-L-carnitine", "(3R)-3-acetyloxy-4-(trimethylazaniumyl)butanoate", "CC(=O)O[C@H](CC(=O)[O-])C[N+](C)(C)C"],
  ["acrolein", "prop-2-enal", "C=CC=O"],
  ["lauryl alcohol", "dodecan-1-ol", "CCCCCCCCCCCCO"],
  ["ethyl mercaptan", "ethanethiol", "CCS"],
  ["3-ketobutanoic acid", "3-oxobutanoic acid", "CC(=O)CC(=O)O"],
  ["4-chloranylbenzaldehyde", "4-chlorobenzaldehyde", "O=Cc1ccc(Cl)cc1"],
  ["ethyl methanesulphonate", "ethyl methanesulfonate", "CCOS(C)(=O)=O"],
  ["para-aminobenzoic acid", "4-aminobenzoic acid", "Nc1ccc(cc1)C(=O)O"],
  ["ortho-chlorotoluene", "2-chlorotoluene", "Cc1ccccc1Cl"],
  // (a Greek letter counts from the group that gives the name: beside an acid's own carbon, or the carbon the N or O is on)
  ["alpha-aminopropionic acid", "2-aminopropanoic acid", "CC(N)C(=O)O"],
  ["beta-hydroxybutyric acid", "3-hydroxybutanoic acid", "CC(O)CC(=O)O"],
  ["beta-hydroxyoctanoic acid", "3-hydroxyoctanoic acid", "CCCCCC(O)CC(=O)O"],
  ["gamma-aminopropanol", "3-aminopropan-1-ol", "NCCCO"],
  ["beta-phenylethylamine", "2-phenylethan-1-amine", "NCCc1ccccc1"],
  ["beta-chloroethyl acetate", "2-chloroethyl acetate", "CC(=O)OCCCl"],
];

describe("acids, amides and amines by their names in use", () => {
  it.each(NAMES)("%s is %s", (name, _systematic, smiles) => expect(read(name)[0]).toBe(key(smiles)));
  it.each(NAMES.slice(0, 24))("%s and %s are one compound", (name, systematic) => expect(read(systematic)[0]).toBe(read(name)[0]));
  it("takes a letter before phenylethylamine for the chain's, and gives every compound the word alone can mean", () => {
    expect(read("beta-methylphenylethylamine")).toEqual([key("CC(CN)c1ccccc1")]);
    expect(read("phenylethylamine")).toEqual(["NCCc1ccccc1", "CC(N)c1ccccc1", "CCNc1ccccc1"].map(key));
  });
  it("N-acetylsulfanilamide may be either, its amine first", () => expect(read("N-acetylsulfanilamide")).toEqual(["CC(=O)Nc1ccc(cc1)S(N)(=O)=O", "CC(=O)NS(=O)(=O)c1ccc(N)cc1"].map(key)));
  it.each(["beta-nitrobutane", "beta-aminopropan-2-ol", "alpha-chlorohexanedioic acid", "caproyl-", "naphthoquinone"])("%s does not say which, and is refused", (name) => expect("stopped" in readName(name)).toBe(true));
});
