/** Names of a benzene ring on a short chain: whose place a number is. Each answer was written by hand, the first reading first. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { PHENYL_CHAINS } from "./table/phenylChains";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => smiles.split(" ").map((s) => identity(smilesInput(s)).text);

const ANSWERS: [string, string][] = [
  ["4-nitrocinnamic acid", "O=[N+]([O-])c1ccc(/C=C/C(=O)O)cc1"],
  ["3,4-dimethoxycinnamic acid", "COc1ccc(/C=C/C(=O)O)cc1OC"],
  ["2,4-dichlorocinnamic acid", "Clc1cc(Cl)ccc1/C=C/C(=O)O"],
  ["cis-4-methoxycinnamic acid", "COc1ccc(/C=C\\C(=O)O)cc1"],
  ["ethyl 4-nitrocinnamate", "CCOC(=O)/C=C/c1ccc(cc1)[N+](=O)[O-]"],
  ["4-methoxycinnamaldehyde", "COc1ccc(/C=C/C=O)cc1"],
  ["4-chlorocinnamyl alcohol", "OC/C=C/c1ccc(Cl)cc1"],
  ["4-nitrocinnamamide", "NC(=O)/C=C/c1ccc(cc1)[N+](=O)[O-]"],
  ["4-methoxycinnamoyl chloride", "COc1ccc(/C=C/C(=O)Cl)cc1"],
  ["4-chlorocinnamonitrile", "N#C/C=C/c1ccc(Cl)cc1"],
  ["2-bromocinnamic acid", "Brc1ccccc1/C=C/C(=O)O OC(=O)/C(Br)=C/c1ccccc1"],
  ["2-bromocinnamaldehyde", "Brc1ccccc1/C=C/C=O O=C/C(Br)=C/c1ccccc1"],
  ["\u03b1-methylcinnamic acid", "OC(=O)/C(C)=C/c1ccccc1"],
  ["2-bromo-4'-nitrocinnamic acid", "OC(=O)/C(Br)=C/c1ccc(cc1)[N+](=O)[O-]"],
  ["4-hydroxyhydrocinnamic acid", "Oc1ccc(CCC(=O)O)cc1"],
  ["4-methoxymandelic acid", "COc1ccc(C(O)C(=O)O)cc1"],
  ["2-bromophenylacetic acid", "Brc1ccccc1CC(=O)O OC(=O)C(Br)c1ccccc1"],
  ["methyl \u03b1-bromophenylacetate", "COC(=O)C(Br)c1ccccc1"],
  ["4-methoxyacetophenone", "COc1ccc(C(C)=O)cc1"],
  ["2-bromoacetophenone", "BrCC(=O)c1ccccc1 CC(=O)c1ccccc1Br"],
  ["2-bromo-4'-methoxyacetophenone", "COc1ccc(C(=O)CBr)cc1"],
  ["4-methoxypropiophenone", "CCC(=O)c1ccc(OC)cc1"],
  ["4-chlorobenzophenone", "Clc1ccc(cc1)C(=O)c1ccccc1"],
  ["4,4'-dichlorobenzophenone", "Clc1ccc(cc1)C(=O)c1ccc(Cl)cc1"],
  ["\u03b1-methylstyrene", "C=C(C)c1ccccc1"],
  ["4-bromo-\u03b1-methylbenzylamine", "CC(N)c1ccc(Br)cc1"],
  ["4-bromophenetole", "CCOc1ccc(Br)cc1"],
  // (the amine on the chain as the word is used, then by P-62.2.1.2 the two groups on nitrogen)
  ["4-chlorophenylisopropylamine", "CC(N)Cc1ccc(Cl)cc1 CC(C)Nc1ccc(Cl)cc1"],
  ["3-chloro-4-methoxyphenylisopropylamine", "CC(N)Cc1ccc(OC)c(Cl)c1"],
  ["beta-phenylisopropylamine", "CC(N)Cc1ccccc1"],
  ["N-phenylisopropylamine", "CC(C)Nc1ccccc1"],
  ["(4-chlorophenyl)isopropylamine", "CC(C)Nc1ccc(Cl)cc1"],
  ["2-phenethyl propanoate", "CCC(=O)OCCc1ccccc1"],
];
describe("whose place a number is", () => {
  it.each(ANSWERS)("%s", (name, smiles) => expect(read(name)).toEqual(known(smiles)));
  it("is read and not written but for the names the rules keep", () => {
    expect(PHENYL_CHAINS.filter((r) => r.status === "general").map((r) => r.word)).toEqual(["cinnamic acid", "cinnamat(e)", "acetophenon(e)"]);
  });
});
