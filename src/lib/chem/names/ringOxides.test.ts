import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? null : r.readings.map((x) => x.identity);
};

/** Worked by hand from P-64.4.2, P-65.6.3.5.2 and P-66.1.5.2.1, L for the sign of the bonding number. */
const PREFERRED: [string, string][] = [
  ["O=S1(=O)CCCC1", "1L6-thiolane-1,1-dione"],
  ["O=S1CCCC1", "1L4-thiolan-1-one"],
  ["O=S1(=O)CCCCN1", "1L6,2-thiazinane-1,1-dione"],
  ["CC1CCCOS1(=O)=O", "3-methyl-1,2L6-oxathiane-2,2-dione"],
  ["O=C1CCS(=O)(=O)CC1", "1L6-thiane-1,1,4-trione"],
  ["OC(=O)C1CCS(=O)(=O)C1", "1,1-dioxo-1L6-thiolane-3-carboxylic acid"],
  ["OC1CCS(=O)(=O)C1", "3-hydroxy-1L6-thiolane-1,1-dione"],
  ["O=S1C=CC=C1", "1H-1L4-thiophen-1-one"],
  ["O=S1(=O)CC=CC1", "2,5-dihydro-1H-1L6-thiophene-1,1-dione"],
  ["OC(=O)CC1CCS(=O)(=O)C1", "(1,1-dioxo-1L6-thiolan-3-yl)acetic acid"],
];

describe("rings with S(=O) and S(=O)2", () => {
  it.each(PREFERRED)("%s is written %s, and read", (smiles, name) => {
    expect(writeName(fromSmiles(smiles) as never)).toMatchObject({ name: name.replace(/L/g, "\u03bb"), preferred: !name.includes("dioxo") }); // (of "oxo" on a ring's sulfur, before a suffix, no example is marked)
    for (const sign of ["\u03bb", "\u03bb^", "lambda", "lambda^"]) expect(read(name.replace(/L/g, sign)), sign).toEqual([key(smiles)]);
  });

  it("does not say a name preferred where two such atoms could each be numbered first", () => {
    expect(writeName(fromSmiles("O=S1CCS(=O)(=O)CC1") as never)).toMatchObject({ name: "1\u03bb6,4\u03bb4-dithiane-1,1,4-trione", preferred: false });
  });

  it.each(["1L4-thiolane-1,1-dione", "2L6-thiolane-1,1-dione", "1L6-oxolane-1,1-dione", "1L5-thiolan-1-one", "1L6-cyclopentane-1,1-dione", "1L6-methylthiolane", "1L5-thiacyclododecane"])("%s is not read", (name) => {
    expect(read(name.replace(/L/g, "\u03bb"))).toBeNull();
  });
});
