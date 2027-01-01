import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const key = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

describe("a fused ring's name that leaves the place of its hydrogen out", () => {
  it.each([
    // the one form that leaves the benzene rings whole
    ["dibenzo[b,f]azepine", ["N1c2ccccc2C=Cc2ccccc12"]],
    ["tribenzo[b,d,f]azepine", ["N1c2ccccc2-c2ccccc2-c2ccccc12"]],
    ["dibenzo[b,f][1,4]diazepine", ["N1c2ccccc2N=Cc2ccccc12"]],
    // several alike: nitrogen first, then the lower place
    ["benzo[b]azepine", ["N1C=CC=Cc2ccccc12", "N1=CCC=Cc2ccccc12", "N1=CC=CCc2ccccc12"]],
    ["benzo[d]azepine", ["N1C=Cc2ccccc2C=C1", "C1C=NC=Cc2ccccc12"]],
    ["chromene", ["O1CC=Cc2ccccc12", "O1C=CCc2ccccc12"]],
    ["benzo[f]chromene", ["C1C=COc2ccc3ccccc3c12", "C1C=Cc2c(O1)ccc1ccccc21"]],
    // a ring of five counts where nitrogen lends its pair, not where carbon stands there
    ["thieno[2,3-c]pyrrole", ["N1C=C2C=CSC2=C1", "C1N=Cc2sccc12", "C1N=Cc2ccsc12"]],
    // after them the forms aromatic only as a whole
    ["indeno[1,2-b]pyridine", ["C1c2ccccc2-c2ncccc12", "N1C=CC=C2C=C3C=CC=CC3=C12"]],
    ["pyrido[2,3-b]indole", ["N1c2ccccc2-c2cccnc12", "N1C=CC=C2C3=CC=CC=C3N=C12"]],
    ["pyrrolo[2,3-b]pyridine", ["N1C=Cc2cccnc12", "N1C=CC=C2C=CN=C12"]],
    ["purine", ["N1C=Nc2ncncc12", "N1C=Nc2cncnc12", "N1C=NC2=NC=NC2=C1", "N1C=NC=C2N=CN=C12"]],
    // a word that has its own place keeps it
    ["isoindole", ["N1C=C2C=CC=CC2=C1"]],
    // a single ring: every place
    ["pyran", ["C1C=CC=CO1", "C1C=COC=C1"]],
    ["1,2,3-triazole", ["N1N=NC=C1", "N1N=CC=N1", "C1C=NN=N1"]],
  ])("%s", (name, wanted) => expect(read(name)).toEqual(wanted.map(key)));

  it.each([
    ["indeno[1,2-b]pyridin-5-one", ["O=C1c2ccccc2-c2ncccc12"]],
    ["chromen-4-one", ["O=C1C=COc2ccccc12"]],
    ["acridin-9-one", ["O=C1c2ccccc2Nc2ccccc12"]],
    ["quinolin-2-one", ["O=C1C=Cc2ccccc2N1"]],
    ["quinolin-4-one", ["O=C1C=CNc2ccccc12", "O=C1CC=Nc2ccccc12"]],
    ["dibenzo[b,f]azepine-5-carboxamide", ["NC(=O)N1c2ccccc2C=Cc2ccccc12"]],
    ["5-methyldibenzo[b,f]azepine", ["CN1c2ccccc2C=Cc2ccccc12"]],
    ["10,11-dihydrodibenzo[b,f]azepine", ["N1c2ccccc2CCc2ccccc12"]],
    ["2,3-dihydrochromene", ["O1CCCc2ccccc12"]],
  ])("with a suffix, a group or hydro prefixes: %s", (name, wanted) => expect(read(name)).toEqual(wanted.map(key)));

  it.each([
    ["10H-dibenzo[b,f]azepine", "C1C=C2C=CC=CC2=Nc2ccccc12"],
    ["10,10-dimethyldibenzo[b,f]azepine", "CC1(C)C=C2C=CC=CC2=Nc2ccccc12"],
    ["1,1-dimethylbenzo[e]indole", "CC1(C)C=Nc2ccc3ccccc3c12"],
    ["3,3-dimethylindole", "CC1(C)C=Nc2ccccc12"],
  ])("another form where the name or its groups state it: %s", (name, wanted) => expect(read(name)).toEqual([key(wanted)]));

  it("says the first thing that stopped it where no form has room, and leaves single rings as they are", () => {
    expect(read("3,3,3-trimethylindole")).toBe("Carbon 3 would have too many bonds.");
    expect(read("5,10,10-trimethyldibenzo[b,f]azepine")).toBe("Carbon 10 would have too many bonds.");
    expect(read("3,3-dimethylpyrrole")).toBe("Carbon 3 would have too many bonds.");
  });

  it("puts hydro prefixes without places beside the hydrogen of the ring itself", () => {
    const found = read("dihydrodibenzo[b,f]azepine");
    expect(found).toContain(key("N1c2ccccc2CCc2ccccc12"));
    expect(found).not.toContain(key("C1CCC=C2C1=CC=C1C=CC=CC1=N2"));
  });

  it("gives joined triazoles their aromatic forms only", () => {
    expect(read("3,3':5',3''-ter-1,2,4-triazole")).toHaveLength(15);
  });
});
