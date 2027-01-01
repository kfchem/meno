import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
type Row = [string, string, string?];
/** The first reading, and where a third is given, one that comes after it. */
const check = (rows: Row[]) =>
  it.each(rows)("%s", (name, first, later) => {
    const all = read(name);
    expect(all[0]).toBe(of(first));
    if (later) expect(all.slice(1)).toContain(of(later));
  });

// P-103.2.1: a ring in the place of phenylalanine's is at 3; the letter before "naphthyl" is the ring's own place, 2 for beta
describe("a ring on alanine, its place said by a letter", () => {
  check([
    ["beta-naphthylalanine", "NC(Cc1ccc2ccccc2c1)C(=O)O", "NC(Cc1cccc2ccccc12)C(=O)O"],
    ["beta-naphthyl-L-alanine", "N[C@@H](Cc1ccc2ccccc2c1)C(=O)O", "N[C@@H](Cc1cccc2ccccc12)C(=O)O"],
    ["alpha-naphthylalanine", "NC(Cc1cccc2ccccc12)C(=O)O", "NC(C)(C(=O)O)c1cccc2ccccc12"],
  ]);
});

describe("amino and hydroxy acids with a phenyl group, as general use has them", () => {
  // (glycine with the methyl and the aryl group both on its carbon)
  check([
    ["alpha-methyl-4-hydroxyphenylglycine", "NC(C)(C(=O)O)c1ccc(O)cc1"],
    ["alpha-methylphenylglycine", "NC(C)(C(=O)O)c1ccccc1"],
    ["(S)-alpha-methyl-3-hydroxyphenylglycine", "N[C@](C)(C(=O)O)c1cccc(O)c1"],
  ]);
  // (without places: what tyrosine becomes)
  check([
    ["dihydroxyphenylalanine", "NC(Cc1ccc(O)c(O)c1)C(=O)O"],
    ["D-dihydroxyphenylalanine", "N[C@H](Cc1ccc(O)c(O)c1)C(=O)O"],
  ]);
  it("is a racemate where DL says so", () => expect(read("DL-dihydroxyphenylalanine")[0]).toBe(read("3,4-dihydroxy-DL-phenylalanine")[0]));
  // (lactic acid with its ring as phenylalanine has it, at 3; on the carbon with the OH after it)
  check([
    ["m-hydroxyphenyllactic acid", "O=C(O)C(O)Cc1cccc(O)c1", "O=C(O)C(O)(C)c1cccc(O)c1"],
    ["phenyllactate", "O=C([O-])C(O)Cc1ccccc1"],
    ["2-phenyllactic acid", "O=C(O)C(O)(C)c1ccccc1"],
  ]);
});

// P-103.2.1, 3AA-4: of two nitrogens on lettered carbons an acyl group's letter says which
describe("an acyl group on a diamino acid is on the nitrogen at the letter", () => {
  check([
    ["delta-benzoylornithine", "NC(CCCNC(=O)c1ccccc1)C(=O)O"],
    ["epsilon-formyl-L-lysine", "N[C@@H](CCCCNC=O)C(=O)O"],
    ["alpha-benzoyllysine ethyl ester", "CCOC(=O)C(CCCCN)NC(=O)c1ccccc1"],
  ]);
});

// 3AA-15, P-103.3.1: the letter before the acyl group is the acyl group's, and it is on nitrogen in an ion too
describe("gamma-glutamyl and beta-aspartyl on an amino acid's anion", () => {
  check([
    ["gamma-glutamylserinate(1-)", "OCC(NC(=O)CCC(N)C(=O)O)C(=O)[O-]"],
    ["beta-aspartylleucinate(1-)", "CC(C)CC(NC(=O)CC(N)C(=O)O)C(=O)[O-]"],
  ]);
});

const CHOLESTERYL = "[C@H]1CC[C@]2(C(C1)=CC[C@@H]1[C@@H]2CC[C@]2([C@H]1CC[C@@H]2[C@H](C)CCCC(C)C)C)C";
// P-65.6.3.3.1: with one hydroxy group and no place the acyl group is its ester
describe("an acyl group before a sterol", () => {
  check([["stearoylcholesterol", `O(C(=O)CCCCCCCCCCCCCCCCC)${CHOLESTERYL}`], ["(palmitoyl)-cholesterol", `O(C(=O)CCCCCCCCCCCCCCC)${CHOLESTERYL}`]]);
});

// P-29.6.3: as stearyl is octadecyl, isostearyl is an alkyl group; the acyl group is isostearoyl
describe("isostearyl", () => {
  check([["isostearyl alcohol", "OCCCCCCCCCCCCCCCC(C)C"], ["isostearyl acetate", "CC(=O)OCCCCCCCCCCCCCCCC(C)C"], ["isostearoyl chloride", "ClC(=O)CCCCCCCCCCCCCCC(C)C"]]);
});

// P-65.6.3.3: the one hydroxy group is the sugar's CH2OH, which the cell makes the phosphates of
describe("the phosphates of a medicine that is a nucleoside", () => {
  check([
    ["zidovudine monophosphate", "Cc1cn([C@H]2C[C@H](N=[N+]=[N-])[C@@H](COP(=O)(O)O)O2)c(=O)[nH]c1=O"],
    ["stavudine diphosphate", "CC1=CN(C(=O)NC1=O)[C@H]2C=C[C@H](O2)COP(=O)(O)OP(=O)(O)O"],
    ["lamivudine monophosphate", "C1[C@H](O[C@H](S1)COP(=O)(O)O)N2C=CC(=NC2=O)N"],
    ["didanosine 5'-triphosphate", "C1C[C@@H](O[C@@H]1COP(=O)(O)OP(=O)(O)OP(=O)(O)O)N2C=NC3=C2N=CNC3=O"],
    ["acyclovir monophosphate", "NC1=NC2=C(N=CN2COCCOP(=O)(O)O)C(=O)N1"],
  ]);
});

// P-16.5.1.1, P-14.3.4: all the places are the acyl group's, for it says none of its own on the ring
describe("an acyl group with its places, and no brackets, on a ring's nitrogen", () => {
  check([
    ["2,2-dimethyl-4-phenylbutyrylpyrrolidine", "CC(C)(CCc1ccccc1)C(=O)N1CCCC1"],
    ["2,3-dimethyl-4-morpholinobutyrylpiperidine", "CC(CN1CCOCC1)C(C)C(=O)N1CCCCC1"],
  ]);
});

// P-32.3: head to tail, and the last has the alcohol or the acid
describe("two terpenes' names in one", () => {
  const C15 = "C/C=C(\\C)CC/C=C(\\C)CCC=C(C)C";
  check([
    ["geranylfarnesol", `OC/C=C(\\C)CC/C=C(\\C)C${C15}`],
    ["2Z-geranylgeraniol", `OC/C=C(/C)C${C15}`],
    ["2Z-geranylfarnesol", `OC/C=C(/C)CC/C=C(\\C)C${C15}`],
    ["geranylgeranic acid", `OC(=O)/C=C(\\C)C${C15}`],
    ["all-trans-geranylgeranyl acetate", `CC(=O)OC/C=C(\\C)C${C15}`],
    ["all-trans-geranylfarnesyl acetate", `CC(=O)OC/C=C(\\C)CC/C=C(\\C)C${C15}`],
  ]);
});
