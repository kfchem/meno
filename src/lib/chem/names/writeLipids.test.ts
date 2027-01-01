/** Names written for phosphatidic acids, their esters, and coenzyme A with a group on its sulfur: each by hand from P-107.3 and P-16.3.4 before it was asked, against a structure drawn by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeClassName, writeNames } from "./write";

const acyl = (n: number) => `C(=O)${"C".repeat(n - 1)}`;
const OLEOYL = `C(=O)CCCCCCC/C=C\\CCCCCCCC`;
const CHOLINE = "P(=O)([O-])OCC[N+](C)(C)C";
/** Glycerol with `one` on the oxygen of 1, `two` on that of 2, and its 3-oxygen on `head`: the 2-oxygen to the left with 1 on top is R where 3 has the phosphorus (P-107.3.2). */
const sn3 = (one: string, two: string, head: string) => `O(${one})C[C@@H](O${two && `(${two})`})CO${head}`;
const sn1 = (three: string, two: string, head: string) => `O(${three})C[C@H](O${two})CO${head}`;
const bare = (one: string, two: string, head: string) => `O(${one})CC(O${two})CO${head}`;
/** Coenzyme A by its sulfur, as adenosine 3'-phosphate 5'-diphosphate of D-pantetheine; `o` its acid OH. */
const coA = (on: string, o = "O", hand = "@@H") => `${on}SCCNC(=O)CCNC(=O)[C${hand}](C(C)(C)COP(=O)(${o})OP(=O)(${o})OC[C@@H]1[C@H]([C@H]([C@@H](O1)N2C=NC3=C2N=CN=C3N)O)OP(=O)(${o})${o})O`;

const WRITTEN: readonly (readonly [string, string, string])[] = [
  ["P-107.3.4: two alike", sn3(acyl(16), acyl(16), CHOLINE), "1,2-di(hexadecanoyl)-sn-glycero-3-phosphocholine"],
  ["P-16.3.4: a word that begins with no number", sn3(acyl(2), acyl(2), CHOLINE), "1,2-diacetyl-sn-glycero-3-phosphocholine"],
  ["P-14.5: by the alphabet, not by the places", sn3(acyl(18), acyl(16), CHOLINE), "2-hexadecanoyl-1-octadecanoyl-sn-glycero-3-phosphocholine"],
  ["a double bond with its letter", sn3(acyl(16), OLEOYL, CHOLINE), "1-hexadecanoyl-2-[(9Z)-octadec-9-enoyl]-sn-glycero-3-phosphocholine"],
  ["an ether has the O it is on", sn3("CCCCCCCCCCCCCCCC", acyl(2), CHOLINE), "2-acetyl-1-O-hexadecyl-sn-glycero-3-phosphocholine"],
  ["two ethers alike, P-107.4.2", sn3("CCCCCCCCCCCCCCCC", "CCCCCCCCCCCCCCCC", CHOLINE), "1,2-di-O-hexadecyl-sn-glycero-3-phosphocholine"],
  ["one oxygen free", sn3(acyl(16), "", CHOLINE), "1-hexadecanoyl-sn-glycero-3-phosphocholine"],
  ["the mirror image has its phosphorus on 1", sn1(acyl(16), acyl(16), CHOLINE), "2,3-di(hexadecanoyl)-sn-glycero-1-phosphocholine"],
  ["no hand said", bare(acyl(16), acyl(16), CHOLINE), "1,2-di(hexadecanoyl)-glycero-3-phosphocholine"],
  ["a phosphatidic acid, P-107.3.1", sn3(acyl(16), acyl(16), "P(=O)(O)O"), "1,2-di(hexadecanoyl)-sn-glycero-3-phosphate"],
  ["... and its anion", sn3(acyl(16), acyl(16), "P(=O)([O-])[O-]"), "1,2-di(hexadecanoyl)-sn-glycero-3-phosphate(2-)"],
  ["the anion of the ester of 2-aminoethanol", sn3(acyl(16), acyl(16), "P(=O)([O-])OCCN"), "1,2-di(hexadecanoyl)-sn-glycero-3-phosphoethanolamine(1-)"],
  ["coenzyme A", coA(""), "coenzyme A"],
  ["its acetyl ester", coA("CC(=O)"), "S-acetylcoenzyme A"],
  ["an acyl group with an acid", coA("OC(=O)CCC(=O)"), "S-(3-carboxypropanoyl)coenzyme A"],
  ["every acid as its anion", coA("CC(=O)", "[O-]"), "S-acetylcoenzyme A(4-)"],
  ["... that of the acyl group too", coA("[O-]C(=O)CCC(=O)", "[O-]"), "S-(3-carboxypropanoyl)coenzyme A(5-)"],
];

describe("names written for phospholipids and esters of coenzyme A", () => {
  it.each(WRITTEN)("%s", (_, smiles, name) => {
    const input = smilesInput(smiles)!;
    const made = writeNames(input);
    expect("names" in made && made.names[0]).toEqual({ name, preferred: false, kind: "class" });
    const read = readName(name);
    expect("readings" in read && read.readings.map((r) => r.identity)).toEqual([identity(input).text]);
  });

  it("gives the inner salt of an ester of 2-aminoethanol by the systematic rules, whose class name is read as the compound without charges too", () => {
    const made = writeNames(smilesInput(sn3(acyl(16), acyl(16), "P(=O)([O-])OCC[NH3+]"))!);
    expect("names" in made && made.names).toEqual([{ name: "2-azaniumylethyl (2R)-2,3-bis(hexadecanoyloxy)propyl phosphate", preferred: false, kind: "systematic" }]);
  });

  // (a cation as a prefix beside an anion's ending, P-73.6, where the acid of the ending is the carboxylic one)
  it("names an inner salt with a phosphate and a carboxylic acid", () => {
    const made = writeNames(smilesInput("[NH3+][C@@H](CCOP(=O)([O-])[O-])C(=O)[O-]")!);
    expect("names" in made && made.names.map((n) => n.name)).toEqual(["(2S)-2-azaniumyl-4-(phosphonatooxy)butanoate"]);
  });

  it.each([
    ["a hand of the pantoic acid turned", coA("CC(=O)", "O", "@H")],
    ["... or not stated", coA("CC(=O)", "O", "@@H").replace("[C@@H](C(C)", "C(C(C)")],
    ["one acid of four as its anion", coA("CC(=O)").replace("OP(=O)(O)O)O", "OP(=O)([O-])O)O")],
    ["glycerol 3-phosphate with nothing on it", "OC[C@@H](O)COP(=O)(O)O"],
  ])("writes no such name: %s", (_, smiles) => {
    const made = writeNames(smilesInput(smiles)!);
    expect("names" in made ? made.names.filter((n) => /coenzyme|glycero-/.test(n.name)) : []).toEqual([]);
  });

  it("does not give them as the names of steroids and sugars", () => {
    expect(writeClassName(smilesInput(coA("CC(=O)"))!)).toHaveProperty("none");
  });
});
