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

describe("a mercapto group takes it before a hydroxy group and after an amine", () => {
  first([
    ["acetyl-3-mercaptopropionic acid", "CC(=O)SCCC(O)=O", 3],
    ["trityl-3-mercaptopropionic acid", "OC(=O)CCSC(c1ccccc1)(c1ccccc1)c1ccccc1", 3],
    ["acetyl-4-mercaptophenol", "CC(=O)Sc1ccc(O)cc1", 4],
  ]);
  all([["Boc-2-aminoethanethiol", "CC(C)(C)OC(=O)NCCS", "CC(C)(C)OC(=O)SCCN"]]);
});

describe("a short name before any compound with N, S or O is on one of them, whether it has a letter or not", () => all([
  ["Boc-phenol", "CC(C)(C)OC(=O)Oc1ccccc1"],
  ["Boc-pyrrole", "CC(C)(C)OC(=O)n1cccc1"],
  ["Boc-piperidin-4-amine", "CC(C)(C)OC(=O)N1CCC(N)CC1", "CC(C)(C)OC(=O)NC1CCNCC1"],
  ["N-Boc-piperidin-4-amine", "CC(C)(C)OC(=O)NC1CCNCC1", "CC(C)(C)OC(=O)N1CCC(N)CC1"],
  ["N-Boc-4-aminobenzylamine", "CC(C)(C)OC(=O)NCc1ccc(N)cc1", "CC(C)(C)OC(=O)Nc1ccc(CN)cc1"],
  ["4-Boc-amino-1-butanol", "CC(C)(C)OC(=O)NCCCCO"],
  // (an amino acid's letter is its own nitrogen's, P-103.2.1)
  ["N-Boc-4-amino-L-phenylalanine", "CC(C)(C)OC(=O)N[C@@H](Cc1ccc(N)cc1)C(O)=O"],
]));

describe("two groups without a place are on the amine, or on the amine and the hydroxy group", () => {
  first([
    ["dimethyl-4-aminobenzaldehyde", "CN(C)c1ccc(C=O)cc1", 5],
    ["dimethyl-4-aminobenzoate", "CN(C)c1ccc(cc1)C([O-])=O", 5],
    ["dibenzyl-4-aminobenzoic acid", "OC(=O)c1ccc(cc1)N(Cc1ccccc1)Cc1ccccc1", 5],
    ["diacetyl-4-aminophenol", "CC(=O)Nc1ccc(OC(C)=O)cc1", 6],
  ]);
  all([
    ["di-Boc-4-aminopyridine", "CC(C)(C)OC(=O)N(C(=O)OC(C)(C)C)c1ccncc1"],
    ["dimethyl-2-aminoterephthalate", "COC(=O)c1ccc(C(=O)OC)c(N)c1"],
  ]);
});

describe("N before a hydrazide is the nitrogen beside the C=O (P-66.3.3.1), and an acyl group is offered on the outer one after it", () => all([
  ["N-acetylbenzohydrazide", "CC(=O)N(N)C(=O)c1ccccc1", "CC(=O)NNC(=O)c1ccccc1"],
  ["N-acetyl-4-aminobenzohydrazide", "CC(=O)N(N)C(=O)c1ccc(N)cc1", "CC(=O)NNC(=O)c1ccc(N)cc1", "CC(=O)Nc1ccc(cc1)C(=O)NN"],
]));

describe("an alkyl group beside a nitro group or on a sulfonamide", () => all([
  ["methyl-2-amino-5-nitropyridine", "Cc1cc(cnc1N)[N+](=O)[O-]", "Cc1cc(N)ncc1[N+](=O)[O-]", "Cc1nc(N)ccc1[N+](=O)[O-]", "CNc1ccc(cn1)[N+](=O)[O-]"],
  ["isopropyl-4-aminobenzenesulfonamide", "CC(C)c1cc(N)ccc1S(N)(=O)=O", "CC(C)c1cc(ccc1N)S(N)(=O)=O", "CC(C)Nc1ccc(cc1)S(N)(=O)=O", "CC(C)NS(=O)(=O)c1ccc(N)cc1"],
]));

describe("N before an alkyl group that has isomers and an ester's word is the n of that group as well", () => all([
  ["N-butyl-4-aminobenzoate", "CCCCOC(=O)c1ccc(N)cc1", "CCCCNc1ccc(cc1)C([O-])=O"],
  ["N-methyl-4-aminobenzoate", "CNc1ccc(cc1)C([O-])=O"],
]));

describe("three groups and the silicon they are on are one group before a parent without a place", () => {
  all([["trimethylsilylbenzene", "C[Si](C)(C)c1ccccc1"], ["tributylstannylbenzene", "CCCC[Sn](CCCC)(CCCC)c1ccccc1"], ["trimethylsilyloxybenzene", "C[Si](C)(C)Oc1ccccc1"]]);
  first([["trimethylsilylimidazole", "C[Si](C)(C)n1ccnc1", 4], ["trimethylsilyl-L-alanine", "C[C@H](N[Si](C)(C)C)C(O)=O", 3]]);
});

it("where there are more than eight places none is offered, and the place is asked for", () => {
  expect(ways("acetyl-2-aminofluorene")).toMatch(/does not say where "acetyl" is .* number of its place/);
  expect(ways("cyclohexyl-3-aminopropanesulfonic acid")).toMatch(/does not say where "cyclohexyl" is/);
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
  // (and of an acylamino prefix)
  ["N-methyl-N-nitroso-4-aminobenzoic acid", "CN(N=O)c1ccc(cc1)C(O)=O"],
  ["N-hydroxy-2-acetamidofluorene", "CC(=O)N(O)c1ccc2-c3ccccc3Cc2c1"],
  ["N-methyl-4-acetamidobenzoic acid", "CC(=O)N(C)c1ccc(cc1)C(O)=O"],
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
