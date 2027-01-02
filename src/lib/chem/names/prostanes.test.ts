import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};
const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
/** One heptyl and one octyl chain on a ring: 8 and 12. */
const LOW = "(1E,3S)-3-hydroxyoct-1-en-1-yl";

describe("names on prostane and thromboxane (P-101.2.7, Appendix 3)", () => {
  /** Hands worked by hand: 8 and 12 are trans, the chain on 8 alpha and that on 12 beta. */
  it.each([
    ["prostane", "(1S,2S)-1-heptyl-2-octylcyclopentane"],
    ["8beta-prostane", "(1R,2S)-1-heptyl-2-octylcyclopentane"],
    ["(12alpha)-prostane", "(1S,2R)-1-heptyl-2-octylcyclopentane"],
    ["8beta,12alpha-prostane", "(1R,2R)-1-heptyl-2-octylcyclopentane"],
    ["thromboxane", "(2R,3S)-3-heptyl-2-octyloxane"],
    ["prostan-1-oic acid", "7-[(1S,2S)-2-octylcyclopentyl]heptanoic acid"],
    ["2,3-dinorprostan-1-oic acid", "5-[(1S,2S)-2-octylcyclopentyl]pentanoic acid"],
    ["(13E,15S)-9alpha,11alpha,15-trihydroxyprost-13-en-1-oic acid", `7-{(1R,2R,3R,5S)-3,5-dihydroxy-2-[${LOW}]cyclopentyl}heptanoic acid`],
    ["(9alpha,11alpha,13E,15S)-9,11,15-trihydroxyprost-13-en-1-oic acid", `7-{(1R,2R,3R,5S)-3,5-dihydroxy-2-[${LOW}]cyclopentyl}heptanoic acid`],
    ["(9S,11R,13E,15S)-9,11,15-trihydroxyprost-13-en-1-oic acid", `7-{(1R,2R,3R,5S)-3,5-dihydroxy-2-[${LOW}]cyclopentyl}heptanoic acid`],
    ["(9S,11R)-9,11-epidioxyprostane", "9alpha,11alpha-epidioxyprostane"],
  ])("%s", (name, systematic) => expect(read(name)).toEqual(read(systematic)));

  it("has the acid's carbon at 1 where no place is said", () => {
    expect(read("prostanoic acid")).toEqual(read("prostan-1-oic acid"));
    expect(read("(5Z)-prost-5-enoic acid")).toEqual(read("(5Z)-prost-5-en-1-oic acid"));
    expect(read("methyl prostanoate")).toEqual(read("methyl prostan-1-oate"));
  });

  it("refuses hands that no bridge can join", () => expect(read("(9S,11S)-9,11-epidioxyprostane")).toMatch(/cannot all be/));

  it("does not choose the side of a bridge that is not said, nor of one end alone", () => {
    for (const name of ["9,11-epidioxyprostane", "(9S)-9,11-epidioxyprostane"]) expect(read(name), name).toMatch(/does not say on which side/);
  });
});

describe("the lettered names, beside the systematic name of each", () => {
  const ACID2 = (ring: string) => `(5Z)-7-{${ring}}hept-5-enoic acid`;
  it.each([
    ["prostaglandin E1", `7-{(1R,2R,3R)-3-hydroxy-2-[${LOW}]-5-oxocyclopentyl}heptanoic acid`],
    ["prostaglandin E2", ACID2(`(1R,2R,3R)-3-hydroxy-2-[${LOW}]-5-oxocyclopentyl`)],
    ["prostaglandin E3", ACID2("(1R,2R,3R)-3-hydroxy-2-[(1E,3S,5Z)-3-hydroxyocta-1,5-dien-1-yl]-5-oxocyclopentyl")],
    ["prostaglandin F1alpha", `7-{(1R,2R,3R,5S)-3,5-dihydroxy-2-[${LOW}]cyclopentyl}heptanoic acid`],
    ["PGF2alpha", ACID2(`(1R,2R,3R,5S)-3,5-dihydroxy-2-[${LOW}]cyclopentyl`)],
    ["prostaglandin F3alpha", ACID2("(1R,2R,3R,5S)-3,5-dihydroxy-2-[(1E,3S,5Z)-3-hydroxyocta-1,5-dien-1-yl]cyclopentyl")],
    ["PGA1", `7-{(1R,2S)-2-[${LOW}]-5-oxocyclopent-3-en-1-yl}heptanoic acid`],
    ["prostaglandin A2", ACID2(`(1R,2S)-2-[${LOW}]-5-oxocyclopent-3-en-1-yl`)],
    ["prostaglandin B2", ACID2(`2-[${LOW}]-5-oxocyclopent-1-en-1-yl`)],
    ["prostaglandin D2", ACID2(`(1R,2R,5S)-5-hydroxy-2-[${LOW}]-3-oxocyclopentyl`)],
    ["prostaglandin H2", ACID2(`(1R,4S,5R,6R)-6-[${LOW}]-2,3-dioxabicyclo[2.2.1]heptan-5-yl`)],
    ["prostaglandin G2", ACID2("(1R,4S,5R,6R)-6-[(1E,3S)-3-hydroperoxyoct-1-en-1-yl]-2,3-dioxabicyclo[2.2.1]heptan-5-yl")],
    ["prostaglandin J2", ACID2(`(1S,5R)-5-[${LOW}]-4-oxocyclopent-2-en-1-yl`)],
    ["thromboxane B2", ACID2(`(2R,3S,4S)-4,6-dihydroxy-2-[${LOW}]oxan-3-yl`)],
    ["TXA2", ACID2(`(1S,3R,4S,5S)-3-[${LOW}]-2,6-dioxabicyclo[3.1.1]heptan-4-yl`)],
  ])("%s", (name, systematic) => {
    expect(typeof read(systematic)).not.toBe("string");
    expect(read(name)).toEqual(read(systematic));
  });

  /** The enol ether's Z: the chain's carbon 4 and the ring's oxygen are on one side. */
  it("prostacyclin", () => expect(read("prostacyclin")).toEqual([key("CCCCC[C@H](O)/C=C/[C@H]1[C@H](O)C[C@@H]2O/C(=C\\CCCC(=O)O)C[C@H]12")]));
});
