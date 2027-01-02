import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (s: string) => identity(smilesInput(s)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => id(x.smiles));
};
const is = (rows: readonly (readonly [string, string])[]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([id(smiles)]));
const refused = (names: readonly string[]) => it.each(names)("%s is not read", (name) => expect(read(name)).toEqual([]));

describe("a group whose word begins with a number is one group (P-16.3.5)", () => {
  // (three methylsilyl groups are "tris(methylsilyl)", three benzyl groups "tribenzyl")
  refused(["glycerol trimethylsilyl ether", "glycerol triphenylmethyl ether", "glycerol triethylsilyl ether"]);
  is([
    ["glycerol tris(trimethylsilyl) ether", "C[Si](C)(C)OCC(O[Si](C)(C)C)CO[Si](C)(C)C"],
    ["glycerol tribenzyl ether", "C(OCc1ccccc1)C(OCc1ccccc1)COCc1ccccc1"],
    ["hydroquinone dimethyl ether", "COc1ccc(OC)cc1"],
    ["phloroglucinol trimethylsilyl ether", "C[Si](C)(C)Oc1cc(O)cc(O)c1"],
    ["4-chlorophenol trimethylsilyl ether", "C[Si](C)(C)Oc1ccc(Cl)cc1"],
  ]);
});

describe("two small groups of a hydride are 'bis', as 'di' makes the longer one (P-16.3.6)", () => {
  refused(["disulfanyl ether", "disilanyl ether", "diselanyl sulfide", "diphosphanyl sulfide", "diazaniumyl ether"]);
  is([
    ["bis(sulfanyl) ether", "SOS"],
    ["disilyl ether", "[SiH3]O[SiH3]"],
    ["disulfanyl acetate", "CC(=O)OSS"],
  ]);
});

describe("an ending where it has no place", () => {
  // (a ring's aldehyde is "carbaldehyde", with sulfur "carbothialdehyde": "thial" is not its thione, P-66.6.3)
  refused(["pyridine-2-thial", "pyridine-2,5-dithial", "cyclohexanethial"]);
  // ("dithioic" is one group with two sulfurs, and has no letter to say; two groups are "bis(thioic S-acid)", P-65.1.5.1)
  refused(["hexanedithioic S-acid", "butanedithioic O-acid"]);
  is([
    ["butanedithial", "S=CCCC=S"],
    ["hexanebis(thioic S-acid)", "O=C(S)CCCCC(=O)S"],
    ["hexanedithioic acid", "CCCCCC(=S)S"],
  ]);
});

describe("a word that is a ring's, and is not read in another one", () => {
  // (borazine is B3N3H6; a ring with one boron and one nitrogen is an azaborinine, P-22.2.2.1.3)
  refused(["borazine N-oxide"]);
  is([["borazine", "B1NBNBN1"]]);
  // (the compounds of benzene with SeH and TeH, not selenophene's and tellurophene's)
  refused(["selenophenol carbamate", "tellurophenol carbamate", "4-chloroselenophenol N-methylcarbamate"]);
  is([["4-chlorophenol carbamate", "NC(=O)Oc1ccc(Cl)cc1"]]);
});
