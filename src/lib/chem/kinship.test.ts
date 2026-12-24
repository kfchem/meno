import { describe, expect, it } from "vitest";
import { aligned, type ChainKind } from "./align";
import { akin, samePlaces, type Kinship } from "./kinship";
import { numbers } from "./superpose.fixtures";

const LETTERS = "ARNDCQEGHILKMFPSTWYV";
const answered = (kind: ChainKind, a: string, b: string) => akin(kind, [...a], [...b], aligned(kind, [...a], [...b]));
/** The same, whichever is named first. */
const asked = (kind: ChainKind, a: string, b: string) => {
  const one = answered(kind, a, b);
  expect(answered(kind, b, a)).toBe(one);
  return one;
};
/** Letters drawn as `next` says from `from`: each place from its own set, the sets by turns. */
const drawn = (next: () => number, n: number, ...from: string[]) => Array.from({ length: n }, (_, k) => from[k % from.length][Math.floor(next() * from[k % from.length].length)]).join("");
/** A relative: each residue kept so often, else any other. */
const kin = (next: () => number, a: string, kept: number) => [...a].map((x) => (next() < kept ? x : drawn(next, 1, LETTERS))).join("");
/** A heptad's seven places in a coiled coil, by what is found there. */
const HEPTAD = ["LLLLLLIIIVVM", "EEEKKKQQRRAA", "EEEKKKQQSSN", "LLLLLLLIIAA", "EEEEEQQKK", "KKKEEERRNS", "KKKKKRRREEQ"];
/** A collagen's three. */
const COLLAGEN = ["G", "PPPPAAKERQSD", "PPPPPAAKERQSV"];
const share = (n: number, ask: (next: () => number) => Kinship | null, ...answers: (Kinship | null)[]) => {
  let yes = 0;
  for (let k = 0; k < n; k++) if ((answers.length ? answers : ["sure" as Kinship | null]).includes(ask(numbers(100 + k)))) yes++;
  return yes / n;
};
const TAG = "MGSSHHHHHHSSGLVPRGSHM";

