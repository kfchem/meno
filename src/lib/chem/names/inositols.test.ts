import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { readName } from "./read";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;

/** Worked by hand from the sides of I-1.1, each ring drawn as a line from place 1 with the numbers running with the clock seen from above. */
const RINGS: [string, string][] = [
  ["cis-inositol", "O[C@H]1[C@@H](O)[C@@H](O)[C@@H](O)[C@@H](O)[C@H]1O"],
  ["epi-inositol", "O[C@H]1[C@@H](O)[C@@H](O)[C@@H](O)[C@@H](O)[C@@H]1O"],
  ["allo-inositol", "O[C@H]1[C@@H](O)[C@@H](O)[C@@H](O)[C@H](O)[C@@H]1O"],
  ["myo-inositol", "O[C@H]1[C@@H](O)[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["muco-inositol", "O[C@H]1[C@@H](O)[C@H](O)[C@@H](O)[C@@H](O)[C@@H]1O"],
  ["neo-inositol", "O[C@H]1[C@@H](O)[C@@H](O)[C@H](O)[C@H](O)[C@@H]1O"],
  ["scyllo-inositol", "O[C@H]1[C@H](O)[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["1L-chiro-inositol", "O[C@H]1[C@@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@@H]1O"],
  ["D-chiro-inositol", "O[C@@H]1[C@H](O)[C@@H](O)[C@H](O)[C@@H](O)[C@H]1O"],
];
/** With groups: the other name is the rules' own for the same compound, or made by them. */
const SAME: [string, string][] = [
  ["1D-chiro-inositol", "(1R,2R,3S,4S,5S,6S)-cyclohexane-1,2,3,4,5,6-hexol"],
  ["2-C-methyl-myo-inositol", "(1s,2R,3S,4s,5R,6S)-1-methylcyclohexane-1,2,3,4,5,6-hexol"],
  ["1D-myo-inositol 1,4,5-trisphosphate", "1D-myo-inositol 1,4,5-tris(dihydrogen phosphate)"],
  ["1L-myo-inositol 1-phosphate", "1D-myo-inositol 3-(dihydrogen phosphate)"],
  ["1L-myo-inositol 1,6-bisphosphate", "1D-myo-inositol 3,4-bisphosphate"],
  ["phytic acid", "myo-inositol hexakis(dihydrogen phosphate)"],
  ["myo-inositol 2-acetate", "2-O-acetyl-myo-inositol"],
  ["1D-1-amino-1-deoxy-myo-inositol", "1-amino-1-deoxy-1D-myo-inositol"],
  ["alpha-D-galactopyranosyl-(1->3)-1D-myo-inositol", "1D-3-O-(alpha-D-galactopyranosyl)-myo-inositol"],
  ["1D-myo-inositol 1,2-cyclic phosphate", "1D-myo-inositol cyclic 1,2-phosphate"],
];

describe("an inositol by its name (P-104.2, P-104.3)", () => {
  it.each(RINGS)("%s has its OH on the sides its prefix says", (name, smiles) => expect(every(name)).toEqual([known(smiles)]));
  it.each(SAME)("%s is %s", (name, other) => {
    const one = every(name);
    expect(one).toHaveLength(1);
    expect(one).toEqual(every(other));
    expect("stopped" in readName(name)).toBe(false);
  });
  it("without D or L a compound with two hands is both, 1D first", () => {
    expect(every("myo-inositol 1-phosphate")).toEqual([...every("1D-myo-inositol 1-phosphate"), ...every("1L-myo-inositol 1-phosphate")]);
    expect(every("myo-inositol 5-phosphate")).toHaveLength(1);
    expect(every("inositol 1,4,5-trisphosphate")[0]).toBe(every("1D-myo-inositol 1,4,5-trisphosphate")[0]);
  });
  it("its phosphates as ions have the charge said", () => {
    expect(every("1D-myo-inositol 1-phosphate(2-)")).toEqual([known("[O-]P(=O)([O-])O[C@@H]1[C@H](O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1O")]);
  });
  it("what cannot stand where it is said is refused in words", () => {
    expect(every("1D-1-amino-myo-inositol")[0]).toContain("deoxy");
    expect(every("1D-1-O-methyl-myo-inositol 1-phosphate")[0]).toContain("no oxygen is left");
    expect(every("1,2,3-di-O-methyl-myo-inositol")[0]).toContain("another number of places");
    for (const open of ["D-inositol", "2D-2-O-methyl-myo-inositol"]) expect("stopped" in readName(open)).toBe(true);
  });
});
