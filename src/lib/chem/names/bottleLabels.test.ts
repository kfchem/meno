import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const ids = (all: readonly string[]) => all.map((s) => identity(smilesInput(s)).text);
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

const MORPHINE = "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O";
const CODEINE = "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)OC)O[C@H]3[C@H](C=C4)O";
const SULFURIC = "OS(=O)(=O)O";
const TARTARIC = "OC(=O)[C@H](O)[C@@H](O)C(=O)O";
// (the steroids: C8 and C9 by their hydrogens, the chain or the ester on C17)
const PREGNENE = (at11: string, oh17: string, at21: string) => `CC12CCC(=O)C=C1CCC1C3CCC(${oh17})(C(=O)C${at21})C3(C)C${at11}C12`;
const unsaid = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => identity(smilesInput(x.smiles.replace(/\[C@+H?\]/g, "C"))).text);
};

describe("names as labels have them", () => {
  it.each<[string, string[]]>([
    ["morphine sulfate", [`${MORPHINE}.${MORPHINE}.${SULFURIC}`]],
    ["codeine phosphate", [`${CODEINE}.OP(=O)(O)O`]],
    ["morphine acetate", [`${MORPHINE}.CC(=O)O`]],
    ["morphine hydrogen sulfate", [`${MORPHINE}.${SULFURIC}`]],
    ["codeine nitrate", [`${CODEINE}.O[N+](=O)[O-]`]],
    ["morphine L-tartrate", [`${MORPHINE}.${MORPHINE}.${TARTARIC}`, `${MORPHINE}.${TARTARIC}`]],
    ["codeine oxalate", [`${CODEINE}.OC(=O)C(=O)O`, `${CODEINE}.${CODEINE}.OC(=O)C(=O)O`]],
    ["L-tartaric acid", [TARTARIC]],
    ["sodium L-lactate", ["[Na+].C[C@H](O)C(=O)[O-]"]],
    ["morphine hydrochloride", [`${MORPHINE}.Cl`]],
    ["L-(+)-tartaric acid", [TARTARIC]],
    ["D-(-)-tartaric acid", ["OC(=O)[C@@H](O)[C@H](O)C(=O)O"]],
    ["L-(+)-lactic acid", ["C[C@H](O)C(=O)O"]],
    ["D-(\u2212)-lactic acid", ["C[C@@H](O)C(=O)O"]],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(ids(smiles)));

  it("a sign after a hand leaves the name as it is without one", () => {
    expect(read("D-(+)-glucose")).toEqual(read("D-glucose"));
    expect(read("L-(-)-phenylalanine")).toEqual(read("L-phenylalanine"));
  });

  it.each([
    ["L-(-)-tartaric acid", 'Hand and sign do not go together: "L-tartaric acid" is the (+) one.'],
    ["D-(-)-glucose", 'Hand and sign do not go together: "D-glucose" is the (+) one.'],
    ["morphine 6-sulfate", '"morphine" is a name'],
    ["diacetylmorphine", '"morphine" is a name'],
    ["N-methylmorphine", '"morphine" is a name'],
    ["3-methyladenosine", "The nitrogen at 3"],
    ["3-methylguanosine", "The nitrogen at 3"],
    ["trideoxyadenosine", "which oxygen of the sugar"],
  ])("%s is not read, and why is said", (name, why) => expect(read(name)).toContain(why));

  it("an ester of an OH that the name puts on a steroid", () => {
    for (const ester of ["caproate", "hexanoate", "17-hexanoate"]) expect(unsaid(`17alpha-hydroxyprogesterone ${ester}`)).toEqual(ids([PREGNENE("C", "OC(=O)CCCCC", "")]));
    expect(read("17alpha-hydroxyprogesterone caproate")).toEqual(read("17alpha-hexanoyloxyprogesterone"));
    expect(read("11alpha-hydroxytestosterone acetate")).toContain("does not say one compound");
  });

  it("hydrocortisone is cortisol, with its esters and groups", () => {
    expect(unsaid("hydrocortisone")).toEqual(ids([PREGNENE("C(O)", "O", "O")]));
    expect(unsaid("hydrocortisone 21-acetate")).toEqual(ids([PREGNENE("C(O)", "O", "OC(C)=O")]));
    for (const [a, b] of [["hydrocortisone", "cortisol"], ["hydrocortisone acetate", "cortisol 21-acetate"], ["9alpha-fluorohydrocortisone", "9alpha-fluorocortisol"]]) expect(read(a)).toEqual(read(b));
  });
});
