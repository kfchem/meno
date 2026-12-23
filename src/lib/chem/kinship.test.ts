import { describe, expect, it } from "vitest";
import { aligned, type ChainKind } from "./align";
import { akin, samePlaces, type Kinship } from "./kinship";
import { numbers } from "./superpose.fixtures";

const LETTERS = "ARNDCQEGHILKMFPSTWYV";
const asked = (kind: ChainKind, a: string, b: string) => {
  const by = aligned(kind, [...a], [...b]);
  const one = akin(kind, [...a], [...b], by);
  // (whichever is named first)
  expect(akin(kind, [...b], [...a], aligned(kind, [...b], [...a]))).toBe(one);
  return one;
};
/** Letters drawn as `next` says from `from`: each place from its own set, the sets by turns. */
const drawn = (next: () => number, n: number, ...from: string[]) => Array.from({ length: n }, (_, k) => from[k % from.length][Math.floor(next() * from[k % from.length].length)]).join("");
/** A relative: each residue kept so often, else any other. */
const kin = (next: () => number, a: string, kept: number) => [...a].map((x) => (next() < kept ? x : drawn(next, 1, LETTERS))).join("");
/** A heptad's seven places in a coiled coil, by what is found there. */
const HEPTAD = ["LLLLLLIIIVVM", "EEEKKKQQRRAA", "EEEKKKQQSSN", "LLLLLLLIIAA", "EEEEEQQKK", "KKKEEERRNS", "KKKKKRRREEQ"];
const share = (n: number, ask: (next: () => number) => Kinship | null, ...answers: (Kinship | null)[]) => {
  let yes = 0;
  for (let k = 0; k < n; k++) if ((answers.length ? answers : ["sure" as Kinship | null]).includes(ask(numbers(100 + k)))) yes++;
  return yes / n;
};
const TAG = "MGSSHHHHHHSSGLVPRGSHM";

