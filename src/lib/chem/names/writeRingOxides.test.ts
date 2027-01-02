/** Fused rings with atoms of another bonding number, and benzene with a ring of phosphorus, silicon or boron. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const key = (smiles: string) => identity(smilesInput(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const same = (rows: [string, string, boolean][]) =>
  it.each(rows)("%s is %s", (smiles, name, preferred) => {
    const said = name.replace(/L/g, "\u03bb");
    expect(writeName(smilesInput(smiles) as never)).toMatchObject({ name: said, preferred });
    expect(read(said)).toEqual([key(smiles)]);
  });

describe("sulfur with O in fused rings (P-25.6, P-64.4.2)", () => {
  // (the third is an example of P-65.3.1)
  same([
    ["O=S1(=O)C=Cc2ccccc21", "1H-1L6-benzothiophene-1,1-dione", true],
    ["O=C1NS(=O)(=O)c2ccccc21", "1H-1L6,2-benzothiazole-1,1,3(2H)-trione", true],
    ["O=S1(=O)Oc2cccc3cccc1c23", "2H-2L6-naphtho[1,8-cd][1,2]oxathiole-2,2-dione", true],
    ["CN1CCCOc2ccccc2S1(=O)=O", "2-methyl-2,3,4,5-tetrahydro-1H-6,1L6,2-benzoxathiazocine-1,1-dione", true],
    ["O=C(O)c1ccc2c(c1)S(=O)(=O)NC2=O", "1,1,3-trioxo-2,3-dihydro-1H-1L6,2-benzothiazole-6-carboxylic acid", false],
    ["O=S1(=O)c2ccccc2Cc2ccccc21", "10L6-thioxanthene-10,10(9H)-dione", true],
    ["O=S1(=O)CCc2ncccc21", "2,3-dihydro-1H-1L6-thieno[3,2-b]pyridine-1,1-dione", true],
    ["O=S1(=O)c2ccccc2S(=O)c2ccccc21", "5L6,10L4-thianthrene-5,5,10-trione", false],
  ]);
  it.each([
    ["CC1(C)C(C(=O)O)N2C(=O)CC2S1(=O)=O", "3,3-dimethyl-4,4,7-trioxo-4\u03bb6-thia-1-azabicyclo[3.2.0]heptane-2-carboxylic acid"],
    ["O=S1(=O)CC2CC2C1", "3\u03bb6-thiabicyclo[3.1.0]hexane-3,3-dione"],
  ])("%s, a small ring beside it, is %s (P-23.3.1)", (smiles, name) => {
    expect(writeName(smilesInput(smiles) as never)).toMatchObject({ name });
    expect(read(name)).toEqual([key(smiles)]);
  });
  // (eight atoms with double bonds and no hydrogen of its own, so that the C=O decides the numbers: P-14.4 (c))
  it("counts the sulfur among the atoms with double bonds when it numbers the ring", () =>
    expect(writeName(smilesInput("O=S1(=O)CCC=CC(=O)C=C1") as never)).toMatchObject({ name: "7,8-dihydro-1\u03bb6-thiocine-1,1,4-trione", preferred: true }));
});

describe("phosphorus with O or S in a ring (P-65.6.3.5.4, P-25.6)", () => {
  // (a ring's =S is not said to be preferred: no example shows it)
  same([
    ["O=P1OCCCCO1", "1,3,2L5-dioxaphosphepan-2-one", true],
    ["O=P1(O)OCCCO1", "2-hydroxy-1,3,2L5-dioxaphosphinan-2-one", true],
    ["COP1(=O)OCc2ccccc2O1", "2-methoxy-2H,4H-1,3,2L5-benzodioxaphosphinin-2-one", true],
    ["COP1(=S)OCc2ccccc2O1", "2-methoxy-2H,4H-1,3,2L5-benzodioxaphosphinine-2-thione", false],
    ["O=C(O)CCP1(=O)CCc2ccccc21", "3-(1-oxo-2,3-dihydro-1H-1L5-phosphindol-1-yl)propanoic acid", false],
  ]);
});

describe("boron, silicon and phosphorus beside benzene and nitrogen (P-25.2.2.4, P-25.3.2.4)", () => {
  same([
    ["c1ccc2c(c1)OB(c1ccccc1)O2", "2-phenyl-2H-1,3,2-benzodioxaborole", true],
    ["C[Si]1(C)OCc2ccccc21", "1,1-dimethyl-1,3-dihydro-2,1-benzoxasilole", true],
    // (the ring with nitrogen is the last part, whatever the other holds)
    ["CP1C=Cc2ncccc21", "1-methyl-1H-phospholo[3,2-b]pyridine", false],
    ["C[Si]1(C)C=Cc2ncccc21", "1,1-dimethyl-1H-silolo[3,2-b]pyridine", false],
  ]);
});

describe("two oxides on nitrogens that are alike without them have the lowest places together (P-14.4), however the ring is drawn", () => {
  it.each([
    ["pyrazino[2,3-b]pyrazine 1,5-dioxide", "c1cnc2c([n+]1[O-])ncc[n+]2[O-]", "n1c2[n+]([O-])ccnc2[n+]([O-])cc1", "[O-][n+]1ccnc2[n+]([O-])ccnc12"],
    ["pyrazino[2,3-b]pyrazine 1,4-dioxide", "c1cnc2c(n1)[n+]([O-])cc[n+]2[O-]", "[O-][n+]1cc[n+]([O-])c2nccnc12"],
    ["1,2,4,5-tetrazine 1,5-dioxide", "c1n[n+]([O-])c[n+]([O-])n1", "[O-][n+]1ncn[n+]([O-])c1"],
    ["1,2,4,5-tetrazine 1,4-dioxide", "n1c[n+]([O-])nc[n+]1[O-]", "c1[n+]([O-])nc[n+]([O-])n1"],
  ])("%s", (name, ...drawn) => {
    for (const smiles of drawn) expect([smiles, writeName(smilesInput(smiles) as never)]).toMatchObject([smiles, { name, preferred: false }]);
    expect(read(name)).toContain(key(drawn[0]));
  });
});
