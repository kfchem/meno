import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
type Row = [string, string];
/** One reading, this one. */
const only = (rows: Row[]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
const refused = (names: string[]) => it.each(names)("%s is refused", (name) => expect("stopped" in readName(name)).toBe(true));

// P-16.5.1.1: in its brackets a group has its own numbers; older names keep them apart from the parent's with primes
describe("primes on a group's own places", () => {
  only([
    ["1-(4'-hydroxyphenyl)ethanol", "CC(O)c1ccc(O)cc1"],
    ["2-methyl-3-(3'-carboxybutyl)-1,4-naphthoquinone", "CC1=C(CCC(C)C(=O)O)C(=O)c2ccccc2C1=O"],
    ["3-[(1'R)-1'-hydroxyethyl]pyridine", "C[C@@H](O)c1cccnc1"],
    ["4-[4'-(3''-chlorophenyl)butyl]pyridine", "Clc1cccc(CCCCc2ccncc2)c1"],
    ["bis(2'-bromoethyl) ether", "BrCCOCCBr"],
  ]);
  // (they are the second ring's own here)
  only([["4-(4'-chloro[1,1'-biphenyl]-4-yl)pyridine", "Clc1ccc(cc1)-c1ccc(cc1)-c1ccncc1"]]);
  refused(["4-(4'-chlorobiphenyl)pyridine", "1-(4'-chloro-3-methylphenyl)ethanol", "1-(7'-chlorophenyl)ethanol"]);
});
