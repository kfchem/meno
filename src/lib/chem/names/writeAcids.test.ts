/** Acids of phosphorus, boron and sulfur and their esters, oxides of phosphane and disiloxanes: each name as its rule gives it, and what is not built. */
import { expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";
import { drafted, writeName } from "./write";

const named = (s: string) => writeName(fromSmiles(s) as never);

test.each([
  ["P-68.3.2.3.1", "CP(C)(C)=O", "trimethyl-\u03bb5-phosphanone"],
  ["P-74.2.1.4", "O=P(c1ccccc1)(c1ccccc1)c1ccccc1", "triphenyl-\u03bb5-phosphanone"],
  ["P-74.2.1.4", "CCCCP(=O)(CCCC)CCCC", "tributyl-\u03bb5-phosphanone"],
  ["P-74.2.1.4", "CP(=O)(c1ccccc1)c1ccccc1", "methyldi(phenyl)-\u03bb5-phosphanone"],
  ["P-67.1.1", "CCP(O)(O)=O", "ethylphosphonic acid"],
  ["P-67.1.1", "CCP(O)(=O)CC", "diethylphosphinic acid"],
  ["P-67.1.4", "CP(O)(O)=O", "methylphosphonic acid"],
  ["P-67.1.1", "OP(O)(=O)c1ccccc1", "phenylphosphonic acid"],
  ["P-67.1.1", "COc1ccc(cc1)P(O)(O)=O", "(4-methoxyphenyl)phosphonic acid"],
  ["P-67.1.1", "NCP(O)(O)=O", "(aminomethyl)phosphonic acid"],
  ["P-67.1.1", "CP(O)(=O)c1ccccc1", "methyl(phenyl)phosphinic acid"],
  ["P-68.1.4.1", "CB(O)O", "methylboronic acid"],
  ["P-68.1.4.1", "OB(O)c1ccccc1", "phenylboronic acid"],
  ["P-68.1.4.1", "Cc1ccc(cc1)B(O)O", "(4-methylphenyl)boronic acid"],
  ["P-68.1.4.1", "OB(O)c1ccc(O)cc1", "(4-hydroxyphenyl)boronic acid"],
  ["P-68.1.4.1", "OB(O)c1cccnc1", "(pyridin-3-yl)boronic acid"],
  ["P-68.1.4.1", "O=Cc1ccc(cc1)B(O)O", "(4-formylphenyl)boronic acid"],
  ["P-67.1.3.2", "COP(OC)OC", "trimethyl phosphite"],
  ["P-67.1.3.2", "COP(=O)(OC)OC", "trimethyl phosphate"],
  ["P-67.1.3.2", "CCOP(=O)(OC)Oc1ccccc1", "ethyl methyl phenyl phosphate"],
  ["P-67.1.3.2", "CCOP(C)(=O)OCC", "diethyl methylphosphonate"],
  ["P-67.1.3.2", "ClCCOP(=O)(OCCCl)OCCCl", "tris(2-chloroethyl) phosphate"],
  ["P-67.1.3.2", "CCOP(=O)(Cc1ccccc1)OCC", "diethyl benzylphosphonate"],
  ["P-67.1.3.2", "COP(=O)(c1ccccc1)c1ccccc1", "methyl diphenylphosphinate"],
  ["P-67.1.3.2", "COS(=O)(=O)OC", "dimethyl sulfate"],
  ["P-67.1.3.2", "COB(OC)OC", "trimethyl borate"],
  ["P-67.1.3.2", "CC(C)OB(OC(C)C)OC(C)C", "tri(propan-2-yl) borate"],
  ["P-67.1.3.2", "COB(OC)c1ccccc1", "dimethyl phenylboronate"],
  ["P-67.1.3.2", "COP(=O)(O)O", "methyl dihydrogen phosphate"],
  ["P-67.1.3.2", "CCOP(=O)(O)OCC", "diethyl hydrogen phosphate"],
  ["P-67.1.3.2", "CCOP(=O)(O)OC", "ethyl methyl hydrogen phosphate"],
  ["P-67.1.3.2", "COS(=O)(=O)O", "methyl hydrogen sulfate"],
  ["P-67.1.3.2", "CCOP(C)(=O)O", "ethyl hydrogen methylphosphonate"],
  ["P-67.1.3.2", "COP(=O)(O)[O-].[Na+]", "sodium methyl hydrogen phosphate"],
  ["P-67.1.3.2", "[O-]P(=O)([O-])Oc1ccccc1.[Na+].[Na+]", "disodium phenyl phosphate"],
  ["P-67.1.3.2", "CCOS(=O)(=O)[O-].[K+]", "potassium ethyl sulfate"],
  ["P-67.1.3.1", "CP(=O)([O-])[O-].[Na+].[Na+]", "disodium methylphosphonate"],
  ["P-67.1.3.1", "OP(=O)([O-])c1ccccc1.[Na+]", "sodium hydrogen phenylphosphonate"],
  ["P-67.1.3.1", "CP(C)(=O)[O-].[K+]", "potassium dimethylphosphinate"],
  ["P-21.2.3.1", "C[Si](C)(C)O[Si](C)(C)C", "hexamethyldisiloxane"],
  ["P-21.2.3.1", "C[SiH](C)O[SiH](C)C", "1,1,3,3-tetramethyldisiloxane"],
  ["P-41", "OB(O)c1ccc(cc1)C(N)=O", "(4-carbamoylphenyl)boronic acid"],
  ["P-21.2.3.1", "C[SiH2]O[Si](C)(C)C", "1,1,1,3-tetramethyldisiloxane"],
  ["P-31.1.4", "CC[SiH2]O[SiH2]C", "1-ethyl-3-methyldisiloxane"],
  ["P-21.2.3.1", "CC[SiH2]O[SiH3]", "ethyldisiloxane"],
  ["P-31.1.4", "CC[SiH2]O[SiH](C)C", "3-ethyl-1,1-dimethyldisiloxane"],
  ["P-41", "CP(C)(=O)CO", "(hydroxymethyl)di(methyl)-\u03bb5-phosphanone"],
  ["P-67.1.4.1.1.1", "OC(=O)c1ccc(cc1)P(O)(O)=O", "4-phosphonobenzoic acid"],
  ["P-67.1.4.1.1.1", "OC(=O)CP(O)(O)=O", "phosphonoacetic acid"],
  ["P-67.1.4.1.3", "OC(=O)COP(O)(O)=O", "(phosphonooxy)acetic acid"],
  ["P-67.1.4.1.3", "COP(=O)(OC)SCCC(O)=O", "3-[(dimethoxyphosphoryl)sulfanyl]propanoic acid"],
  ["P-67.1.4.1.3", "COC(=O)COP(=O)(OC)OC", "methyl [(dimethoxyphosphoryl)oxy]acetate"],
  ["P-67.1.4.1.1.5", "CCOC(=O)CP(=O)(OCC)OCC", "ethyl (diethoxyphosphoryl)acetate"],
  ["P-67.1.4.1.1.5", "OC(=O)CP(O)(=O)OC", "[hydroxy(methoxy)phosphoryl]acetic acid"],
  ["P-67.1.4.1.1.3", "OC(=O)c1ccc(cc1)P(=O)(c1ccccc1)c1ccccc1", "4-(diphenylphosphinoyl)benzoic acid"],
  ["P-67.1.4.1.1.3", "NC(=O)c1ccc(cc1)P(C)(C)=O", "4-(dimethylphosphinoyl)benzamide"],
  ["P-67.1.4.1.1.6", "OC(=O)COP(OC)OC", "[(dimethoxyphosphanyl)oxy]acetic acid"],
  ["P-41", "OS(=O)(=O)CCP(O)(O)=O", "2-phosphonoethane-1-sulfonic acid"],
  ["P-41", "NC(=O)CP(=O)(OCC)OCC", "diethyl (2-amino-2-oxoethyl)phosphonate"],
])("%s: %s is written", (_, s, name) => expect(named(s)).toEqual({ name, preferred: true }));

// (a senior acid beside boron, a group of phosphorus with a carbon and an oxygen, a halogen, a nitrogen or a hydrogen on it, an ester of carbon beside an acid that keeps an OH, an anhydride, two such atoms, a ketone beside an oxide, a charge)
test.each(["OC(=O)c1ccc(cc1)B(O)O", "OC(=O)CP(C)(O)=O", "OC(=O)c1ccc(cc1)P(O)(=O)c1ccc(cc1)C(O)=O", "OC(=O)CP(=O)(Cl)Cl", "OC(=O)CP(=O)(N)N", "OC(=O)CP(=O)OC", "CCOP(=O)(O)CC(=O)OC", "CC(=O)OP(=O)(O)O", "OP(O)(=O)CP(O)(O)=O", "CC(=O)CP(C)(C)=O", "COP(=O)(OC)N(C)C", "CC(=O)OP(=O)(OC)OC", "CP(C)(=O)CP(C)C"])("%s is refused in words", (s) => expect(named(s)).toHaveProperty("none"));

test("a phosphoryl group has both of its places filled: with a hydrogen on phosphorus no name is put together (P-67.1.4.1.1.2)", () => {
  expect(drafted(fromSmiles("OC(=O)CP(=O)OC") as never)).toHaveProperty("none");
  expect(named("OC(=O)CP(C)=O")).toEqual({ name: "(methylphosphinoyl)acetic acid", preferred: true });
});

// (a second phosphorus, or a kept name of the whole, leaves the name open)
test.each([
  ["OC(=O)CC(P(O)(O)=O)P(O)(O)=O", "3,3-diphosphonopropanoic acid"],
  ["OC(=O)CNCP(O)(O)=O", "[(phosphonomethyl)amino]acetic acid"],
])("%s has a group of phosphorus and is not said preferred", (s, name) => expect(named(s)).toEqual({ name, preferred: false }));

// (N is senior to Si, and the group is a disiloxane's, P-21.2.3.1: its name is not built)
test("a disiloxane on a ring with nitrogen is a group, and its name is not said preferred", () => expect(named("C[SiH2]O[SiH2]c1ccccn1")).toEqual({ name: "2-{[(methylsilyl)oxy]silyl}pyridine", preferred: false }));

test("a salt of a partial ester is read, and a phosphite gives both of its structures (P-67.1.3.2)", () => {
  const read = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };
  expect(read("sodium dibenzyl phosphate")).toEqual([identity(fromSmiles("O=P([O-])(OCc1ccccc1)OCc1ccccc1.[Na+]") as never).text]);
  expect(read("sodium ethyl phosphite")).toEqual(["CCO[PH](=O)[O-].[Na+]", "CCOP(O)[O-].[Na+]"].map((s) => identity(fromSmiles(s) as never).text));
});
