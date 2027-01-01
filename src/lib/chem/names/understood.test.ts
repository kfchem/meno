import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity } from "../identity";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const of = (smiles: string) => identity(fromSmiles(smiles) as never).text;
/** The first reading; `later`: one that comes after it; `only`: there is no other. */
type Row = [name: string, first: string, more?: { later?: string[]; only?: true }];
const check = (rows: Row[]) =>
  it.each(rows)("%s", (name, first, more = {}) => {
    const all = read(name);
    expect(all[0]).toBe(of(first));
    for (const s of more.later ?? []) expect(all.slice(1)).toContain(of(s));
    if (more.only) expect(all).toHaveLength(1);
  });
const only = { only: true } as const;

// P-32.3 (allyl), P-31.1.4: the group of the diphosphate the terpenes are made from
describe("dimethylallyl is 3-methylbut-2-en-1-yl where no places say another", () => {
  check([["dimethylallyl bromide", "BrCC=C(C)C", only], ["4-(dimethylallyl)phenol", "Oc1ccc(cc1)CC=C(C)C", only], ["6-dimethylallylnaphthalene-2-ol", "Oc1ccc2cc(ccc2c1)CC=C(C)C", only], ["1,1-dimethylallyl bromide", "BrC(C)(C)C=C", only], ["4-(1,1-dimethylallyl)phenol", "Oc1ccc(cc1)C(C)(C)C=C", only]]);
});

// a row head to tail, the last part with the free valence (1 to 3 of it), the first at its end
describe("two groups of terpenes in one word are one row", () => {
  check([
    ["nerylneryl bromide", "BrC/C=C(/C)CC/C=C(/C)CC/C=C(/C)CCC=C(C)C", only],
    ["geranylneryl bromide", "BrC/C=C(/C)CC/C=C(\\C)CC/C=C(\\C)CCC=C(C)C", only],
    ["geranylfarnesyl bromide", "BrC/C=C(\\C)CC/C=C(\\C)CC/C=C(\\C)CC/C=C(\\C)CCC=C(C)C", only],
    ["farnesylgeranyl bromide", "BrC/C=C(\\C)CC/C=C(\\C)CC/C=C(\\C)CC/C=C(\\C)CCC=C(C)C", only],
  ]);
  it.each(["nerylgeranyl", "farnesylfarnesyl", "farnesylneryl"])("%s has no such use", (w) => expect(read(`${w} bromide`)[0]).toBe(`"${w}" by itself does not say one compound.`));
});

// P-29.6.2.3: the ring's own number stands before its word
describe("a number right before a ring's word is the ring's", () => {
  check([
    ["1-naphthylacetate", "[O-]C(=O)Cc1cccc2ccccc12", only], ["2-naphthylacetate", "[O-]C(=O)Cc1ccc2ccccc2c1", only], ["2-naphthylacetic acid", "OC(=O)Cc1ccc2ccccc2c1", only],
    ["2-pyridylacetate", "[O-]C(=O)Cc1ccccn1", only], ["2-thienylacetate", "[O-]C(=O)Cc1cccs1", only], ["3-indolylacetate", "[O-]C(=O)Cc1c[nH]c2ccccc12", only],
    ["2-naphthylmyristate", "CCCCCCCCCCCCCC(=O)Oc1ccc2ccccc2c1", { later: ["[O-]C(=O)C(CCCCCCCCCCCC)c1ccc2ccccc2c1"] }],
    ["2-naphthyl acetate", "CC(=O)Oc1ccc2ccccc2c1", only],
    ["3-pyridylalanine", "NC(Cc1cccnc1)C(=O)O"], ["2-naphthyl-L-alanine", "N[C@@H](Cc1ccc2ccccc2c1)C(=O)O"],
    ["2-pyridylacetamide", "NC(=O)Cc1ccccn1", { later: ["CC(=O)Nc1ccccn1"] }],
    // (5 is no number of the ring's word in use)
    ["5-naphthylpentanoic acid", "OC(=O)CCCCc1cccc2ccccc12", { later: ["OC(=O)CCCCc1ccc2ccccc2c1"] }],
  ]);
});

// P-65.2.1.5, P-66.1.4.1.1: the acyl group of thiocarbamic acid
describe("thiocarbamoyl is one word", () => {
  check([["N-phenylthiocarbamoyl chloride", "ClC(=S)Nc1ccccc1", only], ["dimethylthiocarbamoyl chloride", "ClC(=S)N(C)C", only], ["S-(N-phenylethylthiocarbamoyl)-L-cysteine", "N[C@@H](CSC(=S)NCCc1ccccc1)C(=O)O"], ["[(phenylthio)carbamoyl]acetic acid", "OC(=O)CC(=O)NSc1ccccc1", only]]);
});

