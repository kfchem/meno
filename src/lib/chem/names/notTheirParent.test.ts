import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const is = (smiles: string) => identity(input(smiles)).text;
const first = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings[0].identity; };
const all = (name: string) => { const r = readName(name); return "stopped" in r ? [] : r.readings.map((x) => x.identity); };
const written = (smiles: string) => { const w = writeNames(input(smiles)); return "none" in w ? null : w.names[0]; };

describe("names that are not their parent's", () => {
  // an ion of a thio acid is the acid's (P-65.6.1, P-65.2.1.5): no thiolate or olate of a chain with a =S or =O
  it.each([
    "CC(=S)[O-].[NH4+]", "CCOC(=S)[S-].[K+]", "CCSC(=S)[S-].[Na+]", "CN(C)C(=S)[S-].[Na+]",
  ])("writes no chain's name for a thio acid's ion, as for the acid: %s", (smiles) => expect(written(smiles)?.name ?? "").not.toMatch(/olate|sulfanid|sulfanylidene/));
  it("writes the acid's own ion where both its atoms are sulfur", () => {
    expect(written("CC(=S)[S-]")).toMatchObject({ name: "ethane(dithioate)", preferred: true });
    expect(written("CC(=S)[S-].[Na+]")).toMatchObject({ name: "sodium ethane(dithioate)", preferred: true });
  });
  it("keeps the names of the thiolates and olates that are no acid's", () => {
    expect(written("CC([S-])C.[Na+]")).toMatchObject({ name: "sodium propane-2-thiolate", preferred: true });
    expect(written("CC(C)([O-])C(=S)OC.[Na+]")?.preferred).not.toBe(true);
  });

  // each =C=O is a ketone's group (P-64.2.2.4, P-31.1.4.3.1): as many as there are
  it.each([
    ["O=C=C=C=O", "propa-1,2-diene-1,3-dione"],
    ["O=C=CCCC=C=O", "hexa-1,5-diene-1,6-dione"],
    ["CC=C=O", "prop-1-en-1-one"],
  ])("counts every ketene: %s is %s", (smiles, name) => expect(written(smiles)?.name).toBe(name));
  it("does not say that one =O of O=C=C=O is a prefix", () => expect(written("O=C=C=O")?.name ?? "").not.toMatch(/oxo/));

  // amino acids in general use: the ring or group is where phenylalanine has its phenyl group, and on the carbon of glycine
  it.each([
    ["L-2-naphthylalanine", "N[C@@H](Cc1ccc2ccccc2c1)C(=O)O"],
    ["D-2-naphthylalanine", "N[C@H](Cc1ccc2ccccc2c1)C(=O)O"],
    ["L-3-pyridylalanine", "N[C@@H](Cc1cccnc1)C(=O)O"],
    ["L-cyclohexylalanine", "N[C@@H](CC1CCCCC1)C(=O)O"],
  ])("reads the hand before a ring's number: %s", (name, smiles) => expect(all(name)).toEqual([is(smiles)]));
  it.each([
    ["phenylglycine", "NC(C(=O)O)c1ccccc1"],
    ["4-hydroxyphenylglycine", "NC(C(=O)O)c1ccc(O)cc1"],
    ["phenylglycine methyl ester", "NC(C(=O)OC)c1ccccc1"],
    ["allylglycine", "C=CCC(N)C(=O)O"],
    ["propargylglycine", "C#CCC(N)C(=O)O"],
    ["cyclohexylglycine", "NC(C(=O)O)C1CCCCC1"],
    ["tert-butylglycine", "CC(C)(C)C(N)C(=O)O"],
    ["cyclohexylalanine", "NC(CC1CCCCC1)C(=O)O"],
    ["phenylserine", "NC(C(O)c1ccccc1)C(=O)O"],
  ])("has the amino acid meant first, and the other after it: %s", (name, smiles) => {
    expect(first(name)).toBe(is(smiles));
    expect(all(name).length).toBeGreaterThan(1);
  });
  it.each([
    ["N-phenylglycine", "OC(=O)CNc1ccccc1"],
    ["N-allylglycine", "OC(=O)CNCC=C"],
    ["dimethylglycine", "CN(C)CC(=O)O"],
    ["benzylglycine", "OC(=O)CNCc1ccccc1"],
  ])("keeps what is said or meant on nitrogen: %s", (name, smiles) => expect(first(name)).toBe(is(smiles)));
});
