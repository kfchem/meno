import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;

// P-22.2.2.1.1, P-25.2.1, P-25.2.2.4: the spellings of 1979 for rings of seven and more
describe("older spellings of fused rings", () => {
  it.each([
    ["1-benzoxepin", "O1C=CC=Cc2ccccc12"],
    ["3-benzothiepin", "C1=CSC=Cc2ccccc12"],
    ["1,4-benzodioxepin", "O1C=COCc2ccccc12"],
    ["oxepin", "O1C=CC=CC=C1"],
    ["dibenz[b,f]oxepin", "O1c2ccccc2C=Cc2ccccc12"],
    ["5H-benzocycloheptene", "C1C=CC=Cc2ccccc12"],
    ["6,7,8,9-tetrahydro-5H-benzocycloheptene", "C1CCCCc2ccccc12"],
    ["5H-benzo[a]cycloheptene", "C1C=CC=Cc2ccccc12"],
    ["5H-dibenzo[a,d]cycloheptene", "C1c2ccccc2C=Cc2ccccc12"],
    ["benzocyclooctene", "C1=CC=CC=Cc2ccccc12"],
    ["5,6,7,8,9,10-hexahydrobenzocyclooctene", "C1CCCCCc2ccccc12"],
    ["1H-cyclopentacyclooctene", "C1C=CC2=C1C=CC=CC=C2"],
    ["5H-benzocyclohepten-5-one", "O=C1C=CC=Cc2ccccc12"],
    // (and today's, whose last e goes before a vowel, P-16.7)
    ["5H-benzo[7]annulen-5-one", "O=C1C=CC=Cc2ccccc12"],
    ["6,7,8,9-tetrahydro-5H-benzo[7]annulen-5-ol", "OC1CCCCc2ccccc12"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([of(smiles)]));
  it.each([
    ["1,2-benzodioxepin", "O1OCC=Cc2ccccc12"],
    ["benzocycloheptene", "C1C=CC=Cc2ccccc12"],
  ])("%s without the place of its hydrogen is read as today's spelling is", (name, smiles) => {
    expect(read(name)).toContain(of(smiles));
    expect(read(name)).toEqual(read(name.replace("cycloheptene", "[7]annulene").replace(/epin$/, "epine")));
  });
});
