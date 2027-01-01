import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const check = (rows: [name: string, smiles: string][]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

// P-15.3.2.1, P-91.3: a place with no prime is the first parent's, one with a prime the second's, and so are their letters
describe("hands in front of like parents", () => {
  check([
    // (at the centre O > COOH > CH3 > H)
    ["(2S,2'S)-2,2'-oxydipropanoic acid", "C[C@H](O[C@@H](C)C(=O)O)C(=O)O"],
    ["(2R,2'R)-2,2'-oxydipropanoic acid", "C[C@@H](O[C@H](C)C(=O)O)C(=O)O"],
    // (N > COOH > CH2 > H in serine's ether, but N > CH2S > COOH > H in cystine: the same letter is the other side)
    ["(2S,2'S)-3,3'-oxybis(2-aminopropanoic acid)", "N[C@@H](COC[C@H](N)C(=O)O)C(=O)O"],
    ["(2R,2'R)-3,3'-disulfanediylbis(2-aminopropanoic acid)", "N[C@@H](CSSC[C@H](N)C(=O)O)C(=O)O"],
    ["(2R,2'R)-3,3'-thiobis-(2-aminopropanoic acid)", "N[C@@H](CSC[C@H](N)C(=O)O)C(=O)O"],
    ["(1S,1'S)-1,1'-(1,4-phenylene)di(ethan-1-ol)", "C[C@H](O)c1ccc(cc1)[C@H](C)O"],
    ["(2S,3R,2'S,3'R)-4,4'-oxybis(butane-2,3-diol)", "C[C@H](O)[C@H](O)COC[C@@H](O)[C@H](C)O"],
    ["(2E,2'E)-4,4'-oxydi(but-2-enoic acid)", "OC(=O)/C=C/COC/C=C/C(=O)O"],
    ["(2R,2'R,2''R)-2,2',2''-nitrilotri(propanoic acid)", "C[C@@H](N([C@H](C)C(=O)O)[C@H](C)C(=O)O)C(=O)O"],
    ["(2S,2'S)-2,2'-{oxybis[(1E)-ethene-2,1-diyl-4,1-phenylene]}dipropanoic acid", "C[C@H](C(=O)O)c1ccc(cc1)/C=C/O/C=C/c1ccc(cc1)[C@H](C)C(=O)O"],
  ]);
});

describe("unlike hands", () => {
  check([
    ["(2R,2'S)-2,2'-oxydipropanoic acid", "C[C@@H](O[C@@H](C)C(=O)O)C(=O)O"],
    ["(2E,2'Z)-4,4'-oxydi(but-2-enoic acid)", "OC(=O)/C=C/COC/C=C\\C(=O)O"],
    ["(2R,2'R,2''S)-2,2',2''-nitrilotri(propanoic acid)", "C[C@@H](N([C@H](C)C(=O)O)[C@@H](C)C(=O)O)C(=O)O"],
  ]);
  it("one and its mirror image are the same compound about a centre with like ends", () => expect(read("(2S,2'R)-2,2'-oxydipropanoic acid")).toEqual(read("(2R,2'S)-2,2'-oxydipropanoic acid")));
  it("about a centre with unlike ends either parent can be on either: two readings", () => expect(read("(2R,2'S)-2,2'-(propane-1,2-diyl)dipropanoic acid").length).toBe(2));
});

describe("letters of the centre", () => {
  check([
    ["(E)-4,4'-(ethene-1,2-diyl)diphenol", "Oc1ccc(cc1)/C=C/c1ccc(O)cc1"],
    // (1 of a phenol has no side to say: the centre's 1 is meant)
    ["(1Z)-4,4'-(but-1-ene-1,4-diyl)diphenol", "Oc1ccc(cc1)/C=C\\CCc1ccc(O)cc1"],
    ["(1R,2R)-cyclohexane-1,2-diyl diacetate", "CC(=O)O[C@@H]1CCCC[C@H]1OC(C)=O"],
    ["(1S,2S)-cyclohexane-1,2-diyl di(3-furoate)", "O=C(c1cocc1)O[C@H]1CCCC[C@@H]1OC(=O)c1cocc1"],
  ]);
});

describe("a letter that fits nowhere, and racemates", () => {
  it.each([
    ["(2R,2''S)-2,2'-oxydipropanoic acid", /^Locant 2''S is not on/],
    ["(5R,2'S)-2,2'-oxydipropanoic acid", /^Locant 5R is not on/],
    ["(3R,2'S)-2,2'-oxydipropanoic acid", /^R is given at 3, where/],
  ])("%s is refused in words", (name, why) => expect(read(name)[0]).toMatch(why));
  it("RS before the whole is one racemate's", () => {
    const r = readName("(2RS,2'RS)-2,2'-oxydipropanoic acid");
    expect("readings" in r && r.readings[0].smiles).toMatch(/\|&1:\d+,\d+\|$/);
    expect(read("rac-(2R,2'R)-2,2'-oxydipropanoic acid")).toEqual(read("(2RS,2'RS)-2,2'-oxydipropanoic acid"));
  });
});
