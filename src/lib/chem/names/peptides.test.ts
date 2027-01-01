import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { peptideRead } from "../peptideLine";
import { readName } from "./read";
import { writeName } from "./write";
import { measured } from "../../../testing/timeouts";

/** Names and structures worked by hand, atom by atom (P-103.3). */
const READ: [string, string][] = [
  ["glycylalanine", "NCC(=O)N[C@@H](C)C(=O)O"],
  ["alanylglycine", "N[C@@H](C)C(=O)NCC(=O)O"],
  ["glycyl-D-alanine", "NCC(=O)N[C@H](C)C(=O)O"],
  ["L-alanyl-D-leucylglycine", "N[C@@H](C)C(=O)N[C@H](CC(C)C)C(=O)NCC(=O)O"],
  ["alanylleucyltryptophan", "N[C@@H](C)C(=O)N[C@@H](CC(C)C)C(=O)N[C@@H](Cc1c[nH]c2ccccc12)C(=O)O"],
  ["L-leucyl-D-glutamyl-L-allothreonyl-D-valyl-L-leucine", "N[C@@H](CC(C)C)C(=O)N[C@H](CCC(=O)O)C(=O)N[C@@H]([C@H](C)O)C(=O)N[C@H](C(C)C)C(=O)N[C@@H](CC(C)C)C(=O)O"],
  ["glycylglycylglycine", "NCC(=O)NCC(=O)NCC(=O)O"],
  ["Boc-L-alanylglycine", "CC(C)(C)OC(=O)N[C@@H](C)C(=O)NCC(=O)O"],
  ["N-acetyl-L-alanylglycine", "CC(=O)N[C@@H](C)C(=O)NCC(=O)O"],
  ["N-(tert-butoxycarbonyl)-L-phenylalanyl-L-proline", "CC(C)(C)OC(=O)N[C@@H](Cc1ccccc1)C(=O)N1CCC[C@H]1C(=O)O"],
  ["Fmoc-glycyl-L-isoleucine", "O=C(OCC9c8ccccc8-c8ccccc89)NCC(=O)N[C@@H]([C@@H](C)CC)C(=O)O"],
  ["Cbz-L-alanyl-L-alanine methyl ester", "O=C(OCc9ccccc9)N[C@@H](C)C(=O)N[C@@H](C)C(=O)OC"],
  ["L-alanylglycine methyl ester", "N[C@@H](C)C(=O)NCC(=O)OC"],
  ["methyl L-alanylglycinate", "N[C@@H](C)C(=O)NCC(=O)OC"],
  ["glycylglycinamide", "NCC(=O)NCC(=O)N"],
  ["L-prolyl-L-leucylglycinamide", "N1CCC[C@H]1C(=O)N[C@@H](CC(C)C)C(=O)NCC(=O)N"],
  ["ethyl N-benzoylglycyl-L-tyrosinate", "O=C(c9ccccc9)NCC(=O)N[C@@H](Cc1ccc(O)cc1)C(=O)OCC"],
  ["gamma-L-glutamyl-L-cysteinylglycine", "N[C@@H](CCC(=O)N[C@@H](CS)C(=O)NCC(=O)O)C(=O)O"],
  ["L-\u03b3-glutamyl-L-cysteinylglycine", "N[C@@H](CCC(=O)N[C@@H](CS)C(=O)NCC(=O)O)C(=O)O"],
  ["beta-L-aspartylglycine", "N[C@@H](CC(=O)NCC(=O)O)C(=O)O"],
  ["N6-glycyl-L-lysine", "N[C@@H](CCCCNC(=O)CN)C(=O)O"],
  ["N-epsilon-(gamma-L-glutamyl)-L-lysine", "N[C@@H](CCCCNC(=O)CC[C@H](N)C(=O)O)C(=O)O"],
  ["N6-(L-alanylglycyl)-L-lysylglycine", "N[C@@H](CCCCNC(=O)CNC(=O)[C@H](C)N)C(=O)NCC(=O)O"],
  ["alpha-L-aspartyl-L-phenylalanine methyl ester", "N[C@@H](CC(=O)O)C(=O)N[C@@H](Cc1ccccc1)C(=O)OC"],
  ["methyl L-aspartyl-L-phenylalaninate", "N[C@@H](CC(=O)O)C(=O)N[C@@H](Cc1ccccc1)C(=O)OC"],
  ["O-benzyl-L-seryl-O-tert-butyl-L-threonine", "N[C@@H](COCc9ccccc9)C(=O)N[C@@H]([C@@H](C)OC(C)(C)C)C(=O)O"],
  ["glycyl-N-methyl-L-alanine", "NCC(=O)N(C)[C@@H](C)C(=O)O"],
  ["glycyl-\u03b2-alanine", "NCC(=O)NCCC(=O)O"],
  ["\u03b2-alanyl-L-histidine", "NCCC(=O)N[C@@H](Cc1c[nH]cn1)C(=O)O"],
  ["O4-tert-butyl-L-aspartylglycine", "N[C@@H](CC(=O)OC(C)(C)C)C(=O)NCC(=O)O"],
  ["5-oxo-L-prolyl-L-alaninamide", "N1C(=O)CC[C@H]1C(=O)N[C@@H](C)C(=O)N"],
];
const WRITTEN: [string, string][] = [
  ["NCC(=O)N[C@@H](C)C(=O)O", "glycyl-L-alanine"],
  ["N[C@H](C)C(=O)NCC(=O)O", "D-alanylglycine"],
  ["N[C@@H](CC(C)C)C(=O)N[C@H](CCC(=O)O)C(=O)N[C@@H]([C@H](C)O)C(=O)N[C@H](C(C)C)C(=O)N[C@@H](CC(C)C)C(=O)O", "L-leucyl-D-glutamyl-L-allothreonyl-D-valyl-L-leucine"],
  ["N[C@@H](CCC(=O)N[C@@H](CS)C(=O)NCC(=O)O)C(=O)O", "L-\u03b3-glutamyl-L-cysteinylglycine"],
  ["N[C@@H](CC(=O)O)C(=O)N[C@@H](Cc1ccccc1)C(=O)OC", "methyl L-aspartyl-L-phenylalaninate"],
  ["NCC(=O)NCC(=O)N", "glycylglycinamide"],
  ["CC(=O)N[C@@H](C)C(=O)NCC(=O)O", "N-acetyl-L-alanylglycine"],
  ["CC(C)(C)OC(=O)N[C@@H](Cc1ccccc1)C(=O)N1CCC[C@H]1C(=O)O", "N-(tert-butoxycarbonyl)-L-phenylalanyl-L-proline"],
  ["N1CCC[C@H]1C(=O)N[C@@H](CC(C)C)C(=O)NCC(=O)N", "L-prolyl-L-leucylglycinamide"],
  ["CC(=O)N[C@@H](CCCCN)C(=O)NCC(=O)O", "N2-acetyl-L-lysylglycine"],
  ["N[C@@H](CCCCNC(C)=O)C(=O)NCC(=O)O", "N6-acetyl-L-lysylglycine"],
  ["N[C@@H](COCc9ccccc9)C(=O)NCC(=O)O", "O-benzyl-L-serylglycine"],
  ["N[C@@H](CC(=O)OC(C)(C)C)C(=O)NCC(=O)O", "O4-tert-butyl-L-aspartylglycine"],
  ["N[C@@H]([C@@H](C)O)C(=O)N[C@@H]([C@@H](C)CC)C(=O)O", "L-threonyl-L-isoleucine"],
  ["NCC(=O)N(C)[C@@H](C)C(=O)O", "glycyl-N-methyl-L-alanine"],
  ["N[C@@H](Cc1ccccc1Cl)C(=O)NCC(=O)O", "2-chloro-L-phenylalanylglycine"],
  ["N[C@@H](CCCCNC(=O)[C@H](C)N)C(=O)O", "N6-(L-alanyl)-L-lysine"],
  ["N[C@@H](Cc1c[nH]c2ccccc12)C(=O)N[C@@H](CCSC)C(=O)N[C@@H](CCCNC(=N)N)C(=O)O", "L-tryptophyl-L-methionyl-L-arginine"],
];
const same = (smiles: string) => identity(fromSmiles(smiles) as never).text;
const ways = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
const written = (smiles: string) => {
  const w = writeName(fromSmiles(smiles) as never);
  return "none" in w ? w.none : w.name;
};

