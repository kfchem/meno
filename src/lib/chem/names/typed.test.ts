import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(smilesInput(smiles)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).sort();
};
/** A name, and every structure it is read as: each written by hand before the program was asked. */
const reads = (rows: [name: string, ...smiles: string[]][]) => it.each(rows)("%s", (name, ...smiles) => expect(read(name)).toEqual(smiles.map(key).sort()));
const refuses = (rows: [name: string, said: RegExp][]) => it.each(rows)("refuses %s", (name, said) => expect(read(name)).toMatch(said));

describe("R or S without a place beside the hand of an amino acid (P-103.1.3.1)", () => {
  reads([
    ["(S)-L-alanine", "C[C@H](N)C(=O)O"],
    ["(R)-D-serine", "OC[C@@H](N)C(=O)O"],
    // (sulfur comes before oxygen: the L acid is R)
    ["(R)-L-cysteine", "SC[C@H](N)C(=O)O"],
    ["(R)-N-acetyl-L-cysteine", "SC[C@H](NC(C)=O)C(=O)O"],
  ]);
  refuses([
    ["(R)-L-alanine", /"L"/],
    ["(R)-L-serine", /"L"/],
    ["(S)-L-cysteine", /"L"/],
    ["(S)-D-alanine", /"D"/],
  ]);
});

describe("thiophenol and its kin, with their anions", () => {
  reads([
    ["sodium thiophenolate", "[Na+].[S-]c1ccccc1"],
    ["sodium thiophenoxide", "[Na+].[S-]c1ccccc1"],
    ["sodium 4-methylthiophenolate", "[Na+].[S-]c1ccc(C)cc1"],
    ["potassium selenophenolate", "[K+].[Se-]c1ccccc1"],
    ["selenophenol", "[SeH]c1ccccc1"],
    ["sodium thiophene-2-olate", "[Na+].[O-]c1cccs1"],
  ]);
});

describe("phthalimide, by its ring's places and by those of phthalic acid", () => {
  reads([
    ["phthalimide", "O=C1NC(=O)c2ccccc12"],
    ["N-phenylphthalimide", "O=C1N(c3ccccc3)C(=O)c2ccccc12"],
    ["4-nitrophthalimide", "O=C1NC(=O)c2cc([N+](=O)[O-])ccc12", "O=C1NC(=O)c2c([N+](=O)[O-])cccc12"],
    ["3-nitrophthalimide", "O=C1NC(=O)c2c([N+](=O)[O-])cccc12"],
    ["5-nitrophthalimide", "O=C1NC(=O)c2cc([N+](=O)[O-])ccc12"],
  ]);
});

describe("diazoamino: three nitrogens in a row (P-68.3.1.4.2), not a diazo group on nitrogen", () => {
  reads([
    ["diazoaminobenzene", "c1ccccc1N=NNc1ccccc1"],
    ["N-methyldiazoaminobenzene", "c1ccccc1N=NN(C)c1ccccc1"],
    ["diazomethane", "C=[N+]=[N-]"],
  ]);
  refuses([["diazoamine", /carbon/]]);
});

describe("groups before amine without brackets: on the nitrogen, or on the group before it", () => {
  // (P-16.5.1.1 puts a group on a group in brackets, which leaves the nitrogen for both here; the words are in use for the other as well)
  reads([
    ["phenylethylamine", "c1ccccc1NCC", "NCCc1ccccc1", "NC(C)c1ccccc1"],
    ["aminoethylamine", "NNCC", "NCCN", "NC(C)N"],
    ["hydroxyethylamine", "ONCC", "NCCO", "NC(C)O"],
    ["cyclohexylmethylamine", "C1CCCCC1NC", "NCC1CCCCC1"],
    // (the group on the nitrogen of the first amino is without its brackets either way)
    ["dimethylaminoethylamine", "NCCN(C)C", "NC(C)N(C)C"],
    // (a place says it, and so does a word of alkyl groups only)
    ["2-phenylethylamine", "NCCc1ccccc1"],
    ["N-phenylethylamine", "c1ccccc1NCC"],
    ["methylethylamine", "CNCC"],
  ]);
});

describe("words of several compounds, joined", () => {
  reads([
    ["4,4'-bitolyl", "Cc1ccc(cc1)-c1ccc(C)cc1"],
    ["3,3'-bitolyl", "Cc1cccc(c1)-c1cccc(C)c1"],
  ]);
  reads([["bitolyl", "Cc1ccc(cc1)-c1ccc(C)cc1", "Cc1cccc(c1)-c1cccc(C)c1", "Cc1ccccc1-c1ccccc1C"]]);
  refuses([["bixylenol", /not whole/]]);
});

describe("a name of many parts without brackets", () => {
  refuses([
    [`${"phenyl".repeat(7)}ethane`, /more ways than Meno tries/],
    [`methyl${"phenyl".repeat(5)}benzene`, /more ways than Meno tries/],
  ]);
  it("leaves room for the names of real mixtures", () => expect(read("pentachlorobiphenyl")).toHaveLength(46));
});

describe("hydrogen that is not said, in rings fused together (P-14.7.1)", () => {
  reads([
    ["benzotriazole", "c1ccc2[nH]nnc2c1", "C1=CC2=NNN=C2C=C1"],
    ["2-aminobenzimidazole", "Nc1nc2ccccc2[nH]1"],
    ["4H-benzotriazole", "C1C=CC=C2N=NN=C12"],
  ]);
});

describe("words that say no one compound", () => {
  refuses([
    ["amine", /does not say one compound/],
    ["sulfourea", /does not say one compound/],
    ["thionine", /does not say one compound/],
  ]);
  reads([["1H-azonine", "N1C=CC=CC=CC=C1"]]);
});

describe("more words of every day, read only", () => {
  reads([
    ["isobutene", "CC(C)=C"],
    ["p-terphenyl", "c1ccccc1-c1ccc(cc1)-c1ccccc1"],
    ["methylene chloride", "ClCCl"],
    ["ethylene dichloride", "ClCCCl"],
    ["trichloroethylene", "ClC=C(Cl)Cl"],
    ["ethyl ether", "CCOCC"],
    ["t-butanol", "CC(C)(C)O"],
    ["4-tert-butylcatechol", "CC(C)(C)c1ccc(O)c(O)c1"],
    ["anthraquinone", "O=C1c2ccccc2C(=O)c2ccccc12"],
    ["2-methylanthraquinone", "O=C1c2ccccc2C(=O)c2cc(C)ccc12"],
    ["tosyl chloride", "Cc1ccc(cc1)S(=O)(=O)Cl"],
    ["p-toluic acid", "Cc1ccc(cc1)C(=O)O"],
    ["methyl o-anisate", "COC(=O)c1ccccc1OC"],
    ["6-hydroxy-2-naphthoic acid", "OC(=O)c1ccc2cc(O)ccc2c1"],
    ["4-bromo-1-naphthoic acid", "OC(=O)c1ccc(Br)c2ccccc12"],
    ["sodium hydride", "[Na+].[H-]"],
    ["sodium dodecyl sulfate", "[Na+].CCCCCCCCCCCCOS(=O)(=O)[O-]"],
  ]);
});
