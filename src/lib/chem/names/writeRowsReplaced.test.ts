/** Chains named by replacement: each name by hand from P-15.4.3, P-21.2.3.1, P-44.3, P-46.1 and P-51.4.1 before it was asked. */
import { describe, expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";
import { unitsOf } from "./writeRowsReplaced";

const named = (s: string) => writeName(fromSmiles(s) as never);
const same = (a: string, b: string) => identity(fromSmiles(a) as never).text === identity(fromSmiles(b) as never).text;

describe("a chain with four units of other atoms than carbon or more (P-51.4.1.1)", () => {
  test.each([
    // (the places of all of them together, then of the senior one: P-15.4.3.2.1)
    ["P-15.4.3.2.1", "COC[C@H](C)OCCOCCOC", "(4S)-4-methyl-2,5,8,11-tetraoxadodecane"],
    ["P-15.4.3.2.1", "COCCSCCSCCSC", "2-oxa-5,8,11-trithiadodecane"],
    ["P-15.4.3.2.1", "FC(F)(F)OC(F)(F)OC(F)(F)OC(F)(F)OC(F)(F)F", "1,1,1,3,3,5,5,7,7,9,9,9-dodecafluoro-2,4,6,8-tetraoxanonane"],
    // (an ending has its place by the numbers the chain has: P-15.4.3.2.3)
    ["P-15.4.3.2.3", "CC(=O)COCCOCCOCCOCC(C)=O", "4,7,10,13-tetraoxahexadecane-2,15-dione"],
    ["P-15.4.3.2.3", "SCCOCCOCCOCCOC", "2,5,8,11-tetraoxatridecane-13-thiol"],
    ["P-15.4.3.2.3", "OC(=O)COCCOCCOCCOCC", "3,6,9,12-tetraoxatetradecan-1-oic acid"],
    ["P-15.4.3.2.4", "C#CCOCCOCCOCCOC", "2,5,8,11-tetraoxatetradec-13-yne"],
    // (the ending before the groups, then more groups, then their places: P-15.4.3.2.3, P-44.4.1.8, P-45.2.1)
    ["P-15.4.3.2.3", "OCCOCCOCCOCCOC(C)C", "13-methyl-3,6,9,12-tetraoxatetradecan-1-ol"],
    ["P-45.2.1", "COCCOCCOCCOC(C)CCl", "13-chloro-12-methyl-2,5,8,11-tetraoxatridecane"],
    // (two alike side by side are one unit, and so is Si-O-Si)
    ["P-51.4.1.1", "COCSSCCSSCCOC", "2,12-dioxa-4,5,8,9-tetrathiatridecane"],
    ["P-51.4.1.1", "C[Si](C)(C)O[Si](C)(C)COCOCOC", "2,2,4,4-tetramethyl-3,6,8,10-tetraoxa-2,4-disilaundecane"],
    // (the nitrogen atoms in the chain are none of its amines at the ends: P-51.4.1.3)
    ["P-51.4.1.3", "NCCNCCN(C)CCNCCNCCN", "6-methyl-3,6,9,12-tetraazatetradecane-1,14-diamine"],
    // (the chain with the ending, though the one without has more oxygen: P-51.4.1.3)
    ["P-51.4.1.3", "COCCOCCOCCOCC(CO)COCCOCCOCCOC", "13-(2,5,8,11-tetraoxadodecan-1-yl)-2,5,8,11-tetraoxatetradecan-14-ol"],
    // (a group's own chain, its free valence by the chain's numbers: P-15.4.3.2.2)
    ["P-15.4.3.2.2", "COCCOCCOCCOCCOc1ccc(C(=O)O)cc1", "4-[(2,5,8,11-tetraoxatridecan-13-yl)oxy]benzoic acid"],
    ["P-15.4.3.2.2", "CC(=O)NCCOCCOCCOCCOC", "N-(2,5,8,11-tetraoxatridecan-13-yl)acetamide"],
    // (beside a ring the senior atom chooses, N before Si before O before S before C; of one element the ring: P-44.1.2, P-52.2.8)
    ["P-44.1.2", "COCCOCCOCCOCc1ccccc1", "1-phenyl-2,5,8,11-tetraoxadodecane"],
    ["P-44.1.2", "COCCOCCOCCOCC1CCCCC1", "1-cyclohexyl-2,5,8,11-tetraoxadodecane"],
    ["P-44.1.2", "COCCOCCOCCOCC1CCCCS1", "1-(thian-2-yl)-2,5,8,11-tetraoxadodecane"],
    ["P-44.1.2", "COCCOCCOCCOCc1ccccn1", "2-(2,5,8,11-tetraoxadodecan-1-yl)pyridine"],
    ["P-52.2.8", "COCCOCCOCCOCC1CCCCO1", "2-(2,5,8,11-tetraoxadodecan-1-yl)oxane"],
    ["P-52.2.8", "COCCOCCOCCOCc1ccc(O)cc1", "4-(2,5,8,11-tetraoxadodecan-1-yl)phenol"],
    // (two rings are not multiplied about a chain that is senior to them: P-51.1.4)
    ["P-51.1.4", "Clc1ccc(cc1)COCCOCCOCCOCc1ccc(Cl)cc1", "1,12-bis(4-chlorophenyl)-2,5,8,11-tetraoxadodecane"],
    // (Si is before the oxygen of the ring, so a chain is the parent, and of two chains the one with oxygen: P-44.1.2, P-44.3)
    ["P-44.1.2", "COCCOCCOCCOCC1COCC(C1)C[SiH2]C[SiH2]C[SiH2]C[SiH2]C", "1-[5-(2,4,6,8-tetrasilanonan-1-yl)oxan-3-yl]-2,5,8,11-tetraoxadodecane"],
  ])("%s %s is %s, and not said to be preferred", (_rule, smiles, name) => {
    expect(named(smiles)).toEqual({ name, preferred: false });
    expect(same((readName(name) as { readings: { smiles: string }[] }).readings[0].smiles, smiles)).toBe(true);
  });

  // (the name of an ion is made from that of the amine or acid, chain and all: P-73.4, P-51.4.1.3)
  test.each([
    ["COCCOCCOCCOCC[N+](C)(C)C", "N,N,N-trimethyl-2,5,8,11-tetraoxatridecan-13-aminium"],
    // (a cation of sulfur or phosphorus stands in the chain, as many as can be, with its place before that of any group: P-73.4, P-73.7 (a))
    ["CCCOCCOCCOCC[S+](C)CC", "3-methyl-6,9,12-trioxa-3-thiapentadecan-3-ium"],
    ["CCC[S+](C)CCOCCOCC[S+](C)CCC", "4,13-dimethyl-7,10-dioxa-4,13-dithiahexadecane-4,13-diium"],
    ["COCCOCCOCC[P+](C)(C)CCO.[Br-]", "13-hydroxy-11,11-dimethyl-2,5,8-trioxa-11-phosphatridecan-11-ium bromide"],
    // (a chain with more oxygens and no cation is not the parent)
    ["COCCOCCOCCOC(C[S+](C)C)COCCOC", "12-[(2-methoxyethoxy)methyl]-14-methyl-2,5,8,11-tetraoxa-14-thiapentadecan-14-ium"],
    // (one on nitrogen comes before it, P-73.7 (c))
    ["C[S+](C)CCOCCOCCOCC[N+](C)(C)C", "2-(2-{2-[2-(dimethylsulfaniumyl)ethoxy]ethoxy}ethoxy)-N,N,N-trimethylethan-1-aminium"],
    // (and the charge of an imidazolium ion is on either N: one name)
    ["CCn1cc[n+](CCOCCOCCOCCOC)c1", "1-ethyl-3-(2,5,8,11-tetraoxatridecan-13-yl)-1H-imidazol-3-ium"],
    ["COCCOCCOCCOCC[N+](C)(C)Cc1ccccc1.[Cl-]", "N-benzyl-N,N-dimethyl-2,5,8,11-tetraoxatridecan-13-aminium chloride"],
    ["C[N+](C)(C)CCOCCOCCOCCOCC[N+](C)(C)C", "N1,N1,N1,N14,N14,N14-hexamethyl-3,6,9,12-tetraoxatetradecane-1,14-bis(aminium)"],
    ["COCCOCCOCCOCC[n+]1ccccc1", "1-(2,5,8,11-tetraoxatridecan-13-yl)pyridin-1-ium"],
    ["COCCOCCOCCOCC(=O)[O-].[Na+]", "sodium 2,5,8,11-tetraoxatridecan-13-oate"],
    ["COCCOCCOCCOCCS(=O)(=O)[O-].[K+]", "potassium 2,5,8,11-tetraoxatridecane-13-sulfonate"],
    // (the cation is the parent and has three units in each chain: none is named by replacement)
    ["COCCOCCOCC[N+](C)(C)C", "2-[2-(2-methoxyethoxy)ethoxy]-N,N,N-trimethylethan-1-aminium"],
  ])("with a charge at its end, %s is %s", (smiles, name) => {
    expect((named(smiles) as { name: string }).name).toBe(name);
    expect(same((readName(name) as { readings: { smiles: string }[] }).readings[0].smiles, smiles)).toBe(true);
  });

  test.each([
    ["three units", "COCCOCCOC"],
    ["Si-O-Si one unit, three in all", "C[Si](C)(C)O[Si](C)(C)COCOC"],
    ["S-S one unit, three in all", "COCCSSCCOC"],
    ["the ester's own oxygen is none", "COCCOCCOCC(=O)OC"],
    ["the amide's own nitrogen is none, of the other amide too", "NC(=O)COCCOCCOCCNC(C)=O"],
    ["a row of three sulfur atoms is a parent of its own", "COCCSSSCCOCCOCC"],
  ])("%s: %s has no such name", (_why, smiles) => {
    expect((named(smiles) as { name: string }).name).not.toMatch(/\d-(di|tri|tetra)?(oxa|thia|sila)/);
  });

  test("units are counted by what has a name of its own", () => {
    expect(unitsOf(["C", "O", "C", "S", "S", "C"])).toBe(2);
    expect(unitsOf(["Si", "O", "Si", "O", "Si", "C"])).toBe(1);
    expect(unitsOf(["C", "S", "O", "S", "C"])).toBe(1);
    expect(unitsOf(["C", "O", "S", "O", "C"])).toBe(3);
    expect(unitsOf(["C", "S", "S", "S", "C"])).toBeNull();
  });
});

describe("two elements in turn, the later one of O > S > Se > Te at the ends, are a chain (P-21.2.3.1)", () => {
  test.each([
    ["1,5-diethyltrithioxane", "CCSOSOSCC"],
    ["diselenoxane", "[SeH]O[SeH]"],
    ["dimethyldiselenathiane", "C[Se]S[Se]C"],
  ])("%s is %s alone", (name, smiles) => {
    const read = readName(name) as { readings: { smiles: string }[] };
    expect(read.readings).toHaveLength(1);
    expect(same(read.readings[0].smiles, smiles)).toBe(true);
  });
  test("the earlier one at the ends is no such chain: dithiaselenane is a ring", () => {
    expect((readName("dithiaselenane") as { readings: { smiles: string }[] }).readings.every((r) => /1/.test(r.smiles))).toBe(true);
  });
});
