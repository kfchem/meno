import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { factsOf } from "./facts";
import { isAcidCarbonyl } from "./acyls";

// The acyl carbons and their kinds (`Facts.acyls`): known answers worked out by hand from the definition (./acyls), each structure written
// here as its SMILES. Each acyl carbon is listed in the order of the atoms as `kind form ring? hetero... | acid?`: its kind, the element of
// its double bond, "ring" where the carbon is in one, the elements of its O, N, S and halogens on single bonds, and "acid" where it is an
// acid's carbonyl (`isAcidCarbonyl`).

function read(smiles: string): string[] {
  const g = fromSmiles(smiles);
  return [...factsOf(g).acyls.values()].map((a) =>
    [a.kind, a.form, a.inRing ? "ring" : "", ...a.hetero.map((h) => g.atoms[h].el), "|", isAcidCarbonyl(a) ? "acid" : ""]
      .filter(Boolean)
      .join(" "),
  );
}

describe("the kind of an acyl carbon", () => {
  it.each([
    // a carbon between two carbons, the O its only hetero atom: a ketone, in a ring or not
    ["butanone", "CCC(=O)C", ["ketone O |"]],
    ["cyclohexanone", "O=C1CCCCC1", ["ketone O ring |"]],
    // one carbon and an H: an aldehyde; formaldehyde has no carbon on it at all
    ["propanal", "CCC=O", ["aldehyde O |"]],
    ["formaldehyde", "C=O", ["aldehyde O |"]],
    // the O on the single bond carries its H: an acid; formic acid's carbon has an H besides
    ["propanoic acid", "CCC(=O)O", ["acid O O | acid"]],
    ["formic acid", "OC=O", ["acid O O | acid"]],
    // the O carries a charge and nothing else: the acid's anion, read as the acid
    ["glycine, zwitterion", "[NH3+]CC(=O)[O-]", ["acid O O | acid"]],
    // the O carries a metal and nothing else: a carboxylate on the metal, not an ester
    ["sodium acetate, bonded", "CC(=O)O[Na]", ["acid O O | acid"]],
    // the O carries a carbon that is no acyl carbon: an ester; in a ring, a lactone, of five, six or fourteen
    ["methyl propanoate", "CCC(=O)OC", ["ester O O | acid"]],
    ["valerolactone", "O=C1CCCCO1", ["ester O ring O | acid"]],
    ["a 14-membered lactone", "O=C1CCCCCCCCCCCCO1", ["ester O ring O | acid"]],
    // the O carries another acyl carbon: each of the two an anhydride, in a ring too
    ["acetic anhydride", "CC(=O)OC(C)=O", ["anhydride O O | acid", "anhydride O O | acid"]],
    ["succinic anhydride", "O=C1CCC(=O)O1", ["anhydride O ring O | acid", "anhydride O ring O | acid"]],
    // one N: an amide - secondary, a lactam, a hydrazide, a Weinreb amide (its O is the N's, not the carbon's), formamide
    ["N-methylpropanamide", "CCC(=O)NC", ["amide O N | acid"]],
    ["valerolactam", "O=C1CCCCN1", ["amide O ring N | acid"]],
    ["acetohydrazide", "CC(=O)NN", ["amide O N | acid"]],
    ["N-methoxy-N-methylacetamide", "CC(=O)N(C)OC", ["amide O N | acid"]],
    ["formamide", "NC=O", ["amide O N | acid"]],
    // an imide is two amides; 2-pyridone written with its double bonds in place is a lactam
    ["succinimide", "O=C1CCC(=O)N1", ["amide O ring N | acid", "amide O ring N | acid"]],
    ["2-pyridone", "O=C1C=CC=CN1", ["amide O ring N | acid"]],
    // an acyl on a ring N: the carbon itself in no ring (Ac-Pro-NHMe's two amides)
    ["Ac-Pro-NHMe", "CC(=O)N1CCCC1C(=O)NC", ["amide O N | acid", "amide O N | acid"]],
    // two of O and N: a carbamate, a carbonate, a urea, open or in a ring
    ["methyl N-methylcarbamate", "CNC(=O)OC", ["carbamate O N O | acid"]],
    ["dimethyl carbonate", "COC(=O)OC", ["carbonate O O O | acid"]],
    ["N,N'-dimethylurea", "CNC(=O)NC", ["urea O N N | acid"]],
    ["ethylene carbonate", "O=C1OCCO1", ["carbonate O ring O O | acid"]],
    ["imidazolidin-2-one", "O=C1NCCN1", ["urea O ring N N | acid"]],
    ["oxazolidin-2-one", "O=C1NCCO1", ["carbamate O ring N O | acid"]],
    // di-tert-butyl dicarbonate: each carbon has two O on single bonds, so a carbonate, not an anhydride
    ["di-tert-butyl dicarbonate", "CC(C)(C)OC(=O)OC(=O)OC(C)(C)C", ["carbonate O O O | acid", "carbonate O O O | acid"]],
    // no O or N on a single bond: an S, a thioester; a halogen, an acyl halide
    ["S-methyl thioacetate", "CC(=O)SC", ["thioester O S |"]],
    ["acetyl chloride", "CC(=O)Cl", ["acyl halide O Cl |"]],
    // an S or a halogen beside an O or an N leaves the kind theirs
    ["methyl chloroformate", "ClC(=O)OC", ["ester O Cl O | acid"]],
    ["dimethylcarbamoyl chloride", "ClC(=O)N(C)C", ["amide O Cl N | acid"]],
    // a Si on a single bond counts as a carbon does: an acylsilane is a ketone
    ["acetyltrimethylsilane", "CC(=O)[Si](C)(C)C", ["ketone O |"]],
    // the C=C of an enone is no acyl's
    ["but-3-en-2-one", "CC(=O)C=C", ["ketone O |"]],
    // the S and N forms keep their kinds; none is an acid's carbonyl
    ["N-methylthioacetamide", "CC(=S)NC", ["amide S N |"]],
    ["acetamidine", "CC(=N)N", ["amide N N |"]],
    ["methylguanidine", "NC(=N)NC", ["urea N N N |"]],
    ["acetone oxime", "CC(C)=NO", ["ketone N |"]],
  ])("%s", (_name, smiles, kinds) => {
    expect(read(smiles)).toEqual(kinds);
  });

  it("reads every amide and ester of a cyclic peptide or depsipeptide as such, each carbon in the ring", () => {
    // cyclo(Gly4): four ring amides
    expect(read("O=C1CNC(=O)CNC(=O)CNC(=O)CN1")).toEqual(Array(4).fill("amide O ring N | acid"));
    // a twelve-membered depsipeptide: ester, amide, ester, amide round the ring, by the atom that follows each carbon's other side
    expect(read("O=C1CNC(=O)COC(=O)CNC(=O)CO1")).toEqual(["ester O ring O | acid", "amide O ring N | acid", "ester O ring O | acid", "amide O ring N | acid"]);
  });
});

