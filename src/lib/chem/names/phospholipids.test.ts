import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { readName } from "./read";
import { INOSITOL_ON_PHOSPHORUS } from "./table/lipids";

const every = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const known = (smiles: string) => identity(fromSmiles(smiles) as never).text;

const OLEOYL = "C(=O)CCCCCCC/C=C\\CCCCCCCC";
const CHOLINE = "OP(=O)([O-])OCC[N+](C)(C)C";
/** The names are made by the rule said; the structures are worked out by hand from the projection with carbon 1 on top and the oxygen at 2 to the left. */
const READ: [string, string, string][] = [
  ["Lip-2.11", "1-acetyl-2-oleoyl-sn-glycero-3-phosphocholine", `CC(=O)OC[C@H](C${CHOLINE})O${OLEOYL}`],
  ["Lip-2.11", "1,2-diacetylglycero-3-phosphate", "CC(=O)OCC(COP(=O)(O)O)OC(C)=O"],
  ["Lip-2.3", "1,2-dibutanoylphosphatidylcholine", `CCCC(=O)OC[C@H](C${CHOLINE})OC(=O)CCC`],
  ["Lip-2.3", "dibutanoylphosphatidylcholine", `CCCC(=O)OC[C@H](C${CHOLINE})OC(=O)CCC`],
  ["Lip-2.3", "1-acetyl-2-butanoyl-3-sn-phosphatidyl-L-serine", "CC(=O)OC[C@H](COP(=O)(O)OC[C@H](N)C(=O)O)OC(=O)CCC"],
  ["Lip-2.3", "1,2-dibutanoylphosphatidic acid", "CCCC(=O)OC[C@H](COP(=O)(O)O)OC(=O)CCC"],
  ["Lip-2.3", "1,3-dibutanoyl-2-phosphatidic acid", "CCCC(=O)OCC(OP(=O)(O)O)COC(=O)CCC"],
  ["Lip-2.6", "1-butanoyllysophosphatidylcholine", `CCCC(=O)OC[C@@H](O)C${CHOLINE}`],
  ["Lip-2.6", "1-butanoyl-2-lysophosphatidylcholine", `CCCC(=O)OC[C@@H](O)C${CHOLINE}`],
  ["Lip-2.6", "2-butanoyl-1-lysophosphatidylcholine", `OC[C@H](C${CHOLINE})OC(=O)CCC`],
  ["Lip-2.7", "1-(1Z-hexadecenyl)-2-acetyl-sn-glycero-3-phosphocholine", `CCCCCCCCCCCCCC/C=C\\OC[C@H](C${CHOLINE})OC(C)=O`],
  ["Lip-2.10", "1-O-hexadecyl-2-acetyl-sn-glycero-3-phosphocholine", `CCCCCCCCCCCCCCCCOC[C@H](C${CHOLINE})OC(C)=O`],
  ["Lip-2.10", "1-oleyl-2-acetyl-sn-glycero-3-phosphocholine", `CCCCCCCC/C=C\\CCCCCCCCOC[C@H](C${CHOLINE})OC(C)=O`],
  ["Lip-2.4", "1,2-diacetyl-sn-glycero-3-phospho-(1'-sn-glycerol)", "CC(=O)OC[C@H](COP(=O)(O)OC[C@@H](O)CO)OC(C)=O"],
  ["Lip-2.4", "1,2-diacetyl-sn-glycero-3-phospho-(3'-sn-glycerol)", "CC(=O)OC[C@H](COP(=O)(O)OC[C@H](O)CO)OC(C)=O"],
  ["Lip-2.4", "1,2-diacetyl-sn-glycero-3-phosphoglycerol", "CC(=O)OC[C@H](COP(=O)(O)OCC(O)CO)OC(C)=O"],
  ["Lip-2.4", "1,3-bis(1,2-diacetyl-sn-glycero-3-phospho)glycerol", "CC(=O)OC[C@H](COP(=O)(O)OCC(O)COP(=O)(O)OC[C@@H](COC(C)=O)OC(C)=O)OC(C)=O"],
  ["Lip-2.4", "tetraacetylcardiolipin", "CC(=O)OC[C@H](COP(=O)(O)OCC(O)COP(=O)(O)OC[C@@H](COC(C)=O)OC(C)=O)OC(C)=O"],
  ["Lip-2.4", "1,1',2,2'-tetraacetylcardiolipin", "CC(=O)OC[C@H](COP(=O)(O)OCC(O)COP(=O)(O)OC[C@@H](COC(C)=O)OC(C)=O)OC(C)=O"],
  ["P-107.3.3", "1-acetyl-sn-glycero-3-phospho-(N-butanoyl)-L-serine", "CC(=O)OC[C@@H](O)COP(=O)(O)OC[C@H](NC(=O)CCC)C(=O)O"],
  ["P-107.3.3", "N-butanoyl-O-(1-acetyl-sn-glycero-3-phospho)-L-serine", "CC(=O)OC[C@@H](O)COP(=O)(O)OC[C@H](NC(=O)CCC)C(=O)O"],
  ["P-107.3.5", "N-butanoyl-1-acetyl-sn-glycero-3-phosphoethanolamine", "CC(=O)OC[C@@H](O)COP(=O)(O)OCCNC(=O)CCC"],
  ["P-107.3.2", "1,2-diacetyl-sn-glycerol 3-diphosphate", "CC(=O)OC[C@H](COP(=O)(O)OP(=O)(O)O)OC(C)=O"],
  ["P-101.8.1", "ent-1,2-diacetyl-sn-glycero-3-phosphate", "CC(=O)OC[C@@H](COP(=O)(O)O)OC(C)=O"],
  ["Lip-1.12", "tributanoylglycerol", "CCCC(=O)OCC(COC(=O)CCC)OC(=O)CCC"],
  ["Lip-1.12", "glycerol tributanoate", "CCCC(=O)OCC(COC(=O)CCC)OC(=O)CCC"],
  ["Lip-1.12", "glyceryl tricaprate", "CCCCCCCCCC(=O)OCC(COC(=O)CCCCCCCCC)OC(=O)CCCCCCCCC"],
  ["Lip-1.12", "glycerol 2-phosphate", "OCC(CO)OP(=O)(O)O"],
  ["Lip-1.12", "disodium glycerol 2-phosphate", "[Na+].[Na+].OCC(CO)OP(=O)([O-])[O-]"],
  ["Lip-1.12", "1,3-dinitroglycerol", "O=[N+]([O-])OCC(O)CO[N+](=O)[O-]"],
  ["P-107.4.2", "1,2-diacetyl-3-beta-D-galactosyl-sn-glycerol", "CC(=O)OC[C@H](CO[C@@H]1O[C@H](CO)[C@H](O)[C@H](O)[C@H]1O)OC(C)=O"],
  ["Lip-1.6", "1-[(9Z)-octadecenoyl]-sn-glycerol", `OC[C@H](O)CO${OLEOYL}`],
  ["Lip-1.6", "1-[(9Z,12Z)-octadecadienoyl]-sn-glycerol", "OC[C@H](O)COC(=O)CCCCCCC/C=C\\C/C=C\\CCCCC"],
  ["Lip-1.6", "1-nervonoyl-sn-glycerol", "OC[C@H](O)COC(=O)CCCCCCCCCCCCC/C=C\\CCCCCCCC"],
  ["Lip-1.6", "1-stearidonoyl-sn-glycerol", "OC[C@H](O)COC(=O)CCCC/C=C\\C/C=C\\C/C=C\\C/C=C\\CC"],
];

