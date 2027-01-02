import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles) as never).text;
/** Every structure a name is read as, the first one first. */
const read = (name: string) => { const r = readName(name); return "stopped" in r ? [] : r.readings.map((x) => x.identity); };
const is = (rows: readonly (readonly [string, ...string[]])[]) => it.each(rows.map(([n, ...s]) => [n, s] as const))("%s", (name, smiles) => expect(read(name)).toEqual(smiles.map(id)));
const refused = (names: readonly string[]) => it.each(names)("not read: %s", (name) => expect(read(name)).toEqual([]));

describe("amides and hydrazides with another atom for an =O (P-66.1.4.1.1, P-66.3.4, P-66.1.1.2)", () => {
  is([
    ["butaneselenoamide", "CCCC(=[Se])N"],
    ["cyclobutanecarboselenoamide", "C1CCC1C(=[Se])N"],
    ["butanethiohydrazide", "CCCC(=S)NN"],
    ["cyclobutanecarbothiohydrazide", "C1CCC1C(=S)NN"],
    ["ethaneseleninamide", "CC[Se](=O)N"],
    ["propane-2-selenonamide", "CC(C)[Se](=O)(=O)N"],
    ["ethanesulfonothioamide", "CCS(=O)(=S)N"],
    ["ethanesulfonodithioamide", "CCS(=S)(=S)N"],
    ["ethanesulfinohydrazide", "CCS(=O)NN"],
  ]);
});

describe("amidines, amidrazones and hydrazidines, and their nitrogens (P-66.4.1.1, P-66.4.1.4.1, P-66.4.2.1, P-66.4.3.1)", () => {
  is([
    ["ethanesulfonimidamide", "CCS(=O)(=N)N"],
    ["N'-methylethanesulfonimidamide", "CCS(=O)(=NC)N"],
    ["ethanesulfonodiimidamide", "CCS(=N)(=N)N"],
    ["butanehydrazonamide", "CCCC(N)=NN"],
    ["N'-ethylbutanehydrazonamide", "CCCC(N)=NNCC"],
    ["butanimidohydrazide", "CCCC(=N)NN"],
    // (N is the nitrogen by the carbon, N' the outer one, and N'' that of the double bond)
    ["N-methylbutanimidohydrazide", "CCCC(=N)N(C)N"],
    ["N'-methylbutanimidohydrazide", "CCCC(=N)NNC"],
    ["N''-methylbutanimidohydrazide", "CCCC(=NC)NN"],
    ["cyclobutanecarbohydrazonohydrazide", "C1CCC1C(=NN)NN"],
    ["N''-methylcyclobutanecarbohydrazonohydrazide", "C1CCC1C(=NNC)NN"],
    // (two on one carbon: the second's are N''', N'''' and N''''')
    ["N'1,N''''1-diethylcyclobutane-1,1-dicarboximidohydrazide", "C1CCC1(C(=N)NNCC)C(=N)NNCC"],
    ["N'1,N'1-diethyl-N'''1-methylcyclobutane-1,1-dicarboximidohydrazide", "C1CCC1(C(=N)NN(CC)CC)C(=N)N(C)N"],
  ]);
});

describe("the same as groups, held by the amide's nitrogen or the hydrazide's outer one (P-66.1.1.4.3, P-66.3.2.3)", () => {
  is([
    ["4-(propanethioamido)benzoic acid", "CCC(=S)Nc1ccc(cc1)C(=O)O"],
    ["3-propanimidamidobenzoic acid", "CCC(=N)Nc1cccc(c1)C(=O)O"],
    ["3-(N'-methylpropanimidamido)benzoic acid", "CCC(=NC)Nc1cccc(c1)C(=O)O"],
    ["4-(propanehydrazido)benzoic acid", "CCC(=O)NNc1ccc(cc1)C(=O)O"],
    ["4-(N-methylpropanehydrazido)benzoic acid", "CCC(=O)N(C)Nc1ccc(cc1)C(=O)O"],
    ["3-acetohydrazidobenzoic acid", "CC(=O)NNc1cccc(c1)C(=O)O"],
    ["3-benzohydrazidopropanoic acid", "c1ccccc1C(=O)NNCCC(=O)O"],
    ["3-(ethanesulfinimidamido)benzoic acid", "CCS(=N)Nc1cccc(c1)C(=O)O"],
    ["4-carbamohydrazonoylbenzoic acid", "NC(=NN)c1ccc(cc1)C(=O)O"],
  ]);
  // (the group can be on the carbon or on either nitrogen)
  refused(["3-(methylformohydrazido)propanoic acid"]);
});

describe("amides of cyanic acid and of chains of carbonic acids (P-66.1.6.2, P-66.1.6.3, P-66.1.6.1.4, P-66.4.1.2.2, P-66.3.5.2)", () => {
  is([
    ["ethyl(methyl)cyanamide", "CCN(C)C#N"],
    ["N1-ethyldicarbonic diamide", "CCNC(=O)OC(=O)N"],
    ["N1-ethyl-2-imidodicarbonic diamide", "CCNC(=O)NC(=O)N"],
    ["N1-ethyl-1-thiodicarbonic diamide", "CCNC(=S)OC(=O)N"],
    ["N3-ethyl-1-thiodicarbonic diamide", "NC(=S)OC(=O)NCC"],
    ["N1-ethyl-2-imido-3-thiodicarbonic diamide", "CCNC(=O)NC(=S)N"],
    ["N'1-methylimidodicarbonimidic diamide", "CN=C(N)NC(=N)N"],
    ["2-thiodicarbonic dihydrazide", "NNC(=O)SC(=O)NN"],
  ]);
  // (one prefix without its place where there are two it can be at; a place that the chain has not)
  refused(["imidotricarbonic diamide", "7-thiodicarbonic diamide"]);
});

describe("aldehydes, ketones and alcohols with Se for O (P-66.6.3, P-64.6.1, P-63.1.5)", () => {
  is([
    ["butaneselenal", "CCCC=[Se]"],
    ["cyclobutanecarbothialdehyde", "C1CCC1C=S"],
    ["cyclobutanecarboselenaldehyde", "C1CCC1C=[Se]"],
    ["pentane-3-selenone", "CCC(=[Se])CC"],
    ["butane-2-selenol", "CC([SeH])CC"],
  ]);
});
