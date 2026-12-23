import { describe, expect, it } from "vitest";
import { aligned, alignedChains, blosum62, chainsOf } from "./align";
import { entry, onHelix } from "./superpose.fixtures";

const LETTERS = "ARNDCQEGHILKMFPSTWYV";
const align = (a: string, b: string) => aligned("protein", [...a], [...b]);
const helix = (n: number, from = 0) => Array.from({ length: n }, (_, k) => onHelix(from + k));

describe("BLOSUM62", () => {
  it("has a score for every two of the twenty, the same both ways", () => {
    for (const a of LETTERS) for (const b of LETTERS) expect(blosum62(a, b)).toBe(blosum62(b, a));
    expect(blosum62("A", "X")).toBeNull();
    expect(blosum62("A", "")).toBeNull();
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

  it("takes U and T as one, and aligns nothing with nothing", () => {
    const a = entry([["A", "ACGU", [0, 1, 2, 3].map((k) => [6 * k, 0, 0])]]);
    a.biopolymer!.residues.forEach((r, k) => (r.name = ["A", "C", "G", "U"][k]));
    const b = structuredClone(a);
    b.biopolymer!.residues[3].name = "DT";
    for (const s of [a, b]) {
      s.biopolymer!.names.fill("P");
      s.atoms.forEach((x) => ((x as { el: string }).el = "P"));
    }
    expect(alignedChains(a, b)).toMatchObject({ kind: "nucleic", aligned: 4, identical: 4 });
    expect(align("", "ACD").pairs).toEqual([]);
  });
});

describe("the chains of two entries", () => {
  const one = "MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAP";
  const other = "GSDWWPNHHCYTTGGNPDWEHCCMYPQTRNDWGHA";

  it("reads a modified residue, and one a dynamics program names, as the one it is made from", () => {
    const s = entry([["A", "AMH", helix(3)]]);
    s.biopolymer!.residues[1].name = "MSE";
    s.biopolymer!.residues[2].name = "HIE";
    expect(chainsOf(s)[0].letters).toEqual(["A", "M", "H"]);
  });

  it("takes the two that go together, wherever they stand in the entries", () => {
    const a = entry([["A", other, helix(35)], ["B", one, helix(35)]]);
    const b = entry([["X", one, helix(35)], ["Y", "AAAA", helix(4)]]);
    const by = alignedChains(a, b)!;
    expect(by.chains.map((c) => c.id)).toEqual(["B", "X"]);
    expect([by.aligned, by.identical]).toEqual([35, 35]);
  });

  it("of chains alike, the first of each entry; with residues chosen, the chain they are of", () => {
    const s = entry([["A", one, helix(35)], ["B", one, helix(35)]]);
    expect(alignedChains(s, s)!.chains.map((c) => c.id)).toEqual(["A", "A"]);
    expect(alignedChains(s, s, new Set([40, 41, 42, 3]))!.chains.map((c) => c.id)).toEqual(["A", "B"]);
  });

  it("gives nothing for sequences too unlike - nor for a few residues alike at two ends that happen to overlap", () => {
    expect(alignedChains(entry([["A", one, helix(35)]]), entry([["A", other, helix(35)]]))).toBeNull();
    const [a, b] = ["GGGGGGGGGGGGGGGGGGGGWCRW", "WCRWPPPPPPPPPPPPPPPPPPPP"];
    expect(align(a, b)).toMatchObject({ identical: 4, pairs: [[20, 0], [21, 1], [22, 2], [23, 3]] });
    expect(alignedChains(entry([["A", a, helix(24)]]), entry([["A", b, helix(24)]]))).toBeNull();
  });

  it("gives nothing where all pairs well and next to nothing is identical", () => {
    // (each residue for one much like it, but one in six its own: under a quarter)
    const like: Record<string, string> = { I: "V", L: "M", F: "Y", K: "R", D: "E", S: "S" };
    const a = "ILFKDSLIFDKSFLIDKS";
    const b = [...a].map((x) => like[x]).join("");
    expect(align(a, b)).toMatchObject({ identical: 3, pairs: { length: 18 } });
    expect(alignedChains(entry([["A", a, helix(18)]]), entry([["A", b, helix(18)]]))).toBeNull();
  });

  it("gives a short chain on the long one that holds it", () => {
    const by = alignedChains(entry([["A", one.slice(10, 22), helix(12)]]), entry([["A", one, helix(35)]]))!;
    expect([by.aligned, by.identical, by.residues[0]]).toEqual([12, 12, [0, 10]]);
  });
});
