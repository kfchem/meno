/** A SMARTS read, and one that is not: each fault with its code and its place in the text, and what is never read as something else. */
import { describe, expect, it } from "vitest";
import { MOST_DEEP, MOST_PATTERN, readSmarts, SmartsError, smartsErrorSaid, type SmartsErrorCode } from "./smartsText";

const faultOf = (text: string): { code: SmartsErrorCode; at: number; length: number } | null => {
  try {
    readSmarts(text);
    return null;
  } catch (e) {
    if (!(e instanceof SmartsError)) throw e;
    return { code: e.code, at: e.at, length: e.length };
  }
};

describe("a SMARTS that is not one is refused for its first fault, with its place", () => {
  it.each<[text: string, code: SmartsErrorCode, at: number, length: number]>([
    ["", "empty", 0, 0],
    ["C O", "space", 1, 1],
    ["[C O]", "space", 2, 1],
    ["[CH3", "bracket-open", 0, 1],
    ["C]", "bracket-close", 1, 1],
    ["[]", "bracket-empty", 0, 2],
    ["CSi", "needs-brackets", 1, 2],
    ["CFe", "needs-brackets", 1, 2],
    ["CH3", "needs-brackets", 1, 1],
    ["C[?]", "not-a-test", 2, 1],
    // (extensions the manual does not have)
    ["[C^2]", "not-a-test", 2, 1],
    ["[D{2-3}]", "not-a-test", 2, 1],
    ["[z2]", "not-a-test", 1, 1],
    ["[#]", "number-missing", 1, 1],
    // (by the grammar chromium of mass 6, argon of mass 5 and nihonium of mass 1: none of them what is meant)
    ["[Cr6]", "mass-after", 3, 1],
    ["[Ar5]", "mass-after", 3, 1],
    ["[Nh1]", "mass-after", 3, 1],
    ["[C13]", "mass-after", 2, 2],
    ["[:1]", "map-only", 0, 4],
    ["[C:x]", "not-a-test", 2, 1],
    ["[C,]", "operator-nothing", 2, 1],
    ["[,C]", "operator-nothing", 1, 1],
    ["[C&&O]", "operator-nothing", 3, 1],
    ["[!]", "operator-nothing", 1, 1],
    ["C-,O", "operator-nothing", 2, 1],
    ["C,O", "operator-nothing", 1, 1],
    ["[$CO]", "inside-open", 1, 1],
    ["[$(CO]", "inside-open", 1, 2],
    ["[$()]", "inside-empty", 1, 3],
    ["[$(C=)]", "bond-nothing", 4, 1],
    ["[C@TH3]", "mark-unknown", 2, 4],
    ["[C@@@]", "mark-unknown", 2, 3],
    ["[C@](F)Cl", "mark-count", 0, 4],
    ["[C@AL1](F)(Cl)Br", "mark-count", 0, 7],
    ["[Pt@SP1](F)(Cl)Br", "mark-count", 0, 8],
    ["C(O", "branch-open", 1, 1],
    ["(C", "branch-open", 0, 1],
    ["CO)", "branch-close", 2, 1],
    ["C()O", "branch-empty", 1, 2],
    ["C.((O))", "branch-first", 3, 1],
    ["(C)O", "group-after", 3, 1],
    ["C=(O)", "bond-before-branch", 1, 1],
    ["C=", "bond-nothing", 1, 1],
    ["=C", "bond-nothing", 0, 1],
    ["C=.O", "bond-nothing", 1, 1],
    ["C-;!@", "bond-nothing", 1, 4],
    ["N->[Fe]", "bond-lent", 1, 2],
    ["[Fe]<-N", "bond-lent", 4, 2],
    [".C", "dot-nothing", 0, 1],
    ["C.", "dot-nothing", 1, 1],
    ["C..O", "dot-nothing", 2, 1],
    ["C1CC", "ring-open", 1, 1],
    ["1CC", "ring-first", 0, 1],
    ["C11", "ring-self", 2, 1],
    ["C1C1", "ring-twice", 3, 1],
    ["C-1CC=1", "ring-bonds-differ", 6, 1],
    ["C%1CC", "ring-percent", 1, 1],
    ["[C:1][O:2]>>[C:1]=[O:2]", "reaction", 10, 1],
  ])("%s: %s at %i, %i long", (text, code, at, length) => expect(faultOf(text)).toEqual({ code, at, length }));

  it("counts places in the text as given, spaces before it too, and says a fault whole", () => {
    expect(faultOf("  C=")).toEqual({ code: "bond-nothing", at: 3, length: 1 });
    const said = (text: string) => {
      try {
        readSmarts(text);
      } catch (e) {
        return smartsErrorSaid(e);
      }
    };
    expect(said("C=")).toBe("This SMARTS could not be read: the = at character 2 joins no atom. (character 2)");
    expect(said("[Cr6]")).toBe("This SMARTS could not be read: the 6 at character 4 follows an element: a mass number is written before it, [13C], and [C;r6] asks both of C and r6. (character 4)");
    expect(said("")).toBe("This SMARTS could not be read: it is empty.");
  });

  it("a text too long, or patterns too deep one inside another, are refused, not run out of room", () => {
    expect(faultOf("C".repeat(MOST_PATTERN + 1))?.code).toBe("too-long");
    expect(faultOf(`[${"$([".repeat(MOST_DEEP)}$(C)${"])".repeat(MOST_DEEP)}]`)?.code).toBe("too-deep");
    expect(faultOf(`[${"$([".repeat(MOST_DEEP - 1)}$(C)${"])".repeat(MOST_DEEP - 1)}]`)).toBeNull();
    expect(faultOf("C(".repeat(3000) + "C" + ")".repeat(3000))).toBeNull();
  });
});

