/**
 * Groups on the oxygens and carbons of a compound that has a name of its own, said after the name ("quercetin 3-sulfate") or before it with the
 * letter of the atom ("6-C-methylluteolin", "3,7-di-O-methylquercetin"; P-102.5.3, P-102.5.6.1). Structures worked by hand from the places.
 */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { inputOf } from "./letters";
import { readName } from "./read";

const same = (smiles: string) => identity(inputOf(smiles)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => identity(x.input).text);
};
/** A flavone with what stands at 3, 7, 3' and 4', and at 6 and 8. */
const flavone = (at: { 3?: string; 5?: string; 6?: string; 7?: string; 8?: string; "3'"?: string; "4'"?: string }) => {
  const on = (l: keyof typeof at) => (at[l] ? `(${at[l]})` : "");
  return `O=C1C${on(3)}=C(c2cc${on("3'")}c${on("4'")}cc2)Oc2c${on(8)}c${on(7)}c${on(6)}c${on(5)}c12`;
};
const QUERCETIN = { 3: "O", 5: "O", 7: "O", "3'": "O", "4'": "O" };
const LUTEOLIN = { 5: "O", 7: "O", "3'": "O", "4'": "O" };
const SULFATE = "OS(=O)(=O)O";

describe("groups after a known compound's name, by the places of its oxygens", () => {
  it.each([
    ["quercetin 3-sulfate", flavone({ ...QUERCETIN, 3: SULFATE })],
    ["Quercetin 3-O-sulfate", flavone({ ...QUERCETIN, 3: SULFATE })],
    ["quercetin 3-(hydrogen sulfate)", flavone({ ...QUERCETIN, 3: SULFATE })],
    ["quercetin 3,3'-disulfate", flavone({ ...QUERCETIN, 3: SULFATE, "3'": SULFATE })],
    ["quercetin 3,4'-bis(hydrogen sulfate)", flavone({ ...QUERCETIN, 3: SULFATE, "4'": SULFATE })],
    ["luteolin 7-phosphate", flavone({ ...LUTEOLIN, 7: "OP(=O)(O)O" })],
    ["quercetin 3-methyl ether", flavone({ ...QUERCETIN, 3: "OC" })],
    ["quercetin 3,7-dimethyl ether", flavone({ ...QUERCETIN, 3: "OC", 7: "OC" })],
    ["luteolin 4'-acetate", flavone({ ...LUTEOLIN, "4'": "OC(C)=O" })],
    ["quercetin 3-methyl ether 7-sulfate", flavone({ ...QUERCETIN, 3: "OC", 7: SULFATE })],
    ["luteolin 7-O-beta-D-glucopyranosiduronic acid", flavone({ ...LUTEOLIN, 7: "O[C@@H]9O[C@H](C(=O)O)[C@@H](O)[C@H](O)[C@H]9O" })],
    ["estrone 3-methyl ether", "COc1ccc2c(c1)CC[C@@H]1[C@@H]2CC[C@]2(C)C(=O)CC[C@@H]12"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([same(smiles)]));

  it("is not read where the place has no oxygen, is said twice, or does not say one group", () => {
    for (const name of ["quercetin 6-sulfate", "quercetin 3,3-disulfate", "quercetin 3-disulfate", "quercetin 3,7-sulfate", "quercetin 3-nitrobenzoate", "quercetin 3,5-dichloroacetate"]) expect(typeof read(name), name).toBe("string");
  });
});

describe("groups before a known compound's name, with the letter of the atom", () => {
  it.each([
    ["6-C-methylluteolin", flavone({ ...LUTEOLIN, 6: "C" })],
    ["6,8-di-C-methylluteolin", flavone({ ...LUTEOLIN, 6: "C", 8: "C" })],
    ["3,7-di-O-methylquercetin", flavone({ ...QUERCETIN, 3: "OC", 7: "OC" })],
    ["3',4',7-tri-O-methylluteolin", flavone({ ...LUTEOLIN, 7: "OC", "3'": "OC", "4'": "OC" })],
    ["7-O-methyl-6-C-beta-D-glucopyranosylluteolin", flavone({ ...LUTEOLIN, 7: "OC", 6: "[C@@H]9O[C@H](CO)[C@@H](O)[C@H](O)[C@H]9O" })],
  ])("%s", (name, smiles) => expect(read(name)).toEqual([same(smiles)]));
});

describe("dihydroflavonols named after the flavonol", () => {
  it.each([["(2R,3R)-dihydroquercetin", "O=C1[C@H](O)[C@@H](c2ccc(O)c(O)c2)Oc2cc(O)cc(O)c12"]])("%s", (name, smiles) => expect(read(name)).toEqual([same(smiles)]));
  it("has both hands of the trans compound where none is said", () => expect(read("dihydroquercetin 3-acetate")).toEqual(read("taxifolin 3-acetate")));
});

describe("an acid's oxygen that holds a group has no hydrogen to lose", () => {
  it.each([
    ["O5-methyl-L-glutamate", ["COC(=O)CC[C@H](N)C(=O)[O-]"]],
    ["L-glutamate 5-phosphate", ["OP(=O)(O)OC(=O)CC[C@H](N)C(=O)[O-]"]],
    ["N-acetyl-L-glutamate 5-phosphate", ["OP(=O)(O)OC(=O)CC[C@H](NC(C)=O)C(=O)[O-]"]],
    ["L-aspartate 4-phosphate", ["OP(=O)(O)OC(=O)C[C@H](N)C(=O)[O-]"]],
    ["O,O-dimethyl O-(3-methyl-4-nitrophenyl)phosphorothioate", ["COP(=S)(OC)Oc1ccc([N+](=O)[O-])c(C)c1"]],
    ["diethylthiophosphate", ["CCOP(=S)([O-])OCC"]],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(smiles.map(same)));
  it("a group before a phosphonothioate is on phosphorus first", () => expect(read("O-ethyl O-(4-nitrophenyl)phenylphosphonothioate")[0]).toBe(same("CCOP(=S)(c1ccccc1)Oc1ccc([N+](=O)[O-])cc1")));
});
