import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const PINACOL = "CC1(C)OB(OC1(C)C)";

describe("names on bottles of two words, a hand, or a letter of the side chain", () => {
  it.each([
    ["phenylboronic acid pinacol ester", `${PINACOL}c1ccccc1`],
    ["phenylboronic acid, pinacol ester", `${PINACOL}c1ccccc1`],
    ["4-pyridineboronic acid pinacol ester", `${PINACOL}c1ccncc1`],
    ["phenyl pinacol boronate", `${PINACOL}c1ccccc1`],
    ["4-carboxyphenylboronic acid pinacol ester", `${PINACOL}c1ccc(cc1)C(=O)O`],
    ["phenylboronic acid propane-1,3-diol ester", "C1COB(OC1)c1ccccc1"],
    ["L-phenylglycine", "N[C@@H](c1ccccc1)C(=O)O"],
    ["D-phenylglycine", "N[C@H](c1ccccc1)C(=O)O"],
    ["N-Boc-L-phenylglycine", "CC(C)(C)OC(=O)N[C@@H](c1ccccc1)C(=O)O"],
    ["4-hydroxy-L-phenylglycine", "N[C@@H](c1ccc(O)cc1)C(=O)O"],
    ["methyl L-phenylglycinate", "N[C@@H](c1ccccc1)C(=O)OC"],
    ["alpha-methylbenzenemethanol", "CC(O)c1ccccc1"],
    ["\u03b1,\u03b1-dimethylbenzenemethanol", "CC(C)(O)c1ccccc1"],
    ["4-chloro-\u03b1-methylbenzenemethanol", "CC(O)c1ccc(Cl)cc1"],
    ["beta-methylbenzeneethanol", "CC(CO)c1ccccc1"],
    ["alpha-methylbenzeneacetic acid", "CC(C(=O)O)c1ccccc1"],
    ["Boc anhydride", "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C"],
  ])("%s", (name, smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([key(smiles)]);
  });

  it.each(["acetic acid pinacol ester", "phenylboronic acid hexane-1,6-diol ester", "phenylboronic acid glycerol ester", "beta-methylbenzenemethanol"])("%s is not read", (name) => {
    expect(readName(name)).toHaveProperty("stopped");
  });

  it("keeps phenylglycine without a hand open between nitrogen and carbon", () => {
    const r = readName("phenylglycine");
    expect("stopped" in r ? null : r.readings.map((x) => x.identity).sort()).toEqual([key("O=C(O)CNc1ccccc1"), key("NC(c1ccccc1)C(=O)O")].sort());
  });
});
