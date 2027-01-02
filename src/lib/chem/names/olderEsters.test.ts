import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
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

describe("a letter said before an acid whose ester is named", () => {
  const read = (name: string) => { const r = readName(name); return "stopped" in r ? null : r.readings[0].identity; };
  // (by hand: CO2Et comes before CO2Me, and CO2Me before CO2H: the centre's letter in the acid is not the one in its ester)
  it("is the whole compound's where the two differ", () => {
    const ester = read("(2R)-3-methoxy-2-methyl-3-oxopropanoic acid ethyl ester");
    expect(ester).not.toBeNull();
    expect(ester).toBe(read("ethyl (2R)-3-methoxy-2-methyl-3-oxopropanoate"));
    expect(ester).toBe(identity(smilesInput("CCOC(=O)[C@H](C)C(=O)OC")).text);
  });
});
