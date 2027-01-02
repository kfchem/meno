/**
 * Sugars with a double bond (2-Carb-17), and where an amino acid's aldehyde is no sugar (P-103.2.8). The structures are made here and the
 * names worked out by the rules; each name is read back too.
 */
import { describe, expect, it } from "vitest";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { writeClassName, writeNames } from "./write";

const input = (smiles: string) => smilesInput(smiles) as IdentityInput;
const same = (smiles: string) => identity(input(smiles)).text;
const wrote = (smiles: string) => {
  const w = writeClassName(input(smiles));
  return "name" in w ? w.name : `none: ${w.none}`;
};
const first = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "names" in w ? w.names[0].name : `none: ${w.none}`;
};
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => same(x.smiles));
};

describe("a double bond in a sugar's chain", () => {
  it.each([
    // (4,5-unsaturated uronic acids: C-4 has lost its OH, and C-5 is no centre)
    ["4-deoxy-\u03b1-L-threo-hex-4-enopyranuronic acid", "O[C@@H]1OC(=C[C@@H]([C@H]1O)O)C(=O)O"],
    ["methyl 4-deoxy-\u03b1-L-threo-hex-4-enopyranosiduronic acid", "CO[C@@H]1OC(=C[C@@H]([C@H]1O)O)C(=O)O"],
    ["(4-deoxy-\u03b1-L-threo-hex-4-enopyranosyluronic acid)-(1\u21923)-2-acetamido-2-deoxy-D-glucopyranose", "OC1O[C@@H]([C@H]([C@@H]([C@H]1NC(=O)C)O[C@@H]1OC(=C[C@@H]([C@H]1O)O)C(=O)O)O)CO"],
    ["ethyl 4,6-di-O-acetyl-2,3-dideoxy-\u03b1-D-erythro-hex-2-enopyranoside", "CCO[C@@H]1C=C[C@H](OC(C)=O)[C@H](O1)COC(C)=O"],
    // (the anomeric atom has no side where the double bond is on it)
    ["methyl 2-deoxy-D-threo-pent-1-enofuranoside", "COC=1O[C@@H]([C@@H](C1)O)CO"],
    ["methyl 3,4-dideoxy-\u03b2-D-glycero-hex-3-en-2-ulopyranoside", "CO[C@]1(CO)OC[C@H](C=C1)O"],
    ["5,6-dideoxy-1,2-O-isopropylidene-\u03b1-D-xylo-hex-5-enofuranose", "O1C(C)(C)O[C@H]2[C@@H]1O[C@@H]([C@@H]2O)C=C"],
    ["5-acetamido-2,6-anhydro-3,5-dideoxy-D-glycero-D-galacto-non-2-enonic acid", "OC(=O)C=1O[C@H]([C@@H]([C@H](C1)O)NC(=O)C)[C@H](O)[C@H](O)CO"],
    ["1,5-anhydro-2-deoxy-D-arabino-hex-1-enitol", "C1=C[C@H]([C@@H]([C@H](O1)CO)O)O"],
    // (of the two directions the one with D, before the lower place of the double bond)
    ["1,5-anhydro-4-deoxy-D-erythro-hex-4-enitol", "C1OC(=C[C@H]([C@H]1O)O)CO"],
    // (the side of a double bond that no ring holds is said before the whole name)
    ["(Z)-2-amino-2,3-dideoxy-D-erythro-hex-2-enonic acid", "OC(=O)/C(N)=C/[C@H](O)[C@H](O)CO"],
    ["(E)-2-amino-2,3-dideoxy-D-erythro-hex-2-enonic acid", "OC(=O)/C(N)=C\\[C@H](O)[C@H](O)CO"],
    ["(E)-2,3-dideoxy-D-erythro-hex-2-enose", "O=C/C=C/[C@H](O)[C@H](O)CO"],
    ["ethyl (E)-2,3-dideoxy-D-erythro-hex-2-enonate", "CCOC(=O)/C=C/[C@H](O)[C@H](O)CO"],
    ["(E)-5,6-dideoxy-\u03b1-D-xylo-hept-5-enofuranose", "O[C@H]1O[C@@H]([C@@H]([C@H]1O)O)/C=C/CO"],
  ])("%s", (name, smiles) => {
    expect(wrote(smiles)).toBe(name);
    expect(read(name)).toContain(same(smiles));
  });
  it("is read with its place beside its side, on an OH at the chain's end too, and refused where there is none to say", () => {
    expect(read("(2Z)-2-amino-2,3-dideoxy-D-erythro-hex-2-enonic acid")).toEqual([same("OC(=O)/C(N)=C/[C@H](O)[C@H](O)CO")]);
    expect(read("(Z)-1,2,3,4,5-penta-O-acetyl-D-erythro-pent-1-enitol")).toEqual([same("CC(=O)O/C=C(OC(=O)C)/[C@H](OC(=O)C)[C@H](OC(=O)C)COC(=O)C")]);
    expect(read("(E)-1,2,3,4,5-penta-O-acetyl-D-erythro-pent-1-enitol")).toEqual([same("CC(=O)O/C=C(OC(=O)C)\\[C@H](OC(=O)C)[C@H](OC(=O)C)COC(=O)C")]);
    expect(read("(3E)-2,3-dideoxy-D-erythro-hex-2-enose")).toMatch(/^E is given at 3,/);
    expect(read("(Z)-1,2-dideoxy-D-arabino-hex-1-enitol")).toMatch(/^Z is given at 1,/);
  });
  it("does not make a sugar of any unsaturated aldehyde or alcohol", () => {
    for (const s of ["O=C/C=C/[C@@H](O)CC", "OC/C=C/[C@@H](O)CO", "C=C[C@@H](O)[C@H](O)CO", "OC(=O)/C=C/[C@@H](O)CO", "O=C/C=C/[C@@H](O)CO"]) expect(wrote(s)).toMatch(/^none: /);
  });
});

describe("an amino acid's aldehyde", () => {
  it.each([
    ["N-acetyl-L-leucyl-L-argininal", "CC(=O)N[C@@H](CC(C)C)C(=O)N[C@@H](CCCNC(=N)N)C=O"],
    ["N-acetyl-L-serinal", "CC(=O)N[C@@H](CO)C=O"],
    ["N-acetyl-L-threoninal", "CC(=O)N[C@@H]([C@@H](C)O)C=O"],
  ])("%s", (name, smiles) => expect(first(smiles)).toBe(name));
  it("is not the open chain of an aminodeoxy sugar", () => {
    expect(first("O=C[C@H](N)[C@@H](O)[C@H](O)[C@H](O)CO")).toBe("aldehydo-2-amino-2-deoxy-D-glucose");
  });
});
