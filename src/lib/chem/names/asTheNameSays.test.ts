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

describe("an acyl group before a nucleoside's monophosphate is on the phosphate (P-65.7.2)", () => {
  const AMP = (acyl: string) => `${acyl}OP(=O)(O)OC[C@H]1O[C@@H](n2cnc3c(N)ncnc32)[C@H](O)[C@@H]1O`;
  it.each([
    ["acetyladenosine monophosphate", AMP("CC(=O)")],
    ["octanoyl adenosine 5'-phosphate", AMP("CCCCCCCC(=O)")],
    ["acetyl-AMP", AMP("CC(=O)")],
    ["glycyl-AMP", AMP("NCC(=O)")],
    ["L-alanyl adenylate", AMP("C[C@H](N)C(=O)")],
    ["acetylcytidine monophosphate", "CC(=O)OP(=O)(O)OC[C@H]1O[C@@H](N2C=CC(N)=NC2=O)[C@H](O)[C@@H]1O"],
    ["N6-acetyladenosine monophosphate", "CC(=O)Nc1ncnc2c1ncn2[C@@H]1O[C@H](COP(=O)(O)O)[C@@H](O)[C@H]1O"],
  ])("%s", (name, smiles) => expect(readings(name)).toEqual([is(smiles)]));
  it("one on the nucleoside alone stays there", () => expect(readings("acetyladenosine")[0]).toBe(readings("N6-acetyladenosine")[0]));
});

describe("a sugar's group without a place is on a phenol's oxygen", () => {
  const glucoside = (rest: string) => `OC[C@H]1O[C@@H](O${rest})[C@H](O)[C@@H](O)[C@@H]1O`;
  it.each([
    ["beta-D-glucopyranosyl-4-methylumbelliferone", glucoside("c2ccc3C(C)=CC(=O)Oc3c2")],
    ["methylumbelliferone beta-D-glucopyranoside", glucoside("c2ccc3C(C)=CC(=O)Oc3c2")],
    ["beta-D-glucopyranosyl-4-nitrophenol", glucoside("c2ccc(cc2)N(=O)=O")],
    ["beta-D-glucopyranosylphenol", glucoside("c2ccccc2")],
  ])("%s", (name, smiles) => expect(readings(name)[0]).toBe(is(smiles)));
  it.each(["glucosylquercetin", "quercetin glucoside", "beta-D-glucosylkaempferol"])("%s is refused: several could bear it", (name) => expect(readings(name)[0]).toMatch(/which of several hydroxy groups/));
  it("with a place, or where no hydroxy group is, it stays on carbon or nitrogen", () => {
    expect(readings("8-(beta-D-glucopyranosyl)apigenin")).toEqual([is("OC[C@H]1O[C@H]([C@H](O)[C@@H](O)[C@@H]1O)c1c(O)cc(O)c2C(=O)C=C(Oc12)c1ccc(O)cc1")]);
    expect(readings("beta-D-glucopyranosylbenzene")).toEqual([is("OC[C@H]1O[C@H]([C@H](O)[C@@H](O)[C@@H]1O)c1ccccc1")]);
  });
});

describe("esters of riboflavin are one compound", () => {
  const riboflavin = (x: string, last = x) => `Cc1cc2N=C3C(=O)NC(=O)N=C3N(C[C@H](O${x})[C@H](O${x})[C@H](O${x})CO${last})c2cc1C`;
  it.each([
    ["riboflavin", riboflavin("")],
    ["riboflavin tetrabutyrate", riboflavin("C(=O)CCC")],
    ["riboflavin butyrate", riboflavin("C(=O)CCC")],
    ["riboflavin tetraacetate", riboflavin("C(C)=O")],
    ["riboflavin phosphate", riboflavin("", "P(=O)(O)O")],
  ])("%s", (name, smiles) => expect(readings(name)).toEqual([is(smiles)]));
  it("one without its place is refused", () => expect(readings("riboflavin acetate")[0]).toMatch(/which of several hydroxy groups/));
});

describe("oxo- and thioxopurines are the purinones in use, not the forms with the fewest hydrogens", () => {
  it.each([
    ["6-oxopurine", "O=C1NC=NC2=C1N=CN2"],
    ["8-oxopurine", "O=C1NC2=CN=CN=C2N1"],
    ["6,8-dioxopurine", "O=C1NC=NC2=C1NC(=O)N2"],
    ["2,8-dioxopurine", "O=C1NC=C2NC(=O)NC2=N1"],
    ["6-thioxopurine", "S=C1NC=NC2=C1N=CN2"],
  ])("%s", (name, smiles) => expect(readings(name)).toEqual([is(smiles)]));
});
