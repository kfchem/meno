// Groups without a place on the atom they are meant on: residues on the nitrogen of any amine, sugars on oxygen, a pentose's ring on a base. Structures worked out by hand.
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const readings = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) throw new Error(r.stopped.said);
  return r.readings.map((x) => x.identity);
};
const as = (smiles: string) => identity(smilesInput(smiles) as never).text;
const first = (name: string, smiles: string) => expect(readings(name)[0]).toBe(as(smiles));
const only = (name: string, smiles: string) => expect(readings(name)).toEqual([as(smiles)]);
const refused = (name: string) => expect("stopped" in readName(name)).toBe(true);

describe("residues before an amine or an amino acid by another word are on its nitrogen (P-103.3.1)", () => {
  it.each([
    ["glycyl-3-aminobenzoic acid", "NCC(=O)Nc1cccc(c1)C(=O)O"],
    ["glycyl-6-aminohexanoic acid", "NCC(=O)NCCCCCC(=O)O"],
    ["alanyl-2-aminoisobutyric acid", "C[C@H](N)C(=O)NC(C)(C)C(=O)O"],
    ["L-alanyl-4-nitroaniline", "C[C@H](N)C(=O)Nc1ccc(cc1)[N+](=O)[O-]"],
    ["glycylglycyl-dodecylamine", "NCC(=O)NCC(=O)NCCCCCCCCCCCC"],
    ["glycyl-morpholine", "NCC(=O)N1CCOCC1"],
    ["glycyl-taurine", "NCC(=O)NCCS(=O)(=O)O"],
    ["methyl glycyl-4-aminobenzoate", "NCC(=O)Nc1ccc(cc1)C(=O)OC"],
  ])("%s", only);
  it("the one beside the acid group first, and a place that is said is kept", () => {
    first("glycyl-2,3-diaminopropanoic acid", "NCC(=O)NC(CN)C(=O)O");
    only("4-glycylaniline", "NCC(=O)c1ccc(N)cc1");
    only("5-glycyl-2-aminobenzoic acid", "NCC(=O)c1ccc(N)c(c1)C(=O)O");
  });
  it("a salt with the amine twice has the residue on both", () => {
    only("glycyl-aniline sulfate (2:1)", "NCC(=O)Nc1ccccc1.NCC(=O)Nc1ccccc1.OS(=O)(=O)O");
    only("calcium glycyl-4-aminobenzoate", "[Ca+2].NCC(=O)Nc1ccc(cc1)C(=O)[O-].NCC(=O)Nc1ccc(cc1)C(=O)[O-]");
  });
  it("two residues and diketopiperazine are their ring (P-103.3.5.4)", () => only("glycyl-alanyl-diketopiperazine", "O=C1CNC(=O)[C@H](C)N1"));
  it("an acyl group makes no alcohol", () => refused("glycyl alcohol"));
  it("threonylcarbamoyl has the C=O on the nitrogen of threonine", () => {
    only("N6-threonylcarbamoyladenosine", "C[C@@H](O)[C@H](NC(=O)Nc1ncnc2c1ncn2[C@@H]1O[C@H](CO)[C@@H](O)[C@H]1O)C(=O)O");
    only("N6-carbamoylthreonyladenosine", "C[C@@H](O)[C@H](NC(=O)Nc1ncnc2c1ncn2[C@@H]1O[C@H](CO)[C@@H](O)[C@H]1O)C(=O)O");
    only("glycylcarbamoyl-AMP", "OC(=O)CNC(=O)OP(=O)(O)OC[C@H]1O[C@H]([C@H](O)[C@@H]1O)n1cnc2c(N)ncnc12");
  });
});

describe("sugars' groups", () => {
  it.each([
    ["4-(alpha-D-glucopyranosyl)-D-glucopyranose", "OC1O[C@H](CO)[C@@H](O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@H](O)[C@H]1O"],
    ["6-(beta-D-galactopyranosyl)-D-glucopyranose", "OC1O[C@H](CO[C@@H]2O[C@H](CO)[C@H](O)[C@H](O)[C@H]2O)[C@@H](O)[C@H](O)[C@H]1O"],
  ])("%s is by oxygen", only);
  it("with the ring of six first where the sugar's own is not said", () => first("4-(alpha-D-glucopyranosyl)-D-glucose", "OC1O[C@H](CO)[C@@H](O[C@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@H](O)[C@H]1O"));
  it("a pentose on the nitrogen of a base has the ring of five first (P-106.1), on another atom as before", () => {
    first("1-(2-deoxyribosyl)thymine", "Cc1cn(C2C[C@H](O)[C@@H](CO)O2)c(=O)[nH]c1=O");
    first("1-ribosylimidazole", "c1cn(cn1)C1O[C@H](CO)[C@@H](O)[C@H]1O");
    first("4-ribosylmorpholine", "C1COCCN1C1OC[C@@H](O)[C@@H](O)[C@H]1O");
  });
  it("a group's brackets stay its own beside a methyl group: at the acid's C=O there is no room for that", () => refused("3-deoxy-6-[(1R)-1,2-dihydroxyethyl]-1-methyl-beta-L-erythro-hex-2-ulopyranosonic acid"));
});

describe("words that are one, and places in use", () => {
  it.each([
    ["4-thioureidobenzoic acid", "NC(=S)Nc1ccc(cc1)C(=O)O"],
    ["4-(phenylthioureido)benzoic acid", "S=C(Nc1ccccc1)Nc1ccc(cc1)C(=O)O"],
    ["4-(3-methylthioureido)benzoic acid", "CNC(=S)Nc1ccc(cc1)C(=O)O"],
    ["4-oxo-phenylbutanoic acid", "OC(=O)CCC(=O)c1ccccc1"],
    ["N-nitroarginine", "NC(CCCNC(=N)N[N+](=O)[O-])C(=O)O"],
    ["N,N-dimethylarginine", "NC(CCCNC(=N)N(C)C)C(=O)O"],
    ["methyl aminolevulinate", "COC(=O)CCC(=O)CN"],
    ["ureidoglycine", "NC(=O)NC(N)C(=O)O"],
    ["diaminopimelic acid", "OC(=O)C(N)CCCC(N)C(=O)O"],
    ["dioxin", "C1=COC=CO1"],
    ["dithiin", "C1=CSC=CS1"],
    ["oxathiane", "C1CSCCO1"],
    ["acetylvanillin", "CC(=O)Oc1ccc(C=O)cc1OC"],
    ["4-methoxy methylbenzoate", "COC(=O)c1ccc(OC)cc1"],
    ["(4-chlorophenyl)thiol", "Sc1ccc(Cl)cc1"],
    ["6-(4-nitrobenzyl)-mercaptopurine", "O=[N+]([O-])c1ccc(CSc2ncnc3nc[nH]c23)cc1"],
    ["5-cysteinyl-6-hydroxyhexadec-7-enoic acid", "OC(=O)CCCC(SCC(N)C(=O)O)C(O)C=CCCCCCCCC"],
  ])("%s", first);
  it("dithiane is the 1,3-ring, then the 1,4-ring", () => expect(readings("dithiane").slice(0, 2)).toEqual([as("C1CSCSC1"), as("C1CSCCS1")]));
  it.each(["3-mercaptothiol", "3-methylthiol", "-isopropylaminodiphenylamine", "norepinephrine d-bitartrate"])("%s is refused", refused);
});
