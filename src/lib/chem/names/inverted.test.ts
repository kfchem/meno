import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { invertedRead } from "./inverted";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;

describe("a name of an index, its parent first", () => {
  it.each([
    // (the groups, put back before the parent: P-14.5, P-31.1.4)
    ["pyridine, 3-bromo-2-methyl-", "Cc1ncccc1Br"],
    ["Hexanoic acid, 4-oxo-", "CCC(=O)CCC(=O)O"],
    ["1,1'-Biphenyl, 2-fluoro-", "Fc1ccccc1-c1ccccc1"],
    ["4H-Pyran-4-one, 3-ethyl-", "CCc1coccc1=O"],
    ["Ethanol, 2-[(2-chloroethyl)amino]-", "OCCNCCCl"],
    ["Phosphonic acid, ethylenebis-", "OP(=O)(O)CCP(=O)(O)O"],
    ["Butyric acid, gamma-amino-", "NCCCC(=O)O"],
    ["Cresol, p-", "Cc1ccc(O)cc1"],
    ["L-Valine, N-acetyl-", "CC(=O)N[C@@H](C(C)C)C(=O)O"],
    ["Phenylalanine, .alpha.-methyl-", "CC(N)(Cc1ccccc1)C(=O)O"],
    // (what is made of it: P-65.6.3.2.1, P-65.6.2.1, P-68.3.1.2.2)
    ["Pentanoic acid, 3-methyl-, ethyl ester", "CCOC(=O)CC(C)CC"],
    ["Phosphoric acid, dimethyl phenyl ester", "COP(=O)(OC)Oc1ccccc1"],
    ["Phosphorothioic acid, O,O-dimethyl S-phenyl ester", "COP(=O)(OC)Sc1ccccc1"],
    ["Hexanedioic acid, dimethyl ester", "COC(=O)CCCCC(=O)OC"],
    ["Propanoic acid, 3-chloro-, potassium salt", "[K+].[O-]C(=O)CCCl"],
    ["Phosphoric acid, monolithium salt", "[Li+].OP(=O)(O)[O-]"],
    ["Phosphoric acid, dilithium salt", "[Li+].[Li+].OP(=O)([O-])[O-]"],
    ["Butanoic acid, magnesium salt (2:1)", "[Mg+2].CCCC(=O)[O-].CCCC(=O)[O-]"],
    ["Pyridine, 2-ethyl-, hydrochloride", "CCc1ccccn1.Cl"],
    ["2-Pentanone, 4-methyl-, oxime", "CC(C)CC(C)=NO"],
    ["Pyridinium, 1-ethyl-, bromide", "[Br-].CC[n+]1ccccc1"],
    ["Acetic acid, chloro-, phenyl-", "OC(=O)C(Cl)c1ccccc1"],
    // (its configuration, P-91.2.1.1)
    ["Butanoic acid, 2-hydroxy-, (S)-", "CC[C@H](O)C(=O)O"],
    ["Butanoic acid, 2-hydroxy-, (s)-", "CC[C@H](O)C(=O)O"],
    ["Butanoic acid, 2-hydroxy-, methyl ester, (2R)-", "CC[C@@H](O)C(=O)OC"],
    ["3-Heptene, (3Z)-", "CC/C=C\\CCC"],
    ["Hexanoic acid, ethyl ester (8CI)", "CCCCCC(=O)OCC"],
  ])("%s", (name, smiles) => expect(read(name)).toBe(of(smiles)));
  it.each([
    "toluene, xylene",
    "benzoic acid, toluene",
    "calcium, phosphate",
    "methanol, acetate",
    "benzoic acid, 4-methyl",
    "pyridine, 2-chloro-, hydrochloride, 3-methyl-",
  ])("%s is none", (name) => expect(readName(name)).toHaveProperty("stopped.said", expect.not.stringContaining("turned round")));
  it("is none that can be told where the parts go back in two ways, or the numbers or the kind do not fit", () => {
    const [one, other] = [readName("ethanol"), readName("methanol")];
    const put = invertedRead("Acetic acid, chloro-, phenyl-", (text) => (text.startsWith("chloro") ? one : other));
    expect(put).toHaveProperty("stopped.said", expect.stringMatching(/"chloro-phenylacetic acid" or "phenyl-chloroacetic acid", which are two compounds/i));
    expect(read("Butanoic acid, magnesium salt (1:1)")).toMatch(/turned round/);
    // (the acid's salt, or its ester with the hydroxy group)
    expect(read("Ethanol, 2-(dimethylamino)-, benzoate")).toMatch(/turned round/);
  });
});
