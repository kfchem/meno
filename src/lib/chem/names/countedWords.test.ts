import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";

const by = (smiles: string) => identity(smilesInput(smiles) as never).text;
const all = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => identity(x.input).text);
};
const PH = "c1ccccc1";

describe("four phenyl groups, and the group of the ring tetraphene (P-25.1.2.2, P-29.3.4)", () => {
  it("is four of them where no place is said", () => {
const [gem, far] = ["c1ccccc1C(c1ccccc1)C(c1ccccc1)c1ccccc1", "c1ccccc1CC(c1ccccc1)(c1ccccc1)c1ccccc1"].map(by);
    expect(all("tetraphenylethane").sort()).toEqual([gem, far].sort());
    expect(all("tetraphenylcyclopentadienone")).toContain(by(`O=C5C(${PH})=C(${PH})C(${PH})=C5${PH}`));
  });
  it.each(["4-nitrotetraphenylethylene", "1-tetraphenylethanone", "4-tetraphenylphenol"])("%s is none of the ring", (name) => expect("stopped" in readName(name)).toBe(true));
  it("is the ring's with its place", () => expect(all("tetraphen-5-ylmethanol")).toEqual([by("OCc1cc2cc3ccccc3cc2c2ccccc12")]));
});

describe("a number that can be the group's own is not how many groups there are (P-16.3.5, P-16.3.6)", () => {
  const one = '"glycerol" has 3 OH groups and the name has one group for them: where it stands is not said.';
  it.each(["glycerol trimethylsilyl ether", "glycerol trichloroacetate", "glycerol trifluoroacetate"])("%s", (name) => expect(all(name)).toEqual([one]));
  it("nor on another alcohol", () => expect(all("pentaerythritol dichloroacetate")).toEqual([one.replace("glycerol", "pentaerythritol").replace("3", "4")]));
  it.each([
    ["glycerol tris(trimethylsilyl) ether", "C[Si](C)(C)OCC(O[Si](C)(C)C)CO[Si](C)(C)C"],
    ["glycerol trimethyl ether", "COCC(OC)COC"],
    ["glycerol tridecanoate", "CCCCCCCCCC(=O)OCC(OC(=O)CCCCCCCCC)COC(=O)CCCCCCCCC"],
    ["pentaerythritol tetraacetate", "CC(=O)OCC(COC(=O)C)(COC(=O)C)COC(=O)C"],
  ])("%s is as many", (name, smiles) => expect(all(name)).toEqual([by(smiles)]));
});

describe("a thiophenol is no hydroxythiophene", () => {
  it.each(["thiophenol glucoside", "4-chlorothiophenol beta-D-glucopyranoside", "glucosylthiophenol", "selenophenol galactoside"])("%s says no place for the sugar", (name) =>
    expect(all(name)).toEqual([`"${name}" does not say what the sugar is on: the compound has no OH group.`]));
  it("has no ester of a hydroxy group of selenophene", () => expect("stopped" in readName("tellurophenol carbamate") && "stopped" in readName("selenophenol carbamate")).toBe(true));
  it.each(["4-mercaptophenol glucoside", "phenol glucoside", "4-glucosylthiophenol"])("%s is read", (name) => expect("readings" in readName(name)).toBe(true));
});
