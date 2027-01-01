import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { sugarNamed, type Read } from "./sugars";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;

/** A nucleoside's 5'-phosphate with `end` on its last oxygen, worked by hand from the D-ribose of Fischer's projection. */
const uridine = (end: string, acid = "O") => `C1=CN(C(=O)NC1=O)[C@H]2[C@@H]([C@@H]([C@H](O2)COP(=O)(${acid})OP(=O)(${acid})O${end})O)O`;
const cytidine = (end: string) => `C1=CN(C(=O)N=C1N)[C@H]2[C@@H]([C@@H]([C@H](O2)COP(=O)(O)O${end})O)O`;
const adenosine = (end: string) => `C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)OP(=O)(O)O${end})O)O)N`;
const thymidine = (end: string) => `CC1=CN(C(=O)NC1=O)[C@H]2C[C@@H]([C@H](O2)COP(=O)(O)OP(=O)(O)O${end})O`;
const GLUCOSE = "[C@H]8O[C@H](CO)[C@@H](O)[C@H](O)[C@H]8O";
// (the beta acid is 2S; its phosphate's oxygen goes before the ring's, and the same centre is 2R)
const SIALIC = "[C@@]8(C(=O)O)C[C@H](O)[C@@H](NC(C)=O)[C@@H](O8)[C@H](O)[C@H](O)CO";

describe("sugar nucleotides by their short names (P-106.3.2)", () => {
  it.each([
    ["UDP-alpha-D-glucose", uridine(GLUCOSE)],
    ["UDP-beta-D-glucose", uridine(GLUCOSE.replace("[C@H]8O[", "[C@@H]8O["))],
    ["UDP-N-acetyl-alpha-D-glucosamine", uridine("[C@H]8O[C@H](CO)[C@@H](O)[C@H](O)[C@H]8NC(C)=O")],
    ["UDP-alpha-D-glucuronic acid", uridine("[C@H]8O[C@H](C(=O)O)[C@@H](O)[C@H](O)[C@H]8O")],
    ["UDP-alpha-D-glucuronate", uridine("[C@H]8O[C@H](C(=O)[O-])[C@@H](O)[C@H](O)[C@H]8O", "[O-]")],
    ["dTDP-alpha-D-glucose", thymidine(GLUCOSE)],
    ["CMP-N-acetyl-beta-neuraminic acid", cytidine(SIALIC)],
    ["ADP-D-ribose", adenosine("C[C@H]8OC(O)[C@H](O)[C@@H]8O")],
  ])("%s", (name, smiles) => expect(every(name)).toEqual([known(smiles)]));

  it.each([
    ["UDP-glucose", "uridine 5'-(alpha-D-glucopyranosyl dihydrogen diphosphate)", "uridine 5'-(beta-D-glucopyranosyl dihydrogen diphosphate)"],
    ["GDP-fucose", "guanosine 5'-(beta-L-fucopyranosyl dihydrogen diphosphate)", "guanosine 5'-(alpha-L-fucopyranosyl dihydrogen diphosphate)"],
    ["UDP-arabinose", "uridine 5'-(beta-L-arabinopyranosyl dihydrogen diphosphate)", "uridine 5'-(alpha-L-arabinopyranosyl dihydrogen diphosphate)"],
    ["CMP-Neu5Ac", "CMP-N-acetyl-beta-neuraminic acid", "CMP-N-acetyl-alpha-neuraminic acid"],
  ])("%s has the anomer in use first and the other after it", (name, first, second) => expect(every(name)).toEqual([...every(first), ...every(second)]));

  it.each([
    ["uridine diphosphate glucose", "UDP-glucose"], ["uridine 5'-diphosphoglucose", "UDP-glucose"], ["UDP-GlcNAc", "UDP-N-acetylglucosamine"],
    ["ADP-ribose", "ADP-D-ribose"], ["UDP-ALPHA-D-GLUCOSE", "UDP-alpha-D-glucose"],
  ])("%s is %s", (name, other) => {
    expect(readName(other)).toHaveProperty("readings");
    expect(every(name)).toEqual(every(other));
  });

  it("says the full name's furanose where the short one does", () => expect(every("UDP-alpha-D-galactofuranose")).toEqual(every("uridine 5'-(alpha-D-galactofuranosyl dihydrogen diphosphate)")));
  it("reads no short name whose end is no sugar", () => expect(readName("UDP-benzene")).toHaveProperty("stopped"));
});

