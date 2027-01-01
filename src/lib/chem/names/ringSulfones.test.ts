import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

describe("words in use for cyclic sulfones", () => {
  it.each([
    ["sulfolane", "O=S1(=O)CCCC1"],
    ["3-methylsulfolane", "CC1CCS(=O)(=O)C1"],
    ["saccharin", "O=C1NS(=O)(=O)c2ccccc12"],
    ["N-methylsaccharin", "O=C1N(C)S(=O)(=O)c2ccccc12"],
    ["6-nitrosaccharin", "O=C1NS(=O)(=O)c2cc([N+](=O)[O-])ccc12"],
  ])("%s", (name, smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(smiles) as never).text]);
  });
});
