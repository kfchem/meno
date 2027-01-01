import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
/** The structures of a name in the order they are given; none where it is refused. */
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [];
};
const IMIDE = "O=S(=O)([N-]S(=O)(=O)C(F)(F)F)C(F)(F)F";

describe("more names of bottles", () => {
  // (the structures worked out by hand from what the compound is)
  it.each([
    ["trimethylsulfoxonium iodide", "C[S+](C)(C)=O.[I-]"],
    ["tetrabutylammonium hydrogensulfate", "CCCC[N+](CCCC)(CCCC)CCCC.OS(=O)(=O)[O-]"],
    ["lithium aluminium hydride", "[Li+].[AlH4-]"],
    ["lithium aluminum hydride", "[Li+].[AlH4-]"],
    ["benzoyl peroxide", "O=C(c1ccccc1)OOC(=O)c1ccccc1"],
    ["pyridinium chlorochromate", "c1cc[nH+]cc1.[O-][Cr](=O)(=O)Cl"],
    ["pyridinium dichromate", "c1cc[nH+]cc1.c1cc[nH+]cc1.[O-][Cr](=O)(=O)O[Cr](=O)(=O)[O-]"],
    ["acetylcholine chloride", "CC(=O)OCC[N+](C)(C)C.[Cl-]"],
    ["choline chloride", "OCC[N+](C)(C)C.[Cl-]"],
    ["betaine", "C[N+](C)(C)CC(=O)[O-]"],
    ["iodoxybenzene", "O=I(=O)c1ccccc1"],
    ["iodosylbenzene", "O=Ic1ccccc1"],
    ["potassium phosphate tribasic", "[K+].[K+].[K+].[O-]P(=O)([O-])[O-]"],
    ["potassium phosphate dibasic", "[K+].[K+].OP(=O)([O-])[O-]"],
    ["potassium phosphate monobasic", "[K+].OP(=O)(O)[O-]"],
    ["sodium phosphate, dibasic", "[Na+].[Na+].OP(=O)([O-])[O-]"],
    ["triphosgene", "O=C(OC(Cl)(Cl)Cl)OC(Cl)(Cl)Cl"],
    ["chloral hydrate", "OC(O)C(Cl)(Cl)Cl"],
    ["crotonaldehyde", "C/C=C/C=O"],
    ["epichlorohydrin", "ClCC1CO1"],
    ["diglyme", "COCCOCCOC"],
    ["triglyme", "COCCOCCOCCOC"],
    ["lithium bis(trifluoromethylsulfonyl)imide", `[Li+].${IMIDE}`],
    ["silver bis(trifluoromethanesulfonyl)imide", `[Ag+].${IMIDE}`],
    ["sodium picrate", "[Na+].[O-]c1c([N+](=O)[O-])cc([N+](=O)[O-])cc1[N+](=O)[O-]"],
    ["sodium perbenzoate", "[Na+].[O-]OC(=O)c1ccccc1"],
    ["sodium peracetate", "[Na+].[O-]OC(=O)C"],
    ["tert-butyl peroxybenzoate", "CC(C)(C)OOC(=O)c1ccccc1"],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it.each([
    ["phenylmagnesium bromide", "Br[Mg]c1ccccc1"],
    ["isopropylmagnesium chloride", "CC(C)[Mg]Cl"],
    ["4-fluorophenylmagnesium bromide", "Fc1ccc([Mg]Br)cc1"],
    ["(4-methoxyphenyl)magnesium bromide", "COc1ccc([Mg]Br)cc1"],
  ])("reads %s as one molecule, its metal on carbon", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("keeps the salt of magnesium a salt, and puts one group only on a magnesium halide", () => {
    expect(read("magnesium bromide")).toEqual([key("[Mg+2].[Br-].[Br-]")]);
    expect(read("dimethylmagnesium bromide")).toEqual([]);
  });

  it.each([
    ["salicylamide", "NC(=O)c1ccccc1O"],
    ["5-chlorosalicylamide", "NC(=O)c1cc(Cl)ccc1O"],
    // (the bromoacetyl group's, never bromine on acetylsalicylamide)
    ["5-bromoacetylsalicylamide", "NC(=O)c1cc(C(=O)CBr)ccc1O"],
    ["acetylsalicylamide", "NC(=O)c1ccccc1OC(C)=O"],
    ["acetoacetamide", "NC(=O)CC(C)=O"],
    ["N,N-dimethylacetoacetamide", "CN(C)C(=O)CC(C)=O"],
    ["N-(2-methoxyphenyl)acetoacetamide", "COc1ccccc1NC(=O)CC(C)=O"],
    ["4'-chloroacetoacetanilide", "O=C(Nc1ccc(Cl)cc1)CC(C)=O"],
  ])("reads the amide %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it("reads the numbers of acetoacetanilide as the ring's, and as the chain's", () => {
    expect(read("2-methoxyacetoacetanilide")).toEqual([key("COc1ccccc1NC(=O)CC(C)=O"), key("O=C(Nc1ccccc1)C(OC)C(C)=O")]);
  });

  it("gives both structures of 2-iodoxybenzoic acid, the ring it is in first", () => {
    expect(read("2-iodoxybenzoic acid")).toEqual([key("O=C1OI(=O)(O)c2ccccc12"), key("OC(=O)c1ccccc1I(=O)=O")]);
  });
});
