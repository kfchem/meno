import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const own = (smiles: string) => identity(smilesInput(smiles) as never).text;
const every = (name: string) => {
  const read = readName(name);
  return "stopped" in read ? [read.stopped.said] : read.readings.map((r) => r.identity);
};

/** Worked by hand from the open chains of D-glucose, D-galactose and D-mannose (P-102.3.2): a place that is C=O or CH2 is no centre, the others stay. */
const DEHYDRO: [string, string][] = [
  ["2-dehydro-D-gluconic acid", "OC(=O)C(=O)[C@@H](O)[C@H](O)[C@H](O)CO"],
  ["2-dehydro-3-deoxy-D-gluconic acid", "OC(=O)C(=O)C[C@H](O)[C@H](O)CO"],
  ["3-dehydro-D-galactonic acid", "OC(=O)[C@H](O)C(=O)[C@@H](O)[C@H](O)CO"],
  ["5-dehydro-4-deoxy-D-mannaric acid", "OC(=O)[C@@H](O)[C@@H](O)CC(=O)C(=O)O"],
  ["2,5-didehydro-D-gluconic acid", "OC(=O)C(=O)[C@@H](O)[C@H](O)C(=O)CO"],
  ["2-dehydro-3-deoxy-6-O-phosphono-D-galactonic acid", "OC(=O)C(=O)C[C@@H](O)[C@H](O)COP(=O)(O)O"],
  ["2-dehydro-3-deoxy-6-phospho-D-galactonic acid", "OC(=O)C(=O)C[C@@H](O)[C@H](O)COP(=O)(O)O"],
  ["6-phospho-2-dehydro-3-deoxy-D-galactonic acid", "OC(=O)C(=O)C[C@@H](O)[C@H](O)COP(=O)(O)O"],
  ["sodium 2-dehydro-3-deoxy-D-gluconate", "[Na+].[O-]C(=O)C(=O)C[C@H](O)[C@H](O)CO"],
  ["2-dehydro-3-deoxy-L-fuconate", "[O-]C(=O)C(=O)C[C@H](O)[C@@H](O)C"],
  ["D-threo-hexo-2,5-diulose", "OCC(=O)[C@@H](O)[C@H](O)C(=O)CO"],
];

describe("dehydro in a sugar's name is the C=O in place of a CHOH (2-Carb-12.2)", () => {
  it.each(DEHYDRO)("%s", (name, smiles) => {
    expect(every(name)[0]).toBe(own(smiles));
  });
  /** The same compounds by the names with "ulose" (P-102.5.2.4, 2-Carb-12.1). */
  it.each([
    ["methyl 4-dehydro-alpha-D-glucopyranoside", "methyl alpha-D-xylo-hexopyranosid-4-ulose"],
    ["methyl 3-dehydro-beta-D-galactopyranoside", "methyl beta-D-xylo-hexopyranosid-3-ulose"],
    ["3-dehydro-alpha-D-glucopyranosyl fluoride", "alpha-D-ribo-hexopyranosyl-3-ulose fluoride"],
    ["4-deoxy-D-threo-hexosulose", "4-deoxy-D-threo-hexos-2-ulose"],
    ["D-erythro-2-Pentulose", "D-erythro-pent-2-ulose"],
  ])("%s is %s", (name, rule) => {
    expect("stopped" in readName(rule)).toBe(false);
    expect(every(name)[0]).toBe(every(rule)[0]);
  });
  it.each(["2-dehydro-2-deoxy-D-gluconic acid", "2,3-didehydro-D-gluconic acid", "6-dehydro-D-gluconic acid", "1-dehydro-D-gluconic acid", "2,3-dehydro-D-gluconic acid"])("%s is not read: no CHOH there, or a double bond may be meant", (name) => {
    expect("stopped" in readName(name)).toBe(true);
  });
});

describe("the anion of a uronic acid's group", () => {
  it("has its charge on the acid", () => {
    expect(every("disodium methyl 2-O-(beta-D-glucopyranosyluronate)-beta-D-glucopyranosiduronate")[0]).toBe(own("[Na+].[Na+].CO[C@@H]1O[C@@H]([C@@H](O)[C@H](O)[C@H]1O[C@@H]1O[C@@H]([C@@H](O)[C@H](O)[C@H]1O)C(=O)[O-])C(=O)[O-]"));
  });
});
