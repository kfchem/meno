import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { fragmentOf } from "./table";
import { DYES } from "./table/dyes";

/** Dyes and molecules of materials; each structure by hand from the systematic name, before the name was read. */
const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};
const KNOWN: [name: string, ...smiles: string[]][] = [
  ["triptycene", "c1ccc2c(c1)C1c3ccccc3C2c2ccccc12"],
  ["9,10-dihydro-9,10-[1,2]benzenoanthracene", "c1ccc2c(c1)C1c3ccccc3C2c2ccccc12"],
  // (three groups turned the same way about the axis)
  ["2,7,14-tribromotriptycene", "Brc1ccc2c(c1)C1c3cc(Br)ccc3C2c2ccc(Br)cc12"],
  ["truxene", "C1c2ccccc2-c2c1c1-c3ccccc3Cc1c1-c3ccccc3Cc21"],
  ["10,15-dihydro-5H-diindeno[1,2-a:1',2'-c]fluorene", "C1c2ccccc2-c2c1c1-c3ccccc3Cc1c1-c3ccccc3Cc21"],
  ["2,7,12-tribromotruxene", "C1c2cc(Br)ccc2-c2c1c1-c3ccc(Br)cc3Cc1c1-c3ccc(Br)cc3Cc21"],
  ["anthra[2,1,9-def:6,5,10-d'e'f']diisoquinoline-1,3,8,10(2H,9H)-tetrone", "O=C1NC(=O)c2ccc3c4ccc5C(=O)NC(=O)c6ccc(c7ccc1c2c37)c4c56"],
  ["fluorescein", "O=C1OC2(c3ccccc13)c1ccc(O)cc1Oc1cc(O)ccc12", "OC(=O)c1ccccc1C1=C2C=CC(=O)C=C2Oc2cc(O)ccc12"],
  ["4',5'-dibromofluorescein", "O=C1OC2(c3ccccc13)c1ccc(O)c(Br)c1Oc1c(Br)c(O)ccc12"],
  ["rhodamine B", "CCN(CC)c1ccc2c(c1)OC1=CC(=[N+](CC)CC)C=CC1=C2c1ccccc1C(=O)O.[Cl-]"],
  ["rhodamine 6G", "CCNc1cc2OC3=CC(=[NH+]CC)C(C)=CC3=C(c3ccccc3C(=O)OCC)c2cc1C.[Cl-]"],
  ["methylene blue", "CN(C)c1ccc2N=C3C=CC(=[N+](C)C)C=C3Sc2c1.[Cl-]"],
  ["crystal violet", "CN(C)c1ccc(cc1)C(c1ccc(cc1)N(C)C)=C1C=CC(=[N+](C)C)C=C1.[Cl-]"],
  ["malachite green", "CN(C)c1ccc(cc1)C(c1ccccc1)=C1C=CC(=[N+](C)C)C=C1.[Cl-]"],
  ["methyl orange", "CN(C)c1ccc(cc1)N=Nc1ccc(cc1)S(=O)(=O)[O-].[Na+]"],
  ["methyl red", "CN(C)c1ccc(cc1)N=Nc1ccccc1C(=O)O"],
  ["quinacridone", "O=c1c2ccccc2[nH]c2cc3c(cc12)[nH]c1ccccc1c3=O"],
  ["2,9-dimethylquinacridone", "O=c1c2cc(C)ccc2[nH]c2cc3c(cc12)[nH]c1ccc(C)cc1c3=O"],
  ["indigo", "O=C1c2ccccc2N/C1=C1\\C(=O)c2ccccc2N1"],
  ["6,6'-dibromoindigo", "O=C1c2ccc(Br)cc2N/C1=C1\\C(=O)c2ccc(Br)cc2N1"],
  ["alizarin", "O=C1c2ccccc2C(=O)c2c1ccc(O)c2O"],
  ["tetrathiafulvalene", "C1=CSC(S1)=C1SC=CS1"],
  ["7,7,8,8-tetracyanoquinodimethane", "N#CC(C#N)=C1C=CC(=C(C#N)C#N)C=C1"],
  ["4,4-difluoro-4-bora-3a,4a-diaza-s-indacene", "F[B-]1(F)n2cccc2C=C2C=CC=[N+]12"],
  ["tetraphenylethylene", "c1ccccc1C(c1ccccc1)=C(c1ccccc1)c1ccccc1"],
];

describe("dyes and molecules of materials", () => {
  it.each(KNOWN)("%s", (name, ...smiles) => expect(read(name)).toEqual(smiles.map((s) => identity(smilesInput(s) as IdentityInput).text)));

  it("each atom of a row has a place of its own", () => {
    for (const row of DYES) {
      const locants = fragmentOf(row, row.structure).atoms.map((a) => a.locant).filter(Boolean);
      expect(new Set(locants).size, row.word).toBe(locants.length);
    }
  });
});