describe("names of peptides", () => {
  // (L-cysteinylglycine is N[C@@H](CS)C(=O)NCC(=O)O; on its S: E, the CH2S and the CH3 across, SC/C=C/C - and SC/C(C)=C/C, the CH2S before the methyl)
  it.each([
    ["S-[(2E)-but-2-en-1-yl]-L-cysteinylglycine", "N[C@@H](CSC/C=C/C)C(=O)NCC(=O)O"],
    ["S-[(2Z)-but-2-en-1-yl]-L-cysteinylglycine", "N[C@@H](CSC/C=C\\C)C(=O)NCC(=O)O"],
    ["S-[(2E)-2-methylbut-2-en-1-yl]-L-cysteinylglycine", "N[C@@H](CSC/C(C)=C/C)C(=O)NCC(=O)O"],
    ["S-[(2E,4Z)-hexa-2,4-dien-1-yl]-L-cysteinylglycine", "N[C@@H](CSC/C=C/C=C\\C)C(=O)NCC(=O)O"],
  ])("hands on the E or Z of a group on a residue: %s", (name, smiles) => {
    const r = readName(name);
    if ("stopped" in r) throw new Error(r.stopped.said);
    expect(r.readings[0].identity).toBe(same(smiles));
    expect(same(r.readings[0].smiles)).toBe(same(smiles));
  });
  it.each(READ)("%s is read as the one compound", (name, smiles) => expect(ways(name)).toEqual([same(smiles)]));
  it.each(WRITTEN)("%s is written", (smiles, name) => expect(written(smiles)).toBe(name));

  it("is never said to be the preferred name", () => expect(writeName(fromSmiles("NCC(=O)NCC(=O)O") as never)).toEqual({ name: "glycylglycine", preferred: false }));
  it("DL is refused", () => expect(ways("DL-alanylglycine")).toMatch(/^DL says/));
  it("a ring by cyclo has the L of its residues unsaid too", () => expect(ways("cyclo(alanylglycyl)")).toEqual([same("C[C@@H]1NC(=O)CNC1=O")]));
  it("an amino acid alone without a hand stays without one", () => expect(ways("alanine")).toEqual([same("NC(C)C(=O)O")]));
  it("a place a residue has not, or one already taken, is refused", () => {
    for (const name of ["N6-glycyl-L-alanine", "gamma-L-aspartylglycine", "L-alanyl-N-glycylglycine", "glycyl-N,N-dimethylglycine"]) expect(typeof ways(name)).toBe("string");
  });
  it("a group without a place is not put on an acid's O", () => expect(ways("methyl-L-aspartic acid")).toHaveLength(3));
  it("a chain of twelve residues is named, each residue once", () => {
    const line = peptideRead(Array(12).fill("Phe").join("-")) as { smiles: string };
    expect(written(line.smiles)).toBe(`${"L-phenylalanyl-".repeat(11)}L-phenylalanine`);
  }, measured(1_200));
  it("two nitrogens that may hold the group are two readings", () => expect(ways("Boc-L-lysylglycine")).toHaveLength(2));
  it("a ring, a disulfide and a centre not drawn get no peptide name", () => {
    for (const s of ["N1[C@@H](C)C(=O)NCC1=O", "NCC(=O)NC(C)C(=O)O", "NCC(=O)N[C@H]1CSSC[C@@H](C(=O)O)NC1=O"]) expect(written(s)).not.toMatch(/(?:glyc|alan|cystein)yl/);
  });
  it.each(Object.entries({ Ala: "alanyl", Arg: "arginyl", Asn: "asparaginyl", Asp: "aspartyl", Cys: "cysteinyl", Gln: "glutaminyl", Glu: "glutamyl", His: "histidyl", Ile: "isoleucyl", Leu: "leucyl", Lys: "lysyl", Met: "methionyl", Phe: "phenylalanyl", Pro: "prolyl", Ser: "seryl", Thr: "threonyl", aThr: "allothreonyl", Trp: "tryptophyl", Tyr: "tyrosyl", Val: "valyl" }))(
    "%s has one structure and one hand by its symbol and by its name",
    (symbol, word) => {
      const line = peptideRead(`Gly-${symbol}-D-${symbol}-Gly-OMe`) as { smiles: string };
      expect(written(line.smiles)).toBe(`methyl glycyl-L-${word}-D-${word}glycinate`);
      // (allothreonine is not one of Table 10.4: its hand is said, P-103.3.4)
      expect(ways(`methyl glycyl${symbol === "aThr" ? "-L-" : ""}${word}-D-${word}glycinate`)).toEqual([same(line.smiles)]);
    },
  );
});
