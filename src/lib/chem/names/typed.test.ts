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