describe("whether two sequences are more alike than chance makes them", () => {
  it("relatives of a hundred residues, a third the same, are; and any part of twelve and more in the whole", () => {
    expect(share(20, (next) => { const a = drawn(next, 100, LETTERS); return asked("protein", a, kin(next, a, 0.35)); })).toBeGreaterThanOrEqual(0.95);
    expect(share(20, (next) => { const a = drawn(next, 80, LETTERS); return asked("protein", a.slice(30, 42), a); })).toBe(1);
  }, 60_000);

  it("not what any chains made of the same few residues have: membrane helices', a disordered chain's", () => {
    const few = "LLLLLAAAVVVIIIFFGGSTWYM";
    expect(share(40, (next) => asked("protein", drawn(next, 120, few), drawn(next, 120, few)))).toBeLessThanOrEqual(0.05);
    expect(share(40, (next) => asked("protein", drawn(next, 80, "SSGGPPEEKKQTD"), drawn(next, 80, "SSGGPPEEKKQTD")))).toBeLessThanOrEqual(0.05);
  }, 60_000);

  it("nor what coiled coils have; a coiled coil on its own mutant is, and on a relative alike where both repeat", () => {
    for (const n of [28, 42, 84]) expect(share(20, (next) => asked("protein", drawn(next, n, ...HEPTAD), drawn(next, n, ...HEPTAD))), `${n}`).toBeLessThanOrEqual(0.05);
    expect(share(20, (next) => { const a = drawn(next, 84, ...HEPTAD); return asked("protein", a, kin(next, a, 0.96)); })).toBe(1);
    // (changed as a coiled coil changes, by what is found at each place)
    const changed = (next: () => number, a: string, kept: number) => [...a].map((x, k) => (next() < kept ? x : drawn(next, 1, HEPTAD[k % 7]))).join("");
    expect(share(20, (next) => { const a = drawn(next, 84, ...HEPTAD); return asked("protein", a, changed(next, a, 0.6)); }, "repeats", "ends", "sure")).toBeGreaterThanOrEqual(0.95);
  }, 60_000);

  it("nor by what repeats beside something else: a coiled coil after a greasy helix or a head, collagen after a head, a linker between", () => {
    const greasy = "LLLLLAAAVVVIIIFFGGSTWYM";
    const collagen = (next: () => number, n: number) => drawn(next, n, "G", "PPPPAAKERQSD", "PPPPPAAKERQSV");
    const heads: [string, (next: () => number) => string][] = [
      ["a greasy helix, a coil", (next) => drawn(next, 25, greasy) + drawn(next, 60, ...HEPTAD)],
      ["a coil, a greasy helix", (next) => drawn(next, 60, ...HEPTAD) + drawn(next, 22, greasy)],
      ["a head, a coil", (next) => drawn(next, 60, LETTERS) + drawn(next, 90, ...HEPTAD)],
      ["a head, a collagen", (next) => drawn(next, 60, LETTERS) + collagen(next, 60)],
      ["two halves and a linker", (next) => drawn(next, 50, LETTERS) + drawn(next, 40, "GGGGS") + drawn(next, 50, LETTERS)],
    ];
    for (const [name, one] of heads) expect(share(6, (next) => asked("protein", one(next), one(next))), name).toBe(0);
    // (and with a head that is a relative's, they are related)
    expect(share(6, (next) => { const a = drawn(next, 80, LETTERS); return asked("protein", a + drawn(next, 60, ...HEPTAD), kin(next, a, 0.45) + drawn(next, 60, ...HEPTAD)); })).toBeGreaterThanOrEqual(0.9);
  }, 60_000);

  it("a long coil of four kinds of residues says nothing sure of another", () => {
    const four = ["LLLA", "EKA", "EKA", "LLLA", "EEK", "KEA", "KKE"];
    for (const n of [60, 200]) expect(share(12, (next) => asked("protein", drawn(next, n, ...four), drawn(next, n, ...four))), `${n}`).toBe(0);
    // (nine in ten the same over the whole, by chance where the two have one residue at each place)
    expect(asked("protein", "GPP".repeat(10), "GPP".repeat(4) + "GKP" + "GPP".repeat(5))).toBe("repeats");
    expect(asked("protein", "GPP".repeat(10), "GPP".repeat(9))).toBe("repeats");
  }, 60_000);

  it("nor what the chains' own order of residues has: a strand's by turns, a coil's of the same few, a greasy half before a charged one", () => {
    const [greasy, wet] = ["LLLIVMAF", "EEKKQRNSDTA"];
    // (most places of the kind that is their turn: every second greasy in a strand, the first and the fourth of seven in a coil)
    const byTurns = (n: number, long: number, greasyAt: number[], most: number) => (next: () => number) => Array.from({ length: n }, (_, k) => drawn(next, 1, greasyAt.includes(k % long) === next() < most ? greasy : wet)).join("");
    for (const one of [byTurns(40, 2, [0], 0.8), byTurns(60, 7, [0, 3], 0.9)]) expect(share(30, (next) => asked("protein", one(next), one(next)))).toBeLessThanOrEqual(0.04);
    const few = ["LLLLLLLLIV", "EEEKKQ", "EEKKSN", "LLLLLLLLIA", "EEEEEQ", "KKKKERR", "KKKKRRE"];
    expect(share(30, (next) => asked("protein", drawn(next, 84, ...few), drawn(next, 84, ...few)))).toBeLessThanOrEqual(0.1);
    const halves = (next: () => number) => drawn(next, 40, "LLLLAAAVVVIIIFFGG") + drawn(next, 40, "EEEKKKDDSSNQRR");
    expect(share(30, (next) => asked("protein", halves(next), halves(next)))).toBeLessThanOrEqual(0.05);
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
    for (const n of [30, 60]) expect(share(20, (next) => asked("protein", TAG + drawn(next, n, LETTERS), TAG + drawn(next, n, LETTERS)), "sure", "repeats"), `${n}`).toBeLessThanOrEqual(0.05);
    // (nor by one at each end)
    for (const n of [10, 30, 60]) expect(share(20, (next) => asked("protein", `MDYKDDDDKGS${drawn(next, n, LETTERS)}LEVLFQGPLEHHHHHH`, `MDYKDDDDKGS${drawn(next, n, LETTERS)}LEVLFQGPLEHHHHHH`), "sure", "repeats"), `${n}`).toBeLessThanOrEqual(0.05);
    expect(share(20, (next) => { const a = drawn(next, 60, LETTERS); return asked("protein", drawn(next, 100, LETTERS) + a, a + drawn(next, 100, LETTERS)); })).toBe(1);
    expect(share(20, (next) => { const a = drawn(next, 100, LETTERS); return asked("protein", TAG + a, TAG + kin(next, a, 0.4)); })).toBeGreaterThanOrEqual(0.95);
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
    for (const n of [8, 12, 16, 30]) expect(share(200, (next) => asked("nucleic", drawn(next, n, "ACGT"), drawn(next, n, "ACGT"))), `${n}`).toBeLessThanOrEqual(0.03);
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
    for (const n of [40, 80]) expect(share(60, (next) => asked("nucleic", drawn(next, n, "GGGGGGACT"), drawn(next, n, "GGGGGGACT"))), `${n}`).toBeLessThanOrEqual(0.02);
    expect(share(20, (next) => { const a = drawn(next, 80, "ACGT"); return asked("nucleic", a, [...a].map((x) => (next() < 0.7 ? x : drawn(next, 1, "ACGT"))).join("")); })).toBeGreaterThanOrEqual(0.9);
  });

  it("counts the same places as chance has them: one in four, each pair of bases of a strand that is its own partner once", () => {
    const at = (a: string, b: string) => samePlaces("nucleic", [...a], [...b], [...a].map((_, k): [number, number] => [k, k]));
    // (seven of eight: 8 x 3/4^8 + 1/4^8)
    expect(at("GAGTCCAC", "GGGTCCAC")).toBeCloseTo((8 * 3 + 1) / 4 ** 8, 12);
    // (four pairs of five: 5 x 3/4^5 + 1/4^5)
    expect(at("CCAACGTTGG", "CCAGCGCTGG")).toBeCloseTo((5 * 3 + 1) / 4 ** 5, 12);
    expect(at("AAAAAA", "AAAAAA")).toBe(1);
  });
});
