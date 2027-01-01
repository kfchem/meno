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
  ["P-67.1.2.6.1", "CN(C)P(=O)(N(C)C)N(C)C", "hexamethylphosphoric triamide"],
  ["P-67.1.2.6.1", "CN(C)P(C)(C)=O", "N,N,P,P-tetramethylphosphinic amide"],
  ["P-67.1.2.6.1", "CNP(=O)(NC)c1ccccc1", "N,N'-dimethyl-P-phenylphosphonic diamide"],
  ["P-67.1.2.6.1", "CN(C)P(=O)(Cl)Cl", "N,N-dimethylphosphoramidic dichloride"],
  ["P-67.1.2.5.1", "O=P(Cl)(c1ccccc1)c1ccccc1", "diphenylphosphinic chloride"],
  ["P-67.1.2.5.1", "O=P(Cl)(Cl)c1ccccc1", "phenylphosphonic dichloride"],
  ["P-67.1.2.5.1", "ClP(c1ccccc1)c1ccccc1", "diphenylphosphinous chloride"],
  ["P-67.1.2.5.1", "ClP(Cl)c1ccccc1", "phenylphosphonous dichloride"],
  ["P-67.1.3.2", "CCOP(=O)(Cl)OCC", "diethyl phosphorochloridate"],
  ["P-67.1.3.2", "COP(=O)(Cl)c1ccccc1", "methyl phenylphosphonochloridate"],
  ["P-67.1.3.2", "COP(=O)(OC)N(C)C", "dimethyl N,N-dimethylphosphoramidate"],
  ["P-67.1.3.2", "CCOP(=S)(OCC)OCC", "O,O,O-triethyl phosphorothioate"],
  ["P-67.1.2.6.1", "CN(C)P(N(C)C)N(C)C", "hexamethylphosphorous triamide"],
  ["P-67.1.2.6.1", "CN(C)P(=O)(Cl)N(C)C", "N,N,N',N'-tetramethylphosphorodiamidic chloride"],
  ["P-67.1.2.5.1", "CCP(=O)(Cl)N(C)C", "P-ethyl-N,N-dimethylphosphonamidic chloride"],
  ["P-67.1.3.2", "O=P(Cl)(Cl)Oc1ccccc1", "phenyl phosphorodichloridate"],
  ["P-67.1.3.2", "CCOP(=O)(N(C)C)N(C)C", "ethyl N,N,N',N'-tetramethylphosphorodiamidate"],
  ["P-67.1.3.2", "CCOP(=O)(NC)c1ccccc1", "ethyl N-methyl-P-phenylphosphonamidate"],
  ["P-67.1.2.6.1", "CCN(CC)P(=O)(N(C)C)c1ccccc1", "N,N-diethyl-N',N'-dimethyl-P-phenylphosphonic diamide"],
  ["P-67.1.2.6.1", "NP(N)(=O)Nc1ccccc1", "N-phenylphosphoric triamide"],
  ["P-67.1.2.4.1", "CN(C)P(O)(O)=O", "N,N-dimethylphosphoramidic acid"],
  ["P-67.1.2.4.2", "OP(=O)(Cl)c1ccccc1", "phenylphosphonochloridic acid"],
  ["P-67.1.3.2", "COP(=O)([O-])Nc1ccccc1.[Na+]", "sodium methyl N-phenylphosphoramidate"],
  ["P-67.1.2.6.1", "CNP(=O)(N(C)C)c1ccccc1", "N,N,N'-trimethyl-P-phenylphosphonic diamide"],
  ["P-41", "CN(C)P(=O)(N(C)C)N(C)CCN", "N-(2-aminoethyl)-N,N',N',N'',N''-pentamethylphosphoric triamide"],
  ["P-67.1.3.2", "CCOP(=S)(OCC)Oc1ccccc1", "O,O-diethyl O-phenyl phosphorothioate"],
  ["P-67.1.3.2", "ClCCOP(=S)(OCC)OCC", "O-(2-chloroethyl) O,O-diethyl phosphorothioate"],
  ["P-67.1.3.2", "CCOP(=O)(OCC)OC1=NC=CC=C1", "diethyl pyridin-2-yl phosphate"],
  ["P-67.1.3.2", "CCOP(=O)(OCC)OC1=CC=CC=N1", "diethyl pyridin-2-yl phosphate"],
  ["P-41", "NC(=O)CP(Cl)Cl", "(2-amino-2-oxoethyl)phosphonous dichloride"],
  ["P-68.1.4.2", "OC(=O)c1ccc(B(O)O)cc1[N+](=O)[O-]", "4-borono-2-nitrobenzoic acid"],
  ["P-41", "OS(=O)(=O)c1cccc(c1)B(O)O", "3-boronobenzene-1-sulfonic acid"],
  ["P-67.1.4.4.2", "OC(=O)CCOS(O)(=O)=O", "3-(sulfooxy)propanoic acid"],
  ["P-41", "CCOP(=O)(O)CC(=O)OC", "ethyl hydrogen (2-methoxy-2-oxoethyl)phosphonate"],
  ["P-67.1.4.4.2", "OC(=O)c1ccc(cc1)OS(O)(=O)=O", "4-(sulfooxy)benzoic acid"],
])("%s: %s is written", (_, s, name) => expect(named(s)).toEqual({ name, preferred: true }));

