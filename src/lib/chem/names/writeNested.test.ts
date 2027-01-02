/** The marks round a part that has marks in it already, by P-16.5.4 (round, square, curly from the inside out): worked by hand before they were asked. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeClassName } from "./write";

const URIDINE = (five: string) => `C1=CC(=O)NC(=O)N1[C@H]3[C@H](O)[C@H](O)[C@@H](C${five})O3`;
const GLYCOLYL_SUGAR = "O[C@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1NC(=O)CO";
const given: [string, string, string][] = [
  ["a sugar with a group in brackets, on a nucleotide", URIDINE(`OP(=O)(O)OP(=O)(O)${GLYCOLYL_SUGAR}`), "uridine 5'-[2-deoxy-2-(2-hydroxyacetamido)-α-D-glucopyranosyl dihydrogen diphosphate]"],
  ["the same as an ion", URIDINE(`OP(=O)([O-])OP(=O)([O-])${GLYCOLYL_SUGAR}`), "uridine 5'-[2-deoxy-2-(2-hydroxyacetamido)-α-D-glucopyranosyl diphosphate](2-)"],
  ["a sugar without brackets keeps the round ones", URIDINE("OP(=O)(O)OP(=O)(O)O[C@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"), "uridine 5'-(α-D-glucopyranosyl dihydrogen diphosphate)"],
  ["an ester of a glycosiduronic acid", "CNC1=CC=C(C=C1)O[C@H]2[C@@H]([C@H]([C@@H]([C@H](O2)C(=O)OC)O)O)O", "methyl [4-(methylamino)phenyl β-D-glucopyranosid]uronate"],
  ["the ion of a glycosiduronic acid (2-Carb-22.2)", "CNC1=CC=C(C=C1)O[C@H]2[C@@H]([C@H]([C@@H]([C@H](O2)C(=O)[O-])O)O)O", "[4-(methylamino)phenyl β-D-glucopyranosid]uronate"],
  ["the same with square marks in it", "N1=CC=CC(=C1)CC1=CC=C(C=C1)O[C@H]2[C@@H]([C@H]([C@@H]([C@H](O2)C(=O)[O-])O)O)O", "{4-[(pyridin-3-yl)methyl]phenyl β-D-glucopyranosid}uronate"],
  ["an acid in a row of sugars", "OCC(=O)N[C@@H]2[C@H]([C@@H]([C@H](O[C@H]2OC[C@@H]1[C@H]([C@@H]([C@H](C(O1)O)O)O)O)C(=O)O)O)O", "[2-deoxy-2-(2-hydroxyacetamido)-β-D-glucopyranosyluronic acid]-(1→6)-D-glucopyranose"],
];

describe("marks round marks (P-16.5.4)", () => {
  it.each(given)("%s", (_, smiles, name) => {
    const m = smilesInput(smiles) as never;
    expect(writeClassName(m)).toMatchObject({ name });
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => identity(smilesInput(x.smiles) as never).text)).toEqual([identity(m).text]);
  });
});
