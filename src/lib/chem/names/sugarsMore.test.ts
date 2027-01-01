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
