import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { RULE_NUMBERS } from "./ruleNumbers";
import { writeName } from "./write";
import { onRoad, ROADS } from "./writeRoads";

const written = (smiles: string) => writeName(smilesInput(smiles));

describe("the roads to a preferred name", () => {
  it("each has a rule, and no kind stands on two in one table", () => {
    for (const roads of Object.values(ROADS)) {
      for (const rule of Object.keys(roads)) expect(rule).toMatch(/^P-\d+(\.\d+)*$/);
      const kinds = Object.values(roads).flat();
      expect(kinds.filter((k, i) => kinds.indexOf(k) !== i)).toEqual([]);
    }
  });
  it("each rule is one that stands in the recommendations", () => {
    expect(Object.values(ROADS).flatMap((roads) => Object.keys(roads)).filter((rule) => !RULE_NUMBERS.has(rule))).toEqual([]);
    for (const none of ["P-31.1.4.2.4", "P-31.1.4.3.4"]) expect(RULE_NUMBERS.has(none)).toBe(false);
  });
  it("a kind that stands nowhere has none", () => {
    expect(onRoad("prefix", "C-Cl()")).toBe(true);
    expect(onRoad("prefix", "C-Xe()")).toBe(false);
  });
  // (P-61.3.1, P-59.1.9; of a ring held by tin no name is marked, and the name is given without the claim)
  it.each([["chlorobenzene", "Clc1ccccc1", true], ["nitrosobenzene", "O=Nc1ccccc1", true], ["tributyl(phenyl)stannane", "CCCC[Sn](CCCC)(CCCC)c1ccccc1", false]])("%s", (name, smiles, preferred) => {
    expect(written(smiles)).toEqual({ name, preferred });
  });
});
