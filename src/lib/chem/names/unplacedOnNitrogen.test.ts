import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles) as never).text;
const ways = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
/** Every way the name can be meant, in their order, each written by hand. */
const all = (rows: [name: string, ...smiles: string[]][]) => it.each(rows)("%s", (name, ...smiles) => expect(ways(name)).toEqual(smiles.filter((s) => typeof s === "string").map(id)));
/** The first way, and how many there are. */
const first = (rows: [name: string, smiles: string, n: number][]) => it.each(rows)("%s", (name, smiles, n) => {
  expect(ways(name)[0]).toBe(id(smiles));
  expect(ways(name)).toHaveLength(n);
});

// P-14.3.4.4 leaves a place out only where no isomer can come of it: these follow general use, and the places of the ring come after
describe("an acyl or sulfonyl group without a place is on the amino group first, then on a hydroxy group, then on carbon", () => {
  all([
    ["acetyl-4-aminobenzoic acid", "CC(=O)Nc1ccc(cc1)C(=O)O", "CC(=O)c1cc(N)ccc1C(=O)O", "CC(=O)c1cc(ccc1N)C(=O)O"],
    ["benzoyl-4-aminophenol", "O=C(c1ccccc1)Nc1ccc(O)cc1", "O=C(c1ccccc1)Oc1ccc(N)cc1", "O=C(c1ccccc1)c1cc(N)ccc1O", "O=C(c1ccccc1)c1cc(O)ccc1N"],
    ["acetyl-2-aminothiazole", "CC(=O)Nc1nccs1", "CC(=O)c1csc(N)n1", "CC(=O)c1cnc(N)s1"],
    ["acetyl-aminoacetaldehyde", "CC(=O)NCC=O", "CC(=O)C(N)C=O"],
  ]);
  first([
    ["tosyl-4-aminobenzoic acid", "Cc1ccc(cc1)S(=O)(=O)Nc1ccc(cc1)C(=O)O", 3],
    ["4-nitrobenzoyl-4-aminobenzoic acid", "O=C(Nc1ccc(cc1)C(=O)O)c1ccc(cc1)[N+](=O)[O-]", 3],
    ["acetyl-p-aminobenzoic acid", "CC(=O)Nc1ccc(cc1)C(=O)O", 3],
    ["methyl acetyl-4-aminobenzoate", "COC(=O)c1ccc(cc1)NC(C)=O", 3],
    ["tosyl-4-bromoaniline", "Cc1ccc(cc1)S(=O)(=O)Nc1ccc(Br)cc1", 3],
    ["acetyl-5-aminosalicylic acid", "CC(=O)Nc1ccc(O)c(c1)C(=O)O", 2],
    ["acetyl-4-nitrophenylhydrazine", "CC(=O)NNc1ccc(cc1)[N+](=O)[O-]", 2],
  ]);
  describe("a ring's nitrogen that holds no double bond comes before its carbons", () => first([["acetyl-4-piperidone", "CC(=O)N1CCC(=O)CC1", 3], ["benzyl-4-piperidone", "O=C1CCN(CC1)Cc1ccccc1", 3]]));
});

describe("without an amine it is on the hydroxy group first", () => first([
  ["acetyl-2-naphthol", "CC(=O)Oc1ccc2ccccc2c1", 8],
  ["benzoyl-4-nitrophenol", "O=C(Oc1ccc(cc1)[N+](=O)[O-])c1ccccc1", 3],
]));

