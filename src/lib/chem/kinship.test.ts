import { describe, expect, it } from "vitest";
import { aligned, type ChainKind } from "./align";
import { akin, samePlaces } from "./kinship";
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
const share = (n: number, ask: (next: () => number) => boolean) => {
  let yes = 0;
  for (let k = 0; k < n; k++) if (ask(numbers(100 + k))) yes++;
  return yes / n;
};

describe("whether two sequences are more alike than chance makes them", () => {
  it("relatives of a hundred residues, a third the same, are; and any part of twelve and more in the whole", () => {
    expect(share(40, (next) => { const a = drawn(next, 100, LETTERS); return asked("protein", a, kin(next, a, 0.35)); })).toBeGreaterThanOrEqual(0.95);
    expect(share(20, (next) => { const a = drawn(next, 80, LETTERS); return asked("protein", a.slice(30, 42), a); })).toBe(1);
  }, 30_000);

  it("not what any chains made of the same few residues have: membrane helices', a disordered chain's", () => {
    const few = "LLLLLAAAVVVIIIFFGGSTWYM";
    expect(share(40, (next) => asked("protein", drawn(next, 120, few), drawn(next, 120, few)))).toBeLessThanOrEqual(0.05);
    expect(share(40, (next) => asked("protein", drawn(next, 80, "SSGGPPEEKKQTD"), drawn(next, 80, "SSGGPPEEKKQTD")))).toBeLessThanOrEqual(0.05);
  }, 30_000);

  it("nor what coiled coils have; but a coiled coil's own relative is", () => {
    for (const n of [28, 42, 84]) expect(share(40, (next) => asked("protein", drawn(next, n, ...HEPTAD), drawn(next, n, ...HEPTAD))), `${n}`).toBeLessThanOrEqual(0.05);
    expect(share(20, (next) => { const a = drawn(next, 84, ...HEPTAD); return asked("protein", a, kin(next, a, 0.75)); })).toBe(1);
  }, 30_000);

  it("nor what the chains' own order of residues has: a strand's by turns, a coil's of the same few, a greasy half before a charged one", () => {
    const [greasy, wet] = ["LLLIVMAF", "EEKKQRNSDTA"];
    // (most places of the kind that is their turn: every second greasy in a strand, the first and the fourth of seven in a coil)
    const byTurns = (n: number, long: number, greasyAt: number[], most: number) => (next: () => number) => Array.from({ length: n }, (_, k) => drawn(next, 1, greasyAt.includes(k % long) === next() < most ? greasy : wet)).join("");
    for (const one of [byTurns(40, 2, [0], 0.8), byTurns(60, 7, [0, 3], 0.9)]) expect(share(60, (next) => asked("protein", one(next), one(next)))).toBeLessThanOrEqual(0.02);
    const few = ["LLLLLLLLIV", "EEEKKQ", "EEKKSN", "LLLLLLLLIA", "EEEEEQ", "KKKKERR", "KKKKRRE"];
    expect(share(30, (next) => asked("protein", drawn(next, 84, ...few), drawn(next, 84, ...few)))).toBeLessThanOrEqual(0.1);
    const halves = (next: () => number) => drawn(next, 40, "LLLLAAAVVVIIIFFGG") + drawn(next, 40, "EEEKKKDDSSNQRR");
    expect(share(30, (next) => asked("protein", halves(next), halves(next)))).toBeLessThanOrEqual(0.05);
  }, 30_000);

  it("not by a part under half of either, unless that is plainly the same", () => {
    const within = (kept: number) => (next: () => number) => {
      const a = drawn(next, 80, LETTERS);
      return asked("protein", drawn(next, 160, LETTERS) + a, kin(next, a, kept) + drawn(next, 160, LETTERS));
    };
    expect(share(20, within(0.45))).toBeLessThanOrEqual(0.05);
    expect(share(20, within(0.8))).toBe(1);
  });

  it("not by a tag both carry, unless it is most of the one; and by a part alike in a longer chain", () => {
    const tag = "MGSSHHHHHHSSGLVPRGSHM";
    for (const n of [30, 60]) expect(share(80, (next) => asked("protein", tag + drawn(next, n, LETTERS), tag + drawn(next, n, LETTERS))), `${n}`).toBeLessThanOrEqual(0.05);
    expect(share(20, (next) => { const a = drawn(next, 60, LETTERS); return asked("protein", drawn(next, 100, LETTERS) + a, a + drawn(next, 100, LETTERS)); })).toBe(1);
    expect(share(20, (next) => { const a = drawn(next, 100, LETTERS); return asked("protein", tag + a, tag + kin(next, a, 0.4)); })).toBeGreaterThanOrEqual(0.95);
  }, 30_000);

  it("a chain wholly in the other from five residues on; two that are one at any length", () => {
    expect(asked("protein", "GWCHM", "AAPGWCHMTT")).toBe(true);
    expect(asked("protein", "GWCH", "AAPGWCHMTT")).toBe(false);
    expect(asked("protein", "GWC", "GWC")).toBe(true);
    expect(asked("protein", "AAAAAAAAAAAA", "AAAAAAAAAAAA")).toBe(true);
    // (one in fourteen another; and half of them)
    expect(asked("protein", "GWCHMKTIDEYRNP", "GWCHMKSIDEYRNP")).toBe(true);
    expect(asked("protein", "GWCHMKTIDEYRNP", "GACAMAWISEYDNG")).toBe(false);
  });

  it("strands by a run too long for chance, or by what is the same place by place", () => {
    expect(asked("nucleic", "GCATTGA", "ATTGACC")).toBe(true);
    expect(asked("nucleic", "CGCGAATTCGCG", "CGCAAATTTGCG")).toBe(true);
    expect(asked("nucleic", "GGATCCAC", "TTCGAGTA")).toBe(false);
    for (const n of [8, 12, 16, 30]) expect(share(200, (next) => asked("nucleic", drawn(next, n, "ACGT"), drawn(next, n, "ACGT"))), `${n}`).toBeLessThanOrEqual(0.03);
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
