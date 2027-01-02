import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { fusedNumberings } from "../perception/locants";
import { readName } from "./read";
import { fragmentOf, formsOf, type Row } from "./table";
import { FUSED } from "./table/fused";
import { writeName } from "./write";

const input = (smiles: string) => smilesInput(smiles) as IdentityInput;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Rule, preferred name, structure: each name worked out by the rule, each structure drawn by hand. */
const KNOWN: [string, string, string][] = [
  ["P-25.1.1", "naphthalene", "c1ccc2ccccc2c1"],
  ["P-25.1.1", "azulene", "c1ccc2cccc2cc1"],
  ["P-25.1.1", "anthracene-9,10-dione", "O=C1c2ccccc2C(=O)c2ccccc12"],
  ["P-25.1.1", "phenanthrene-9-carbaldehyde", "O=Cc1cc2ccccc2c2ccccc12"],
  ["P-25.1.1", "pyren-1-ol", "Oc1ccc2ccc3cccc4ccc1c2c34"],
  ["P-25.2.1", "quinolin-8-ol", "Oc1cccc2cccnc12"],
  ["P-25.2.1", "7-chloroquinolin-4-amine", "Nc1ccnc2cc(Cl)ccc12"],
  ["P-25.2.1", "1,8-naphthyridine", "c1cnc2ncccc2c1"],
  ["P-25.2.1", "1,10-phenanthroline", "c1cnc2c(c1)ccc1cccnc12"],
  ["P-25.2.1", "9H-carbazole", "c1ccc2c(c1)[nH]c1ccccc12"],
  ["P-25.2.1", "2-(1H-indol-3-yl)ethan-1-amine", "NCCc1c[nH]c2ccccc12"],
  ["P-25.2.1", "4H-1-benzopyran-4-one", "O=c1ccoc2ccccc12"],
  ["P-25.2.2.4", "1-benzofuran-2-carboxylic acid", "OC(=O)c1cc2ccccc2o1"],
  ["P-25.2.2.4", "2-benzofuran", "c1ccc2cocc2c1"],
  ["P-25.2.2.4", "1,3-benzothiazole-2-thiol", "Sc1nc2ccccc2s1"],
  ["P-25.2.2.4", "1H-1,3-benzimidazole", "c1ccc2[nH]cnc2c1"],
  ["P-25.2.2.4", "4H-3,1-benzoxazine", "C1OC=Nc2ccccc12"],
  ["P-25.2.2.4", "3-benzoxepine", "C1=COC=Cc2ccccc12"],
  // the indicated hydrogen lowest, the suffix after it, then hydro
  ["P-14.4", "1H-phenalen-4-ol", "C1C=CC2=C(O)C=CC3=CC=CC1=C23"],
  ["P-14.4", "(1H-inden-3-yl)acetic acid", "OC(=O)CC1=CCc2ccccc12"],
  ["P-14.4", "1H-isoindole-1,3(2H)-dione", "O=C1NC(=O)c2ccccc12"],
  ["P-14.4", "3,4-dihydronaphthalen-1(2H)-one", "O=C1CCCc2ccccc12"],
  ["P-14.4", "octahydronaphthalen-4a(2H)-ol", "OC12CCCCC1CCCC2"],
  ["P-31.2.2", "4a,8a-dihydronaphthalene", "C1=CC2C=CC=CC2C=C1"],
  ["P-31.2.2", "decahydronaphthalene", "C1CCC2CCCCC2C1"],
  ["P-31.2.2", "(4as,8as)-decahydronaphthalene", "C1CC[C@H]2CCCC[C@H]2C1"],
  ["P-62.2.4", "N1,N1,N8,N8-tetramethylnaphthalene-1,8-diamine", "CN(C)c1cccc2cccc(N(C)C)c12"],
  // (the ring system before the single ring, one with nitrogen before one of carbon: P-44.2.1)
  ["P-44.2.1", "1-[(naphthalen-2-yl)methyl]-1H-indole", "c1ccc2cc(Cn3ccc4ccccc43)ccc2c1"],
  ["P-44.2.1", "5-(oxaziridin-2-yl)quinoline", "C1ON1c1cccc2ncccc12"],
];

describe("fused rings with a name of their own", () => {
  it.each(KNOWN)("%s: %s is written and read", (_rule, name, smiles) => {
    expect(writeName(input(smiles))).toEqual({ name, preferred: true });
    expect(read(name)).toEqual([identity(input(smiles)).text]);
  });

  it.each([
    ["2-naphthyl acetate", "CC(=O)Oc1ccc2ccccc2c1"],
    ["benzofuran", "c1ccc2occc2c1"],
    ["2H-chromene", "C1Oc2ccccc2C=C1"],
    ["isobenzofuran", "c1ccc2cocc2c1"],
  ])("reads the older %s", (name, smiles) => expect(read(name)).toEqual([identity(input(smiles)).text]));

  const numbered = (rows: readonly Row[]) => {
    for (const row of rows)
      for (const [places, structure] of row.isomers ? Object.entries(row.isomers) : [["", row.structure ?? ""]]) {
        const f = fragmentOf(row, structure);
        const ways = fusedNumberings({ atoms: f.atoms.map(({ el }) => ({ el })), bonds: f.bonds }, true)!;
        expect(ways.some((w) => w.locants.every((l, i) => f.atoms[w.atoms[i]].locant === l)), formsOf(row)[0].text).toBe(true);
        const hetero = f.atoms.filter((a) => a.el !== "C").map((a) => a.locant);
        if (places) expect(places.split(",").sort(), row.word).toEqual(hetero.sort());
      }
  };
  it("numbers every row as the rule or its entry does, its places those its name says", () => numbered(FUSED.filter((r) => !r.late)));

  // (benzene on a larger ring, P-25.2.2.4: the rows are made by one rule and are many, so that one of each size and number of atoms is gone through)
  it.each([["benzotetrazin(e)", 1], ["benzazocin(e)", 3], ["benzoxazocin(e)", 15], ["benzodiazonin(e)", 12], ["benzoxathionin(e)", 21], ["benzazecin(e)", 4]])("numbers each form of %s, %i of them", (word, n) => {
    const rows = FUSED.filter((r) => r.late && r.word === word);
    expect(rows.map((r) => Object.keys(r.isomers!).length)).toEqual([n]);
    numbered(rows);
  });

  it("does not say preferred what the rules leave to natural products, or to a choice that is not built", () => {
    for (const s of ["O=c1cc(-c2ccccc2)oc2ccccc12", "CC12CCCCC1CCC1C2CCC2CCCCC12"]) expect(writeName(input(s))).toMatchObject({ preferred: false });
  });

  it("names a system without a preferred row from its parts", () => {
    expect(writeName(input("c1ccc2c(c1)oc1ccccc12"))).toEqual({ name: "dibenzo[b,d]furan", preferred: true });
  });
});
