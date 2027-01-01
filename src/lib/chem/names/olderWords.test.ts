import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
type Row = [string, string];
/** One reading, this one. */
const only = (rows: Row[]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
const refused = (names: string[]) => it.each(names)("%s is refused", (name) => expect("stopped" in readName(name)).toBe(true));

// P-16.5.1.1: in its brackets a group has its own numbers; older names keep them apart from the parent's with primes
describe("primes on a group's own places", () => {
  only([
    ["1-(4'-hydroxyphenyl)ethanol", "CC(O)c1ccc(O)cc1"],
    ["2-methyl-3-(3'-carboxybutyl)-1,4-naphthoquinone", "CC1=C(CCC(C)C(=O)O)C(=O)c2ccccc2C1=O"],
    ["3-[(1'R)-1'-hydroxyethyl]pyridine", "C[C@@H](O)c1cccnc1"],
    ["4-[4'-(3''-chlorophenyl)butyl]pyridine", "Clc1cccc(CCCCc2ccncc2)c1"],
    ["bis(2'-bromoethyl) ether", "BrCCOCCBr"],
  ]);
  // (they are the second ring's own here)
  only([["4-(4'-chloro[1,1'-biphenyl]-4-yl)pyridine", "Clc1ccc(cc1)-c1ccc(cc1)-c1ccncc1"]]);
  refused(["4-(4'-chlorobiphenyl)pyridine", "1-(4'-chloro-3-methylphenyl)ethanol", "1-(7'-chlorophenyl)ethanol"]);
});

// P-31.1.2.1: the two alkenes' older words with groups on them
describe("ethylene and propylene with groups on them", () => {
  only([["iodoethylene", "C=CI"], ["bromoethylene", "C=CBr"], ["1,1-dichloroethylene", "C=C(Cl)Cl"], ["trans-1,2-dichloroethylene", "Cl/C=C/Cl"], ["tetracyanoethylene", "N#CC(C#N)=C(C#N)C#N"], ["methoxyethylene", "COC=C"], ["3-chloropropylene", "C=CCCl"]]);
  refused(["polyoxyethylene", "oxyethylene", "polytetrafluoroethylene", "dioxyethylene", "methylene", "trimethylene", "polyoxypropylene"]);
});

// P-22.2.1: symmetrical 1,3,5, asymmetrical 1,2,4
describe("triazines by their letters", () => {
  only([["s-triazine", "c1ncncn1"], ["2-chloro-4,6-dimethoxy-s-triazine", "COc1nc(Cl)nc(OC)n1"], ["3-phenyl-as-triazine", "c1ccc(cc1)-c1nccnn1"]]);
});

describe("n- before a chain in the middle of a name", () => {
  only([["5-hydroxy-n-pentan-2-one", "CC(=O)CCCO"], ["n-non-1-ene", "CCCCCCCC=C"], ["4-phenyl-n-butyric acid", "OC(=O)CCCc1ccccc1"], ["n-pentane-2-ol", "CCCC(C)O"], ["4-n-hexylphenol", "CCCCCCc1ccc(O)cc1"]]);
});

describe("older class words", () => {
  only([
    ["dimethylketone", "CC(C)=O"],
    ["ethyl propyl diketone", "CCCC(=O)C(=O)CC"],
    ["dipropyl trisulphide", "CCCSSSCCC"],
    ["diethyl diselenide", "CC[Se][Se]CC"],
    ["1,2-benzoquinone", "O=C1C=CC=CC1=O"],
    ["4-ethyl-1,2-benzoquinone", "CCC1=CC(=O)C(=O)C=C1"],
    ["2-ethylbenzo-1,4-quinone", "CCC1=CC(=O)C=CC1=O"],
    ["1,4-dihydroxy-9,10-anthraquinone", "Oc1ccc(O)c2C(=O)c3ccccc3C(=O)c12"],
    ["4-hydroxylaminobenzoic acid", "ONc1ccc(cc1)C(=O)O"],
    ["3-selenino-L-alanine", "N[C@@H](C[Se](=O)O)C(=O)O"],
    ["3-sulfino-L-alanine", "N[C@@H](CS(=O)O)C(=O)O"],
  ]);
  // P-103.2: on the oxygen of the side chain, or with the acid at its end the mixed anhydride
  only([["3-phospho-L-threonine", "C[C@@H](OP(=O)(O)O)[C@H](N)C(=O)O"], ["O-phospho-L-serine", "N[C@@H](COP(=O)(O)O)C(=O)O"], ["4-phospho-L-aspartic acid", "N[C@@H](CC(=O)OP(=O)(O)O)C(=O)O"]]);
  // P-65.6.3.5.1
  only([["hexano-6-lactone", "O=C1CCCCCO1"], ["4-hexanolide", "CCC1CCC(=O)O1"], ["heptan-4-olide", "CCCC1CCC(=O)O1"], ["delta-octanolactone", "CCCC1CCCC(=O)O1"], ["14-tetradecanolide", "O=C1CCCCCCCCCCCCCO1"]]);
  refused(["7-hexanolide", "2-hexanolide"]);
});

// P-102.3, P-103.1.3.1: as in L-alanine and L-lactic acid; S unless the chain goes before the acid group
describe("D or L before an acid's systematic name", () => {
  only([
    ["L-2-aminopentanoic acid", "CCC[C@H](N)C(=O)O"],
    ["D-2-hydroxyglutaric acid", "O[C@H](CCC(=O)O)C(=O)O"],
    ["L-2-aminobutyric acid", "CC[C@H](N)C(=O)O"],
    ["L-2-amino-3-sulfanylpropanoic acid", "N[C@@H](CS)C(=O)O"],
    ["D-2-hydroxypropanoic acid", "C[C@@H](O)C(=O)O"],
  ]);
  refused(["L-2-amino-3-methylpentanoic acid", "L-3-aminobutanoic acid", "L-2-methylbutanoic acid", "L-2-aminopropanedioic acid", "L-2-amino-2-methylpropanoic acid", "L-2-aminocyclohexane-1-carboxylic acid"]);
  it("DL is the racemate", () => expect(read("DL-2-aminobutanoic acid")).toEqual(read("rac-(2R)-2-aminobutanoic acid")));
});

// P-65.6.3.3: an ester by its acid, or its anion, with the group after it
describe("an ester with its group after the acid", () => {
  only([["palmitic acid palmityl ester", "CCCCCCCCCCCCCCCCOC(=O)CCCCCCCCCCCCCCC"], ["isothiocyanic acid allyl ester", "C=CCN=C=S"], ["hexanoate methyl ester", "CCCCCC(=O)OC"], ["phthalic acid di-n-propyl ester", "CCCOC(=O)c1ccccc1C(=O)OCCC"]]);
});

// P-62.5, P-63.5, P-61.5: where one atom alone can have the oxygen
describe("an oxide without its place", () => {
  only([
    ["trimethylarsine oxide", "C[As](C)(C)=O"],
    ["N-methylmorpholine oxide", "C[N+]1([O-])CCOCC1"],
    ["dimethyldodecylamine oxide", "CCCCCCCCCCCC[N+](C)(C)[O-]"],
    ["benzonitrile oxide", "[O-][N+]#Cc1ccccc1"],
    ["thiophene oxide", "O=S1C=CC=C1"],
  ]);
  refused(["1,4-dimethylpiperazine oxide", "1,4-dithiane oxide", "allyldimethylamine oxide", "divinyl sulfide oxide", "pyridine oxide", "diethylamine oxide"]);
});

// P-15.3.1.2.1
describe("like parents joined by a row of sulfur or selenium", () => {
  only([["2,2'-dithiobis(pyridine)", "c1ccnc(c1)SSc1ccccn1"], ["3,3'-trithiobis(L-alanine)", "N[C@@H](CSSSC[C@H](N)C(=O)O)C(=O)O"], ["4,4'-diselenobis(benzoic acid)", "OC(=O)c1ccc(cc1)[Se][Se]c1ccc(cc1)C(=O)O"], ["3,3'-dithiobis(2-ammoniopropanoate)", "[NH3+]C(CSSCC([NH3+])C(=O)[O-])C(=O)[O-]"]]);
  refused(["dimethylmercury", "bis(acetyloxy)mercury"]);
});
