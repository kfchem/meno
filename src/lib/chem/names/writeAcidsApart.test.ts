/** Several acids of phosphorus, sulfur, boron or arsenic in one structure, groups at both ends of a diphosphate, and acyl groups and nitrogen on such acids: each name as its rule gives it. */
import { expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName, writeNames } from "./write";

const named = (s: string) => writeName(fromSmiles(s) as never);

test.each([
  // (acids all alike on one group: its word with "-yl" for each, then "bis" or "tris")
  ["P-65.6.3.3.3.1", "OP(=O)(O)OCCOP(=O)(O)O", "ethane-1,2-diyl bis(dihydrogen phosphate)", true],
  ["P-65.6.3.3.3.1", "OS(=O)(=O)Oc1ccc(OS(=O)(=O)O)cc1", "1,4-phenylene bis(hydrogen sulfate)", true],
  ["P-65.6.3.3.3.1", "OP(=O)(O)OCC(OP(=O)(O)O)COP(=O)(O)O", "propane-1,2,3-triyl tris(dihydrogen phosphate)", true],
  ["P-65.6.3.3.3.1", "OP(=O)(O)OC/C=C/COP(=O)(O)O", "(2E)-but-2-ene-1,4-diyl bis(dihydrogen phosphate)", true],
  ["P-67.1.1.2", "CC(O)(P(=O)(O)O)P(=O)(O)O", "(1-hydroxyethane-1,1-diyl)bis(phosphonic acid)", false],
  ["P-67.1.1.2", "OP(=O)(O)CP(=O)(O)O", "methylenebis(phosphonic acid)", false],
  ["P-67.1.1.2", "OP(=O)(O)C(P(=O)(O)O)c1ccccc1", "(phenylmethanediyl)bis(phosphonic acid)", false],
  ["P-67.1.1.2", "OB(O)c1ccc(B(O)O)cc1", "(1,4-phenylene)bis(boronic acid)", false],
  // (others: one is the parent, the others are groups)
  ["P-65.6.3.3.3.2", "OS(=O)(=O)OCCOP(=O)(O)O", "2-(sulfooxy)ethyl dihydrogen phosphate", false],
  ["P-65.6.3.3.3.2", "COP(=O)(O)OCCOP(=O)(O)O", "methyl 2-(phosphonooxy)ethyl hydrogen phosphate", false],
  ["P-42.3", "CCP(=O)(O)OCCOP(=O)(O)O", "2-(phosphonooxy)ethyl hydrogen ethylphosphonate", false],
  ["P-42.3", "OB(O)CCP(=O)(O)O", "(2-boronoethyl)phosphonic acid", false],
  ["P-42.4", "OP(O)OCCOP(=O)(O)O", "2-[(dihydroxyphosphanyl)oxy]ethyl dihydrogen phosphate", false],
  ["P-41", "COP(=O)(OC)OCCOS(=O)(=O)O", "2-[(dimethoxyphosphoryl)oxy]ethyl hydrogen sulfate", false],
  // (the places of the oxygens of a row, from the end that gives the lower ones, then the first to the group named first)
  ["P-67.2.5.2", "COP(=O)(O)OP(=O)(O)OCC", "O1-ethyl O3-methyl dihydrogen diphosphate", true],
  ["P-67.2.5.2", "COP(=O)(O)OP(=O)(O)OC", "O1,O3-dimethyl dihydrogen diphosphate", true],
  ["P-67.2.5.2", "COP(=O)(OC)OP(=O)(O)OCC", "O3-ethyl O1,O1-dimethyl hydrogen diphosphate", true],
  ["P-67.2.5.2", "COP(=O)(O)OP(=O)(O)OP(=O)(O)OCC", "O1-ethyl O5-methyl trihydrogen triphosphate", true],
  ["P-67.2.5.2", "COP(=O)(OP(=O)(O)O)OP(=O)(O)O", "O3-methyl tetrahydrogen triphosphate", true],
  ["P-67.2.5.2", "CCOP(=O)(OCC)OP(=O)(OCC)OCC", "tetraethyl diphosphate", true],
  // (an acyl group makes an anhydride, and such a name is for general use)
  ["P-67.1.3.3", "CC(=O)OP(=O)(O)O", "acetyl dihydrogen phosphate", false],
  ["P-67.1.3.3", "O=C(c1ccccc1)OS(=O)(=O)O", "benzoyl hydrogen sulfate", false],
  ["P-67.1.2.4", "CCOP(=O)(OCC)NC(C)=O", "diethyl N-acetylphosphoramidate", false],
  ["P-67.1.2.4.2", "COP(=O)(N1CC1)N1CC1", "methyl bis(aziridin-1-yl)phosphinate", false],
  ["P-67.1.1.2", "C[As](=O)(O)O", "methylarsonic acid", true],
  ["P-67.1.1.2", "C[As](O)O", "methylarsonous acid", true],
  ["P-67.1.1.2", "C[As](C)(=O)O", "dimethylarsinic acid", true],
  ["P-74.2.1.4", "C[As](C)(C)=O", "trimethyl-\u03bb5-arsanone", false],
  ["P-67.1.3.2", "COB(C)C", "methyl dimethylborinate", true],
])("%s: %s is %s", (_rule, s, name, preferred) => {
  expect(named(s)).toEqual({ name, preferred });
  const read = readName(name);
  expect("stopped" in read ? read.stopped : read.readings.map((r) => r.identity)).toEqual([identity(fromSmiles(s) as never).text]);
});

test("the letter of a centre is that beside phosphorus, and the order of the atoms changes no name", () => {
  expect(named("C[C@](O)(CP(=O)(O)O)P(=O)(O)O")).toMatchObject({ name: "[(2R)-2-hydroxypropane-1,2-diyl]bis(phosphonic acid)" });
  expect(named("COP(=O)(O)OCCOP(=O)(O)OCC")).toEqual(named("CCOP(=O)(O)OCCOP(=O)(O)OC"));
});

test("a group stands on an oxygen of a diphosphate only as a word of its own, with a place the acid has (P-67.2.5.2)", () => {
  expect(readName("O1-ethyl O5-methyl dihydrogen diphosphate")).toHaveProperty("stopped");
  expect(readName("O1-methyldiphosphoric acid")).toHaveProperty("stopped");
});

test("beside a carboxylic acid all of them are groups (P-41)", () => {
  expect(named("OC(=O)CC(P(=O)(O)O)P(=O)(O)O")).toMatchObject({ name: "3,3-diphosphonopropanoic acid" });
});

test("a sugar's own word stays in the name of an acid with two sulfates as groups (P-102.5.6.2)", () => {
  expect(writeNames(fromSmiles("OC(=O)c1cc(OS(=O)(=O)O)c(O[C@@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)c(OS(=O)(=O)O)c1") as never)).toMatchObject({ names: [{ name: "4-(\u03b2-D-glucopyranosyloxy)-3,5-bis(sulfooxy)benzoic acid", kind: "class" }, { kind: "systematic" }] });
});

test("of more than five acids apart no name is put together", () => {
  expect(named(`OP(=O)(O)OC${"C(OP(=O)(O)O)".repeat(4)}C`)).toMatchObject({ name: "hexane-1,2,3,4,5-pentayl pentakis(dihydrogen phosphate)" });
  expect(named(`OP(=O)(O)OC${"C(OP(=O)(O)O)".repeat(5)}C`)).toHaveProperty("none");
});
