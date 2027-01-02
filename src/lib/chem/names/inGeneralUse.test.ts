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

// P-66.1.6.1.3, P-66.1.4.1.2: thiourea and the thioamides are names of their own, and a group before one is on it (P-16.5.1.1: "(phenylsulfanyl)urea" has its brackets)
describe("a group before thiourea or a thioamide is on that", () => {
  check([["cyclohexylthiourea", "NC(=S)NC1CCCCC1"], ["N,N'-dipropylthiourea", "CCCNC(=S)NCCC"], ["1-benzoylthiourea", "NC(=S)NC(=O)c1ccccc1"], ["aminothiourea", "NNC(N)=S"], ["4-ethylthiobenzamide", "CCc1ccc(cc1)C(N)=S"], ["2-phenylthioacetamide", "NC(=S)Cc1ccccc1"], ["diphenylthiourea", "S=C(Nc1ccccc1)Nc1ccccc1"], ["2-methylthioacetamide", "CSCC(N)=O"], ["N-ethylthioacetamide", "CCNC(C)=S"]]);
  it("has no second reading on urea", () => expect(read("cyclohexylthiourea")).toHaveLength(1));
});

// P-66.6.1.1.1 asks "al" of a chain's end; with two C=O or more whose places are all said, the older name still says one compound
describe("C=O at a chain's end, said with its place beside another", () => {
  check([["1,2-butanedione", "CCC(=O)C=O"], ["1,4-butanedione", "O=CCCC=O"], ["5-hydroxypentane-1,2-dione", "O=CC(=O)CCCO"], ["1,1'-(piperazine-1,4-diyl)bis(3-chloropropan-1-one)", "O=C(CCCl)N1CCN(CC1)C(=O)CCCl"]]);
  it.each(["butanedial-1-one", "pentan-1-one", "3-pentenone", "propanedione"])("%s is no ketone", (name) => expect(read(name)[0]).not.toMatch(/^[A-Z][a-z]?\d/));
});

// P-16.5.1.1, P-16.5.1.3: the brackets that would tell are left out, and the name is read as it is in general use; the other reading comes after it
describe("two groups in a row that are both on the parent first", () => {
  check([
    ["N-nitrosopropylurea", "CCCN(N=O)C(N)=O"],
    ["nitrosoethylurea", "CCN(N=O)C(N)=O"],
    ["N-nitrosoethylglycine", "CCN(N=O)CC(=O)O"],
    ["N-nitrosomethylethanolamine", "CN(N=O)CCO"],
    ["N-nitrosoethylphenylamine", "CCN(N=O)c1ccccc1"],
    ["4-ethoxyallylbenzene", "C=CCc1ccc(OCC)cc1"],
    ["4-hydroxy-3-ethoxyvinylbenzene", "C=Cc1ccc(O)c(OCC)c1"],
    ["4-vinylmethoxybenzene", "C=Cc1ccc(OC)cc1"],
    ["ethylphenylamine", "CCNc1ccccc1", "CCc1ccccc1N"],
    ["diethylphenylamine", "CCN(CC)c1ccccc1"],
    ["ethylcyclohexylamine", "CCNC1CCCCC1"],
    ["3-(acetylethylamino)benzoic acid", "CCN(C(C)=O)c1cccc(c1)C(=O)O"],
    ["3-[[(4-bromophenyl)sulfonyl]ethylamino]propanoic acid", "CCN(CCC(=O)O)S(=O)(=O)c1ccc(Br)cc1"],
    ["4-[(1-oxobutyl)phenylamino]piperidine", "CCCC(=O)N(c1ccccc1)C1CCNCC1"],
    ["phenylsulfonylpropylurea", "CCCNC(=O)NS(=O)(=O)c1ccccc1"],
    ["(4-bromophenyl)phenylmethanol", "OC(c1ccccc1)c1ccc(Br)cc1"],
    ["cyclobutyl(4-ethoxyphenyl)pyridin-3-ylmethanol", "CCOc1ccc(cc1)C(O)(c1cccnc1)C1CCC1"],
    ["2-(benzylethylamino)ethanol", "CCN(CCO)Cc1ccccc1"],
  ]);
});

describe("and those of which the first stays on the second", () => {
  check([
    ["4-ethylphenylamine", "CCc1ccc(N)cc1"],
    ["phenylethylamine", "NCCc1ccccc1", "CCNc1ccccc1"],
    ["cyclopentylmethylamine", "NCC1CCCC1", "CNC1CCCC1"],
    ["4-hydroxymethylpyridine", "OCc1ccncc1"],
    ["4-phenylethynylpyridine", "C(#Cc1ccncc1)c1ccccc1"],
    ["4-(1-methylethoxy)pyridine", "CC(C)Oc1ccncc1"],
    ["3-(ethoxycarbonylmethylamino)pyridine", "CCOC(=O)CNc1cccnc1"],
    ["3-(hydroxymethylamino)pyridine", "OCNc1cccnc1", "CN(O)c1cccnc1"],
    ["4-ethylthiophenyl dimethyl phosphate", "COP(=O)(OC)Oc1ccc(SCC)cc1"],
  ]);
  // (an E or Z that only the reading with both on the acid can have: its CH= has the amino group)
  it("(Z)-2-ethylaminoacrylic acid", () => expect(read("(Z)-2-ethylaminoacrylic acid")[0]).toBe(of("CC/C(=C/N)C(=O)O")));
});
