/** Groups that are rings held by a nitrogen beside another nitrogen (P-29.3.4, P-31.1.4.2.4): the ring is named, not the two nitrogens as hydrazine (P-68.3.1.2.1). */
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
