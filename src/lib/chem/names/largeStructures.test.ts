import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { tooLarge } from "./refusals";
import { readName } from "./read";
import { writeName } from "./write";

const FIRST = "Oc1cc(O)c2c(c1)O[C@H](c1ccc(O)c(O)c1)[C@H](O)[C@H]2";
const NEXT = "c1c(O)cc(O)c2c1O[C@H](c1ccc(O)c(O)c1)[C@H](O)[C@H]2";
const LAST = "c1c(O)cc(O)c2c1O[C@H](c1ccc(O)c(O)c1)[C@H](O)C2";

describe("structures of many like rings come to an end", () => {
  // (ran out of memory: every set of six of its sixty ring atoms was tried for the hydrogen)
  it("names six flavanols in a row (P-28.3.1)", () => {
    expect(writeName(fromSmiles(FIRST + NEXT.repeat(4) + LAST))).toMatchObject({ name: expect.stringContaining("[1^4,2^8:2^4,3^8:3^4,4^8:4^4,5^8:5^4,6^8-sexi-1-benzopyran]") as string });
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
  // (one component, P-25.2.2.4, and the senior one by its ring, P-25.3.2.4 (c); which of its two ends has the lower places is not proved)
  it("is not said to be preferred", () => {
    expect(writeName(fromSmiles("C1COc2ccccc2-c2cc3ccccc3n2C1"))).toMatchObject({ name: "7,8-dihydro-6H-indolo[1,2-e][1,5]benzoxazocine", preferred: false });
  });
  it.each([
    ["C1=CC=CC=Cc2ccccc2N1", "1H-1-benzazonine"],
    ["C1CCOc2ccccc2SCC1", "3,4,5,6-tetrahydro-2H-1,7-benzoxathionine"],
    ["c1ccc2nnnnc2c1", "1,2,3,4-benzotetrazine"],
  ])("%s is %s, one component with benzene, written and read", (smiles, name) => {
    expect(writeName(fromSmiles(smiles))).toMatchObject({ name, preferred: true });
    expect(readName(name)).toHaveProperty("readings.length", 1);
  });
});
