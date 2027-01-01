/** Rings in groups: held by a nitrogen beside another nitrogen, where the ring is named, not the two nitrogens as hydrazine (P-68.3.1.2.1); and held by an amide's carbon. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeNames } from "./write";

const names = (smiles: string) => {
  const r = writeNames(smilesInput(smiles));
  return "none" in r ? r.none : r.names.map((n) => `${n.name}${n.preferred ? " (preferred)" : ""}`);
};

describe("a ring held by a nitrogen that has another beside it", () => {
  it.each([
    ["OC(=O)CCn1nccc1", "3-(1H-pyrazol-1-yl)propanoic acid (preferred)"],
    ["OCCn1ncc2ccccc12", "2-(1H-indazol-1-yl)ethan-1-ol (preferred)"],
    ["OC(=O)CCn1nnc2ccccc12", "3-(1H-1,2,3-benzotriazol-1-yl)propanoic acid (preferred)"],
    ["OC(=O)CCN1NCCC1", "3-(pyrazolidin-1-yl)propanoic acid (preferred)"],
  ])("%s is %s", (smiles, name) => expect(names(smiles)).toEqual([name]));
  it("leaves the hydrazine outside a ring its word", () => expect(names("OC(=O)CCNN")).toEqual(["3-hydrazinylpropanoic acid"]));
  it("names the ring where one of the two is in it", () => expect(names("OC(=O)CCNN1CCCCC1")).toEqual(["3-[(piperidin-1-yl)amino]propanoic acid"]));
});

describe("the amide of a ring's acid as a group", () => {
  it.each([
    ["OC(=O)c1ccccc1NC(=O)C1CCCCC1", "2-(cyclohexanecarboxamido)benzoic acid (preferred)"],
    ["OC(=O)CCCCNC(=O)c1ccccn1", "5-(pyridine-2-carboxamido)pentanoic acid (preferred)"],
    ["OC(=O)CCCCN(C)C=O", "5-(N-methylformamido)pentanoic acid (preferred)"],
  ])("%s is %s: no formamido with the ring on its carbon (P-66.1.1.4.3)", (smiles, name) => expect(names(smiles)).toEqual([name]));
});
