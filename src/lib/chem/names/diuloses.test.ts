import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

/** The structures are drawn from the Fischer projections, the names made by 2-Carb-11, 2-Carb-21 and 2-Carb-2.2.2. */
const BOTH: readonly (readonly [string, string])[] = [
  ["keto-D-threo-hexo-2,5-diulose", "OCC(=O)[C@@H](O)[C@H](O)C(=O)CO"],
  ["keto-D-threo-hexo-2,4-diulose", "OCC(=O)[C@@H](O)C(=O)[C@H](O)CO"],
  // (of its two directions the first by the alphabet, arabino before lyxo)
  ["keto-D-arabino-hepto-2,6-diulose", "OCC(=O)[C@@H](O)[C@H](O)[C@H](O)C(=O)CO"],
  // (a chain that is its own mirror image)
  ["meso-xylo-hepto-2,6-diulose", "OCC(=O)[C@@H](O)[C@H](O)[C@@H](O)C(=O)CO"],
  ["α-D-threo-hexo-2,4-diulo-2,5-furanose", "OC[C@]1(O)O[C@H](CO)C(=O)[C@@H]1O"],
  ["α-D-threo-hexo-2,5-diulo-2,6-pyranose", "OC[C@]1(O)OCC(=O)[C@@H](O)[C@@H]1O"],
  ["methyl β-D-threo-hexo-2,5-diulo-2,6-pyranoside", "OC[C@@]1(OC)OCC(=O)[C@@H](O)[C@@H]1O"],
  ["1-O-acetyl-α-D-threo-hexo-2,5-diulo-2,6-pyranose", "CC(=O)OC[C@]1(O)OCC(=O)[C@@H](O)[C@@H]1O"],
  ["α-D-threo-hexo-2,5-diulo-2,6-pyranosyl β-D-glucopyranoside", "OC[C@]1(O[C@@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)OCC(=O)[C@@H](O)[C@@H]1O"],
  ["α-D-threo-hexo-2,5-diulo-2,6-pyranosonic acid", "OC(=O)[C@]1(O)OCC(=O)[C@@H](O)[C@@H]1O"],
  ["methyl α-D-threo-hexo-2,5-diulo-2,6-pyranosidonic acid", "OC(=O)[C@]1(OC)OCC(=O)[C@@H](O)[C@@H]1O"],
  ["methyl (methyl α-D-threo-hexo-2,5-diulo-2,6-pyranosid)onate", "COC(=O)[C@]1(OC)OCC(=O)[C@@H](O)[C@@H]1O"],
];
const first = (smiles: string) => {
  const w = writeNames(smilesInput(smiles) as never);
  return "names" in w ? w.names[0].name : w.none;
};

describe("sugars with two ketone groups", () => {
  it.each(BOTH)("%s is read and written", (name, smiles) => {
    const r = readName(name);
    const read = "readings" in r ? r.readings.map((x) => x.identity) : [];
    expect([...new Set(read)]).toEqual([identity(smilesInput(smiles)).text]);
    expect(first(smiles)).toBe(name);
  });

  it("gives no name of the class where a ring would be said from the higher place: arabino before lyxo", () => {
    expect("readings" in readName("alpha-D-lyxo-hepto-2,6-diulo-2,5-furanose")).toBe(true);
    expect(first("OC[C@]1(O)O[C@H](C(=O)CO)[C@H](O)[C@@H]1O")).not.toMatch(/diul/);
  });

  it("leaves a diketone with one OH group on a centre to its systematic name", () => {
    expect(first("CC(=O)[C@H](O)CC(C)=O")).not.toMatch(/diul/);
  });

  // (the ring closes at a ketone group, at a place that its size does not have, or begins at no anomeric atom)
  it.each(["D-threo-hexo-2,5-diulo-2,5-furanose", "D-threo-hexo-2,5-diulo-2,5-pyranose", "D-threo-hexo-2,5-diulo-3,6-furanose"])("does not read %s", (name) => {
    expect("stopped" in readName(name)).toBe(true);
  });
});
