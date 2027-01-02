/** Esters of one alcohol with several acids all alike, the acid multiplied after the alcohol's group: each name by hand from P-65.6.3.3.3.1, P-15.3 and P-16.3 before it was asked. */
import { expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";

const named = (s: string) => writeName(fromSmiles(s) as never);

test.each([
  ["P-65.6.3.3.3.1", "CC(=O)OCC(C)OC(C)=O", "propane-1,2-diyl diacetate"],
  ["P-65.6.3.3.3.1", "CCC(=O)OCC(COC(=O)CC)OC(=O)CC", "propane-1,2,3-triyl tripropanoate"],
  ["P-65.6.3.3.3.1", "CC(=O)OCC(Cl)COC(C)=O", "2-chloropropane-1,3-diyl diacetate"],
  ["P-65.6.3.3.3.1, a ketone is junior", "CC(=O)OCC(=O)COC(C)=O", "2-oxopropane-1,3-diyl diacetate"],
  ["P-65.6.3.3.3.1, two double bonds to the sulfur", "CS(=O)(=O)OCC(C)OS(C)(=O)=O", "propane-1,2-diyl dimethanesulfonate"],
  ["P-65.6.3.3.3.1, carbamic acid", "NC(=O)OCCCOC(N)=O", "propane-1,3-diyl dicarbamate"],
  ["P-29.6.1", "CCC(=O)OCOC(=O)CC", "methylene dipropanoate"],
  ["P-29.6.1, a group on it", "CC(=O)OC(c1ccccc1)OC(C)=O", "phenylmethylene diacetate"],
  ["P-29.6.1, phenylene", "CCC(=O)Oc1ccc(OC(=O)CC)cc1", "1,4-phenylene dipropanoate"],
  ["P-29.6.1, phenylene with a group", "CC(=O)Oc1cc(C)cc(OC(C)=O)c1", "5-methyl-1,3-phenylene diacetate"],
  ["P-31.1.4.3.1", "CC(=O)OC1CCCCC1OC(C)=O", "cyclohexane-1,2-diyl diacetate"],
  ["P-31.1.4.3.1, three on benzene", "CC(=O)Oc1cc(OC(C)=O)cc(OC(C)=O)c1", "benzene-1,3,5-triyl triacetate"],
])("the acid of all the esters is multiplied, %s: %s", (_, s, name) => expect(named(s)).toEqual({ name, preferred: true }));

test.each([
  ["P-16.3.5, a group on the acid", "ClCC(=O)OCCOC(=O)CCl", "ethane-1,2-diyl bis(chloroacetate)"],
  ["P-16.3.5, a group on nitrogen", "CNC(=O)OCCOC(=O)NC", "ethane-1,2-diyl bis(methylcarbamate)"],
  ["P-16.3.5, brackets within", "CC(C)(C)CC(=O)OCCOC(=O)CC(C)(C)C", "ethane-1,2-diyl bis(3,3-dimethylbutanoate)"],
  ["P-16.3.4 (c), a number at its head", "CCCCCC(=O)OCCOC(=O)CCCCC", "ethane-1,2-diyl di(hexanoate)"],
  ["P-16.3.4 (d)", "CCCCCCCCCC(=O)OCCOC(=O)CCCCCCCCC", "ethane-1,2-diyl di(decanoate)"],
  ["P-16.3.4 (e), a place", "O=C(OCCOC(=O)c1cccnc1)c1cccnc1", "ethane-1,2-diyl di(pyridine-3-carboxylate)"],
  ["P-16.3.4 (e), a double bond", "C=CC(=O)OCCOC(=O)C=C", "ethane-1,2-diyl di(prop-2-enoate)"],
])("how often: %s", (_, s, name) => expect(named(s)).toEqual({ name, preferred: true }));

test.each([
  ["CC(=O)OCc1ccc(COC(C)=O)cc1", "1,4-phenylenebis(methylene) diacetate", true],
  ["CCC(=O)OCCCc1ccccc1CCCOC(=O)CC", "1,2-phenylenedi(propane-3,1-diyl) dipropanoate", true],
  ["CC(=O)OCC1CCC(COC(C)=O)CC1", "cyclohexane-1,4-diylbis(methylene) diacetate", true],
  ["CC(=O)OCCOCCOC(C)=O", "oxydi(ethane-2,1-diyl) diacetate", true],
  ["CC(=O)OCCSCCOC(C)=O", "sulfanediyldi(ethane-2,1-diyl) diacetate", true],
  // (right, and not settled as the preferred one: a middle with a group of its own, or in a chain)
  ["CC(=O)OCc1cc(C)ccc1COC(C)=O", "(4-methyl-1,2-phenylene)bis(methylene) diacetate", false],
  ["CC(=O)OCC(CC)(COC(C)=O)COC(C)=O", "propane-1,1,1-triyltris(methylene) triacetate", false],
])("on like chains of one middle, P-65.6.3.3.3.1, P-15.3.1.2.2: %s", (s, name, preferred) => expect(named(s)).toEqual({ name, preferred }));

test.each([
  ["CC(=O)OC[C@H](CCl)OC(C)=O", "(2R)-3-chloropropane-1,2-diyl diacetate", true],
  ["CC(=O)O[C@@H]1CCCC[C@H]1OC(C)=O", "(1R,2R)-cyclohexane-1,2-diyl diacetate", true],
  // (2 and 3 would have the other letter with sulfur on 1 and 4)
  ["CC(=O)OC[C@@H](O)[C@H](O)COC(C)=O", "(2R,3R)-2,3-dihydroxybutane-1,4-diyl diacetate", false],
  ["OP(=O)(O)OC[C@@H](O)[C@H](O)COP(O)(O)=O", "(2R,3R)-2,3-dihydroxybutane-1,4-diyl bis(dihydrogen phosphate)", false],
])("the hands are those of the whole compound: %s", (s, name, preferred) => {
  expect(named(s)).toEqual({ name, preferred });
  const r = readName(name);
  expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(s) as never).text]);
});