describe("what a letter is", () => {
  const first = (text: string) => readSmarts(text).atoms[0].tests[0][0].map((t) => t.test);
  it("H is hydrogen where the bracket is a hydrogen, and a count everywhere else", () => {
    for (const text of ["[H]", "[H+]", "[H-]", "[H:1]"]) expect(first(text)[0]).toEqual({ is: "element", number: 1 });
    expect(first("[2H]")).toEqual([{ is: "mass", n: 2 }, { is: "element", number: 1 }]);
    expect(first("[H1]")).toEqual([{ is: "hydrogens", n: 1 }]);
    expect(first("[*H]")).toEqual([{ is: "any" }, { is: "hydrogens", n: 1 }]);
    expect(first("[!H]")).toEqual([{ is: "hydrogens", n: 1 }]);
    expect(first("[H,Cl]")).toEqual([{ is: "hydrogens", n: 1 }]);
  });
  it("a symbol of two letters is read before two of one", () => {
    expect(first("[Rh]")).toEqual([{ is: "element", number: 45, aromatic: false }]);
    expect(first("[R&h]")).toEqual([{ is: "rings", n: null }, { is: "implicit", n: null }]);
    expect(first("[Cr]")).toEqual([{ is: "element", number: 24, aromatic: false }]);
    expect(first("[AlD3]")).toEqual([{ is: "element", number: 13, aromatic: false }, { is: "degree", n: 3 }]);
    expect(first("[nr5]")).toEqual([{ is: "element", number: 7, aromatic: true }, { is: "ringSize", n: 5 }]);
  });
  it("a number not written is one for D, H, X and v, and any for h, R, r and x", () => {
    for (const [text, n] of [["[D]", 1], ["[*H]", 1], ["[X]", 1], ["[v]", 1], ["[h]", null], ["[R]", null], ["[r]", null], ["[x]", null]] as const) {
      const tests = first(text);
      expect(tests[tests.length - 1]).toMatchObject({ n });
    }
  });
  it("keeps a map, and whether an unmapped atom does too", () => {
    expect(readSmarts("[C:1][O:?2]").atoms.map((a) => a.map)).toEqual([{ n: 1, unmapped: false }, { n: 2, unmapped: true }]);
  });
});
