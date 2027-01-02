import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;

describe("an oxide with its places after the parent's name", () => {
  it.each([
    ["thiomorpholine 1,1-dioxide", "O=S1(=O)CCNCC1"],
    ["thiomorpholine 1-oxide", "O=S1CCNCC1"],
    ["1-benzothiophene 1,1-dioxide", "O=S1(=O)C=Cc2ccccc12"],
    ["tetrahydrothiophene 1-oxide", "O=S1CCCC1"],
    ["dibenzothiophene 5,5-dioxide", "O=S1(=O)c2ccccc2c2ccccc12"],
    ["selenophene 1-oxide", "O=[Se]1C=CC=C1"],
    ["1,4-dithiane 1,1,4,4-tetraoxide", "O=S1(=O)CCS(=O)(=O)CC1"],
    ["4-phenylpyridine 1-oxide", "[O-][n+]1ccc(cc1)c1ccccc1"],
    ["quinoline 1-oxide", "[O-][n+]1cccc2ccccc12"],
    ["pyrazine 1,4-dioxide", "[O-][n+]1cc[n+]([O-])cc1"],
    ["1,2,3-benzotriazine 3-oxide", "[O-][n+]1cc2ccccc2nn1"],
    ["4-methylmorpholine 4-oxide", "C[N+]1([O-])CCOCC1"],
    ["1-phenylphospholane 1-oxide", "O=P1(CCCC1)c1ccccc1"],
  ])("%s", (name, smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([key(smiles)]);
  });

  it.each([
    ["thiolane 2,2-dioxide", "The atom at 2"],
    ["furan 1-oxide", "The atom at 1"],
    ["piperidine 1-oxide", "The atom at 1"],
    ["1-acetylpiperidine 1-oxide", "The atom at 1"],
    ["pyridine 1,1-dioxide", "The atom at 1"],
    ["thiane 1,1,1-trioxide", "The atom at 1"],
    ["1\u03bb4-thiolane 1-oxide", "The atom at 1"],
    ["pyridine 7-oxide", "Locant 7"],
    ["thiane 1-dioxide", "2 groups are named for 1 place"],
  ])("%s stops", (name, said) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped : null).toMatchObject({ said: expect.stringContaining(said), at: name.lastIndexOf(" ") + 1, to: name.length });
  });
});

describe("thiomorpholine and its kin with oxygen on the chalcogen (P-64.4.2)", () => {
  it.each([
    ["O=S1(=O)CCNCC1", "1\u03bb6-thiomorpholine-1,1-dione"],
    ["CN1CCS(=O)CC1", "4-methyl-1\u03bb4-thiomorpholin-1-one"],
    ["OC(=O)C1CS(=O)(=O)CCN1", "1,1-dioxo-1\u03bb6-thiomorpholine-3-carboxylic acid"],
  ])("%s is written %s, and read", (smiles, name) => {
    expect(writeName(fromSmiles(smiles) as never)).toMatchObject({ name, preferred: !name.includes("dioxo") }); // (of "oxo" on a ring's sulfur, before a suffix, no example is marked)
    const r = readName(name);
    expect("stopped" in r ? null : r.readings.map((x) => x.identity)).toEqual([key(smiles)]);
  });
});
