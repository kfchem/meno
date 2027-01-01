import { describe, expect, it } from "vitest";
import { repeatedIn } from "./repeatedStretches";
import { numbers } from "./superpose.fixtures";

const drawn = (next: () => number, n: number, ...from: string[]) => Array.from({ length: n }, (_, k) => from[k % from.length][Math.floor(next() * from[k % from.length].length)]).join("");
const LETTERS = "ARNDCQEGHILKMFPSTWYV";
const HEPTAD = ["LLLLLLIIIVVM", "EEEKKKQQRRAA", "EEEKKKQQSSN", "LLLLLLLIIAA", "EEEEEQQKK", "KKKEEERRNS", "KKKKKRRREEQ"];
/** The residues marked, the others as dots. */
const marked = (letters: string, kind: "protein" | "nucleic" = "protein") => [...letters].map((x, i) => (repeatedIn(kind, [...letters])[i].period ? x : ".")).join("");
const share = (letters: string, kind: "protein" | "nucleic" = "protein") => repeatedIn(kind, [...letters]).filter((x) => x.period).length / letters.length;

describe("the stretches of a sequence that repeat themselves or are of few kinds", () => {
  it("a run, and the rest of the chain not", () => {
    const [before, after] = ["MKTWYIAHRDCNEVFLGPQS", "WDRNFHTKCYAMVEIPLSGQ"];
    expect(marked(before + "Q".repeat(20) + after)).toMatch(/^\.{12,20}[A-Z]*Q{20}[A-Z]*\.{12,20}$/);
    expect(marked(before + after)).toBe(".".repeat(40));
  });

  it("collagen, by its threes", () => {
    const next = numbers(3);
    expect(share(drawn(next, 60, "G", "PPPPAAKERQSD", "PPPPPAAKERQSV"))).toBeGreaterThan(0.9);
  });

  it("a coiled coil whichever residues it is made of, after a head that is not marked", () => {
    for (let k = 0; k < 10; k++) {
      const next = numbers(20 + k);
      const [head, coil] = [drawn(next, 100, LETTERS), drawn(next, 70, ...HEPTAD)];
      const is = repeatedIn("protein", [...head + coil]);
      expect(is.slice(100).filter((x) => x.period).length, `${k}`).toBeGreaterThan(60);
      expect(is.slice(0, 90).filter((x) => x.period).length, `${k}`).toBeLessThan(15);
    }
  });

  it("each stretch with its period: a coil's sevens, and the threes of the collagen behind it", () => {
    for (let k = 0; k < 5; k++) {
      const next = numbers(1 + k);
      // (a residue too many after five heptads: the sevens begin anew)
      const is = repeatedIn("protein", [...drawn(next, 42, ...HEPTAD) + "A" + drawn(next, 42, ...HEPTAD) + drawn(next, 60, "G", "PPPPAAKERQSD", "PPPPPAAKERQSV")]);
      expect(is.slice(0, 36), `${k}`).toEqual(Array.from({ length: 36 }, (_, i) => ({ period: 7, place: i % 7 })));
      expect(is.slice(50, 80), `${k}`).toEqual(Array.from({ length: 30 }, (_, i) => ({ period: 7, place: i % 7 })));
      expect(is.slice(95, 135).every((x) => x.period === 3), `${k}`).toBe(true);
    }
    const periods = (kind: "protein" | "nucleic", letters: string) => [...new Set(repeatedIn(kind, [...letters]).map((x) => x.period))];
    expect(periods("nucleic", "TTAGGG".repeat(8))).toEqual([6]);
    // (a run: of no period but its composition's)
    expect(periods("protein", "Q".repeat(20))).toEqual([1]);
    expect(periods("protein", "MKTWYIAHRDCNEVFLGPQS")).toEqual([0]);
  });

  it("not two in a hundred of unrelated residues; nor longer repeats, which are folds of their own", () => {
    let [is, all] = [0, 0];
    for (let k = 0; k < 40; k++) {
      const chain = drawn(numbers(60 + k), 300, "AAAAAAAARRRRRNNNNDDDDDCQQQQEEEEEEEGGGGGGGHHIIIIIILLLLLLLLLLKKKKKKMMFFFFPPPPPSSSSSSSTTTTTWYYYVVVVVVV");
      is += share(chain) * 300;
      all += 300;
    }
    expect(is / all).toBeLessThan(0.02);
    const one = drawn(numbers(5), 33, LETTERS);
    expect(share(one.repeat(5))).toBeLessThan(0.05);
  });

  it("of nucleotides, a telomere and a strand of guanines; not any strand", () => {
    expect(share("TTAGGG".repeat(8), "nucleic")).toBe(1);
    expect(share(`GGGTGGGAGGGTGGGGAGGG`, "nucleic")).toBe(1);
    expect(marked("ACTATCGGGTTAGGGACGGGTTCAGGGACTTACTA", "nucleic")).toBe("......GGGTTAGGGACGGGTTCAGGG........");
    expect(share("CCCTAACCCACCCTACCC", "nucleic")).toBe(1);
    // (what lies between two long stretches is of neither)
    const between = repeatedIn("nucleic", [..."TTAGGG".repeat(16) + drawn(numbers(4), 60, "ACGT") + "TTAGGG".repeat(16)]).map((x) => x.period > 0);
    expect([between.slice(0, 96), between.slice(110, 142), between.slice(156)].map((x) => x.filter(Boolean).length)).toEqual([96, 0, 96]);
    expect(share("ACTATCGGGTTAGGGACGGGTTCAGACTTACTA", "nucleic")).toBe(0);
    expect(share(drawn(numbers(9), 200, "ACGT"), "nucleic")).toBeLessThan(0.1);
  });
});
