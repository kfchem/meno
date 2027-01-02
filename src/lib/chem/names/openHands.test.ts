/** Letters in names where one hangs on a hand not given (docs/CIP.md, "A letter that hangs on an open place"). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeName } from "./write";

describe("a name's letters and a hand left open", () => {
  it("reads letters that settle each other, whatever order they are set in", () => {
    for (const name of ["(1s,3s,5s)-cyclohexane-1,3,5-triol", "(2R,3r,4S)-pentane-2,3,4-triol", "(2R,3s,4S)-pentane-2,3,4-triol"]) expect(readName(name), name).toHaveProperty("readings");
  });
  it("refuses a letter that hangs on a hand the name does not give", () => {
    for (const name of ["(1R,3S)-cyclohexane-1,3,5-triol", "(1s,3s)-cyclohexane-1,3,5-triol", "(3r)-pentane-2,3,4-triol"]) expect(readName(name), name).toHaveProperty("stopped");
  });
  it("writes no name that leaves out a hand that says something", () => {
    for (const line of ["O[C@H]1CC(O)C[C@@H](O)C1", "O[C@H]([C@H](C)Cl)C(C)Cl", "[C@@H]1(Cl)[C@H](Cl)[C@H](Cl)C1Cl"]) {
      const w = writeName(smilesInput(line));
      expect("name" in w ? w.name : null, line).toBeNull();
    }
  });

  it("leaves out one that says nothing: with 2 and 4 open the middle one is either of them as drawn from the other end", () => {
    const w = writeName(smilesInput("CC(O)[C@H](O)C(C)O"));
    expect("name" in w ? w.name : null).toBe("pentane-2,3,4-triol");
  });
});
