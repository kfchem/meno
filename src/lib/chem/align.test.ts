import { describe, expect, it } from "vitest";
import { aligned, bestStretch, blosum62, score, UNTOLD } from "./align";

const LETTERS = "ARNDCQEGHILKMFPSTWYV";
const align = (a: string, b: string) => aligned("protein", [...a], [...b]);

describe("BLOSUM62", () => {
  it("has a score for every two of the twenty, the same both ways", () => {
    for (const a of LETTERS) for (const b of LETTERS) expect(blosum62(a, b)).toBe(blosum62(b, a));
    expect(blosum62("A", "X")).toBeNull();
    expect(blosum62("A", "")).toBeNull();
  });

  it("gives an untold residue nothing with any, itself included, and unknown ones a little for being the same", () => {
    for (const kind of ["protein", "nucleic"] as const) for (const x of ["A", "G", "SEP", UNTOLD]) expect([score(kind, x, UNTOLD), score(kind, UNTOLD, x)]).toEqual([0, 0]);
    expect(score("protein", "SEP", "SEP")).toBeGreaterThan(score("protein", "SEP", "S"));
  });

  it("has the matrix's known scores", () => {
    const known: [string, number][] = [["WW", 11], ["CC", 9], ["HH", 8], ["PP", 7], ["AA", 4], ["IV", 3], ["FY", 3], ["DE", 2], ["KR", 2], ["GI", -4], ["WC", -2], ["ST", 1], ["HY", 2], ["NH", 1]];
    for (const [pair, score] of known) expect(blosum62(pair[0], pair[1])).toBe(score);
  });

  it("tells related from chance as the matrix is known to: its scale 0.3176 and its relative entropy 0.40 nats a pair, at the amino acids' usual frequencies", () => {
    // (S. F. Altschul and W. Gish, Methods Enzymol. 266, 460 (1996), without gaps; one wrong score of the 210 moves the scale)
    // (Robinson and Robinson, Proc. Natl. Acad. Sci. USA 88, 8880 (1991): the frequencies, per mille)
    const f: Record<string, number> = { A: 78.05, R: 51.29, N: 44.87, D: 53.64, C: 19.25, Q: 42.64, E: 62.95, G: 73.77, H: 21.99, I: 51.42, L: 90.19, K: 57.44, M: 22.43, F: 38.56, P: 52.03, S: 71.2, T: 58.41, W: 13.3, Y: 32.16, V: 64.41 };
    const total = LETTERS.split("").reduce((s, a) => s + f[a], 0);
    const sum = (g: (score: number) => number) => {
      let s = 0;
      for (const a of LETTERS) for (const b of LETTERS) s += (f[a] / total) * (f[b] / total) * g(blosum62(a, b)!);
      return s;
    };
    let [low, high] = [0.1, 1];
    for (let k = 0; k < 60; k++) {
      const mid = (low + high) / 2;
      if (sum((s) => Math.exp(mid * s)) > 1) high = mid;
      else low = mid;
    }
    expect(low).toBeCloseTo(0.3176, 4);
    expect(sum((s) => low * s * Math.exp(low * s))).toBeCloseTo(0.4012, 4);
  });
});

describe("two sequences aligned", () => {
  it("puts the gap where a residue is gone", () => {
    const by = align("ACDEFGHIK", "ACDFGHIK");
    expect(by.pairs).toEqual([[0, 0], [1, 1], [2, 2], [4, 3], [5, 4], [6, 5], [7, 6], [8, 7]]);
    expect(by.identical).toBe(8);
    // (the eight's own scores less one gap of one)
    expect(by.score).toBe([..."ACDFGHIK"].reduce((s, x) => s + blosum62(x, x)!, 0) - 12);
  });

  it("goes on with a gap rather than open another", () => {
    const by = align("MKWVTFCHHHHWRYLDE", "MKWVTFCWRYLDE");
    expect(by.pairs.map(([i]) => i)).toEqual([0, 1, 2, 3, 4, 5, 6, 11, 12, 13, 14, 15, 16]);
  });

  it("asks nothing for residues one chain has before or after the other", () => {
    const by = align("GSHMWCRYFE", "WCRYFEKKLV");
    expect(by.pairs).toEqual([[4, 0], [5, 1], [6, 2], [7, 3], [8, 4], [9, 5]]);
    expect(by.score).toBe([..."WCRYFE"].reduce((s, x) => s + blosum62(x, x)!, 0));
    const back = align("WCRYFEKKLV", "GSHMWCRYFE");
    expect(back.pairs).toEqual(by.pairs.map(([i, j]) => [j, i]));
    expect(back.score).toBe(by.score);
  });

  it("aligns nothing with nothing", () => expect(align("", "ACD").pairs).toEqual([]));

  it("finds the best stretch without a gap wherever it is, and says how far it is above chance", () => {
    const far = (a: string, b: string) => bestStretch("protein", [...a], [...b]);
    const own = [..."WCRYFE"].reduce((s, x) => s + blosum62(x, x)!, 0);
    expect(far("GGGGWCRYFEGG", "PPWCRYFEPPPPPPP")).toBeCloseTo(0.3176 * own - Math.log(0.134 * 12 * 15), 10);
    expect(far("GGGGWCRYFEGG", "PPWCRYFEPPPPPPP")).toBe(far("PPWCRYFEPPPPPPP", "GGGGWCRYFEGG"));
    expect(far("GGGG", "WWWW")).toBeCloseTo(-Math.log(0.134 * 16), 10);
    expect(bestStretch("nucleic", [..."ACGTT"], [..."GACGTA"])).toBeCloseTo(0.192 * 20 - Math.log(0.173 * 30), 10);
  });

  it("knows chance: the scales of both kinds of stretch are those at which their scores tell it", () => {
    expect(0.25 * Math.exp(0.192 * 5) + 0.75 * Math.exp(-0.192 * 4)).toBeCloseTo(1, 2);
  });
});
