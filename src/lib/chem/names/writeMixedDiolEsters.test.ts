/** Esters of one alcohol with acids that differ: the alcohol's group, then each anion a word of its own (P-65.6.3.3.3.2, method (1)); each name by hand from the rule before it was asked. */
import { expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const read = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };
const of = (s: string) => identity(fromSmiles(s) as never).text;

test.each([
  // (no place is needed where the two are on one carbon, or where the places are alike)
  ["CC(=O)OC(C)OC(=O)CC", "ethane-1,1-diyl acetate propanoate", true],
  ["CC(=O)OCOC(=O)CC", "methylene acetate propanoate", true],
  ["CC(=O)OCCOC(=O)CC", "ethane-1,2-diyl acetate propanoate", true],
  ["CC(=O)Oc1ccc(OC(=O)CCl)cc1", "1,4-phenylene acetate chloroacetate", true],
  ["CC(=O)OCC(Cl)(Cl)COC(=O)CC", "2,2-dichloropropane-1,3-diyl acetate propanoate", true],
  ["CC(=O)OCCOS(C)(=O)=O", "ethane-1,2-diyl acetate methanesulfonate", true],
  // (the places where they tell two compounds apart; the lower ones to the anion said first)
  ["CC(=O)OCC(C)OC(=O)CC", "propane-1,2-diyl 1-acetate 2-propanoate", true],
  ["CC(=O)OC(C)COC(=O)CC", "propane-1,2-diyl 2-acetate 1-propanoate", true],
  ["CC(=O)OCC(COC(=O)CC)OC(C)=O", "propane-1,2,3-triyl 1,2-diacetate 3-propanoate", true],
  ["CC(=O)OCC(COC(C)=O)OC(=O)CC", "propane-1,2,3-triyl 1,3-diacetate 2-propanoate", true],
  ["CC(=O)OCC(C)OC(=O)CCl", "propane-1,2-diyl 1-acetate 2-(chloroacetate)", true],
  // (the hand the two acids make is said before the alcohol's group)
  ["CC(=O)O[C@@H](C)OC(=O)CC", "(1R)-ethane-1,1-diyl acetate propanoate", true],
  // (of a group with R and S that mirror each other which number goes first is not settled)
  ["CC(=O)O[C@@H]1CCCC[C@@H]1OC(=O)CC", "(1R,2S)-cyclohexane-1,2-diyl 1-acetate 2-propanoate", true],
  ["CC(=O)O[C@H]1CCCC[C@H]1OC(=O)CC", "(1R,2S)-cyclohexane-1,2-diyl 2-acetate 1-propanoate", false],
  ["CC(=O)OC[C@@H](COC(=O)CC)OC(=O)CCC", "(2S)-propane-1,2,3-triyl 1-acetate 2-butanoate 3-propanoate", true],
])("%s", (s, name, preferred) => {
  expect(writeName(fromSmiles(s) as never)).toEqual({ name, preferred });
  expect(read(name)).toEqual([of(s)]);
});

// (method (2), still read; and the acid with more acid groups than the others is the parent, P-65.6.3.3.4.2)
test.each([
  ["CC(=O)OCCOC(=O)CCC(=O)OC", "2-(acetyloxy)ethyl methyl butanedioate", true],
  ["CC(=O)OC(C)OC(=O)CCC(=O)OC", "1-(acetyloxy)ethyl methyl butanedioate", true],
  ["COC(=O)CC(OC(C)=O)C(=O)OC", "dimethyl (acetyloxy)butanedioate", true],
  ["CC(=O)OCCOC(=O)CC(=O)OCCOC(C)=O", "bis[2-(acetyloxy)ethyl] propanedioate", false],
  ["CC(=O)OCc1ccc(OC(=O)CC)cc1", "4-[(acetyloxy)methyl]phenyl propanoate", false],
])("several alcohols or none with a word for all: %s", (s, name, preferred) => expect(writeName(fromSmiles(s) as never)).toEqual({ name, preferred }));

test.each([
  ["1-(acetyloxy)ethyl propanoate", "CC(=O)OC(C)OC(=O)CC"],
  ["ethane-1,1-diyl propanoate acetate", "CC(=O)OC(C)OC(=O)CC"],
  ["propane-1,2,3-triyl 2-acetate 1-hexanoate 3-[(3E)-pent-3-enoate]", "CC(=O)OC(COC(=O)CCCCC)COC(=O)C/C=C/C"],
  ["1,4-phenylene acetate dichloroacetate", "CC(=O)Oc1ccc(OC(=O)C(Cl)Cl)cc1"],
])("read: %s", (name, s) => expect(read(name)).toEqual([of(s)]));

// (without places two compounds, and both are said; a place the alcohol's group has not, and one anion for two places, are refused)
test("what is not said is not chosen", () => {
  expect(read("propane-1,2-diyl acetate propanoate")).toHaveLength(2);
  for (const name of ["propane-1,2-diyl 1-acetate 3-propanoate", "propane-1,2-diyl 1-acetate 1-propanoate", "propane-1,2,3-triyl acetate propanoate"]) expect(typeof read(name), name).toBe("string");
});