describe("glycerophospholipids and their kin by name", () => {
  it.each(READ)("%s: %s", (_, name, smiles) => expect(every(name)[0]).toBe(known(smiles)));

  it("reads an ethanolamine ester as the rule draws it, and then as its inner salt", () => {
    expect(every("1,2-diacetyl-sn-glycero-3-phosphoethanolamine")).toEqual(["CC(=O)OC[C@H](COP(=O)(O)OCCN)OC(C)=O", "CC(=O)OC[C@H](COP(=O)([O-])OCC[NH3+])OC(C)=O"].map(known));
  });

  // (Lip-1.13: "rac-" is equal parts of both mirror images, so the centre stands in space and is marked as both; "X-" says nothing of it. `at`: the centre's atom in the line)
  it.each([
    ["rac-1-hexadecylglycerol", "CCCCCCCCCCCCCCCCOC[C@@H](O)CO", 18],
    ["1-butanoyl-rac-glycerol", "CCCC(=O)OC[C@@H](O)CO", 7],
    ["rac-glycerol 1-butanoate", "CCCC(=O)OC[C@@H](O)CO", 7],
    ["rac-1,2-diacetylglycero-3-phosphocholine", `CC(=O)OC[C@H](C${CHOLINE})OC(C)=O`, 5],
    ["1,2-diacetyl-rac-glycero-3-phosphate", "CC(=O)OC[C@H](COP(=O)(O)O)OC(C)=O", 5],
    ["1,2-diacetyl-sn-glycero-3-phospho-rac-glycerol", "CC(=O)OC[C@H](COP(=O)(O)OC[C@@H](O)CO)OC(C)=O", 13],
    ["1,2-diacetyl-rac-glycero-3-phospho-L-serine", "CC(=O)OC[C@H](COP(=O)(O)OC[C@H](N)C(=O)O)OC(C)=O", 5],
  ])("keeps of %s that it is both mirror images", (name, smiles, at) =>
    expect(every(name)[0]).toBe(identity({ ...(fromSmiles(smiles) as object), groups: [{ kind: "and", atoms: [at] }] } as never).text));

  it.each([
    ["1,3-diacetyl-rac-glycerol", "CC(=O)OCC(O)COC(C)=O"],
    ["rac-glycerol", "OCC(O)CO"],
    ["1-phosphono-rac-glycero-3-phosphate", "OP(=O)(O)OCC(O)COP(=O)(O)O"],
    ["1-butanoyl-X-glycerol", "CCCC(=O)OCC(O)CO"],
    ["1,2-dibutanoyl-X-glycero-3-phosphate", "CCCC(=O)OCC(COP(=O)(O)O)OC(=O)CCC"],
  ])("marks nothing in %s", (name, smiles) => expect(every(name)[0]).toBe(known(smiles)));

  it("reads the rule's name of an ethanolamine ester and its systematic one alike", () => {
    expect(every("1,2-di(butanoyl)-sn-glycero-3-phosphoethanolamine")[0]).toBe(every("(2R)-3-{[(2-aminoethoxy)hydroxyphosphoryl]oxy}propane-1,2-diyl di(butanoate)")[0]);
  });

  it("gives the L-serine ester first where the hand is not said, and both lyso ones where the place is not", () => {
    expect(every("1-acetyl-sn-glycero-3-phosphoserine")).toEqual(["CC(=O)OC[C@@H](O)COP(=O)(O)OC[C@H](N)C(=O)O", "CC(=O)OC[C@@H](O)COP(=O)(O)OCC(N)C(=O)O"].map(known));
    expect(every("butanoyllysophosphatidylcholine")).toEqual([`CCCC(=O)OC[C@@H](O)C${CHOLINE}`, `OC[C@H](C${CHOLINE})OC(=O)CCC`].map(known));
  });

  // (the inositol reader numbers by I-4; the line here has to be the same compound at every place)
  it.each([2, 3, 4, 5, 6])("puts a phosphate at %i of the inositol where its own name does", (at) => {
    const line = INOSITOL_ON_PHOSPHORUS.replace(/\{(\d)\}/g, (_, l: string) => (Number(l) === at ? "(P(=O)(O)O)" : ""));
    expect(known(`OP(=O)(O)${line}`)).toBe(every(`1D-myo-inositol 1,${at}-bisphosphate`)[0]);
    expect(every(`1,2-diacetyl-sn-glycero-3-phospho-(1D-myo-inositol ${at}-phosphate)`)[0]).toBe(known(`CC(=O)OC[C@H](COP(=O)(O)${line})OC(C)=O`));
  });

  it.each(["phosphatidylcholine", "3-sn-phosphatidylserine", "phosphatidic acid", "lysophosphatidylcholine", "1-acetylphosphatidylcholine", "cardiolipin", "plasmenylethanolamine"])("says of %s that its acids are not said", (name) =>
    expect(every(name)[0]).toContain("the acids on its glycerol are not said"));

  it.each(["PC(16:0/18:1)", "1-16:0-2-18:1-sn-glycero-3-phosphocholine"])("says of %s that the double bonds have no place", (name) => expect(every(name)[0]).toContain("where the double bonds are is not said"));

  it.each(["2-methylglycerol", "1-chloro-sn-glycerol", "1,2,3-triacetyl-sn-glycero-3-phosphocholine", "4-acetyl-sn-glycerol", "glyceryl monostearate"])("refuses %s", (name) => expect("stopped" in readName(name)).toBe(true));
});
