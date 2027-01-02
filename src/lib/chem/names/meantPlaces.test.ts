import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const id = (smiles: string) => identity(smilesInput(smiles) as Parameters<typeof identity>[0]).text;
const ways = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};
/** Every reading of a name, in their order. */
const all = (rows: (readonly [string, ...string[]])[]) => it.each(rows.map(([name, ...smiles]) => [name, smiles] as const))("%s", (name, smiles) => expect(ways(name)).toEqual(smiles.map(id)));

describe("a group without a place on ethyl or propyl that N, O or S holds (P-14.3.4)", () => {
  describe("OH, NH2 and SH on ethyl are at 2 only: at 1 they would be half of an acetal or an aminal", () => all([
    ["bis(hydroxyethyl)amine", "OCCNCCO"],
    ["bis(hydroxyethyl)decylamine", "CCCCCCCCCCN(CCO)CCO"],
    ["hydroxyethyl methacrylate", "CC(=C)C(=O)OCCO"],
    ["hydroxyethyl methyl ether", "COCCO"],
    ["N-(mercaptoethyl)acetamide", "CC(=O)NCCS"],
    ["4-[(aminoethyl)amino]phenol", "NCCNc1ccc(O)cc1"],
    ["4-(hydroxyethoxy)phenol", "OCCOc1ccc(O)cc1"],
  ]));
  describe("a halogen or an alkoxy group is at 2 first and at 1 after it", () => all([
    ["tris(chloroethyl) phosphate", "O=P(OCCCl)(OCCCl)OCCCl", "O=P(OC(C)Cl)(OC(C)Cl)OC(C)Cl"],
    ["methoxyethyl acetate", "COCCOC(C)=O", "COC(C)OC(C)=O"],
    ["4-(methoxyethoxy)phenol", "COCCOc1ccc(O)cc1", "COC(C)Oc1ccc(O)cc1"],
  ]));
  describe("hydroxypropyl is at 2, then at 3; aminopropyl at 3, then at 2", () => all([
    ["hydroxypropyl methacrylate", "CC(=C)C(=O)OCC(C)O", "CC(=C)C(=O)OCCCO"],
    ["bis(hydroxypropyl)amine", "CC(O)CNCC(C)O", "OCCCNCCCO"],
    ["bis(aminopropyl)amine", "NCCCNCCCN", "CC(N)CNCC(C)N"],
  ]));
  describe("a place that is said stays, and on carbon both are open", () => all([
    ["N-(1-hydroxyethyl)acetamide", "CC(=O)NC(C)O"],
    ["2-(hydroxyethyl)pyridine", "CC(O)c1ccccn1", "OCCc1ccccn1"],
  ]));
  describe("piperazine's two nitrogen atoms are alike while its carbons hold nothing", () => all([
    ["N-(aminoethyl)piperazine", "NCCN1CCNCC1"],
    ["N-methyl-N'-phenylpiperazine", "CN1CCN(CC1)c1ccccc1"],
  ]));
  it("on a piperazine with a group on carbon N is either of the two", () => expect(ways("N-benzyl-2-methylpiperazine")).toEqual([id("CC1CNCCN1Cc1ccccc1"), id("CC1CN(CCN1)Cc1ccccc1")]));
  it("two alkyl groups in brackets and one more are an amine's three", () => expect(ways("bis(2-hydroxyethyl)butylamine")).toEqual([id("CCCCN(CCO)CCO")]));
});

describe("xanthine by itself is the 7H form, and 9H where the name says so", () => {
  const H7 = (one: string, three: string, eight = "") => `O=C1N(${one})C(=O)N(${three})c2c1[nH]c(${eight || "[H]"})n2`.replace(/N\(\[H\]\)/g, "[NH]").replace(/c\(\[H\]\)/, "c");
  all([
    ["xanthine", H7("[H]", "[H]")],
    ["7H-xanthine", H7("[H]", "[H]")],
    ["3-methylxanthine", H7("[H]", "C")],
    ["3-isobutyl-1-methylxanthine", H7("C", "CC(C)C")],
    ["8-phenylxanthine", H7("[H]", "[H]", "c3ccccc3")],
    ["7-methylxanthine", "O=C1NC(=O)Nc2c1n(C)cn2"],
    ["9H-xanthine", "O=C1NC(=O)Nc2c1nc[nH]2"],
    ["9-methylxanthine", "O=C1NC(=O)Nc2c1ncn2C"],
  ]);
  it("1,3-dimethylxanthine is theophylline", () => expect(ways("1,3-dimethylxanthine")).toEqual(ways("theophylline")));
  it("xanthosine keeps its sugar on 9", () => expect(ways("xanthosine")).toEqual([id("O=C1NC(=O)Nc2c1ncn2[C@@H]1O[C@H](CO)[C@@H](O)[C@H]1O")]));
});

describe("a hormone's or a drug's word that is one hand by its definition, without a sign", () => {
  const ADRENALINE = "CNC[C@H](O)c1ccc(O)c(O)c1";
  all([
    ["epinephrine", ADRENALINE],
    ["adrenaline", ADRENALINE],
    ["(-)-epinephrine", ADRENALINE],
    ["(S)-epinephrine", "CNC[C@@H](O)c1ccc(O)c(O)c1"],
    ["(+)-adrenaline", "CNC[C@@H](O)c1ccc(O)c(O)c1"],
    ["epinephrine hydrochloride", `${ADRENALINE}.Cl`],
    ["norepinephrine", "NC[C@H](O)c1ccc(O)c(O)c1"],
    ["noradrenaline", "NC[C@H](O)c1ccc(O)c(O)c1"],
    ["phenylephrine", "CNC[C@H](O)c1cccc(O)c1"],
    ["phenylephrine hydrochloride", "CNC[C@H](O)c1cccc(O)c1.Cl"],
    ["levodopa", "N[C@@H](Cc1ccc(O)c(O)c1)C(=O)O"],
    ["methamphetamine", "CN[C@@H](C)Cc1ccccc1", "CNC(C)Cc1ccccc1"],
    ["methamphetamine hydrochloride", "CN[C@@H](C)Cc1ccccc1.Cl", "CNC(C)Cc1ccccc1.Cl"],
    ["amphetamine", "NC(C)Cc1ccccc1"],
  ]);
});
