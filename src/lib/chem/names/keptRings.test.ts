import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { fragmentOf, structuresOf } from "./table";
import { FUSED } from "./table/fused";
import { writeName } from "./write";

const input = (smiles: string) => smilesInput(smiles) as IdentityInput;
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Rule, name, structure: the structures drawn by hand from the places the compounds are known by. */
const KNOWN: [string, string, string][] = [
  ["P-25.1.2.1", "6,13-dibromopentacene", "Brc1c2cc3ccccc3cc2c(Br)c2cc3ccccc3cc12"],
  ["P-25.1.2.2", "7,12-dimethyltetraphene", "Cc1c2ccccc2c(C)c2c1ccc1ccccc12"],
  ["P-25.1.1", "3-bromofluoranthene", "Brc1ccc2c3ccccc3c3cccc1c23"],
  ["P-25.1.1", "1,2,3,5,6,7-hexahydro-s-indacen-4-amine", "Nc1c2CCCc2cc2CCCc12"],
  ["P-25.1.1", "7,12-dihydropleiadene", "C1c2ccccc2Cc2cccc3cccc1c23"],
  ["P-25.1.2.7", "4,5-dihydroacephenanthrylene", "C1Cc2cccc3c2c1cc1ccccc13"],
  ["P-25.1.1", "picene", "c1ccc2c(c1)ccc1c2ccc2c1ccc1ccccc12"],
  ["P-25.2.1", "1H-perimidine", "c1cc2cccc3c2c(c1)N=CN3"],
  ["P-25.2.1", "4,7-phenanthroline", "c1cnc2ccc3ncccc3c2c1"],
  ["P-25.2.2.2", "oxanthrene", "c1ccc2c(c1)Oc1ccccc1O2"],
  ["P-25.2.2.2", "thianthrene", "c1ccc2c(c1)Sc1ccccc1S2"],
  ["P-25.2.2.3", "phenoxathiine", "c1ccc2c(c1)Oc1ccccc1S2"],
  ["P-25.2.2.3", "10-chloro-5,10-dihydrophenazarsinine", "Cl[As]1c2ccccc2Nc2ccccc12"],
  ["P-25.3.1.3", "benzo[a]tetracene", "c1ccc2c(c1)ccc1cc3cc4ccccc4cc3cc12"],
];

describe("every kept name of a fused ring system (tables 2.7, 2.8 and 2.9)", () => {
  it.each(KNOWN)("%s: %s", (_rule, name, smiles) => {
    expect(read(name)).toEqual([identity(input(smiles)).text]);
    const w = writeName(input(smiles));
    expect("name" in w ? w.name : w).toBe(name);
  });

  it("each has a numbering, no two atoms with one locant", () => {
    // (the late rows are systematic words, no kept ones: fused.test.ts numbers them)
    for (const row of FUSED.filter((r) => !r.late)) for (const s of structuresOf(row)) {
      const locants = fragmentOf(row, s).atoms.map((a) => a.locant);
      expect(new Set(locants).size, row.word).toBe(locants.length);
    }
  });

  it("more than three rings alike are read on one (P-25.3.6.1)", () => {
    expect(read("tetrabenzo[a,c,h,j]phenazine")).toEqual([identity(input("c1ccc2c(c1)c1ccccc1c1nc3c4ccccc4c4ccccc4c3nc21")).text]);
  });
});