describe("whether two sequences are more alike than chance makes them", () => {
  it("relatives of a hundred residues, a third the same, are; and any part of twelve and more in the whole", () => {
    expect(share(20, (next) => { const a = drawn(next, 100, LETTERS); return answered("protein", a, kin(next, a, 0.35)); })).toBeGreaterThanOrEqual(0.95);
    expect(share(20, (next) => { const a = drawn(next, 80, LETTERS); return answered("protein", a.slice(30, 42), a); })).toBe(1);
  }, 60_000);

  it("not what any chains made of the same few residues have: membrane helices', a disordered chain's", () => {
    const few = "LLLLLAAAVVVIIIFFGGSTWYM";
    expect(share(40, (next) => answered("protein", drawn(next, 120, few), drawn(next, 120, few)))).toBeLessThanOrEqual(0.05);
    expect(share(40, (next) => answered("protein", drawn(next, 80, "SSGGPPEEKKQTD"), drawn(next, 80, "SSGGPPEEKKQTD")))).toBeLessThanOrEqual(0.05);
  }, 60_000);

  it("nor what coiled coils have; a coiled coil on its own mutant is, and on a relative; collagens the same", () => {
    for (const n of [28, 42, 84]) expect(share(20, (next) => answered("protein", drawn(next, n, ...HEPTAD), drawn(next, n, ...HEPTAD))), `${n}`).toBeLessThanOrEqual(0.05);
    expect(share(20, (next) => { const a = drawn(next, 84, ...HEPTAD); return answered("protein", a, kin(next, a, 0.96)); })).toBe(1);
    // (changed as a coiled coil changes, by what is found at each place)
    const changed = (next: () => number, a: string, kept: number, by: string[]) => [...a].map((x, k) => (next() < kept ? x : drawn(next, 1, by[k % by.length]))).join("");
    const related = (n: number, kept: number, by: string[]) => (next: () => number) => { const a = drawn(next, n, ...by); return answered("protein", a, changed(next, a, kept, by)); };
    expect(share(20, related(84, 0.6, HEPTAD), "repeats", "ends", "sure")).toBeGreaterThanOrEqual(0.95);
    for (const by of [HEPTAD, COLLAGEN]) {
      expect(share(10, related(200, 0.5, by))).toBeGreaterThanOrEqual(0.9);
      expect(share(10, (next) => answered("protein", drawn(next, 200, ...by), drawn(next, 200, ...by)))).toBe(0);
    }
  }, 60_000);

  it("nor by what repeats beside something else: a coiled coil after a greasy helix or a head, collagen after a head or a coil, a linker between", () => {
    const greasy = "LLLLLAAAVVVIIIFFGGSTWYM";
    const collagen = (next: () => number, n: number) => drawn(next, n, ...COLLAGEN);
    const heads: [string, (next: () => number) => string][] = [
      ["a greasy helix, a coil", (next) => drawn(next, 25, greasy) + drawn(next, 60, ...HEPTAD)],
      ["a coil, a greasy helix", (next) => drawn(next, 60, ...HEPTAD) + drawn(next, 22, greasy)],
      ["a head, a coil", (next) => drawn(next, 60, LETTERS) + drawn(next, 90, ...HEPTAD)],
      ["a head, a collagen", (next) => drawn(next, 60, LETTERS) + collagen(next, 60)],
      ["a coil, a collagen", (next) => drawn(next, 98, ...HEPTAD) + collagen(next, 60)],
      ["a head, a collagen of few kinds", (next) => drawn(next, 100, LETTERS) + drawn(next, 90, "G", "PPPPPPPPAAEK", "PPPPPPPPAAEK")],
      ["two halves and a linker", (next) => drawn(next, 50, LETTERS) + drawn(next, 40, "GGGGS") + drawn(next, 50, LETTERS)],
    ];
    for (const [name, one] of heads) expect(share(6, (next) => answered("protein", one(next), one(next))), name).toBe(0);
    // (and with a head that is a relative's, they are related)
    expect(share(6, (next) => { const a = drawn(next, 80, LETTERS); return answered("protein", a + drawn(next, 60, ...HEPTAD), kin(next, a, 0.45) + drawn(next, 60, ...HEPTAD)); })).toBeGreaterThanOrEqual(0.9);
  }, 60_000);

  it("a long coil of four kinds of residues says nothing sure of another; nor a chain of one unit over and over", () => {
    const four = ["LLLA", "EKA", "EKA", "LLLA", "EEK", "KEA", "KKE"];
    for (const n of [60, 200]) expect(share(12, (next) => answered("protein", drawn(next, n, ...four), drawn(next, n, ...four))), `${n}`).toBe(0);
    // (nine in ten the same over the whole, by chance where the two have one residue at each place)
    expect(asked("protein", "GPP".repeat(10), "GPP".repeat(4) + "GKP" + "GPP".repeat(5))).toBe("repeats");
    expect(asked("protein", "GPP".repeat(10), "GPP".repeat(9))).toBe("repeats");
    // (of longer units, each its own: these by themselves make two chains alike beyond their threes)
    const units = (next: () => number) => drawn(next, 30, ...COLLAGEN).repeat(5);
    expect(share(20, (next) => answered("protein", units(next), units(next)))).toBe(0);
  }, 60_000);

  it("nor what the chains' own order of residues has: a strand's by turns, a coil's of the same few, a greasy half before a charged one", () => {
    const [greasy, wet] = ["LLLIVMAF", "EEKKQRNSDTA"];
    // (most places of the kind that is their turn: every second greasy in a strand, the first and the fourth of seven in a coil)
    const byTurns = (n: number, long: number, greasyAt: number[], most: number) => (next: () => number) => Array.from({ length: n }, (_, k) => drawn(next, 1, greasyAt.includes(k % long) === next() < most ? greasy : wet)).join("");
    for (const one of [byTurns(40, 2, [0], 0.8), byTurns(60, 7, [0, 3], 0.9)]) expect(share(30, (next) => answered("protein", one(next), one(next)))).toBeLessThanOrEqual(0.04);
    const few = ["LLLLLLLLIV", "EEEKKQ", "EEKKSN", "LLLLLLLLIA", "EEEEEQ", "KKKKERR", "KKKKRRE"];
    expect(share(30, (next) => answered("protein", drawn(next, 84, ...few), drawn(next, 84, ...few)))).toBeLessThanOrEqual(0.1);
    const halves = (next: () => number) => drawn(next, 40, "LLLLAAAVVVIIIFFGG") + drawn(next, 40, "EEEKKKDDSSNQRR");
    expect(share(30, (next) => answered("protein", halves(next), halves(next)))).toBeLessThanOrEqual(0.05);
  }, 60_000);

  it("pairs that one of the ways to ask alone tells: each order, each stretch put aside, each count of the ways to lay two chains", () => {
    // (drawn until one was found that is taken for another without that one way; the numbers that draw it are kept)
    const [greasy, wet, loop] = ["LLLLLAAAVVVIIIFFGGSTWYM", "GSNDEKPQRT", "GNDPS"];
    const [side, face] = ["LLLIVMAF", "EEKKQRNSDTA"];
    const times = (n: number, one: () => string) => Array.from({ length: n }, one).join("");
    const like = (one: string, kept: number, n: number) => (next: () => number) => times(n, () => kin(next, one, kept));
    const ankyrin = "DGNTPLHLAAERGHLEVVKLLLEAGADVNAKDK";
    const blade = "GHTGPVTSVAFSPDGKLLASGSDDGTIKLWDLSTGKCLRTLK";
    const behind = (next: () => number) => drawn(next, 100, LETTERS) + like(ankyrin, 0.5, 3)(next);
    const barrel = (next: () => number) => times(6, () => drawn(next, 3, wet) + drawn(next, 5, "VVIILFAT") + drawn(next, 4, loop) + drawn(next, 13, ...HEPTAD) + drawn(next, 3, loop));
    const said: [string, ChainKind, number, (next: () => number) => string, Kinship | null][] = [
      ["a greasy half before a charged one", "protein", 124, (next) => drawn(next, 40, "LLLLAAAVVVIIIFFGG") + drawn(next, 40, "EEEKKKDDSSNQRR"), null],
      ["greasy helices", "protein", 140, (next) => times(4, () => drawn(next, 10, wet) + drawn(next, 22, greasy)), null],
      ["a strand's turns", "protein", 141, (next) => Array.from({ length: 40 }, (_, k) => drawn(next, 1, (k % 2 === 0) === next() < 0.9 ? side : face)).join(""), null],
      ["a coil before a greasy helix", "protein", 101, (next) => drawn(next, 60, ...HEPTAD) + drawn(next, 22, greasy), null],
      ["runs of guanine", "nucleic", 143, (next) => times(10, () => "GG" + drawn(next, 1 + Math.floor(next() * 3), "ACT")).slice(0, 40), null],
      ["four ankyrin repeats", "protein", 101, like(ankyrin, 0.45, 4), "repeats"],
      ["four more, more alike", "protein", 112, like(ankyrin, 0.45, 4), "repeats"],
      ["three behind a hundred others, told by one stretch", "protein", 123, behind, "repeats"],
      ["three behind a hundred others, in that part", "protein", 147, behind, "repeats"],
      ["five zinc fingers", "protein", 103, like("TGEKPYKCPECGKSFSRSSNLTKHQRTH", 0.6, 5), "repeats"],
      ["four blades of a propeller", "protein", 107, like(blade, 0.4, 4), "repeats"],
      ["four behind a hundred others, of which more is asked than of a coil", "protein", 141, (next) => drawn(next, 100, LETTERS) + like(blade, 0.5, 4)(next), "repeats"],
      ["a barrel, strands and helices by turns", "protein", 118, barrel, "repeats"],
      ["a linker between two others", "protein", 109, (next) => drawn(next, 40, LETTERS) + drawn(next, 60, "GGGGS") + drawn(next, 40, LETTERS), "repeats"],
      ["a coil whose sevens begin anew, each time after another length", "protein", 134, (next) => times(4, () => drawn(next, 30 + Math.floor(next() * 9), ...HEPTAD)), "repeats"],
      ["the same, told by its parts' sevens and not by its own longer period", "protein", 212, (next) => times(4, () => drawn(next, 30 + Math.floor(next() * 9), ...HEPTAD)), "repeats"],
      ["a coil of 700, of which 300 are put in other orders", "protein", 270, (next) => drawn(next, 700, ...HEPTAD), "repeats"],
      ["a collagen behind a hundred others, its end no tag", "protein", 114, (next) => drawn(next, 100, LETTERS) + drawn(next, 90, "G", "PPPPPPPPAAEK", "PPPPPPPPAAEK"), "repeats"],
      ["a coil in elevens", "protein", 129, (next) => drawn(next, 34, "LLLA", "EKA", "EKA", "LLA", "EKA", "EKR", "KEA", "LLA", "EKA", "KEA", "EKR"), "repeats"],
      ["ten residues of four kinds", "protein", 148, (next) => drawn(next, 10, "LLLA", "EKA", "EKA", "LLLA", "EEK", "KEA", "KKE"), "short"],
    ];
    for (const [name, kind, seed, one, is] of said) {
      const next = numbers(seed);
      expect(asked(kind, one(next), one(next)), name).toBe(is);
    }
    // (one end of a short strand in a long one, and the other end a gap on)
    const next = numbers(488);
    expect(asked("nucleic", drawn(next, 12, "ACGT"), drawn(next, 150, "ACGT"))).toBeNull();
    const gone = numbers(107);
    const whole = drawn(gone, 14, LETTERS);
    expect(asked("protein", whole, kin(gone, whole.slice(0, 6) + whole.slice(8), 0.75))).toBeNull();
    // (relatives with unlike coils behind: the coils say nothing against it)
    const kindred = numbers(101);
    const head = drawn(kindred, 60, LETTERS);
    expect(asked("protein", head + drawn(kindred, 60, ...HEPTAD), kin(kindred, head, 0.4) + drawn(kindred, 60, ...HEPTAD))).toBe("sure");
    // (a short coil and its relative: few of its residues can change places, and of so few no more is asked than of any chain)
    for (const [seed, kept] of [[120, 0.7], [115, 0.55]] as const) {
      const coiled = numbers(seed);
      const coil = drawn(coiled, 36, ...HEPTAD);
      expect(asked("protein", coil, [...coil].map((x, k) => (coiled() < kept ? x : drawn(coiled, 1, HEPTAD[k % 7]))).join("")), `${seed}`).toBe("sure");
    }
    // (and what lies between two tags, a relative's: enough to say so, or too little)
    for (const [seed, n, kept, is] of [[102, 28, 0.8, "sure"], [130, 30, 0.6, "ends"]] as const) {
      const tagged = numbers(seed);
      const few = drawn(tagged, n, LETTERS);
      expect(asked("protein", TAG + few + "LEHHHHHH", TAG + kin(tagged, few, kept) + "LEHHHHHH"), `${n}`).toBe(is);
    }
  }, 60_000);

  it("not by a part under half of either, unless that is plainly the same", () => {
    const within = (kept: number) => (next: () => number) => {
      const a = drawn(next, 80, LETTERS);
      return asked("protein", drawn(next, 160, LETTERS) + a, kin(next, a, kept) + drawn(next, 160, LETTERS));
    };
    expect(share(20, within(0.45))).toBeLessThanOrEqual(0.05);
    expect(share(20, within(0.8))).toBe(1);
  });

  it("not by a tag both carry, unless it is most of the one; and by a part alike in a longer chain", () => {
    // (one stretch near both ends of short chains; what a protease leaves, and a tag at the other end; tags of which one residue differs)
    const behind = (seed: number, n: number, one: string, other = one, end = "") => {
      const next = numbers(seed);
      return asked("protein", one + drawn(next, n, LETTERS) + end, other + drawn(next, n, LETTERS) + end);
    };
    expect([behind(22, 10, TAG), behind(23, 10, TAG)]).toEqual(["ends", "ends"]);
    for (const seed of [10, 41]) expect(behind(seed, 12, "GPLGS", "GPLGS", "WSHPQFEK"), `${seed}`).toBeNull();
    for (const seed of [10, 100]) expect(behind(seed, 15, TAG, TAG.replace("SSGL", "SAGL")), `${seed}`).toBe("ends");
    // (a longer stretch, of which the outer part is left out; and unlike halves behind a tag, one of them of a repeat, or each of another)
    const FEW = ["LLLA", "EKA", "EKA", "LLLA", "EEK", "KEA", "KKE"];
    const halves: [string, number[], (next: () => number) => string, Kinship][] = [
      ["a coil of few kinds", [108, 130], (next) => `${TAG}ASMTGGQQMGR${drawn(next, 30, ...FEW)}`, "ends"],
      ["others and a collagen", [131, 219], (next) => TAG + drawn(next, 10, LETTERS) + drawn(next, 10, ...COLLAGEN), "ends"],
      ["a coil and a collagen", [102, 137], (next) => TAG + drawn(next, 18, ...HEPTAD) + drawn(next, 18, ...COLLAGEN), "repeats"],
    ];
    for (const [name, seeds, one, is] of halves) for (const seed of seeds) {
      const next = numbers(seed);
      expect(asked("protein", one(next), one(next)), `${name} ${seed}`).toBe(is);
    }
    // (but analogues, a few residues of which differ, are related all the same)
    for (const [seed, n, kept] of [[2, 20, 0.8], [7, 20, 0.8], [6, 14, 0.9], [8, 36, 0.85], [23, 36, 0.85]] as const) {
      const next = numbers(seed);
      const a = drawn(next, n, LETTERS);
      expect(asked("protein", a, kin(next, a, kept)), `${seed} ${n}`).toBe("sure");
    }
    for (const n of [30, 60]) expect(share(20, (next) => answered("protein", TAG + drawn(next, n, LETTERS), TAG + drawn(next, n, LETTERS)), "sure", "repeats"), `${n}`).toBeLessThanOrEqual(0.05);
    // (nor by one at each end)
    for (const n of [10, 30, 60]) expect(share(20, (next) => answered("protein", `MDYKDDDDKGS${drawn(next, n, LETTERS)}LEVLFQGPLEHHHHHH`, `MDYKDDDDKGS${drawn(next, n, LETTERS)}LEVLFQGPLEHHHHHH`), "sure", "repeats"), `${n}`).toBeLessThanOrEqual(0.05);
    expect(share(20, (next) => { const a = drawn(next, 60, LETTERS); return answered("protein", drawn(next, 100, LETTERS) + a, a + drawn(next, 100, LETTERS)); })).toBe(1);
    expect(share(20, (next) => { const a = drawn(next, 100, LETTERS); return answered("protein", TAG + a, TAG + kin(next, a, 0.4)); })).toBeGreaterThanOrEqual(0.95);
  }, 60_000);

  it("a chain wholly in the other from five residues on; two that are one at any length", () => {
    expect(asked("protein", "GWCHM", "AAPGWCHMTT")).toBe("sure");
    expect(asked("protein", "GWCH", "AAPGWCHMTT")).toBeNull();
    expect(asked("protein", "GWC", "GWC")).toBe("sure");
    expect(asked("protein", "AAAAAAAAAAAA", "AAAAAAAAAAAA")).toBe("sure");
    // (one in fourteen another; and half of them)
    expect(asked("protein", "GWCHMKTIDEYRNP", "GWCHMKSIDEYRNP")).toBe("sure");
    expect(asked("protein", "GWCHMKTIDEYRNP", "GACAMAWISEYDNG")).toBeNull();
    // (and one of it gone)
    expect(asked("protein", "GWCHMKTID", "GWCMKTID")).toBe("sure");
  });

  it("strands by a run too long for chance, or by what is the same place by place", () => {
    expect(asked("nucleic", "GCATTGAC", "ATTGACC")).toBe("sure");
    expect(asked("nucleic", "GCATTGA", "ATTGACC")).toBe("short");
    expect(asked("nucleic", "GCATTG", "ATTGACC")).toBeNull();
    expect(asked("nucleic", "CGCGAATTCGCGTA", "CGCGAATACGCGTA")).toBe("sure");
    // (each its own partner, one pair of six another)
    expect(asked("nucleic", "CGCGAATTCGCG", "CGCAAATTTGCG")).toBe("short");
    expect(asked("nucleic", "GGATCCAC", "TTCGAGTA")).toBeNull();
    for (const n of [8, 12, 16, 30]) expect(share(200, (next) => answered("nucleic", drawn(next, n, "ACGT"), drawn(next, n, "ACGT"))), `${n}`).toBeLessThanOrEqual(0.03);
  });

  it("a strand wholly in a longer one: too short to say so where chance gives one in a hundred, by four letters and the places to begin at", () => {
    const long = drawn(numbers(7), 1500, "ACGT");
    // (a run of n is by chance in 1500 letters 1500 / 4^n times)
    expect(asked("nucleic", long.slice(700, 706), long)).toBe("short");
    expect(asked("nucleic", long.slice(700, 708), long)).toBe("short");
    expect(asked("nucleic", long.slice(700, 710), long)).toBe("sure");
    expect(asked("nucleic", long.slice(700, 707), long.slice(690, 720))).toBe("sure");
    // (and of many strands in the entry, each is one more place)
    const [seven, some] = [[...long.slice(700, 707)], [...long.slice(690, 720)]];
    expect(akin("nucleic", seven, some, aligned("nucleic", seven, some), 7 * 600, 20)).toBe("short");
    // (of one letter: as often as that letter comes)
    expect(asked("nucleic", "AAAAAAAAAA", `GCGT${"A".repeat(14)}CGCC`)).toBe("short");
    expect(asked("nucleic", "A".repeat(24), "A".repeat(40))).toBe("repeats");
  });

  it("strands rich in guanine are alike by that", () => {
    for (const n of [40, 80]) expect(share(60, (next) => answered("nucleic", drawn(next, n, "GGGGGGACT"), drawn(next, n, "GGGGGGACT"))), `${n}`).toBeLessThanOrEqual(0.02);
    expect(share(20, (next) => { const a = drawn(next, 80, "ACGT"); return answered("nucleic", a, [...a].map((x) => (next() < 0.7 ? x : drawn(next, 1, "ACGT"))).join("")); })).toBeGreaterThanOrEqual(0.9);
  }, 60_000);

  it("counts the same places as chance has them: one in four, each pair of bases of a strand that is its own partner once", () => {
    const at = (a: string, b: string) => samePlaces("nucleic", [...a], [...b], [...a].map((_, k): [number, number] => [k, k]));
    // (seven of eight: 8 x 3/4^8 + 1/4^8)
    expect(at("GAGTCCAC", "GGGTCCAC")).toBeCloseTo((8 * 3 + 1) / 4 ** 8, 12);
    // (four pairs of five: 5 x 3/4^5 + 1/4^5)
    expect(at("CCAACGTTGG", "CCAGCGCTGG")).toBeCloseTo((5 * 3 + 1) / 4 ** 5, 12);
    expect(at("AAAAAA", "AAAAAA")).toBe(1);
  });
});
