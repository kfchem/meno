import { describe, expect, it } from "vitest";
import { familyNumbers, numberParts, numberRestyled } from "./compoundMentions";

describe("a compound's number read", () => {
  it("is digits, a letter or two after them or none, primed or not", () => {
    expect(["3", " 5a ", "12ab", "7'", "4a\u2032", "007"].map(numberParts)).toEqual([
      { digits: 3, suffix: "" }, { digits: 5, suffix: "a" }, { digits: 12, suffix: "ab" }, { digits: 7, suffix: "'" }, { digits: 4, suffix: "a\u2032" }, { digits: 7, suffix: "" },
    ]);
  });
  it("is nothing else: a name, a unit, an ordinal, a decimal, a yield, a range, none", () => {
    for (const t of ["A", "S3", "IV", "5mg", "10nm", "2nd", "2.5", "85%", "4a-d", "0", "-3", "5abc", "2-MeTHF", ""]) expect(numberParts(t), t).toBeNull();
  });
});

describe("numbers in the order they are numbered", () => {
  it("run on from the first; those with letters take one place, where the first of them is met", () => {
    expect(familyNumbers([null, "2", null, "5a", "5b"], 1)).toEqual(["1", "2", "3", "4a", "4b"]);
    expect(familyNumbers(["5a", "3", "5b", "5"], 6)).toEqual(["6a", "7", "6b", "6"]);
    // (plain ones that are alike are no family)
    expect(familyNumbers(["3", "3", "4"], 1)).toEqual(["1", "2", "3"]);
  });
  it("leave a name as it is, and give it no place", () => {
    expect(familyNumbers(["1", "A", null], 1)).toEqual(["1", null, "2"]);
  });
});

describe("a number written anew", () => {
  const [bold, italic] = [{ bold: true as const }, { italic: true as const }];
  it("has its digits as its first letter was set, and the letters kept each as it was", () => {
    expect(numberRestyled("9a", [bold, italic], "10a")).toEqual([bold, bold, italic]);
    expect(numberRestyled("9a", [bold, italic], "A")).toEqual([bold]);
  });
});
