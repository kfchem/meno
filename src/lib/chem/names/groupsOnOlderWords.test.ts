/** Groups on the diphenols and lactones that general use names by one word, glycols by their chain, ring oxides by the ring alone, and bitartrates with the hands of their acid; structures written by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const by = (smiles: string) => identity(smilesInput(smiles)).text;

describe("groups on the diphenols (P-63.1.1.2)", () => {
  it.each([
    ["hydroxyhydroquinone", "Oc1ccc(O)c(O)c1"],
    ["tert-butylhydroquinone", "CC(C)(C)c1cc(O)ccc1O"],
    ["2,5-dichlorohydroquinone", "Oc1cc(Cl)c(O)cc1Cl"],
    ["trimethylhydroquinone", "Cc1cc(O)c(C)c(C)c1O"],
    ["4-hexylresorcinol", "CCCCCCc1ccc(O)cc1O"],
    ["5-methylresorcinol", "Cc1cc(O)cc(O)c1"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
  it("gives the drug first for hexylresorcinol", () => expect(all("hexylresorcinol")[0]).toBe(by("CCCCCCc1ccc(O)cc1O")));
  it("leaves the three methylresorcinols three", () => expect(all("methylresorcinol")).toHaveLength(3));
});

describe("groups on a lactone by the places of its acid (P-65.6.3.5.1)", () => {
  it.each([
    ["3-methyl-4-butanolide", "CC1COC(=O)C1"],
    ["2-methyl-4-butanolide", "CC1CCOC1=O"],
    ["gamma-methyl-gamma-butyrolactone", "CC1CCC(=O)O1"],
    ["alpha-acetyl-gamma-butyrolactone", "CC(=O)C1CCOC1=O"],
    ["alpha,alpha-dimethyl-gamma-butyrolactone", "CC1(C)CCOC1=O"],
    ["(R)-beta-hydroxy-gamma-butyrolactone", "O[C@H]1COC(=O)C1"],
    ["delta-methyl-delta-valerolactone", "CC1CCCC(=O)O1"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
});

describe("words of general use", () => {
  it.each([
    ["tetramethylene glycol", "OCCCCO"],
    ["trimethylene glycol", "OCCCO"],
    ["pyridine oxide", "[O-][n+]1ccccc1"],
    ["2-picoline oxide", "Cc1cccc[n+]1[O-]"],
    ["4-nitroquinoline oxide", "[O-][n+]1ccc([N+](=O)[O-])c2ccccc12"],
    ["isoquinoline oxide", "[O-][n+]1ccc2ccccc2c1"],
    ["styrene oxide", "C1OC1c1ccccc1"],
    ["isoprenaline", "CC(C)NCC(O)c1ccc(O)c(O)c1"],
    ["choline bitartrate", "C[N+](C)(C)CCO.OC(=O)[C@H](O)[C@@H](O)C(=O)[O-]"],
    ["nicotinamide bitartrate", "NC(=O)c1cccnc1.OC(=O)[C@H](O)[C@@H](O)C(=O)O"],
    ["choline D-bitartrate", "C[N+](C)(C)CCO.OC(=O)[C@@H](O)[C@H](O)C(=O)[O-]"],
  ])("%s", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
  it("has no one place for the oxygen on a ring with two nitrogens", () => expect(all("pyrazine oxide")[0]).toMatch(/no one place/));
  it("gives both of the methylbenzotriazoles sold together", () => expect(all("tolyltriazole")).toEqual([by("Cc1cccc2[nH]nnc12"), by("Cc1ccc2[nH]nnc2c1")]));
});
