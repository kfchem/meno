/** Phosphates and esters by words of general use (./table/estersApart). Each structure is worked by hand from the name. */
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings[0].identity;
};
const are = (rows: [string, string][]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toBe(identity(fromSmiles(smiles) as never).text));
const refused = (names: string[]) => it.each(names)("%s is refused", (name) => expect("stopped" in readName(name)).toBe(true));

describe("the older words of phosphoric and diphosphoric acid (P-67.2.1)", () => {
  are([
    ["triphenyl orthophosphate", "O=P(Oc1ccccc1)(Oc1ccccc1)Oc1ccccc1"],
    ["tetramethyl pyrophosphate", "COP(=O)(OC)OP(=O)(OC)OC"],
    ["hexyl tetrahydrogen triphosphate", "CCCCCCOP(=O)(O)OP(=O)(O)OP(=O)(O)O"],
    ["isopentenyl dihydrogen phosphate", "CC(=C)CCOP(=O)(O)O"],
  ]);
});

describe("the metals counted say the hydrogens left (P-65.6.2.3)", () => {
  are([
    ["monolithium phosphate", "[Li+].OP(=O)(O)[O-]"],
    ["dilithium orthophosphate", "[Li+].[Li+].OP(=O)([O-])[O-]"],
    ["lithium monohydrogen phosphate", "[Li+].[Li+].OP(=O)([O-])[O-]"],
    ["tribarium phosphate", "[Ba+2].[Ba+2].[Ba+2].[O-]P(=O)([O-])[O-].[O-]P(=O)([O-])[O-]"],
    ["monocalcium phosphate", "[Ca+2].OP(=O)(O)[O-].OP(=O)(O)[O-]"],
    ["dicalcium phosphate", "[Ca+2].OP(=O)([O-])[O-]"],
    ["lithium monofluorophosphate", "[Li+].[Li+].O=P([O-])([O-])F"],
  ]);
  // (one metal to one phosphate, or one to two: the name does not say)
  refused(["monobarium phosphate"]);
});

describe("esters of phosphoric acid and of its sulfur kin (P-67.1.3.2)", () => {
  are([
    ["monopropyl dihydrogen phosphate", "CCCOP(=O)(O)O"],
    ["dihydrogen propyl phosphate", "CCCOP(=O)(O)O"],
    ["O,O,O-tripropyl phosphate", "CCCOP(=O)(OCCC)OCCC"],
    ["O,O-dimethyl O-p-chlorophenyl phosphate", "COP(=O)(OC)Oc1ccc(Cl)cc1"],
    ["O,O-dimethyl S-(2-phenylethyl) dithiophosphate", "COP(=S)(OC)SCCc1ccccc1"],
    ["O-methyl S,S-dibutyl dithiophosphate", "COP(=O)(SCCCC)SCCCC"],
    ["S,S,S-triethyl trithiophosphate", "CCSP(=O)(SCC)SCC"],
    ["O,O-dimethyl O-(4-bromophenyl) thionophosphate", "COP(=S)(OC)Oc1ccc(Br)cc1"],
    ["diethyl p-chlorophenyl thiophosphate", "CCOP(=S)(OCC)Oc1ccc(Cl)cc1"],
    ["4-chlorophenyl dimethyl thionophosphate", "COP(=S)(OC)Oc1ccc(Cl)cc1"],
    ["O,S-diethyl amidothiophosphate", "CCOP(=O)(N)SCC"],
    ["(3,5-diphosphonooxyphenyl) dihydrogen phosphate", "OP(=O)(O)Oc1cc(OP(=O)(O)O)cc(OP(=O)(O)O)c1"],
  ]);
  // (an acid ester's mono beside one hydrogen: the ion or the acid)
  refused(["monopropyl hydrogen phosphate"]);
});

describe("esters after the hydroxy compound (P-65.6.3.3.1)", () => {
  are([
    ["3-ethylphenol methylcarbamate", "CNC(=O)Oc1cccc(CC)c1"],
    ["2-naphthol N-methylcarbamate", "CNC(=O)Oc1ccc2ccccc2c1"],
    ["quinolin-8-ol methylcarbamate", "CNC(=O)Oc1cccc2cccnc12"],
    ["ethylene glycol monobenzoate", "OCCOC(=O)c1ccccc1"],
    ["resorcinol hydrogen sulfate", "Oc1cccc(OS(=O)(=O)O)c1"],
    ["resorcinol monobenzoate", "Oc1cccc(OC(=O)c2ccccc2)c1"],
    ["1,2,3-propanetriol tripentanoate", "CCCCC(=O)OCC(OC(=O)CCCC)COC(=O)CCCC"],
  ]);
});
