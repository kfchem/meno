import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(smilesInput(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Names made by the rules, each with a structure worked out by hand: every reading, in their order. */
const NAMES: [rule: string, name: string, ...smiles: string[]][] = [
  // =N-O-R is one group, and what stands before "imino" with its oxygen is never beside it
  ["P-68.3.1.1.2", "4-methoxyiminobut-2-enamide", "CON=CC=CC(N)=O"],
  ["P-68.3.1.1.2", "2-hydroxyiminopropanoic acid", "CC(=NO)C(=O)O"],
  ["P-68.3.1.1.2", "(2E,4E)-4-ethoxyiminobut-2-enoic acid", "CCO/N=C/C=C/C(=O)O"],
  // the signs before "-oyloxy" and "-oylamino" are the chain's
  ["P-91.2.1.1", "2-[(5Z)-dodec-5-enoyloxy]ethan-1-ol", "OCCOC(=O)CCC/C=C\\CCCCCC"],
  ["P-91.2.1.1", "3-[(5E)-dodec-5-enoylamino]propan-1-ol", "OCCCNC(=O)CCC/C=C/CCCCCC"],
  // one group on sulfuric or phosphoric acid and no hydrogen said: by the rule the anion, in general use the acid
  ["P-67.1.3.2", "cyclopentyl sulfate", "O=S(=O)([O-])OC1CCCC1", "O=S(=O)(O)OC1CCCC1"],
  ["P-67.1.3.2", "cyclopentyl phosphate", "O=P([O-])([O-])OC1CCCC1", "O=P(O)(O)OC1CCCC1"],
  ["P-67.1.3.2", "cyclopentyl dihydrogen phosphate", "O=P(O)(O)OC1CCCC1"],
  ["P-67.1.3.2", "cyclopentyl trihydrogen diphosphate", "O=P(O)(O)OP(=O)(O)OC1CCCC1"],
  ["P-67.1.3.2", "butane-1,4-diyl bis(hydrogen sulfate)", "O=S(=O)(O)OCCCCOS(=O)(=O)O"],
  ["P-67.1.3.2", "butane-1,4-diyl bis(dihydrogen phosphate)", "O=P(O)(O)OCCCCOP(=O)(O)O"],
  ["P-67.1.3.2", "(2R)-3-chloro-2-hydroxypropyl hydrogen sulfate", "O[C@@H](CCl)COS(=O)(=O)O"],
  ["P-67.1.3.2", "4-ethylphenol hydrogen sulfate", "CCc1ccc(OS(=O)(=O)O)cc1"],
  ["P-67.1.3.2", "butane-1,4-diol bis(dihydrogen phosphate)", "O=P(O)(O)OCCCCOP(=O)(O)O"],
  ["P-91.2.1.1", "(2R)-3-chloropropane-1,2-diyl diacetate", "CC(=O)OC[C@H](CCl)OC(C)=O"],
  ["P-67.1.2.4.1.1", "cyclopentylsulfamic acid", "O=S(=O)(O)NC1CCCC1"],
  ["P-67.1.3.2", "phenyl N,N-dimethylsulfamate", "CN(C)S(=O)(=O)Oc1ccccc1"],
  ["P-67.1.2.6.1", "N,N'-dimethylsulfuric diamide", "CNS(=O)(=O)NC"],
  // S or O by its letter
  ["P-65.1.5.1", "butanethioic S-acid", "CCCC(=O)S"],
  ["P-65.1.5.1", "butanethioic O-acid", "CCCC(O)=S"],
  ["P-65.1.5.1", "butanethioic acid", "CCCC(=O)S", "CCCC(O)=S"],
  ["P-65.1.5.1", "cyclopentanecarbodithioic acid", "SC(=S)C1CCCC1"],
  ["P-65.1.5.1", "pentanedithioic acid", "CCCCC(=S)S"],
  // (the two S of one group, in brackets, P-13.2.2.2: without them it would be two groups)
  ["P-13.2.2.2", "pentane(dithioic acid)", "CCCCC(=S)S"],
  ["P-65.1.5.1", "3-chloroprop-2-ene(dithioic acid)", "ClC=CC(=S)S"],
  ["P-65.6.3.3.7.1", "propyl butane(dithioate)", "CCCC(=S)SCCC"],
  ["P-65.1.5.1", "pentanebis(thioic acid)", "O=C(S)CCCC(=O)S", "OC(=S)CCCC(O)=S"],
  ["P-65.6.3.3.7.1", "S-propyl butanethioate", "CCCC(=O)SCCC"],
  ["P-65.6.3.3.7.1", "O-propyl butanethioate", "CCCC(=S)OCCC"],
  ["P-65.6.3.3.7.1", "propyl butanedithioate", "CCCC(=S)SCCC"],
  ["P-65.6.3.3.7.1", "S-phenyl cyclopentanecarbothioate", "O=C(Sc1ccccc1)C1CCCC1"],
  ["P-65.6.3.3.7.1", "S-ethyl propane-1-sulfonothioate", "CCCS(=O)(=O)SCC"],
  ["P-65.6.3.3.7.2.1", "O-ethyl S-propyl carbonodithioate", "CCOC(=S)SCCC"],
  ["P-65.6.3.3.7.2.1", "S-ethyl diethylcarbamothioate", "CCSC(=O)N(CC)CC"],
  ["P-65.6.3.3.7.2.1", "O-ethyl diethylcarbamothioate", "CCOC(=S)N(CC)CC"],
  ["P-65.6.2.1", "ethylcarbamodithioate", "CCNC(=S)[S-]"],
  ["P-67.1.3.2", "O,O-diethyl S-propyl phosphorodithioate", "CCCSP(=S)(OCC)OCC"],
  ["P-67.1.3.2", "O-ethyl S,S-dipropyl phosphorodithioate", "CCCSP(=O)(OCC)SCCC"],
  ["P-67.1.3.2", "S-benzyl O,O-diethyl phosphorothioate", "CCOP(=O)(OCC)SCc1ccccc1"],
  ["P-67.1.3.2", "O-ethyl O-phenyl methylphosphonothioate", "CCOP(C)(=S)Oc1ccccc1"],
  ["P-67.1.4.1.1.4", "2-[(diethoxyphosphorothioyl)sulfanyl]ethan-1-ol", "CCOP(=S)(OCC)SCCO"],
  // the hydrazides that keep a name, and the suffix with its "e" before it
  ["P-66.3.1.2.1", "4-ethylbenzohydrazide", "CCc1ccc(C(=O)NN)cc1"],
  ["P-66.3.1.2.1", "N'-phenylacetohydrazide", "CC(=O)NNc1ccccc1"],
  ["P-66.3.1.2.1", "formohydrazide", "NNC=O"],
  ["P-66.3.1.2.3", "isonicotinohydrazide", "NNC(=O)c1ccncc1"],
  ["P-66.3.1.1", "4-chlorobutanehydrazide", "NNC(=O)CCCCl"],
  // glycerol, its carbons numbered in space: the groups of esters and ethers are on its oxygens
  ["P-107.3.2", "sn-glycerol 3-phosphate", "OC[C@@H](O)COP(=O)(O)O"],
  ["P-107.3.2", "sn-glycerol 1-phosphate", "OC[C@H](O)COP(=O)(O)O"],
  ["P-107.3.2", "1,2-dibutanoyl-sn-glycerol", "CCCC(=O)OC[C@H](CO)OC(=O)CCC"],
  ["P-107.3.2", "2,3-dibutanoyl-sn-glycerol", "CCCC(=O)OC[C@@H](CO)OC(=O)CCC"],
  ["P-107.3.2", "1,3-dibutanoyl-sn-glycerol", "CCCC(=O)OCC(O)COC(=O)CCC"],
  ["P-107.4.2", "3-O-benzyl-1,2-di-O-butanoyl-sn-glycerol", "CCCC(=O)OC[C@H](COCc1ccccc1)OC(=O)CCC"],
  ["P-107.3.3", "1,2-di(butanoyl)-sn-glycero-3-phospho-L-serine", "CCCC(=O)OC[C@H](COP(=O)(O)OC[C@H](N)C(=O)O)OC(=O)CCC"],
  ["P-107.3.4", "1-acetyl-2-[(5Z)-dodec-5-enoyl]-sn-glycero-3-phosphocholine", "CC(=O)OC[C@H](COP(=O)([O-])OCC[N+](C)(C)C)OC(=O)CCC/C=C\\CCCCCC"],
  ["P-107.2", "1-O-benzylglycerol", "OCC(O)COCc1ccccc1"],
  ["P-107.2", "2-butanoylglycerol", "CCCC(=O)OC(CO)CO"],
  ["P-65.1.1.2.1", "1-myristoyl-2-oleoyl-sn-glycerol", "CCCCCCCCCCCCCC(=O)OC[C@H](CO)OC(=O)CCCCCCC/C=C\\CCCCCCCC"],
];

describe("esters of sulfuric, phosphoric and thio acids, oximes as groups, and glycerol", () => {
  it.each(NAMES)("%s: %s", (_rule, name, ...smiles) => expect(read(name)).toEqual(smiles.map(key)));

  it("reads a sulfate named after its alcohol as the acid first", () => expect((read("cholesterol sulfate") as string[])[0]).toBe((read("cholest-5-en-3beta-yl hydrogen sulfate") as string[])[0]));

  it.each(["(E)-4-methoxyiminobut-2-enamide", "(E)-4-phenyliminobut-2-enamide"])("does not give a less likely structure for %s, whose E could stand at two bonds of the one meant", (name) =>
    expect(read(name)).toBe("E is given without a place, and it could stand at several."));

  it.each(["1,2-dibutanoyl-sn-glycerol|(2S)-2,3-bis(butanoyloxy)propan-1-ol", "sn-glycerol 3-phosphate|(2R)-2,3-dihydroxypropyl dihydrogen phosphate"])(
    "reads the two names of one compound alike: %s", (two) => {
      const [a, b] = two.split("|");
      expect(read(a)).toEqual(read(b));
    });

  // (the letter is missing; a halogen on oxygen; an ether or a group on carbon; a salt or an ester; which hydroxy group)
  it.each(["propyl butanethioate", "1-chloro-sn-glycerol", "2-methylglycerol", "2-aminoethanol sulfate", "butane-1,4-diol sulfate"])("refuses %s", (name) => expect(typeof read(name)).toBe("string"));
});

// (P-31.1.4: the free valence of a plain chain or ring has the lowest number; an acid with one group has no place for its ester, P-65.6.3.3.2)
describe("the place before an ester's group is the group's own", () => {
  const first = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };
  const same = (smiles: string) => [identity(smilesInput(smiles) as never).text];
  it.each([
    ["2-propyl acetate", "CC(C)OC(C)=O"],
    ["2-butyl propionate", "CCC(C)OC(=O)CC"],
    ["3-pentyl benzoate", "CCC(CC)OC(=O)c1ccccc1"],
    ["1-butyl acetate", "CCCCOC(C)=O"],
    ["1-ethyl acetate", "CCOC(C)=O"],
    ["1-methyl 2-ethyl phthalate", "COC(=O)c1ccccc1C(=O)OCC"],
  ])("%s", (name, smiles) => expect(first(name)).toEqual(same(smiles)));
  it.each(["2-ethyl acetate", "2-methyl acetate", "3-butyl acetate", "3-propyl benzoate", "2-ethyl butyrate", "3-cyclohexyl acetate", "2-phenyl acetate"])("%s is refused: the group has no such place", (name) => expect(readName(name)).toHaveProperty("stopped"));
});
