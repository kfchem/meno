import { expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

it.each([
  ["diethyl chlorophosphate", "CCOP(=O)(Cl)OCC"],
  ["diphenyl chlorophosphate", "O=P(Cl)(Oc1ccccc1)Oc1ccccc1"],
  ["ethyl dichlorophosphate", "CCOP(=O)(Cl)Cl"],
  ["diisopropyl fluorophosphate", "CC(C)OP(=O)(F)OC(C)C"],
  ["triethyl phosphonoacetate", "CCOC(=O)CP(=O)(OCC)OCC"],
  ["triethyl 2-phosphonopropionate", "CCOC(=O)C(C)P(=O)(OCC)OCC"],
  ["dansyl chloride", "CN(C)c1cccc2c1cccc2S(=O)(=O)Cl"],
])("a name on bottles, %s", (name, smiles) => {
  const r = readName(name);
  expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(smiles) as never).text]);
});
