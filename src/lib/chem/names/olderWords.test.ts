import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const all = (rows: [string, string][]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));

describe("older and everyday words", () => {
  // (umbelliferone is 7-hydroxychromen-2-one, P-65.6.3.5.1)
  all([
    ["umbelliferyl acetate", "CC(=O)Oc1ccc2C=CC(=O)Oc2c1"],
    ["4-methylumbelliferyl acetate", "CC(=O)Oc1ccc2C(C)=CC(=O)Oc2c1"],
    ["beta-methylumbelliferyl acetate", "CC(=O)Oc1ccc2C(C)=CC(=O)Oc2c1"],
    ["4-methylumbelliferyl beta-D-glucopyranoside", "CC1=CC(=O)Oc2cc(ccc12)O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"],
  ]);
  // (the five-carbon groups, P-29.6.3)
  all([
    ["amyl acetate", "CCCCCOC(C)=O"],
    ["n-amyl alcohol", "CCCCCO"],
    ["isoamyl nitrite", "CC(C)CCON=O"],
    ["tert-amyl alcohol", "CCC(C)(C)O"],
    ["N-amylaniline", "CCCCCNc1ccccc1"],
  ]);
  // (methanol with the groups: each word before it is on the one carbon)
  all([
    ["vinyl carbinol", "C=CCO"],
    ["triphenylcarbinol", "OC(c1ccccc1)(c1ccccc1)c1ccccc1"],
    ["dimethylcarbinol", "CC(C)O"],
    ["diphenyl carbinol", "OC(c1ccccc1)c1ccccc1"],
    ["methyl ethyl carbinol", "CCC(C)O"],
    ["dimethylvinylcarbinol", "C=CC(C)(C)O"],
    ["propylamylcarbinol", "CCCCCC(O)CCC"],
    ["ethyl n-tridecyl carbinol", "CCCCCCCCCCCCCC(O)CC"],
    ["2-phenylethyl carbinol", "OCCCc1ccccc1"],
    ["(R)-phenylacetylcarbinol", "CC(=O)[C@H](O)c1ccccc1"],
  ]);
  it("does not take one group that is held twice for two", () => expect(read("diphenylene carbinol")[0]).toMatch(/^Not read/));
  // P-22.1.2: one ring of alternate double bonds; the name says nothing of how they stand
  all([
    ["[10]annulene", "C1=CC=CC=CC=CC=C1"],
    ["[18]annulene", "C1=CC=CC=CC=CC=CC=CC=CC=CC=C1"],
    ["1H-[7]annulene", "C1C=CC=CC=C1"],
    ["bromo[14]annulene", "BrC1=CC=CC=CC=CC=CC=CC=C1"],
  ]);
  all([
    ["benzocyclobutene", "C1Cc2ccccc12"],
    ["4-bromobenzocyclobutene", "C1Cc2cc(Br)ccc12"],
    ["benzocyclobutenone", "O=C1Cc2ccccc12"],
    ["N-succinimidyl acetate", "CC(=O)ON1C(=O)CCC1=O"],
    ["N-hydroxysuccinimidyl acetate", "CC(=O)ON1C(=O)CCC1=O"],
  ]);
  // P-66.4.1.2.1: from one end to the other
  all([
    ["biguanide", "NC(=N)NC(N)=N"],
    ["butylbiguanide", "CCCCNC(=N)NC(N)=N"],
    ["(4-chlorophenyl)biguanide", "Clc1ccc(cc1)NC(=N)NC(N)=N"],
    ["dimethylbiguanide", "CN(C)C(=N)NC(N)=N"],
    ["1-methyl-5-phenylbiguanide", "CNC(=N)NC(=N)Nc1ccccc1"],
    ["4-ureidobenzoic acid", "NC(=O)Nc1ccc(cc1)C(O)=O"],
    ["4-(3-methylureido)benzoic acid", "CNC(=O)Nc1ccc(cc1)C(O)=O"],
    ["5-ureidohydantoin", "NC(=O)NC1NC(=O)NC1=O"],
  ]);
  // (the acyl group of 4-{[(2-amino-4-oxo-3,4-dihydropteridin-6-yl)methyl]amino}benzoic acid, and with hydrogens on its ring)
  const GLU = "N[C@@H](CCC(=O)O)C(=O)O";
  all([
    ["pteroic acid", "OC(=O)c1ccc(cc1)NCC1=CN=C2N=C(N)NC(=O)C2=N1"],
    ["pteroyl-L-glutamic acid", `O=C(${GLU})c1ccc(cc1)NCC1=CN=C2N=C(N)NC(=O)C2=N1`],
    ["7,8-dihydrofolic acid", `O=C(${GLU})c1ccc(cc1)NCC1=NC2=C(NC1)N=C(N)NC2=O`],
    ["10-formyltetrahydrofolic acid", `O=C(${GLU})c1ccc(cc1)N(C=O)CC1CNC2=C(N1)C(=O)NC(N)=N2`],
    ["5-methyltetrahydropteroylglutamic acid", `O=C(${GLU})c1ccc(cc1)NCC1CNC2=C(N1C)C(=O)NC(N)=N2`],
  ]);
});
