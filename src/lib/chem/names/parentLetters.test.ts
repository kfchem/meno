import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { nameByClass } from "./write";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [r.stopped.said];
};
const ENT_KAURENE = "C[C@@]12CCCC([C@H]1CC[C@]34[C@H]2CC[C@H](C3)C(=C)C4)(C)C";
const ENT_KAURENOIC = "C[C@@]12CCC[C@@]([C@H]1CC[C@]34[C@H]2CC[C@H](C3)C(=C)C4)(C)C(=O)O";

/** P-101.2.6.1.1 and the figures of Appendix 3: a letter before a parent says where its own group stands, and is written where that is not as in the parent. */
describe("the letters before a terpene's parent", () => {
  it.each([
    // 8 and 13 of kaurane are said by carbon 14, on the beta side in the figure
    ["(5beta,8alpha,9beta,10alpha,13alpha)-kaur-16-ene", ENT_KAURENE],
    ["5beta,8alpha,9beta,10alpha,13alpha-kaur-16-ene", ENT_KAURENE],
    ["ent-kaur-16-ene", ENT_KAURENE],
    // 18 stays on the alpha side, where the 19 of the mirror image stands
    ["(5beta,8alpha,9beta,10alpha,13alpha)-kaur-16-en-18-oic acid", ENT_KAURENOIC],
    // the bridge has two ends, and one of them is not turned alone
    ["(5beta,8alpha,9beta,10alpha)-kaur-16-ene", ENT_KAURENE],
    ["(5beta,9beta,10alpha,13alpha)-kaur-16-ene", ENT_KAURENE],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual([key(smiles)]));

  it.each([
    // the letter of 13 is that of the two carbons 15 and 16, beta in the figure, not of the methyl 17
    ["(13alpha)-pimara-8(14),15-dien-18-oic acid", "(1R,4aR,4bS,7R,10aR)-7-ethenyl-1,4a,7-trimethyl-1,2,3,4,4a,4b,5,6,7,9,10,10a-dodecahydrophenanthrene-1-carboxylic acid"],
    ["(13beta)-pimara-8(14),15-dien-18-oic acid", "pimara-8(14),15-dien-18-oic acid"],
    // of two methyls, the one with the lower number: 18 and 23 are alpha at 4, 29 is alpha at 20
    ["4alpha-kaur-16-en-18-ol", "kaur-16-en-18-ol"],
    ["4beta-kaur-16-en-18-ol", "kaur-16-en-19-ol"],
    ["(3beta,4alpha)-3,23-dihydroxyolean-12-en-28-oic acid", "3beta,23-dihydroxyolean-12-en-28-oic acid"],
    ["(3beta,4beta)-3,23-dihydroxyolean-12-en-28-oic acid", "3beta,24-dihydroxyolean-12-en-28-oic acid"],
    ["(3beta,20beta)-3-hydroxyolean-12-en-29-oic acid", "3beta-hydroxyolean-12-en-30-oic acid"],
    ["(3beta,4alpha)-3,23-dihydroxyurs-12-en-28-oic acid", "3beta,23-dihydroxyurs-12-en-28-oic acid"],
    // a group put on 13 of kaurane is said by its own side, as before
    ["13beta-hydroxykaur-16-en-19-oic acid", "13-hydroxykaur-16-en-19-oic acid"],
  ])("reads %s as %s", (name, same) => {
    expect(read(name)).toHaveLength(1);
    expect(read(name)).toEqual(read(same));
  });

  it.each([
    ["(13alpha)-pimara-8(14),15-diene", "13\u03b1-pimara-8(14),15-diene"],
    ["(13alpha)-pimarane", "13\u03b1-pimarane"],
  ])("writes the same letter for %s", (from, name) => {
    const r = readName(from);
    expect("readings" in r && nameByClass(r.readings[0].input)?.name).toBe(name);
  });
});

/** The bridgeheads of a bicycle with bridges of three atoms or fewer have one way to stand to each other, out and out. */
describe("one bridgehead's letter says the other's", () => {
  it.each([
    ["(1S)-fenchone", "(1S,4R)-1,3,3-trimethylbicyclo[2.2.1]heptan-2-one"],
    ["(1R)-fenchone", "(1R,4S)-1,3,3-trimethylbicyclo[2.2.1]heptan-2-one"],
    ["(4S)-fenchone", "(1R,4S)-1,3,3-trimethylbicyclo[2.2.1]heptan-2-one"],
    ["(1R)-camphor", "(1R,4R)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-one"],
    ["(1S)-alpha-pinene", "(1S,5S)-2,6,6-trimethylbicyclo[3.1.1]hept-2-ene"],
  ])("reads %s as %s", (name, same) => {
    expect(read(name)).toHaveLength(1);
    expect(read(name)).toEqual(read(same));
  });

  it("leaves a centre that is free to stand either way open", () => {
    expect(read("(1R)-3-bromocamphor")).toEqual(read("(1R,4S)-3-bromo-1,7,7-trimethylbicyclo[2.2.1]heptan-2-one"));
    expect(read("(4aR)-octahydronaphthalen-1(2H)-one")).not.toEqual(read("(4aR,8aR)-octahydronaphthalen-1(2H)-one"));
    expect(read("(4aR)-octahydronaphthalen-1(2H)-one")).not.toEqual(read("(4aR,8aS)-octahydronaphthalen-1(2H)-one"));
  });
});
