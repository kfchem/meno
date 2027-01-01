import { describe, expect, it } from "vitest";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity).sort() : r.stopped.said;
};

/**
 * A word's own centres and double bonds stay as they are where a group changes the order of priorities at one. The letters of each systematic name
 * were worked out by hand from the word's own: at the place named in the note, the group goes before what was first.
 */
const CARRIED: [known: string, systematic: string, turned: string][] = [
  ["8-chloro-(-)-menthol", "(1R,2R,5R)-2-(2-chloropropan-2-yl)-5-methylcyclohexan-1-ol", "2: C8 before C1"],
  ["10-bromo-(+)-borneol", "(1S,2S,4R)-1-(bromomethyl)-7,7-dimethylbicyclo[2.2.1]heptan-2-ol", "1: C10 from last to first"],
  ["10-bromo-(+)-camphor", "(1S,4R)-1-(bromomethyl)-7,7-dimethylbicyclo[2.2.1]heptan-2-one", "1: C10 from last to first"],
  ["3-bromo-(+)-camphor", "(1R,4S)-3-bromo-1,7,7-trimethylbicyclo[2.2.1]heptan-2-one", "4: C3 before C7"],
  ["6-chloro-(-)-carvone", "(5S)-6-chloro-2-methyl-5-(prop-1-en-2-yl)cyclohex-2-en-1-one", "5: C6 before the propenyl group"],
  ["3-chloro-(+)-limonene", "(4S)-3-chloro-1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene", "4: C3 before the propenyl group"],
  ["4-chloro-(-)-linalool", "(3S)-4-chloro-3,7-dimethylocta-1,6-dien-3-ol", "3: C4 before C2"],
  ["4-bromo-(+)-citronellol", "(3S)-4-bromo-3,7-dimethyloct-6-en-1-ol", "3: C4 before C2"],
  ["3'-chloro-(-)-nicotine", "3-[(2R)-3-chloro-1-methylpyrrolidin-2-yl]pyridine", "2': C3' before the pyridine"],
  ["4-chloro-(+)-catechin", "(2R,3R)-4-chloro-2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-1-benzopyran-3,5,7-triol", "3: C4 before C2"],
  ["1-methyl-(-)-menthyl acetate", "(1R,2S,5R)-1,5-dimethyl-2-(propan-2-yl)cyclohexyl acetate", "none; the methyl group is where the hydrogen was, not where the oxygen is"],
  ["8-chlorophytol", "(2E,7S,11R)-8-chloro-3,7,11,15-tetramethylhexadec-2-en-1-ol", "7: C8 before C6"],
  ["\u03b2-chlorocinnamaldehyde", "(2Z)-3-chloro-3-phenylprop-2-enal", "3: Cl before phenyl"],
  ["\u03b1-chlorocinnamaldehyde", "(2Z)-2-chloro-3-phenylprop-2-enal", "2: Cl before C1"],
  ["2-chlorofumaric acid", "(2Z)-2-chlorobut-2-enedioic acid", "2: Cl before C1"],
  ["chloromaleic acid", "(2E)-2-chlorobut-2-enedioic acid", "2: Cl before C1"],
  ["dichloromaleic acid", "(2Z)-2,3-dichlorobut-2-enedioic acid", "both ends, so the letter stays"],
  ["9-bromooleic acid", "(9E)-9-bromooctadec-9-enoic acid", "9: Br before C8"],
  ["20-chlororetinal", "(2Z,4E,6E,8E)-3-(chloromethyl)-7-methyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraenal", "13: C20 before C12"],
];

describe("the configuration a word implies, with a group that changes the letters", () => {
  it.each(CARRIED)("%s is %s", (known, systematic) => {
    expect(read(systematic)).toHaveLength(1);
    expect(read(known)).toEqual(read(systematic));
  });

  it("3-chloroephedrine is (1R,2R) and its mirror image", () => {
    const [one, other] = ["R", "S"].map((h) => read(`(1${h},2${h})-3-chloro-2-(methylamino)-1-phenylpropan-1-ol`)[0]);
    expect(read("3-chloroephedrine")).toEqual([one, other].sort());
    // what the name itself says is said of the finished structure
    expect(read("(1R,2R)-3-chloroephedrine")).toEqual([one]);
    expect(read("(1R,2S)-3-chloroephedrine")).toMatch(/do not go together/);
  });

  it("a place that is a centre or has sides no more says nothing", () => {
    expect(read("2-methylephedrine")).toEqual(read("2-methyl-2-(methylamino)-1-phenylpropan-1-ol"));
    expect(read("\u03b2-phenylcinnamaldehyde")).toEqual(read("3,3-diphenylprop-2-enal"));
  });

  it("trans-decalin with a group is one hand or the other, and is not set beside a centre the name gives a hand", () => {
    const r = readName("1-chloro-trans-decalin");
    expect("readings" in r && r.readings.map((x) => x.input.groups?.map((g) => g.kind))).toEqual([["or"]]);
    expect(read("(1R)-1-chloro-trans-decalin")).toMatch(/not how they stand to the one at 1/);
    const said = ["(1R,4aR,8aR)", "(1R,4aR,8aS)", "(1R,4aS,8aR)", "(1R,4aS,8aS)"].filter((h) => Array.isArray(read(`${h}-1-chloro-trans-decalin`)));
    expect(said).toHaveLength(2);
  });
});
