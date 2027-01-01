import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;

// P-16.5.1.1, P-29.6.2.1: two places said one after the other before a ring's group are both the ring's, as brackets would say
describe("two groups strung before a ring's group are on the ring first", () => {
  it.each([
    ["3-methoxy-4-hydroxybenzylacetone", "COc1cc(CCC(C)=O)ccc1O"],
    ["4-hydroxy-3-methoxybenzylacetone", "COc1cc(CCC(C)=O)ccc1O"],
    ["3-chloro-4-methylbenzylmalonic acid", "Cc1ccc(CC(C(=O)O)C(=O)O)cc1Cl"],
    ["3-bromo-4-hydroxybenzoylacetone", "CC(=O)CC(=O)c1ccc(O)c(Br)c1"],
    ["2-methyl-4-chlorophenylacetic acid", "OC(=O)Cc1ccc(Cl)cc1C"],
    ["2-amino-4-chlorophenoxyacetic acid", "OC(=O)COc1ccc(Cl)cc1N"],
    ["4-hydroxy-3-methoxyphenylacetone", "COc1cc(CC(C)=O)ccc1O"],
    ["3,4-dimethoxybenzylacetone", "COc1ccc(CCC(C)=O)cc1OC"],
    ["3-fluoro-4-methylbenzyl bromide", "Cc1ccc(CBr)cc1F"],
  ])("%s", (name, first) => expect(read(name)[0]).toBe(of(first)));

  it("and after that, the first on the parent where it has the place", () => {
    expect(read("3-methoxy-4-hydroxybenzylacetone").slice(1)).toContain(of("COCC(=O)CCc1ccc(O)cc1"));
    expect(read("2-methyl-4-chlorophenylacetic acid").slice(1)).toContain(of("OC(=O)C(C)c1ccc(Cl)cc1"));
  });
  it.each([
    // (1 is no place of the ring's that is free, and with brackets the name says it)
    ["1-chloro-4-hydroxybenzylacetone", "CC(=O)C(Cl)Cc1ccc(O)cc1"],
    ["3-methoxy-(4-hydroxybenzyl)acetone", "COCC(=O)CCc1ccc(O)cc1"],
  ])("not where the place or the brackets say another: %s", (name, other) => expect(read(name)).toContain(of(other)));
});
