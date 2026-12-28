import { describe, expect, it } from "vitest";
import { aligned } from "./align";
import { alignedChains, chainsOf, chainsOnto } from "./chainsOnto";
import { superposed, type Superposed } from "./superpose";
import { bundled, entry, numbers, onHelix, walk, type V } from "./superpose.fixtures";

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
    const others = (ids: string): [string, string, V[]][] => [...ids].map((id) => [id, made(200), helix(200)]);
    const ids = "ABCDEFGHIJKLMNOPQRSTUVWXYabcdefghijklmnopqrstuvwxy";
    const [a, b] = [entry([...others(ids), ["Z", shared, helix(100)]]), entry([...others(ids), ["z", shared, helix(100)]])];
    const { each, searched } = chainsOnto(a, b);
    expect(each[0].map((c) => [c.chains[0].id, c.chains[1].id, c.identical])).toEqual([["Z", "z", 100]]);
    expect(searched).toBe(true);
    // (and one of five in each that is two in five the same alone)
    const kin = [...shared].map((c) => (next() < 0.4 ? c : made(1))).join("");
    const few = chainsOnto(entry([...others("ABCD"), ["Z", shared, helix(100)]]), entry([...others("abcd"), ["z", kin, helix(100)]]));
    expect(few.each[0].map((c) => [c.chains[0].id, c.chains[1].id])).toEqual([["Z", "z"]]);
  }, 30_000);

  it("says where there is more than can be compared, and takes a chain on itself however long it is", () => {
    const next = numbers(12);
    const made = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(20 * next())]).join("");
    const [one, two] = [made(13000), made(13000)].map((word) => entry([["A", word, helix(word.length)]]));
    expect(chainsOnto(one, two)).toEqual({ each: [], searched: false });
    expect(superposed(one, two)).toEqual({ none: "not all compared" });
    expect(chainsOnto(one, one)).toMatchObject({ each: [[{ aligned: 13000, identical: 13000 }]], searched: true });
  }, 30_000);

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
      const by = Array.from({ length: 100 }, () => found(made(n), made(m))).filter(Boolean).length;
      expect(by, `${n} on ${m}`).toBeLessThanOrEqual(1);
    }
    // (one residue in three kept, each other one anything: harder than a relative's, whose changes are of like for like)
    const alike = Array.from({ length: 40 }, () => {
      const a = made(150);
      return found(a, [...a].map((c) => (r() < 0.35 ? c : made(1))).join(""));
    });
    expect(alike.filter(Boolean).length).toBeGreaterThanOrEqual(38);
  }, 30_000);

  it("pairs a few residues where all are identical, or, two short chains alike in more than chance gives, by their numbers - and says which", () => {
    const [a, b] = [entry([["A", "GWCHM", helix(5)]]), entry([["B", "GWCHM", helix(5)]])];
    expect(alignedChains(a, b)).toMatchObject({ aligned: 5, identical: 5 });
    expect(alignedChains(a, b)!.numbered).toBeUndefined();
    expect(alignedChains(a, entry([["B", "GKCHD", helix(5)]]))).toMatchObject({ aligned: 5, identical: 3, numbered: true });
    // (none the same, or no more than chance gives)
    for (const word of ["PKTID", "GKTIM"]) expect(alignedChains(a, entry([["B", word, helix(5)]]))).toBeNull();
    // (beside chains that make up more of the entry, no ground to lay it by)
    const beside = (word: string, large: string) => entry([["B", word, helix(5)], ["C", large, helix(large.length)]]);
    expect(superposed(beside("GWCHM", one), beside("GKCHD", other))).toEqual({ none: "sequences unlike" });
    const elsewhere = (word: string) => {
      const s = entry([["B", word, helix(word.length)]]);
      s.biopolymer!.residues.forEach((x) => (x.seq += 20));
      return s;
    };
    expect(alignedChains(a, elsewhere("GKCHD"))).toBeNull();
    // (three residues, all there are in both; nine with one changed; and nine with four)
    expect(alignedChains(entry([["A", "AAA", helix(3)]]), elsewhere("AAA"))).toMatchObject({ aligned: 3, identical: 3 });
    expect(alignedChains(entry([["A", "GWCHMWCYW", helix(9)]]), elsewhere("GWCHKWCYW"))).toMatchObject({ aligned: 9, identical: 8 });
    expect(alignedChains(entry([["A", "GWCHMWCYW", helix(9)]]), elsewhere("GWKTKWCPS"))).toBeNull();
  });

  it("pairs two chains of one fold whose sequences do not show them related, and says that it is by that; not of two folds, nor one helix", () => {
    const next = numbers(21);
    const word = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(20 * next())]).join("");
    const fold = bundled(4, 20);
    // (one residue in ten kept, in a row of its own each: too few for the sequences, enough for the alignment to run place by place)
    const a = word(fold.length);
    const b = [...a].map((x, k) => (k % 6 ? word(1) : x)).join("");
    const on = (at: V[]) => alignedChains(entry([["A", a, fold]]), entry([["A", b, at]]));
    const found = on(fold)!;
    expect(found.aligned).toBeGreaterThan(80);
    expect(found.fold).toBeGreaterThan(0.7);
    expect(found.identical / found.aligned).toBeLessThan(0.3);
    expect(on(bundled(4, 20, -1))).toBeNull();
    expect(alignedChains(entry([["A", a, helix(89)]]), entry([["A", b, helix(89)]]))).toBeNull();
    const by = superposed(entry([["A", a, fold]]), entry([["A", b, fold]]));
    expect(by).toMatchObject({ basis: "sequence", chains: { aligned: found.aligned, identical: found.identical, fold: found.fold } });
    expect("chains" in by && by.chains!.foldOf).toBeUndefined();
  });

  it("two chains on two, one pair related and the other alike in fold alone: which of them that is", () => {
    const next = numbers(21);
    const word = (n: number) => Array.from({ length: n }, () => LETTERS[Math.floor(20 * next())]).join("");
    const fold = bundled(4, 20);
    const beside = fold.map(([x, y, z]): V => [x + 60, y, z]);
    const a = word(fold.length);
    const b = [...a].map((x, k) => (k % 6 ? word(1) : x)).join("");
    const same = word(fold.length);
    const all = Array.from({ length: 2 * fold.length }, (_, k) => k);
    const by = (first: string, second: string) => {
      const laid = superposed(entry([["X", first, fold], ["Y", second, beside]]), entry([["A", a, fold], ["B", same, beside]]), all);
      return "chains" in laid ? laid.chains! : null;
    };
    expect(by(b, same)).toMatchObject({ ids: ["X, Y", "A, B"], foldOf: [0] });
    expect(by(a, same)!.fold).toBeUndefined();
    expect(by(a, same)!.foldOf).toBeUndefined();
  });

  it("lays chains alike in a repeat, at their ends, or by being short, and says which doubt there is; not beside a pair that goes together", () => {
    const next = numbers(41);
    const drawn = (n: number, ...from: string[]) => Array.from({ length: n }, (_, k) => from[k % from.length][Math.floor(next() * from[k % from.length].length)]).join("");
    const alone = (a: string, b: string) => superposed(entry([["A", a, helix(a.length)]]), entry([["A", b, helix(b.length)]]));
    // (two collagens, each of one unit over and over, a third of it its own)
    const [collagen, another] = ["GPPGPAGKPGEP".repeat(4), "GPAGPPGEPGPQ".repeat(4)];
    expect(alone(collagen, another)).toMatchObject({ chains: { doubt: "repeats" } });
    // (whichever way along it they are laid)
    const [longer, onto] = ["GPPGPAGKPGEP", "GPPGEAGKPGQP"].map((unit) => entry([["A", unit.repeat(14), helix(168)]]));
    const ways = chainsOnto(longer, onto).each[0];
    expect(ways.length).toBeGreaterThan(1);
    expect(new Set(ways.map((x) => x.doubt))).toEqual(new Set(["repeats"]));
    // (that is said also where the folds are alike)
    const [fold, long] = [bundled(4, 20), (unit: string) => unit.repeat(8).slice(0, 89)];
    const folded = alignedChains(entry([["A", long("GPPGPAGKPGEP"), fold]]), entry([["A", long("GPPGEAGKPGQP"), fold]]))!;
    expect([folded.doubt, folded.fold]).toEqual(["repeats", undefined]);
    // (a coiled coil, and one made from it as half of its residues change to others found at their places: a tropomyosin on another)
    const HEPTAD = ["LLLLIVMA", "EEKKQRA", "EEKKQSNA", "LLLLIAAV", "EEEEQ", "KKERNS", "KKKRREQ"];
    const coil = drawn(140, ...HEPTAD);
    const kept = (share: number) => [...coil].map((x, k) => (next() < share ? x : drawn(1, HEPTAD[k % 7]))).join("");
    for (const share of [0.5, 0.95]) {
      const related = alone(coil, kept(share));
      expect(related).toMatchObject({ rmsd: expect.closeTo(0, 6), chains: { aligned: 140 } });
      expect("move" in related && related.chains!.doubt, `${share}`).toBeUndefined();
    }
    // (one tag on two short proteins)
    const tag = "MGSSHHHHHHSSGLVPRGSHM";
    expect(alone(`${tag}WYEDNACTRI`, `${tag}KQNFPVELDC`)).toMatchObject({ chains: { doubt: "ends" } });
    // (beside two chains that go together, neither counts)
    const both = superposed(entry([["A", one, helix(35)], ["B", collagen, helix(48, 60)]]), entry([["A", one, helix(35)], ["B", another, helix(48, 60)]]));
    expect(both).toMatchObject({ chains: { ids: ["A", "A"], aligned: 35 } });
    expect("move" in both && both.chains!.doubt).toBeUndefined();
  });

  it("does not take residues whose kind the entry does not know for the same: their folds are compared", () => {
    const unknown = (n: number, at: V[]) => {
      const s = entry([["A", "A".repeat(n), at]]);
      s.biopolymer!.residues.forEach((r) => (r.name = "UNK"));
      return s;
    };
    const fold = bundled(4, 20);
    expect(alignedChains(unknown(89, fold), unknown(89, fold))).toMatchObject({ aligned: 89, identical: 0, fold: expect.closeTo(1, 6) });
    expect(alignedChains(unknown(89, fold), unknown(89, walk(89, numbers(3))))).toBeNull();
    expect(alignedChains(unknown(40, helix(40)), unknown(40, helix(40)))).toBeNull();
  });

  it("leaves out what the entry says is an expression tag's, unless it is what is chosen", () => {
    const tag = "MGSSHHHHHHSSGLVPRGSHM";
    const tagged = (word: string) => {
      const s = entry([["A", tag + word, helix(21 + word.length)]]);
      s.biopolymer!.residues.slice(0, 21).forEach((r) => (r.tag = true));
      return s;
    };
    expect(chainsOf(tagged(one))[0].letters.join("")).toBe(one);
    expect(alignedChains(tagged(one), tagged(one))).toMatchObject({ aligned: 35 });
    expect(alignedChains(tagged(one.slice(0, 12)), tagged(other.slice(0, 12)))).toBeNull();
    expect(superposed(tagged(one), tagged(one), [3, 4, 5, 6])).toMatchObject({ rmsd: expect.closeTo(0, 6), pairs: [[3, 3], [4, 4], [5, 5], [6, 6]] });
  });

  it("two short strands by their numbers, from numbers alike in both and more of the same than chance gives", () => {
    const strand = (word: string, from = 1) => {
      const s = entry([["A", word, [...word].map((_, k): V => [6 * k, k % 2, 0])]]);
      s.biopolymer!.residues.forEach((r, k) => Object.assign(r, { name: `D${word[k]}`, seq: from + k }));
      s.biopolymer!.names.fill("P");
      return { ...s, atoms: s.atoms.map((x) => ({ ...x, el: "P" })) };
    };
    expect(alignedChains(strand("CCAACGTTGG"), strand("CCAGCGCTGG"))).toMatchObject({ kind: "nucleic", aligned: 10, identical: 8, numbered: true });
    expect(alignedChains(strand("CCAACGTTGG"), strand("CCAGCGCTGG", 21))).toBeNull();
    expect(alignedChains(strand("GGATCCAC"), strand("TTCGAGTA"))).toBeNull();
    // (eight nucleotides wholly in fifty: by chance once in 1500 times; in sixteen hundred, once in forty)
    const any = numbers(8);
    const beside = (n: number) => Array.from({ length: n }, () => "ACGT"[Math.floor(4 * any())]).join("");
    const held = (n: number) => alignedChains(strand("CCAACGTA", 5000), strand(`${beside(20)}CCAACGTA${beside(n)}`));
    expect(held(22)).toMatchObject({ aligned: 8, identical: 8 });
    expect(held(22)!.doubt).toBeUndefined();
    expect(held(1600)).toMatchObject({ aligned: 8, identical: 8, doubt: "short" });
    // (forty long, so many the same at their numbers and no more: 17 by chance once in 86 times, 20 once in 1700)
    const next = numbers(3);
    const a = Array.from({ length: 40 }, () => Math.floor(4 * next()));
    const word = (kept: number) => a.map((x, k) => "ACGT"[(k * 17) % 40 < kept ? x : (x + 1 + Math.floor(3 * next())) % 4]).join("");
    expect(alignedChains(strand(word(40)), strand(word(17)))).toBeNull();
    expect(alignedChains(strand(word(40)), strand(word(20)))).toMatchObject({ aligned: 40, identical: 20, numbered: true });
    expect(alignedChains(strand("CGCGAATTCGCG"), strand("CGCAAATTTGCG"))).toMatchObject({ aligned: 12, identical: 10 });
    // (beside them two proteins that share a tag and no more: the strands are a ground, a tag is none)
    const bound = (s: Superposed, protein: string): Superposed => {
      const along = entry([["B", protein, helix(protein.length)]]);
      const [one, two] = [s.biopolymer!, along.biopolymer!];
      const biopolymer = { names: [...one.names, ...two.names], residueOf: [...one.residueOf, ...two.residueOf.map((r) => r + one.residues.length)], residues: [...one.residues, ...two.residues], structure: [...one.structure, ...two.structure] };
      return { ...s, atoms: [...s.atoms, ...along.atoms], biopolymer };
    };
    const [tagged, other] = ["WYEDNACTRI", "KQNFPVELDC"].map((x) => `MGSSHHHHHHSSGLVPRGSHM${x}`);
    expect(alignedChains(bound(strand(word(40)), tagged), bound(strand(word(5)), other))).toMatchObject({ kind: "protein", doubt: "ends" });
    expect(alignedChains(bound(strand(word(40)), tagged), bound(strand(word(20)), other))).toMatchObject({ kind: "nucleic", identical: 20, numbered: true });
  });

  it("chains of repeats: every way they go on each other, one repeat along, for the fit to choose from; and where two lie as well, says so", () => {
    const next = numbers(31);
    const word = Array.from({ length: 23 }, () => LETTERS[Math.floor(20 * next())]).join("");
    // (each repeat a helix of twenty and the loop to the next; six of them round a wide turn, five on six: the first five, or the last)
    const [six, five] = [bundled(6, 20), bundled(5, 20)];
    const [a, b] = [word.repeat(5).slice(0, 112), word.repeat(6).slice(0, 135)];
    expect(chainsOnto(entry([["A", a, five]]), entry([["A", b, six]])).each[0].map((c) => [c.residues[0][1], c.along]).sort()).toEqual([[0, true], [23, undefined]]);
    const laid = (at: V[]) => {
      const by = superposed(entry([["A", a, at]]), entry([["A", b, six]]));
      return "move" in by ? { rmsd: by.rmsd, first: by.pairs[0], count: by.pairs.length } : by;
    };
    expect(laid(five)).toEqual({ rmsd: expect.closeTo(0, 6), first: [0, 0], count: 112 });
    expect(laid(six.slice(23))).toEqual({ rmsd: expect.closeTo(0, 6), first: [0, 23], count: 112 });
    // (one long helix: the one way lies as well as the other)
    expect(superposed(entry([["A", word.repeat(5), helix(115)]]), entry([["A", word.repeat(6), helix(138)]]))).toMatchObject({ chains: { along: 1 } });
    expect(superposed(entry([["A", word.repeat(2), helix(46)]]), entry([["A", word.repeat(5), helix(115)]]))).toMatchObject({ chains: { along: 3 } });
    // (each repeat a little to one side of the last: one along, every pair still within 2 A, and much less near)
    const aside = [0, 0.9, -0.6, 0.8, -0.9, 0];
    const waved = helix(138).map(([x, y, z], k): V => [x + aside[Math.floor(k / 23)], y, z]);
    const one = superposed(entry([["A", word.repeat(5), waved.slice(0, 115)]]), entry([["A", word.repeat(6), waved]]));
    expect(one).toMatchObject({ rmsd: expect.closeTo(0, 6), pairs: { length: 115 } });
    expect("move" in one && one.chains!.along).toBeUndefined();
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