describe("a protecting group's short name is on nitrogen or oxygen only", () => all([
  ["Boc-4-aminobenzoic acid", "CC(C)(C)OC(=O)Nc1ccc(cc1)C(=O)O"],
  ["Boc-12-aminododecanoic acid", "CC(C)(C)OC(=O)NCCCCCCCCCCCC(=O)O"],
  ["Cbz-2-aminoethanol", "OCCNC(=O)OCc1ccccc1", "NCCOC(=O)OCc1ccccc1"],
  ["Boc-3-aminopyrrolidine", "CC(C)(C)OC(=O)N1CCC(N)C1", "CC(C)(C)OC(=O)NC1CCNC1"],
  ["Boc-aminooxyacetic acid", "CC(C)(C)OC(=O)NOCC(=O)O"],
  ["Fmoc-4-piperidone", "O=C1CCN(CC1)C(=O)OCC1c2ccccc2-c2ccccc12"],
  ["4-Boc-aminopiperidine", "CC(C)(C)OC(=O)NC1CCNCC1"],
  ["4-(Boc-aminomethyl)benzoic acid", "CC(C)(C)OC(=O)NCc1ccc(cc1)C(=O)O"],
]));

it("where there are more than eight places none is offered, and the place is asked for", () => {
  expect(ways("acetyl-2-aminofluorene")).toMatch(/does not say where "acetyl" is .* number of its place/);
  expect(ways("N-acetyl-2-aminofluorene")).toEqual([id("CC(=O)Nc1ccc2-c3ccccc3Cc2c1")]);
});

describe("N, O or S before a compound whose group is a prefix", () => all([
  ["N-acetyl-p-aminophenol", "CC(=O)Nc1ccc(O)cc1"],
  ["N-methyl-2-aminopyridine", "CNc1ccccn1"],
  ["N,N-dimethyl-4-aminobenzaldehyde", "CN(C)c1ccc(C=O)cc1"],
  ["N,N-di-n-butyl-4-aminobenzaldehyde", "CCCCN(CCCC)c1ccc(C=O)cc1"],
  ["methyl N-acetyl-4-aminobenzoate", "COC(=O)c1ccc(cc1)NC(C)=O"],
  ["O-methyl-4-hydroxybenzoic acid", "COc1ccc(cc1)C(=O)O"],
  ["S-methyl-4-mercaptobenzoic acid", "CSc1ccc(cc1)C(=O)O"],
  // (a ring's nitrogen has a number by P-62.2.4.1.2, so that the letter may be either)
  ["N-Boc-4-aminopiperidine", "CC(C)(C)OC(=O)N1CCC(N)CC1", "CC(C)(C)OC(=O)NC1CCNCC1"],
  // (an acyl group is not put on an amide where there is an amine)
  ["N-acetyl-4-aminobenzamide", "CC(=O)NC(=O)c1ccc(N)cc1"],
  ["N-Boc-4-aminobenzamide", "CC(C)(C)OC(=O)Nc1ccc(cc1)C(N)=O", "CC(C)(C)OC(=O)NC(=O)c1ccc(N)cc1"],
  ["N-methyl-4-aminobenzamide", "CNC(=O)c1ccc(N)cc1"],
  ["N-Boc-(S)-3-aminopyrrolidine", "CC(C)(C)OC(=O)N1CC[C@H](N)C1", "CC(C)(C)OC(=O)N[C@H]1CCNC1"],
]));

describe("what says its places by itself stays as it was", () => {
  // (a letter for the group's own place is settled before N is asked for: the amide's nitrogen stays among the two)
  first([["N-(beta-naphthyl)-L-serinamide", "N[C@@H](CO)C(=O)Nc1ccc2ccccc2c1", 2], ["(R,R)-4-dodecyl-2,6-dimethylmorpholine", "CCCCCCCCCCCCN1C[C@@H](C)O[C@H](C)C1", 1]]);
  all([
    ["glycyl-4-aminobenzoic acid", "NCC(=O)Nc1ccc(cc1)C(=O)O"],
    ["ethyl-4-aminobenzoate", "CCOC(=O)c1ccc(N)cc1"],
    ["1-acetyl-4-aminopiperidine", "CC(=O)N1CCC(N)CC1"],
  ]);
  // (an alkyl group is as well on the ring: the places of the ring first, and then the nitrogen)
  all([["methyl-4-aminophenol", "Cc1cc(N)ccc1O", "Cc1cc(O)ccc1N", "CNc1ccc(O)cc1"]]);
});