describe("sugars in the forms that chains and lists have them in", () => {
  it.each([
    // (3,6-dideoxy-D-galactose; D-altro-hept-2-ulose)
    ["D-abequopyranose", "O1C(O)[C@H](O)C[C@@H](O)[C@H]1C"],
    ["D-sedoheptulopyranose", "O1C(CO)(O)[C@@H](O)[C@H](O)[C@H](O)[C@H]1CO"],
    ["2-deoxy-2-glycolamido-D-glucopyranose", "O1C(O)[C@H](NC(=O)CO)[C@@H](O)[C@H](O)[C@H]1CO"],
    ["5-S-methyl-5-thio-D-ribofuranose", "O1C(O)[C@H](O)[C@H](O)[C@H]1CSC"],
    ["N-phenyl-beta-D-glucopyranosylamine", "N(C1=CC=CC=C1)[C@@H]8O[C@H](CO)[C@@H](O)[C@H](O)[C@H]8O"],
    ["N,N-dimethyl-beta-D-glucopyranosylamine", "N(C)(C)[C@@H]8O[C@H](CO)[C@@H](O)[C@H](O)[C@H]8O"],
    ["1-S-[(1Z)-N-hydroxyethanimidoyl]-1-thio-beta-D-glucopyranose", "S(/C(C)=N\\O)[C@@H]8O[C@H](CO)[C@@H](O)[C@H](O)[C@H]8O"],
    ["BETA-D-GLUCOPYRANOSE", "O[C@@H]8O[C@H](CO)[C@@H](O)[C@H](O)[C@H]8O"],
  ])("%s", (name, smiles) => expect(every(name)).toEqual([known(smiles)]));

  it.each([
    ["D-tyvelopyranose", "3,6-dideoxy-D-arabino-hexopyranose"], ["D-paratopyranose", "3,6-dideoxy-D-ribo-hexopyranose"], ["L-colitopyranose", "3,6-dideoxy-L-xylo-hexopyranose"],
    ["L-ascarylopyranose", "3,6-dideoxy-L-arabino-hexopyranose"], ["D-digitoxopyranose", "2,6-dideoxy-D-ribo-hexopyranose"], ["D-olivopyranose", "2,6-dideoxy-D-arabino-hexopyranose"],
    ["D-mannoheptulopyranose", "D-manno-hept-2-ulopyranose"], ["L-xylo-2-hexulose", "L-sorbose"], ["5-desoxy-D-ribose", "5-deoxy-D-ribose"], ["O(6)-methyl-D-glucose", "6-O-methyl-D-glucose"],
    ["6-O-acetyl beta-D-glucose", "6-O-acetyl-beta-D-glucose"],
    ["4-O-alpha-L-threo-hex-4-enopyranuronosyl-D-glucopyranose", "4-O-(alpha-L-threo-hex-4-enopyranuronosyl)-D-glucopyranose"],
  ])("%s is %s", (name, other) => {
    expect(readName(other)).toHaveProperty("readings");
    expect(every(name)).toEqual(every(other));
  });

  it("has the open chain first where two carbonyl groups are said and no ring", () => expect(every("D-arabino-hexos-2-ulose")[0]).toBe(known("O=CC(=O)[C@@H](O)[C@H](O)[C@H](O)CO")));

  it("gives the letters before a linked sugar to that sugar (P-102.5.3.4)", () => {
    expect(every("(5R)-5-(hydroxymethyl)-alpha-D-lyxopyranosyl-(1->4)-D-glucopyranose")).toEqual(every("4-O-[(5R)-5-(hydroxymethyl)-alpha-D-lyxopyranosyl]-D-glucopyranose"));
    expect(every("alpha-D-glucopyranosyl-(1->2)-(5R)-5-(hydroxymethyl)-alpha-D-lyxopyranose")).toEqual(every("(5R)-2-O-(alpha-D-glucopyranosyl)-5-(hydroxymethyl)-alpha-D-lyxopyranose"));
    expect(readName("(5R)-5-(hydroxymethyl)-alpha-D-lyxopyranosyl-(1->4)-D-glucopyranose")).toHaveProperty("readings");
  });

  it("asks no other reader for a name with a link between sugars left in it", () => {
    const asked: string[] = [];
    const none = (text: string): Read | null => (asked.push(text), null);
    sugarNamed("2-qzamido-2-deoxy-beta-D-glucopyranosyl-(1->4)-beta-D-glucopyranosyl-(1->4)-beta-D-glucopyranosyl-(1->4)-D-glucopyranose", none, false, none);
    expect(asked.filter((t) => t.includes("->"))).toEqual([]);
  });
});

describe("the group of an imidic acid (P-65.1.7.2.2)", () => {
  it.each([["ethanimidoyl chloride", "CC(=N)Cl"], ["N-phenylethanimidoyl chloride", "CC(=NC1=CC=CC=C1)Cl"], ["4-ethanimidoylbenzoic acid", "CC(=N)C1=CC=C(C=C1)C(=O)O"]])("%s", (name, smiles) => expect(every(name)).toContain(known(smiles)));
  it("refuses in words a sugar whose groups cannot stand as said, as it does that sugar alone", () => {
    for (const before of ["UDP-", "uridine 5'-diphospho-", ""]) expect(readName(`${before}2,3-bis(beta-hydroxymyristoyl)-D-glucosamine`)).toHaveProperty("stopped");
  });
});
