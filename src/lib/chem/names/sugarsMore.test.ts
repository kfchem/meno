import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;

/** What a name without a ring is read as first. Worked by hand from the Fischer projection. */
const RING_FIRST: [string, string][] = [
  ["D-glucose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-galactose", "O1C(O)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["D-ribose", "O1C(O)[C@H](O)[C@H](O)[C@H](O)C1"],
  ["D-fructose", "O1C(CO)(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["D-erythrose", "O1C(O)[C@H](O)[C@H](O)C1"],
  ["D-ribulose", "O1C(CO)(O)[C@H](O)[C@H](O)C1"],
  ["L-rhamnose", "O1C(O)[C@H](O)[C@H](O)[C@@H](O)[C@@H]1C"],
  ["2-deoxy-D-ribose", "O1C(O)C[C@H](O)[C@H](O)C1"],
  ["D-glycero-D-gluco-heptose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1[C@H](O)CO"],
];

describe("a sugar whose name says no ring", () => {
  it.each(RING_FIRST)("%s is a ring first", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it("has the chain last, which is what aldehydo- is the name of", () => {
    expect(every("D-glucose")).toEqual([every("D-glucopyranose")[0], every("D-glucofuranose")[0], every("aldehydo-D-glucose")[0]]);
    expect(every("D-erythrose")).toEqual([every("D-erythrofuranose")[0], every("aldehydo-D-erythrose")[0]]);
  });
});

/** What is read first where the name says D and L, and where it says neither. */
const AS_TYPED: [string, string][] = [
  ["D-glucosamine", "O1C(O)[C@H](N)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-galactosamine", "O1C(O)[C@H](N)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["D-mannosamine", "O1C(O)[C@@H](N)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["D-glucosamine hydrochloride", "O1C(O)[C@H](N)[C@@H](O)[C@H](O)[C@H]1CO.Cl"],
  ["glucosamine hydrochloride", "O1C(O)[C@H](N)[C@@H](O)[C@H](O)[C@H]1CO.Cl"],
  ["N-benzoyl-D-glucosamine", "O1C(O)[C@H](NC(=O)C2=CC=CC=C2)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["N-acetylglucosamine", "O1C(O)[C@H](NC(C)=O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["glucose", "O1C(O)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["fructose", "O1C(CO)(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["ribose", "O1C(O)[C@H](O)[C@H](O)[C@H](O)C1"],
  ["2-deoxyribose", "O1C(O)C[C@H](O)[C@H](O)C1"],
  ["arabinose", "O1C(O)[C@@H](O)[C@H](O)[C@H](O)C1"],
  ["fucose", "O1C(O)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1C"],
  ["isopropyl 1-thio-beta-D-galactopyranoside", "O1[C@@H](SC(C)C)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["isopropyl beta-D-1-thiogalactopyranoside", "O1[C@@H](SC(C)C)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["isopropyl beta-D-thiogalactopyranoside", "O1[C@@H](SC(C)C)[C@H](O)[C@@H](O)[C@@H](O)[C@H]1CO"],
  ["octyl beta-D-glucoside", "O1[C@@H](OCCCCCCCC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["octyl b-D-glucopyranoside", "O1[C@@H](OCCCCCCCC)[C@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["methyl a-D-mannopyranoside", "O1[C@H](OC)[C@@H](O)[C@@H](O)[C@H](O)[C@H]1CO"],
  ["beta-D-2-deoxyribofuranose", "O1[C@@H](O)C[C@H](O)[C@H]1CO"],
];

describe("sugars as they are typed", () => {
  it.each(AS_TYPED)("%s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));
  it("gives both hands where the name says none, D first", () => {
    expect(every("glucose")).toEqual([...every("D-glucose"), ...every("L-glucose")]);
    expect(every("N-acetylglucosamine")).toEqual([...every("N-acetyl-D-glucosamine"), ...every("N-acetyl-L-glucosamine")]);
    expect(every("fucose")).toContain(every("L-fucose")[0]);
  });
  it("gives both rings of a glycoside that says none", () => {
    expect(every("octyl beta-D-glucoside")).toEqual([every("octyl beta-D-glucopyranoside")[0], every("octyl beta-D-glucofuranoside")[0]]);
  });
});
