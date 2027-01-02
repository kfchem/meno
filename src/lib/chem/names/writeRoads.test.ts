import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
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
  it("a kind that stands nowhere has none", () => {
    expect(onRoad("prefix", "C-Cl()")).toBe(true);
    expect(onRoad("prefix", "C-Xe()")).toBe(false);
  });
  // (P-61.3.1, P-62.4, P-59.1.9; of an N-iodo amine no example stands in the list, and its name is given without the claim)
  it.each([["chlorobenzene", "Clc1ccccc1", true], ["nitrosobenzene", "O=Nc1ccccc1", true], ["N-iodomethanamine", "CNI", false]])("%s", (name, smiles, preferred) => {
    expect(written(smiles)).toEqual({ name, preferred });
  });
});
