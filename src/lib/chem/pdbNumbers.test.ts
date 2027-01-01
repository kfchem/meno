import { describe, expect, it } from "vitest";
import { numberAlone, numberIn, numbersInOrder } from "./pdbNumbers";

/** Numbers read one after another, each its text, or its text and its chain. */
const read = (n: number, list: readonly (string | [string, string])[]) => {
  const numbers = numbersInOrder(n);
  return list.map((t) => (typeof t === "string" ? numbers.next(t) : numbers.next(...t)));
};

describe("numbers past what a PDB file's columns say in figures", () => {
  it("go on with a letter first, of 36 figures and letters each, capitals before small ones", () => {
    // (four columns: 10,000 numbers in figures from 0, then 26 x 36^3 = 1,213,056 with a capital first, and as many with a small letter)
    const known: [number, string][] = [
      [0, "0"], [1, "1"], [9_999, "9999"], [10_000, "A000"], [10_001, "A001"], [10_009, "A009"], [10_010, "A00A"], [10_035, "A00Z"], [10_036, "A010"], [56_656, "B000"],
      [1_223_055, "ZZZZ"], [1_223_056, "a000"], [1_223_066, "a00a"], [2_436_111, "zzzz"], [-1, "-1"], [-999, "-999"],
    ];
    for (const [v, t] of known) expect([numberIn(v, 4), numberAlone(t, 4), read(4, [t])[0]]).toEqual([t, v, v]);
    expect([numberIn(2_436_112, 4), numberIn(-1_000, 4)]).toEqual([null, null]);
    // (five columns: 100,000 in figures, and 26 x 36^4 = 43,670,016)
    for (const [v, t] of [[99_999, "99999"], [100_000, "A0000"], [100_010, "A000A"], [43_770_015, "ZZZZZ"], [43_770_016, "a0000"], [87_440_031, "zzzzz"]] as [number, string][]) expect([numberIn(v, 5), numberAlone(t, 5)]).toEqual([t, v]);
    expect(numberIn(87_440_032, 5)).toBeNull();
  });

  it("are read in base 16 where they follow the last in figures, or others in base 16", () => {
    expect(read(4, ["9998", "9999", "9999", "2710", "2710", "2711", "271a", "2720", "9fff", "a000"])).toEqual([9998, 9999, 9999, 10000, 10000, 10001, 10010, 10016, 40959, 40960]);
    expect(read(5, ["99999", "186a0", "186a1", "18700"])).toEqual([99999, 100000, 100001, 100096]);
    expect(read(5, ["99999", "186A0"])).toEqual([99999, 100000]);
    // (a figure first and a letter in it: nothing else, whatever is before it)
    expect(read(4, ["271a", "2720"])).toEqual([10010, 10016]);
    expect(numberAlone("271a", 4)).toBe(10010);
    // (the same texts after other numbers are in figures; and a letter first after those is of the other kind)
    expect(read(4, ["2709", "2710", "2711"])).toEqual([2709, 2710, 2711]);
    expect(read(4, ["9999", "A000", "A001", "A010", "2710"])).toEqual([9999, 10000, 10001, 10036, 2710]);
  });

  it("are in figures again where they go back, and in another chain where they do not follow", () => {
    expect(read(4, ["9999", "2710", "2711", "1", "5000"])).toEqual([9999, 10000, 10001, 1, 5000]);
    expect(read(4, ["9999", "2710", "2711", "2709", "2710"])).toEqual([9999, 10000, 10001, 2709, 2710]);
    expect(read(4, [["9999", "A"], ["2710", "A"], ["2710", "B"], ["2711", "B"], ["5000", "C"], ["5001", "C"]])).toEqual([9999, 10000, 10000, 10001, 5000, 5001]);
    // (a chain that begins at 2710, after one that ends at 9999)
    expect(read(4, [["9999", "A"], ["2710", "B"]])).toEqual([9999, 2710]);
  });

  it("are none where a text is none, and the one after is read as if it were not there", () => {
    expect(["", "****", "1A", "A00", "Aa00", "A-00", "12.5", "G"].map((t) => numberAlone(t, 4))).toEqual(Array(8).fill(undefined));
    expect(read(4, ["9999", "****", "2710"])).toEqual([9999, undefined, 10000]);
    const [none, some] = [numbersInOrder(5), numbersInOrder(5)];
    none.next("A0000");
    some.next("186a0");
    some.next("1");
    expect([none.inHex(), some.inHex()]).toEqual([false, true]);
  });
});
