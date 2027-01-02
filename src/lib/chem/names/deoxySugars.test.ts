/** Sugars with a group in place of the anomeric OH, a nitrogen in the ring, an amide's own groups or no D or L, against what each is, by hand, compared as structures. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const same = (smiles: string) => identity(smilesInput(smiles)).text;
const readings = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => identity(x.input).text);
};

/** Each centre from its Fischer projection (P-102.3.2); the rings are those of adenosine and of methyl beta-D-glucopyranoside with the group in place of the base or OCH3. */
const ANSWERS: readonly (readonly [string, string])[] = [
  ["1,5-dideoxy-1,5-imino-D-glucitol", "C1[C@H](O)[C@@H](O)[C@H](O)[C@H](N1)CO"],
  ["N-butyl-1,5-dideoxy-1,5-imino-D-glucitol", "C1[C@H](O)[C@@H](O)[C@H](O)[C@H](N1CCCC)CO"],
  ["1,2,6-trideoxy-2,6-imino-D-galactitol", "C[C@H](N1)[C@@H](O)[C@@H](O)[C@H](O)C1"],
  ["1-deoxy-1-(phenylamino)-beta-D-glucopyranose", "OC[C@H]1O[C@@H](Nc2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["1-deoxy-1-phenyl-alpha-D-glucopyranose", "OC[C@H]1O[C@H](c2ccccc2)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["1-(adenin-9-yl)-1-deoxy-beta-D-ribofuranose", "OC[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O"],
  ["1-(6-amino-9H-purin-9-yl)-1-deoxy-beta-D-ribofuranuronic acid", "OC(=O)[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O"],
  ["1-(6-amino-9H-purin-9-yl)-1-deoxy-N-propyl-beta-D-ribofuranuronamide", "CCCNC(=O)[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O"],
  ["S-[1-(adenin-9-yl)-1,5-dideoxy-beta-D-ribofuranos-5-yl]-L-cysteine", "N[C@@H](CSC[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O)C(=O)O"],
  ["N-ethyl-D-gluconamide", "CCNC(=O)[C@H](O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["1-(beta-D-glucopyranosyluronic acid)uracil", "OC(=O)[C@H]1O[C@@H](n2ccc(=O)[nH]c2=O)[C@H](O)[C@@H](O)[C@@H]1O"],
];

describe("deoxy and amino sugars", () => {
  it.each(ANSWERS)("%s", (name, smiles) => expect(readings(name)[0]).toBe(same(smiles)));

  // (a ketose has its CH2OH on the anomeric atom, where the glycosyl name has an H: the same hand as the glycoside's)
  it("holds the hand of a ketose's anomeric atom", () =>
    expect(readings("2-deoxy-2-phenoxy-beta-D-fructofuranose")[0]).toBe(readings("phenyl beta-D-fructofuranoside")[0]));

  it.each([
    ["4-O-(beta-galactopyranosyl)-beta-glucopyranose", "4-O-(beta-D-galactopyranosyl)-beta-D-glucopyranose"],
    ["3-deoxy-arabino-hexonic acid", "3-deoxy-D-arabino-hexonic acid"],
    ["altro-heptulose", "D-altro-heptulose"],
    ["3-deoxy-erythro-hexos-2-ulose", "3-deoxy-D-erythro-hexos-2-ulose"],
  ])("%s without D or L is read as both, D first", (bare, handed) => {
    expect(readings(handed)[0]).toBeDefined();
    expect(readings(bare)[0]).toBe(readings(handed)[0]);
    expect(readings(bare)).toContain(readings(handed.replace(/D-/g, "L-"))[0]);
  });

  it.each(["1-deoxy-beta-D-glucopyranose", "1-deoxy-1-phenyl-D-glucose", "1,5-imino-D-glucitol", "1-deoxy-1,5-imino-D-glucitol"])("%s stays refused", (name) => expect(readings(name)).toEqual([]));
});