test.each([
  ["two acids", "CC(=O)OCCOC(=O)CC", "2-(acetyloxy)ethyl propanoate"],
  ["another ester beside them", "COC(=O)C(OC(C)=O)COC(C)=O", "methyl 2,3-bis(acetyloxy)propanoate"],
  ["esters within the acids", "CC(=O)Oc1ccccc1C(=O)OCCOC(=O)c1ccccc1OC(C)=O", "2-{[2-(acetyloxy)benzoyl]oxy}ethyl 2-(acetyloxy)benzoate"],
  ["no one group for both", "CC(=O)OCc1ccccc1OC(C)=O", "2-[(acetyloxy)methyl]phenyl acetate"],
  ["an ester of sulfur beside them", "CC(=O)OCC(SC(C)=O)COC(C)=O", "3-(acetyloxy)-2-(acetylsulfanyl)propyl acetate"],
])("the name stays one of an ester with groups: %s", (_, s, name) => expect(named(s)).toEqual({ name, preferred: false }));

// (the number before the alcohol's group is that group's own: an acid with one acid group has no places to tell apart, P-65.6.3.3.2.1)
test.each([
  ["CC(=O)OC(C)OC(=O)CC", "1-(acetyloxy)ethyl propanoate", false],
  ["CC(=O)O[C@@H](C)OC(=O)CC", "(1R)-1-(acetyloxy)ethyl propanoate", false],
  ["CC(=O)OC(CC)OC(=O)c1ccccc1", "1-(acetyloxy)propyl benzoate", false],
  ["CC(=O)OC(C)OC(=O)CCc1ccccc1", "1-(acetyloxy)ethyl 3-phenylpropanoate", false],
  ["CC(OC(=O)OCC)OC(=O)CC", "1-[(ethoxycarbonyl)oxy]ethyl propanoate", true],
  ["CC(OC(=O)OC(C)C)OC(=O)c1ccccc1", "1-({[(propan-2-yl)oxy]carbonyl}oxy)ethyl benzoate", true],
  ["CC(Cl)OC(=O)CC", "1-chloroethyl propanoate", true],
  ["CC(OCC)OC(=O)CC", "1-ethoxyethyl propanoate", true],
])("two acids, or an acid and another group, on one carbon, P-65.6.3.3.3.2, P-65.6.3.3.4.2: %s", (s, name, preferred) => {
  expect(named(s)).toEqual({ name, preferred });
  const r = readName(name);
  expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(fromSmiles(s) as never).text]);
});

test("an acid beside them is senior, P-41", () => expect(named("OC(=O)C(OC(C)=O)COC(C)=O")).toEqual({ name: "2,3-bis(acetyloxy)propanoic acid", preferred: true }));
