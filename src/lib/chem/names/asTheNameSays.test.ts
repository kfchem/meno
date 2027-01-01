import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const is = (smiles: string) => identity(smilesInput(smiles) as never).text;
const readings = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const formula = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return r.stopped.said;
  const { atoms } = r.readings[0].input;
  return `C${atoms.filter((a) => a.el === "C").length}H${atoms.reduce((n, a) => n + (a.hs ?? 0), 0)}N${atoms.filter((a) => a.el === "N").length}`;
};

describe("porphyrins with hydro prefixes have the hydrogens the name says, and no more (P-31.1.4.2.4)", () => {
  // (porphyrin is C20H14N4)
  it.each([
    ["2,3-dihydroporphyrin", "C20H16N4"],
    ["2,3,7,8-tetrahydroporphyrin", "C20H18N4"],
    ["5,10-dihydroporphyrin", "C20H16N4"],
    ["5,22-dihydroporphyrin", "C20H16N4"],
    ["5,10,12,13,20,24-hexahydroporphyrin", "C20H20N4"],
    ["5,10,15,20,22,24-hexahydroporphyrin", "C20H20N4"],
  ])("%s is %s", (name, of) => expect(formula(name)).toBe(of));
  // (the rings between two CH2 have hydrogen on nitrogen, and the one with 12 and 13 reduced has its double bond to 11)
  it("where 21 and 23 do not fit, other nitrogens have the two", () =>
    expect(readings("5,10,12,13,20,24-hexahydroporphyrin")).toEqual([is("C1c2ccc([nH]2)Cc2ccc([nH]2)CC2=NC(CC2)=Cc2ccc1[nH]2")]));
  it("one hydro prefix alone is refused", () => expect(readings("5-hydroporphyrin")[0]).toMatch(/does not fit the double bonds/));
});

describe("a ring's ketone without its place, beside groups that have theirs", () => {
  const androstane = (at3: string, at17: string, c5 = "C") => `C[C@]12CC${at3}C${c5}1CC[C@@H]1[C@@H]2CC[C@]2(C)${at17}CC[C@@H]12`;
  const [dione, hydroxy] = [androstane("C(=O)", "C(=O)"), androstane("C(O)", "C(=O)")];
  // (the other of 3 and 17, the places of the ketones of testosterone and estrone; of pregnanes 3 and 20)
  it.each([
    ["3-oxoandrostanone", dione],
    ["17-oxoandrostanone", dione],
    ["androstanedione", dione],
    ["3-oxo-5alpha-androstanone", androstane("C(=O)", "C(=O)", "[C@@H]")],
    ["3-hydroxyandrostanone", hydroxy],
    ["cholestanone", "C[C@]12CCC(=O)CC1CC[C@@H]1[C@@H]2CC[C@]2(C)[C@@H]([C@H](C)CCCC(C)C)CC[C@@H]12"],
    ["3-oxocyclohexanone", "O=C1CCCC(=O)C1"],
  ])("%s", (name, smiles) => expect(readings(name)).toEqual([is(smiles)]));
  it("is the same as with its place", () => {
    for (const [without, full] of [["3-oxoandrost-4-enone", "androst-4-ene-3,17-dione"], ["3beta-hydroxy-5beta-pregnanone", "3beta-hydroxy-5beta-pregnan-20-one"], ["17beta-hydroxy-5alpha-androstanone", "17beta-hydroxy-5alpha-androstan-3-one"]])
      expect(readings(without), without).toEqual(readings(full));
  });
  it.each(["androstanone", "3,17-dihydroxyandrostanone", "2-oxooxepanone", "4-oxopiperidinone"])("%s is refused: nothing says where", (name) => expect(readings(name)[0]).toMatch(/does not say where its ketone is/));
});
