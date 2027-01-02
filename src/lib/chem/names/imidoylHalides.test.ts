import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

/** The acyl group of a carboximidic acid, "carboximidoyl", before a halide's word and as a group (P-65.1.7.2.2); what is on its N has the place N. */
const READ: [name: string, smiles: string][] = [
  ["cyclohexanecarboximidoyl chloride", "ClC(=N)C1CCCCC1"],
  ["N-hydroxycyclopentanecarboximidoyl bromide", "BrC(=NO)C1CCCC1"],
  ["N-phenylcyclopentanecarboximidoyl chloride", "ClC(=Nc1ccccc1)C1CCCC1"],
  // (the halogen is senior to the carbon and OH to the free pair, both on one side: P-93.4.2)
  ["(Z)-N-hydroxybenzenecarboximidoyl chloride", "Cl/C(c1ccccc1)=N\\O"],
  ["4-(cyclohexanecarboximidoyl)benzoic acid", "OC(=O)c1ccc(cc1)C(=N)C1CCCCC1"],
];

describe("the acyl group of a carboximidic acid", () => {
  it.each(READ)("%s is read", (name, smiles) => {
    const read = readName(name);
    expect("readings" in read ? read.readings.map((r) => identity(smilesInput(r.smiles)).text) : read.stopped.said).toEqual([identity(smilesInput(smiles)).text]);
  });
});
