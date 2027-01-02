import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

/** The structures are drawn from the Fischer projections, the names made by 2-Carb-9 and 2-Carb-2.2.2. */
const BOTH: readonly (readonly [string, string])[] = [
  ["L-threo-tetrodialdose", "O=C[C@H](O)[C@@H](O)C=O"],
  // (its own mirror image: no D or L)
  ["galacto-hexodialdose", "O=C[C@H](O)[C@@H](O)[C@@H](O)[C@H](O)C=O"],
  ["D-gluco-hexodialdose", "O=C[C@H](O)[C@@H](O)[C@H](O)[C@H](O)C=O"],
  ["2-deoxy-L-threo-pentodialdose", "O=CC[C@H](O)[C@@H](O)C=O"],
  ["α-D-gluco-hexodialdo-1,5-pyranose", "O[C@H]1O[C@H](C=O)[C@@H](O)[C@H](O)[C@H]1O"],
  ["methyl β-D-galacto-hexodialdo-1,5-pyranoside", "CO[C@@H]1O[C@H](C=O)[C@H](O)[C@H](O)[C@H]1O"],
  ["1,2-O-isopropylidene-α-D-xylo-pentodialdo-1,4-furanose", "O1C(C)(C)O[C@H]2[C@@H]1O[C@@H]([C@@H]2O)C=O"],
];
const first = (smiles: string) => {
  const w = writeNames(smilesInput(smiles) as never);
  return "names" in w ? w.names[0].name : w.none;
};

describe("sugars with an aldehyde group at both ends", () => {
  it.each(BOTH)("%s is read and written", (name, smiles) => {
    const r = readName(name);
    const read = "readings" in r ? r.readings.map((x) => x.identity) : [];
    expect([...new Set(read)]).toEqual([identity(smilesInput(smiles)).text]);
    expect(first(smiles)).toBe(name);
  });

  it("gives no name of the class where the other end comes first by the alphabet: altro before talo", () => {
    expect("readings" in readName("methyl beta-D-talo-hexodialdo-1,5-pyranoside")).toBe(true);
    expect(first("CO[C@@H]1O[C@H](C=O)[C@H](O)[C@H](O)[C@@H]1O")).not.toMatch(/dialdo/);
  });

  it.each(["D-gluco-hexodialdo-1,4-pyranose", "D-gluco-hexodialdo-2,5-furanose", "D-xylo-pentodialdo-1,5-pyranose"])("does not read %s", (name) => {
    expect("stopped" in readName(name)).toBe(true);
  });
});
