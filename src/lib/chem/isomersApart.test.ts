import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { identityText, type IdentityInput } from "./identity";
import { isomersOf } from "./isomers";

const read = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const counted = (smiles: string) => {
  const c = isomersOf(read(smiles));
  if (!("isomers" in c)) throw new Error(JSON.stringify(c));
  return c;
};
const LEU = "N[C@@H](CC(C)C)C(=O)";

describe("how many stereoisomers, not how many ways: a place that decides nothing makes none", () => {
  // (one centre open: two, however many isopropyl and cyclohexyl groups stand beside it)
  it.each([
    ["a lactyl peptide of ten leucines", `CC(O)C(=O)${LEU.repeat(10)}O`, 2],
    ["of thirty", `CC(O)C(=O)${LEU.repeat(30)}O`, 2],
    ["an arene with four OSi(iPr)3 and one CHFCl", `FC(Cl)c1c${"(O[Si](C(C)C)(C(C)C)C(C)C)c".repeat(4)}c1`.replace(/cc1$/, "c1"), 2],
    ["a palladium with two tricyclohexylphosphines", "CC(F)[Pd](Cl)(<-P(C1CCCCC1)(C1CCCCC1)C1CCCCC1)<-P(C1CCCCC1)(C1CCCCC1)C1CCCCC1", 2],
  ])("%s", (_, smiles, n) => expect(counted(smiles).isomers).toHaveLength(n));

  it("those it gives are the structure's with that centre given", () => {
    const given = ["@", "@@"].map((m) => identityText(read(`C[C${m}H](O)C(=O)${LEU.repeat(10)}O`))).sort();
    expect(counted(`CC(O)C(=O)${LEU.repeat(10)}O`).isomers.map((x) => identityText(x.input)).sort()).toEqual(given);
  });

  it("places that decide only together are still each given both ways", () => {
    expect(counted("OC1C(O)C(O)C(O)C(O)C1O").isomers).toHaveLength(9);
    expect(counted("CC1CCC(C)CC1").isomers).toHaveLength(2);
    expect(counted("CC(O)C(O)C(O)C").isomers).toHaveLength(4);
  });

  it("past the ways it tries, still said", () => expect(isomersOf(read(`C${"C(F)C(Cl)".repeat(6)}CC`))).toEqual({ tooMany: 4096 }));
});

describe("three rings of five about one atom", () => {
  it("triquinacene: a joining trans is not known to hold, all cis is", () => {
    const c = counted("C1=CC2C=CC3C2C1C=C3").isomers;
    expect(c.filter((x) => !x.unsure)).toHaveLength(1);
    expect(c.filter((x) => x.unsure).every((x) => x.unsure!.join() === "a ring of five joined trans in a bowl of three")).toBe(true);
    expect(c.length).toBeGreaterThan(1);
  });
  it("two rings of five alone are joined either way", () => expect(counted("C1CC2CCCC2C1").isomers.filter((x) => x.unsure)).toHaveLength(0));
});
