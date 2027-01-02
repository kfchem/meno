/** Esters of acids of phosphorus and sulfur that keep an OH, have several phosphorus in a row, or S, a halogen or N in place of O: each name as its rule gives it. */
import { expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { drafted, writeName } from "./write";

const named = (s: string) => writeName(fromSmiles(s) as never);

test.each([
  // (an ester that keeps an OH is an acid, which comes before the esters of carboxylic acids: P-41, P-67.1.3.2)
  ["P-41", "CC(=O)OCCOP(=O)(O)OCC", "2-(acetyloxy)ethyl ethyl hydrogen phosphate"],
  ["P-41", "CC(=O)OCCOS(=O)(=O)O", "2-(acetyloxy)ethyl hydrogen sulfate"],
  ["P-41", "CC(=O)OCCOP(=O)(OC)OC", "2-[(dimethoxyphosphoryl)oxy]ethyl acetate"],
  ["P-67.2.5.2", "CCCOP(=O)(O)OP(=O)(O)O", "propyl trihydrogen diphosphate"],
  ["P-106.2", "CCCOP(=O)(O)OP(=O)(O)OP(=O)(O)O", "propyl tetrahydrogen triphosphate"],
  ["P-67.2.5.2", "CC(=O)CCOP(=O)(O)OP(=O)(O)O", "3-oxobutyl trihydrogen diphosphate"],
  ["P-67.1.2.4", "CCCOP(C)(=O)F", "propyl methylphosphonofluoridate"],
  ["P-67.1.2.4", "CCCCOP(=O)(F)F", "butyl phosphorodifluoridate"],
  ["P-67.1.3.2", "CCOP(=O)(OCC)SCC", "O,O,S-triethyl phosphorothioate"],
  ["P-67.1.3.2", "CCOP(=S)(OC)SCC(=O)NC", "O-ethyl O-methyl S-[2-(methylamino)-2-oxoethyl] phosphorodithioate"],
  ["P-67.1.3.2", "CSP(=O)(SC)SC", "S,S,S-trimethyl phosphorotrithioate"],
  ["P-67.1.3.2", "CCSP(=O)(OC)c1ccccc1", "S-ethyl O-methyl phenylphosphonothioate"],
  ["P-67.1.2.4", "COP(=S)(Cl)OC", "O,O-dimethyl phosphorochloridothioate"],
  ["P-67.1.3.2", "COP(=S)(N(C)C)OC", "O,O-dimethyl N,N-dimethylphosphoramidothioate"],
  ["P-67.1.2.4", "CCCCNS(=O)(=O)O", "N-butylsulfamic acid"],
  ["P-67.1.3.2", "CCCOS(=O)(=O)NC", "propyl N-methylsulfamate"],
  ["P-67.1.2.6.1", "CCNS(=O)(=O)N(C)C", "N'-ethyl-N,N-dimethylsulfuric diamide"],
])("%s: %s is %s", (_rule, s, name) => {
  expect(named(s)).toMatchObject({ name });
  const read = readName(name);
  expect("stopped" in read ? read.stopped : read.readings.map((r) => r.identity)).toEqual([identity(fromSmiles(s) as never).text]);
});

// (the rules have N before a group on sulfamoyl chloride and none before one on carbamic acid, and no example on sulfamic acid)
test.each([
  ["CCCCNS(=O)(=O)O", false],
  ["CCCOS(=O)(=O)NC", false],
  ["CCCOS(=O)(=O)N(CC)CC", false],
  ["CCCOS(N)(=O)=O", true],
  ["CCCOP(=O)(OCCC)N(C)C", true],
  ["CNS(=O)(=O)NC", true],
])("%s: whether its name is said to be preferred, by a group on the N of sulfamic acid (P-67.1.2.4.1.1)", (s, preferred) => expect(named(s)).toMatchObject({ preferred }));

test("beside a senior class the two phosphorus are a group, by acyl groups and not said to be the preferred name (P-67.2.6)", () => {
  expect(named("OC(=O)CCOP(=O)(O)OP(=O)(O)O")).toEqual({ name: "3-{[hydroxy(phosphonooxy)phosphoryl]oxy}propanoic acid", preferred: false });
});

// (where the hydrogen is, on O or on S, is not known)
test.each(["CCOP(O)(=S)OCC"])("%s has no name here", (s) => expect(drafted(fromSmiles(s) as never)).toHaveProperty("none"));
