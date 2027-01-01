import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings;
};
const same = (smiles: string) => identity(smilesInput(smiles)).text;

describe("everyday names that gave another compound", () => {
  it.each([
    // (the ketone, not the ketene or the aldehyde a chain's end would make of it)
    ["butenone", "C=CC(C)=O"],
    // (an ester of a compound that has no nitrogen to be a base with)
    ["lupeol acetate", "C1C[C@@H](C([C@@H]2CC[C@@]3([C@@H]([C@@]12C)CC[C@H]1[C@]3(CC[C@@]2([C@@H]1[C@H](C(=C)C)CC2)C)C)C)(C)C)OC(=O)C"],
    ["4-(methylthio)phenol", "CSc1ccc(O)cc1"],
    ["4-methylthiophenol", "Cc1ccc(S)cc1"],
  ])("%s", (name, smiles) => expect(first(name)).toBe(same(smiles)));

  // P-66.6.1.1.3: the carbon of "al" is the chain's own; P-16.5.1.1: a compound substituent has its brackets.
  it.each(["cyclopentanal", "5-ethylfuran-2-al", "propylthiouracil", "aminothiourea", "4-ethylthioanisole"])("%s is not read as another compound", (name) => expect(all(name)).toEqual([]));

  it("reads trinorbornane as bornane less its three methyls", () => expect(all("8,9,10-trinorbornane")[0].input.atoms).toHaveLength(7));

  it("keeps norbornene's seven carbons", () => {
    for (const r of all("2-norbornen-5-ol")) expect(r.input.atoms.filter((a) => a.el === "C")).toHaveLength(7);
  });
});
