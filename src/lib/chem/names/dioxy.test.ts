/** Two oxygen atoms with carbon between, over two neighbouring places of any parent (P-31.1.4.2.4, P-63.2.4.2): each structure by hand from its name. */
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? `stopped: ${r.stopped.said}` : r.readings[0].identity;
};
const NAMES: [string, string][] = [
  ["1,2-(methylenedioxy)benzene", "c1ccc2OCOc2c1"],
  ["1,2-methylenedioxybenzene", "c1ccc2OCOc2c1"],
  ["3,4-methylenedioxybenzaldehyde", "O=Cc1ccc2OCOc2c1"],
  ["3,4-(methylenedioxy)benzoic acid", "OC(=O)c1ccc2OCOc2c1"],
  ["3,4-(methylenedioxy)phenylacetic acid", "OC(=O)Cc1ccc2OCOc2c1"],
  ["1-[3,4-(methylenedioxy)phenyl]propan-2-one", "CC(=O)Cc1ccc2OCOc2c1"],
  ["N-[3,4-(methylenedioxy)benzyl]acetamide", "CC(=O)NCc1ccc2OCOc2c1"],
  ["4,5-methylenedioxy-2-nitrobenzaldehyde", "O=Cc1cc2OCOc2cc1N(=O)=O"],
  ["3,4-ethylenedioxybenzaldehyde", "O=Cc1ccc2OCCOc2c1"],
  ["3,4-ethylenedioxythiophene", "s1cc2OCCOc2c1"],
  ["3,4-(isopropylidenedioxy)benzaldehyde", "O=Cc1ccc2OC(C)(C)Oc2c1"],
  ["1,2:4,5-bis(methylenedioxy)benzene", "c1c2OCOc2cc2OCOc12"],
];
describe("methylenedioxy and its like on any parent", () => {
  it.each(NAMES)("%s", (name, smiles) => expect(first(name)).toBe(identity(fromSmiles(smiles) as never).text));
  it("over two places that are no neighbours there is no such ring", () => expect(first("3,5-(methylenedioxy)benzaldehyde")).toMatch(/^stopped/));
  it("between two parents it is what it was", () => expect(first("2,2'-(ethylenedioxy)diethanol")).toBe(identity(fromSmiles("OCCOCCOCCO") as never).text));
});