// (an ester of boron or sulfur beside a senior acid, boron held by oxygen, a group of phosphorus with a carbon and an oxygen, a halogen, a nitrogen or a hydrogen on it, an anhydride, two such atoms, a ketone beside an oxide, a charge, a nitrogen of a ring, with a cyano group or a chlorine on phosphorus, an amide of phosphinous acid, bromine, sulfur beside an OH)
test.each(["OC(=O)c1ccc(cc1)B(OC)OC", "OC(=O)COB(O)O", "OC(=O)CCOS(=O)(=O)OC", "OC(=O)CP(C)(O)=O", "OC(=O)c1ccc(cc1)P(O)(=O)c1ccc(cc1)C(O)=O", "OC(=O)CP(=O)(Cl)Cl", "OC(=O)CP(=O)(N)N", "OC(=O)CP(=O)OC", "CC(=O)OP(=O)(O)O", "OP(O)(=O)CP(O)(O)=O", "CC(=O)CP(C)(C)=O", "O=P(Cl)(Cl)N1CCOCC1", "N#CNP(=O)(OC)OC", "COP(=O)(OC)N(Cl)C", "CN(C)P(C)C", "CCOP(=O)(Br)OCC", "CCOP(=S)(O)OCC", "CC(=O)OP(=O)(OC)OC", "CP(C)(=O)CP(C)C"])("%s is refused in words", (s) => expect(named(s)).toHaveProperty("none"));

test("a phosphoryl group has both of its places filled: with a hydrogen on phosphorus no name is put together (P-67.1.4.1.1.2)", () => {
  expect(drafted(fromSmiles("OC(=O)CP(=O)OC") as never)).toHaveProperty("none");
  expect(named("OC(=O)CP(C)=O")).toEqual({ name: "(methylphosphinoyl)acetic acid", preferred: true });
});

// (a second phosphorus, or a kept name of the whole, leaves the name open)
test.each([
  ["OC(=O)CC(P(O)(O)=O)P(O)(O)=O", "3,3-diphosphonopropanoic acid"],
  ["OC(=O)CNCP(O)(O)=O", "[(phosphonomethyl)amino]acetic acid"],
  ["OC(=O)CP(Cl)Cl", "(dichlorophosphanyl)acetic acid"],
  ["OC(=O)c1cc(B(O)O)cc(c1)B(O)O", "3,5-diboronobenzoic acid"],
])("%s has a group of phosphorus or boron and is not said preferred", (s, name) => expect(named(s)).toEqual({ name, preferred: false }));

// (N is senior to Si, and the group is a disiloxane's, P-21.2.3.1: its name is not built)
test("a disiloxane on a ring with nitrogen is a group, and its name is not said preferred", () => expect(named("C[SiH2]O[SiH2]c1ccccn1")).toEqual({ name: "2-{[(methylsilyl)oxy]silyl}pyridine", preferred: false }));

test("a salt of a partial ester is read, and a phosphite gives both of its structures (P-67.1.3.2)", () => {
  const read = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };
  expect(read("sodium dibenzyl phosphate")).toEqual([identity(fromSmiles("O=P([O-])(OCc1ccccc1)OCc1ccccc1.[Na+]") as never).text]);
  expect(read("sodium ethyl phosphite")).toEqual(["CCO[PH](=O)[O-].[Na+]", "CCOP(O)[O-].[Na+]"].map((s) => identity(fromSmiles(s) as never).text));
});

// (before the name is read back: an OH beside P=S has two forms, and the groups of a ring's nitrogen are no two groups)
test.each(["CCOP(=S)(O)OCC", "O=P(Cl)(Cl)N1CCOCC1", "OC(=O)CCOS(=O)(=O)OC"])("no name is put together for %s", (s) => expect(drafted(fromSmiles(s) as never)).toHaveProperty("none"));

// (a group with no place said stands on phosphorus or on nitrogen: both are given)
test.each([
  ["ethyl methylphosphonamidate", ["CCOP(C)(N)=O", "CCO[PH](=O)NC"]],
  ["methylphosphonamidic chloride", ["CP(=O)(N)Cl", "CN[PH](=O)Cl"]],
  ["phenylphosphoramidic dichloride", ["O=P(Cl)(Cl)Nc1ccccc1"]],
])("%s is read as each compound it may say (P-67.1.2.6.1)", (name, all) => {
  const r = readName(name);
  expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).sort()).toEqual(all.map((s) => identity(fromSmiles(s) as never).text).sort());
});

test.each([
  ["N#CP(=O)(O)O", "phosphorocyanidic acid"],
  ["CCOP(=O)(C#N)OCC", "diethyl phosphorocyanidate"],
  ["CCOP(C)(=O)C#N", "ethyl methylphosphonocyanidate"],
  ["CP(=O)(O)C#N", "methylphosphonocyanidic acid"],
  ["CCOP(=O)(O)C#N", "ethyl hydrogen phosphorocyanidate"],
])("-CN in place of -OH on phosphorus is in the acid's word, P-67.1.2.3.2: %s", (s, name) => expect(named(s)).toEqual({ name, preferred: true }));

test.each(["N#CB(O)O", "CCOP(C#N)OCC", "CCOP(=O)(Cl)C#N", "CCOP(=O)(OCC)N=[N+]=[N-]", "CCOP(=O)(OCC)SC#N"])("one that is not built is refused: %s", (s) => expect(named(s)).toHaveProperty("none"));

test("a cyanide where no OH is left is no acid's word, and its name is not said to be the preferred one", () => expect(named("CP(C)(=O)C#N")).toEqual({ name: "dimethyl(oxo)-\u03bb5-phosphanecarbonitrile", preferred: false }));