describe("what is no acyl carbon", () => {
  it.each([
    // two double bonds at the carbon: CO2, a ketene, an isocyanate
    ["carbon dioxide", "O=C=O"],
    ["ketene", "C=C=O"],
    ["methyl isocyanate", "CN=C=O"],
    // a ring's own C=N: pyridine's, as written with its double bonds in place, and a 2-imidazoline's
    ["pyridine", "C1=CC=NC=C1"],
    ["2-methyl-2-imidazoline", "CC1=NCCN1"],
    // no double bond to an O, an S or an N
    ["propene", "CC=C"],
    ["ethanol", "CCO"],
  ])("%s", (_name, smiles) => {
    expect(read(smiles)).toEqual([]);
  });

  it("is no acid's carbonyl where there is no acyl", () => {
    expect(isAcidCarbonyl(undefined)).toBe(false);
    expect(isAcidCarbonyl(null)).toBe(false);
  });
});

describe("the reading's atoms", () => {
  it("names the carbon, the atom of its double bond and its hetero atoms in the order of its bonds", () => {
    // methyl N-methylcarbamate: C0 N1 C2 (=O3) O4 C5
    const acyls = factsOf(fromSmiles("CNC(=O)OC")).acyls;
    expect([...acyls.keys()]).toEqual([2]);
    const a = acyls.get(2)!;
    expect([a.carbon, a.double, a.form, [...a.hetero], a.kind, a.inRing]).toEqual([2, 3, "O", [1, 4], "carbamate", false]);
  });
});

describe("an acyl's own straight chain", () => {
  // (the acyl carbon and the carbons on from it to the chain's end, in order; null where the chain branches, carries anything but H, or
  //  meets a ring - or where the acyl carbon has no carbon on it, or two)
  it.each([
    // methyl palmitate: C0..C14 the chain from its end, C15 the acyl carbon, =O16, O17, C18 the methyl
    ["methyl palmitate", "CCCCCCCCCCCCCCCC(=O)OC", 15, [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]],
    // methyl oleate's: its cis C=C 8=9 within it
    ["methyl oleate", "CCCCCCCC/C=C\\CCCCCCCC(=O)OC", 17, [17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]],
    // stearic acid, from its C-1
    ["stearic acid", "CCCCCCCCCCCCCCCCCC(=O)O", 17, Array.from({ length: 18 }, (_, k) => 17 - k)],
    // an amide's: N-methyl hexanamide, C5 the acyl carbon
    ["N-methylhexanamide", "CCCCCC(=O)NC", 5, [5, 4, 3, 2, 1, 0]],
    // a triple bond within it: methyl hex-5-ynoate, C5 the acyl carbon
    ["methyl hex-5-ynoate", "C#CCCCC(=O)OC", 5, [5, 4, 3, 2, 1, 0]],
    // an acetyl's: the acyl carbon and its methyl
    ["ethyl acetate", "CC(=O)OCC", 1, [1, 0]],
  ])("%s", (_name, smiles, carbon, chain) => {
    expect(factsOf(fromSmiles(smiles)).acyls.get(carbon)!.chain).toEqual(chain);
  });

  it.each([
    // a branch: methyl 2-methylhexanoate
    ["methyl 2-methylhexanoate", "CCCCC(C)C(=O)OC", 6],
    // an OH on it: methyl 3-hydroxybutanoate
    ["methyl 3-hydroxybutanoate", "CC(O)CC(=O)OC", 4],
    // a ring at its end: methyl benzoate's carbon on a ring; methyl phenylacetate's chain into one
    ["methyl benzoate", "c1ccccc1C(=O)OC", 6],
    ["methyl phenylacetate", "c1ccccc1CC(=O)OC", 7],
    // two carbons on the acyl carbon: a ketone; none: a formate
    ["butanone", "CCC(=O)C", 2],
    ["methyl formate", "O=COC", 1],
    // an amino acid's: alanine's carbonyl, its alpha carbon carrying the N
    ["alanine", "C[C@@H](C(=O)O)N", 2],
  ])("none for %s", (_name, smiles, carbon) => {
    expect(factsOf(fromSmiles(smiles)).acyls.get(carbon)!.chain).toBeNull();
  });
});