// P-22.2.6, P-22.2.7: phosphorus(V) and nitrogen in turn, two bonds of each phosphorus left
describe("cyclophosphazenes", () => {
  check([["cyclotriphosphazene", "[PH2]1=N[PH2]=N[PH2]=N1", { later: ["P1=NPNPN1"] }], ["hexachlorocyclotriphosphazene", "P1(Cl)(Cl)=NP(Cl)(Cl)=NP(Cl)(Cl)=N1", only], ["2,2-dichloro-4,4,6,6-tetraphenoxycyclotriphosphazene", "P1(Cl)(Cl)=NP(Oc2ccccc2)(Oc2ccccc2)=NP(Oc2ccccc2)(Oc2ccccc2)=N1", only], ["octamethylcyclotetraphosphazene", "P1(C)(C)=NP(C)(C)=NP(C)(C)=NP(C)(C)=N1", only]]);
});

// P-22.2.1, P-31.1.4.2.4
describe("triazole without its places is the 1,2,4 one first, and the 1,2,3 one after it", () => {
  check([
    ["triazole", "c1nc[nH]n1", { later: ["c1c[nH]nn1"] }], ["3-aminotriazole", "Nc1nc[nH]n1"], ["aminotriazole", "Nc1nc[nH]n1", { later: ["Nc1c[nH]nn1"] }],
    ["4,5-dimethyltriazole", "Cc1nncn1C", { later: ["Cc1[nH]nnc1C"] }], ["3-amino-5-mercaptotriazole", "Nc1n[nH]c(S)n1"],
    ["benzotriazole", "c1ccc2[nH]nnc2c1"], ["4-phenyl-1H-1,2,3-triazole", "c1ccccc1-c1c[nH]nn1", only],
  ]);
});

// P-15.6.1, P-31.1.4.2.4
describe("indole's acids have their chain on 3 first, and indole its hydrogen on nitrogen", () => {
  check([
    ["indoleacetic acid", "OC(=O)Cc1c[nH]c2ccccc12", { later: ["OC(=O)Cc1cc2ccccc2[nH]1"] }], ["2-hydroxyindoleacetic acid", "OC(=O)Cc1c(O)[nH]c2ccccc12"], ["5-hydroxyindoleacetic acid", "OC(=O)Cc1c[nH]c2ccc(O)cc12"],
    ["indolepropionic acid", "OC(=O)CCc1c[nH]c2ccccc12"], ["indolebutyrate", "[O-]C(=O)CCCc1c[nH]c2ccccc12"], ["3-methylindoleacetic acid", "OC(=O)Cc1[nH]c2ccccc2c1C"],
  ]);
  it("the form without hydrogen on nitrogen comes last", () => expect(read("2-hydroxyindoleacetic acid").indexOf(of("OC(=O)CC1(O)N=c2ccccc2=C1"))).toBe(read("2-hydroxyindoleacetic acid").length - 1));
});

// P-63.2.5, P-15.2
describe("two different groups on a sulfide, with groups of their own", () => {
  check([["hydroxyethyl methyl sulfide", "CSCCO", { later: ["CSC(C)O"] }], ["hydroxymethyl phenyl sulfide", "OCSc1ccccc1", only], ["S-(2-hydroxyethyl) dihydrogen phosphorothioate", "OCCSP(=O)(O)O", only], ["hydroxyethyl methyl ether", "COCCO"], ["hydroxypropyl ethyl ketone", "OCCCC(=O)CC"], ["hydroxyethyl methyl sulfoxide", "CS(=O)CCO"]]);
});

// P-65.1.2.4, P-67.1.4.1.1, P-102.5.6.1.2: a phosphoric group on a hydroxy acid's oxygen
describe("phospho on a hydroxy acid is on its oxygen", () => {
  check([
    ["2-phosphoglycolic acid", "OC(=O)COP(=O)(O)O", only], ["phosphoglycolate", "[O-]C(=O)COP(=O)(O)O", { later: ["[O-]C(=O)COP(=O)([O-])[O-]"] }], ["2-phosphonatoglycolate", "[O-]C(=O)COP(=O)([O-])[O-]", only],
    ["3-phosphonatoglycerate", "[O-]C(=O)C(O)COP(=O)([O-])[O-]", only], ["2-phosphoglyceric acid", "OC(=O)C(CO)OP(=O)(O)O", only], ["3-phospho-D-glyceric acid", "OC(=O)[C@H](O)COP(=O)(O)O", only], ["phospholactic acid", "OC(=O)C(C)OP(=O)(O)O", only], ["phosphoenolpyruvic acid", "OC(=O)C(=C)OP(=O)(O)O", only],
  ]);
});

describe("a name in general use for one compound", () => {
  check([["methyldibromoglutaronitrile", "N#CCCC(Br)(CBr)C#N", only]]);
});
