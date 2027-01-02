import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import type { IdentityInput } from "../identity";
import { writeName } from "./write";

const written = (smiles: string) => { const w = writeName(fromSmiles(smiles) as unknown as IdentityInput); return "name" in w ? [w.name, w.preferred] : w; };

describe("like cations of one atom about one group are multiplied (P-73.5.1.1)", () => {
  it.each([
    ["[PH3+]c1ccc(cc1)[PH3+]", "(1,4-phenylene)bis(phosphanium)"],
    ["CCC[P+](CCC)(CCC)CC[P+](CCC)(CCC)CCC", "(ethane-1,2-diyl)bis(tripropylphosphanium)"],
    ["C[P+](C)(C)C[P+](C)(C)C.[Br-].[Br-]", "methylenebis(trimethylphosphanium) dibromide"],
    ["CC[S+](CC)CCC[S+](CC)CC", "(propane-1,3-diyl)bis(diethylsulfanium)"],
    ["OCC[P+](C)(C)CCCC[P+](C)(C)CCO", "(butane-1,4-diyl)bis[(2-hydroxyethyl)di(methyl)phosphanium]"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual([name, true]));
});

describe("as many amines as charges on one parent (P-73.1.2.1, P-73.7 (a))", () => {
  it.each([
    ["C[N+](C)(C)CCCCCC[N+](C)(C)C", "N1,N1,N1,N6,N6,N6-hexamethylhexane-1,6-bis(aminium)", true],
    ["CC[N+](C)(C)CCCC[N+](C)(C)CC.[Cl-].[Cl-]", "N1,N4-diethyl-N1,N1,N4,N4-tetramethylbutane-1,4-bis(aminium) dichloride", true],
    // (a third that the parent cannot hold is a prefix)
    ["C[N+](C)(C)CC(C[N+](C)(C)C)C[N+](C)(C)C", "N1,N1,N1,N3,N3,N3-hexamethyl-2-[(trimethylazaniumyl)methyl]propane-1,3-bis(aminium)", false],
    // (with one on each of several like chains or arms these are multiplied, P-73.5.1.2)
    ["C[N+](C)(C)CCOCC[N+](C)(C)C", "2,2'-oxybis(N,N,N-trimethylethan-1-aminium)", true],
    ["CC[N+](C)(C)Cc1ccc(cc1)C[N+](C)(C)CC", "N,N'-[1,4-phenylenebis(methylene)]bis(N,N-dimethylethanaminium)", true],
  ])("%s", (smiles, name, preferred) => expect(written(smiles)).toEqual([name, preferred]));
});

describe("cations of several kinds: N before P before O before S, the others as prefixes (P-73.6, P-73.7 (c))", () => {
  it.each([
    ["C[S+](C)CCCC[P+](C)(C)C", "[4-(dimethylsulfaniumyl)butyl]tri(methyl)phosphanium", true],
    ["C[S+](C)CCCC[N+](C)(C)C", "4-(dimethylsulfaniumyl)-N,N,N-trimethylbutan-1-aminium", true],
    ["C[S+](C)CC[O+](C)C", "[2-(dimethylsulfaniumyl)ethyl]di(methyl)oxidanium", true],
    // (no name of the text has the group of phosphorus)
    ["C[P+](C)(C)CCCC[N+](C)(C)C.[I-].[I-]", "N,N,N-trimethyl-4-(trimethylphosphaniumyl)butan-1-aminium diiodide", false],
    // (two of one atom each that are not alike: the first by the alphabet, which is not said to be settled)
    ["C[P+](C)(C)CCCC[P+](CC)(CC)CC", "triethyl[4-(trimethylphosphaniumyl)butyl]phosphanium", false],
  ])("%s", (smiles, name, preferred) => expect(written(smiles)).toEqual([name, preferred]));
});
