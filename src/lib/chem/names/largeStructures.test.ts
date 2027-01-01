import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { tooLarge } from "./refusals";
import { writeName } from "./write";

const FIRST = "Oc1cc(O)c2c(c1)O[C@H](c1ccc(O)c(O)c1)[C@H](O)[C@H]2";
const NEXT = "c1c(O)cc(O)c2c1O[C@H](c1ccc(O)c(O)c1)[C@H](O)[C@H]2";
const LAST = "c1c(O)cc(O)c2c1O[C@H](c1ccc(O)c(O)c1)[C@H](O)C2";

describe("structures of many like rings come to an end", () => {
  // (ran out of memory: every set of six of its sixty ring atoms was tried for the hydrogen)
  it("says of six flavanols in a row that it has no name for them", () => {
    expect("none" in writeName(fromSmiles(FIRST + NEXT.repeat(4) + LAST))).toBe(true);
  });
  // (P-24.2.3: each ring of four may be gone round either way)
  it("refuses a spiro row whose ways round are too many to compare, and names a short one", () => {
    const row = (n: number) => `C%10CC%11(C%10)${Array.from({ length: n }, (_, i) => (i === n - 1 ? `CCC%${11 + i}` : `CC%${12 + i}(C%${11 + i})`)).join("")}`;
    expect(writeName(fromSmiles(row(25)))).toEqual({ none: tooLarge });
    expect(writeName(fromSmiles(row(2)))).toMatchObject({ name: "dispiro[3.1.3^6.1^4]decane" });
  });
  it("refuses a structure of more than a thousand atoms", () => {
    expect(writeName(fromSmiles("C".repeat(1001)))).toEqual({ none: tooLarge });
  });
});

describe("benzene on a ring of eight or more with two other atoms", () => {
  // (P-25.2.2.4 makes one component of the two, which is not built for such a ring: another last part could be the senior one)
  it("is not said to be preferred", () => {
    expect(writeName(fromSmiles("C1COc2ccccc2-c2cc3ccccc3n2C1"))).toMatchObject({ preferred: false });
  });
});
