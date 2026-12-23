import { describe, expect, it } from "vitest";
import { aligned } from "./align";
import { alignedChains, chainsOf, chainsOnto } from "./chainsOnto";
import { superposed } from "./superpose";
import { entry, numbers, onHelix, type V } from "./superpose.fixtures";

const LETTERS = "ARNDCQEGHILKMFPSTWYV";
const align = (a: string, b: string) => aligned("protein", [...a], [...b]);
const helix = (n: number, from = 0) => Array.from({ length: n }, (_, k) => onHelix(from + k));

describe("the chains of two entries", () => {
  const one = "MKTAYIAKQRQISFVKSHFSRQLEERLGLIEVQAP";
  const other = "GSDWWPNHHCYTTGGNPDWEHCCMYPQTRNDWGHA";

  it("takes U and T as one", () => {
    const a = entry([["A", "ACGU", [0, 1, 2, 3].map((k) => [6 * k, 0, 0])]]);
    a.biopolymer!.residues.forEach((r, k) => (r.name = ["A", "C", "G", "U"][k]));
    const b = structuredClone(a);
    b.biopolymer!.residues[3].name = "DT";
    for (const s of [a, b]) {
      s.biopolymer!.names.fill("P");
      s.atoms.forEach((x) => ((x as { el: string }).el = "P"));
    }
    expect(alignedChains(a, b)).toMatchObject({ kind: "nucleic", aligned: 4, identical: 4 });
  });

  it("finds the one chain two entries share among fifty others in each, all different", () => {
    const next = numbers(11);
    const made = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(20 * next())]).join("");
    const shared = made(100);
    const others = (ids: string): [string, string, V[]][] => [...ids].map((id) => [id, made(300), helix(300)]);
    const ids = "ABCDEFGHIJKLMNOPQRSTUVWXYabcdefghijklmnopqrstuvwxy";
    const [a, b] = [entry([...others(ids), ["Z", shared, helix(100)]]), entry([...others(ids), ["z", shared, helix(100)]])];
    const { each, searched } = chainsOnto(a, b);
    expect(each[0].map((c) => [c.chains[0].id, c.chains[1].id, c.identical])).toEqual([["Z", "z", 100]]);
    expect(searched).toBe(true);
  });

  it("says where there is more than can be compared, and takes a chain on itself however long it is", () => {
    const next = numbers(12);
    const made = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(20 * next())]).join("");
    const [one, two] = [made(13000), made(13000)].map((word) => entry([["A", word, helix(word.length)]]));
    expect(chainsOnto(one, two)).toEqual({ each: [], searched: false });
    expect(superposed(one, two)).toEqual({ none: "not all compared" });
    expect(chainsOnto(one, one)).toMatchObject({ each: [[{ aligned: 13000, identical: 13000 }]], searched: true });
  });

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

  it("of chains alike, one of the same name; with residues chosen, on each chain they are of", () => {
    const s = entry([["A", one, helix(35)], ["B", one, helix(35)]]);
    expect(alignedChains(s, s)!.chains.map((c) => c.id)).toEqual(["A", "A"]);
    expect(alignedChains(s, s, new Set([40, 41, 42, 3]))!.chains.map((c) => c.id)).toEqual(["B", "B"]);
    expect(chainsOnto(s, s, new Set([40, 41, 42, 3])).each.map((x) => x.map((c) => c.chains.map((d) => d.id)))).toEqual([[["B", "B"]], [["A", "A"]]]);
    // (none of the name: all that are as much alike, for the fit to choose from)
    const other = entry([["X", one, helix(35)], ["Y", one, helix(35)]]);
    expect(chainsOnto(other, s, new Set([3])).each.map((x) => x.map((c) => c.chains.map((d) => d.id)))).toEqual([[["X", "A"], ["Y", "A"]]]);
  });

  it("gives chance less than one in a hundred, at any length, and finds what is a third alike at a hundred residues and more", () => {
    // (made-up sequences, the same each time: a plain generator's, the twenty residues as often)
    let x = 20261;
    const r = () => (x = (x * 48271) % 2147483647) / 2147483647;
    const made = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(20 * r())]).join("");
    // (the second's residues numbered elsewhere, so that no two go by their numbers)
    const chain = (word: string, from = 0) => {
      const s = entry([["A", word, helix(word.length)]]);
      s.biopolymer!.residues.forEach((x) => (x.seq += from));
      return s;
    };
    const found = (a: string, b: string) => alignedChains(chain(a), chain(b, 1000)) !== null;
    for (const [n, m] of [[5, 5], [10, 10], [12, 60], [20, 20], [30, 30], [20, 120], [60, 60]]) {
      const by = Array.from({ length: 200 }, () => found(made(n), made(m))).filter(Boolean).length;
      expect(by, `${n} on ${m}`).toBeLessThanOrEqual(1);
    }
    // (one residue in three kept, each other one anything: harder than a relative's, whose changes are of like for like)
    const alike = Array.from({ length: 60 }, () => {
      const a = made(150);
      return found(a, [...a].map((c) => (r() < 0.35 ? c : made(1))).join(""));
    });
    expect(alike.filter(Boolean).length).toBeGreaterThanOrEqual(57);
  });

  it("pairs a few residues where all are identical, or, two short chains, by their numbers - and says which", () => {
    const [a, b] = [entry([["A", "GWCHM", helix(5)]]), entry([["B", "GWCHM", helix(5)]])];
    expect(alignedChains(a, b)).toMatchObject({ aligned: 5, identical: 5 });
    expect(alignedChains(a, b)!.numbered).toBeUndefined();
    const other = entry([["B", "PKTID", helix(5)]]);
    expect(alignedChains(a, other)).toMatchObject({ aligned: 5, identical: 0, numbered: true });
    const elsewhere = (word: string) => {
      const s = entry([["B", word, helix(word.length)]]);
      s.biopolymer!.residues.forEach((x) => (x.seq += 20));
      return s;
    };
    expect(alignedChains(a, elsewhere("PKTID"))).toBeNull();
    // (three residues, all there are in both; and nine with one changed)
    expect(alignedChains(entry([["A", "AAA", helix(3)]]), elsewhere("AAA"))).toMatchObject({ aligned: 3, identical: 3 });
    expect(alignedChains(entry([["A", "GWCHMWCYW", helix(9)]]), elsewhere("GWCHKWCYW"))).toBeNull();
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
