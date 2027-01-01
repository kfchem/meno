/** Names built on one atom of Si, Ge, Sn, P or B, and its groups: each name as its rule gives it, and those that are right but not said preferred. */
import { expect, test } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { writeName } from "./write";

const named = (s: string) => writeName(fromSmiles(s) as never);

test.each([
  ["P-44.1.2.1", "C[Si](C)(C)C", "tetramethylsilane"],
  ["P-16.5.1", "C[Si](C)(C)c1ccccc1", "trimethyl(phenyl)silane"],
  ["P-16.5.1", "CC(C)(C)[Si](C)(C)Cl", "tert-butyl(chloro)di(methyl)silane"],
  ["P-68.2.6.1", "C[Si](Cl)(Cl)Cl", "trichloro(methyl)silane"],
  ["P-68.2.6.1", "CCCC[Sn](CCCC)(CCCC)c1ccccc1", "tributyl(phenyl)stannane"],
  ["P-44.1.2.1", "C[Ge](C)(C)C", "tetramethylgermane"],
  ["P-44.1.2.1", "c1ccccc1P(c1ccccc1)c1ccccc1", "triphenylphosphane"],
  ["P-44.1.2.1", "Pc1cc2ccccc2o1", "(1-benzofuran-2-yl)phosphane"],
  ["P-44.1.2.1", "CP[SiH3]", "methyl(silyl)phosphane"],
  ["P-21.1.2.1", "C=P(c1ccccc1)(c1ccccc1)c1ccccc1", "methylidenetri(phenyl)-\u03bb5-phosphane"],
  ["P-61.3", "CB(C)Cl", "chlorodi(methyl)borane"],
  ["P-29.3.1", "C[Si](C)(C)c1ccc(O)cc1", "4-(trimethylsilyl)phenol"],
  ["P-29.3.1", "OCc1ccccc1P(c1ccccc1)c1ccccc1", "[2-(diphenylphosphanyl)phenyl]methanol"],
  ["P-44.1.2.1", "C[Si](C)(C)n1ccnc1", "1-(trimethylsilyl)-1H-imidazole"],
  ["P-63.2", "CC(C)(C)[Si](C)(C)Oc1ccc(O)cc1", "4-{[tert-butyldi(methyl)silyl]oxy}phenol"],
  ["P-64.2", "CC(=O)[Si](C)(C)C", "1-(trimethylsilyl)ethan-1-one"],
])("%s: %s is written", (_, s, name) => expect(named(s)).toEqual({ name, preferred: true }));

// (the preferred name is another: a suffix, an acid's, a ketone's, a multiplied parent, the ring with the like atom)
test.each(["CP(C)(C)=S", "CN=P(C)(C)C", "CP(C)Cl", "CP(C)C#N", "CSP", "CBS", "CCC(=O)P", "C(CP(C)C)P(C)C", "c1ccc(pc1)Pc1ccco1", "C[Si](C)(C)C#N", "C[Si](C)(C)S", "C[Si](C)=O", "CC[SiH2]CCC[SiH](C)C", "N#CP(C)c1ccc(C(=O)O)cc1"])("%s is not said to have its preferred name", (s) => expect(named(s)).not.toMatchObject({ preferred: true }));

test.each(["CP(C)(C)=O", "OB(O)c1ccccc1", "C[Si](C)(C)O[Si](C)(C)C"])("%s is refused in words", (s) => expect(named(s)).toHaveProperty("none"));
