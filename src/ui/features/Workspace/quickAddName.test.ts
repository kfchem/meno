import { describe, expect, it } from "vitest";
import { resolve } from "./chem/resolve";
import { enterDoes, fieldRows } from "./quickAddSmiles";

// (the field's rows and what Enter does there, as typed: a lookup only where its row is chosen - never by typing)
const field = (typed: string, lookable: boolean) => fieldRows(resolve(typed, "molecule").readings, lookable && typed.trim().length > 0);

describe("Quick Add's field, where a plugin looks names up", () => {
  it('"CO": carbon monoxide first, methanol as a SMILES second, the lookup after them - Enter draws the gas, nothing sent', () => {
    const rows = field("CO", true);
    expect(rows.offered.map((r) => r.as)).toEqual(["label", "smiles"]);
    expect(rows.rows).toBe(3);
    expect([0, 1, 2].map((c) => enterDoes(rows, c, false))).toEqual(["named", "smiles", "look up"]);
  });

  it('"NBS": N-bromosuccinimide first, the SMILES second, the lookup third - never one without the other shown', () => {
    const rows = field("NBS", true);
    expect(rows.offered.map((r) => r.as)).toEqual(["label", "smiles"]);
    expect([0, 1, 2, 3].map((c) => enterDoes(rows, c, false))).toEqual(["named", "smiles", "look up", "look up"]);
  });

  it("letters that are a SMILES too and a compound's short name: the compound first, the SMILES the next row", () => {
    for (const typed of ["NBS", "NCS", "NIS", "PCC", "CSI", "BPO", "IBCF", "NPSP"]) {
      const rows = field(typed, false);
      expect([typed, ...rows.offered.slice(0, 2).map((r) => r.as), enterDoes(rows, 0, false), enterDoes(rows, 1, false)]).toEqual([typed, "label", "smiles", "named", "smiles"]);
    }
    // (CN, which no one writes for a compound, stays methylamine's SMILES)
    expect(resolve("CN", "molecule").readings.map((r) => r.as)).toEqual(["smiles"]);
  });

  it("short names and the solvents of spectra: read as they are typed, in small letters too", () => {
    const formula = (typed: string) => resolve(typed, "molecule").readings[0]?.formula;
    const read: [string, string][] = [
      ["THF", "C4H8O"], ["DMSO", "C2H6OS"], ["m-CPBA", "C7H5ClO3"], ["EDTA", "C10H16N2O8"], ["AIBN", "C8H12N4"], ["THP", "C5H10O"], ["ACN", "C2H3N"], ["MEK", "C4H8O"],
      ["DMSO-d6", "C2D6OS"], ["(CD3)2SO", "C2D6OS"], ["THF-d8", "C4D8O"], ["DMF-d7", "C3D7NO"], ["CD3OD", "CD4O"], ["C6D6", "C6D6"], ["(CD3)2CO", "C3D6O"], ["CDCl3", "CDCl3"], ["D2O", "D2O"], ["CD3CN", "C2D3N"],
      ["ninhydrin", "C9H6O4"], ["BINOL", "C20H14O2"], ["Mosher's acid", "C10H9F3O3"], ["Koser's reagent", "C13H13IO4S"],
    ];
    for (const [typed, is] of read) expect([typed, formula(typed)]).toEqual([typed, is]);
    for (const typed of ["thf", "edta", "aibn", "acn", "dmso-d6", "binol", "nbs", "koser's reagent"]) expect([typed, formula(typed)]).toEqual([typed, formula(typed.toUpperCase())]);
    for (const group of ["Ph", "Boc"]) expect(resolve(group, "molecule").readings).toEqual([]);
  });

  it("letters two compounds are called by: both offered, each by its name, and Enter draws the one chosen", () => {
    const names = (typed: string) => resolve(typed, "molecule").readings.flatMap((r) => (r.as === "label" ? [`${r.label}: ${r.name}`] : []));
    expect(names("TEA")).toEqual(["TEA: triethylamine", "triethanolamine: 2,2',2''-nitrilotri(ethan-1-ol)"]);
    expect(names("dms")).toEqual(["Me2S: dimethyl sulfide", "dimethyl sulfate: dimethyl sulfate"]);
    expect(names("DMA")).toEqual(["DMA: N,N-dimethylacetamide", "PhNMe2: N,N-dimethylaniline"]);
    expect(names("DMF")).toHaveLength(1);
    const rows = field("TEA", false);
    expect([0, 1].map((c) => enterDoes(rows, c, false))).toEqual(["named", "named"]);
  });

  it("a SMILES alone: offered beside the lookup, and first; with no plugin for names, drawn as ever with no row", () => {
    expect(enterDoes(field("CCO", true), 0, false)).toBe("smiles");
    expect(field("CCO", true).rows).toBe(2);
    expect(field("CCO", false)).toEqual({ offered: [], lookup: false, rows: 0, first: 0 });
    expect(enterDoes(field("CCO", false), 0, false)).toBe("smiles");
  });

  it('"quinine": nothing else reads it, so the lookup is the one row and first - sent only on Enter; typed letter by letter, nothing goes', () => {
    const rows = field("quinine", true);
    expect(rows).toMatchObject({ offered: [], lookup: true, rows: 1 });
    expect(enterDoes(rows, 0, false)).toBe("look up");
    // (each prefix typed is only rows shown: what Enter would do, never a request - the field asks only on Enter or a click)
    for (let i = 1; i <= "quinine".length; i++) expect(field("quinine".slice(0, i), true).lookup).toBe(true);
    // (an empty field offers no lookup)
    expect(field("  ", true).rows).toBe(0);
    // (several found on show: Enter draws the one chosen among them)
    expect(enterDoes(rows, 0, true)).toBe("found");
  });

  it('"GSH", "DTT", "DDT", "IPTG": names first, the lookup chosen till another is, the peptide of those letters a row beside it; any other reading comes first', () => {
    const begun = (typed: string, lookable = true) => {
      const rows = field(typed, lookable);
      return [rows.offered.map((r) => r.as).join(" "), enterDoes(rows, rows.first, false)];
    };
    for (const name of ["GSH", "DTT", "DDT", "IPTG"]) expect([name, ...begun(name)]).toEqual([name, "peptide", "look up"]);
    expect(enterDoes(field("DTT", true), 0, false)).toBe("peptide");
    // (a cofactor by the three letters chemists write it with, before the residues of those letters; TPP, which several compounds are called, is a name)
    for (const name of ["HEM", "FAD", "NAD", "ATP", "SAM", "PLP", "FMN", "GTP"]) expect([name, ...begun(name)]).toEqual([name, "label peptide", "named"]);
    expect([begun("CoA"), begun("TPP")]).toEqual([["label", "named"], ["peptide", "look up"]]);
    // (nothing here looks names up: the one reading there is)
    expect(begun("DTT", false)).toEqual(["peptide", "peptide"]);
    // (written in residues' own symbols, it is a peptide and no name)
    expect(begun("H-Ala-Gly-OH")).toEqual(["peptide", "peptide"]);
    expect(begun("CCCC")).toEqual(["smiles peptide", "smiles"]);
    expect(begun("DMF")).toEqual(["label peptide", "named"]);
    expect(begun("quinine")).toEqual(["", "look up"]);
  });

  it("a SMILES with a metal's arrangement mark (@SP, @OH, a bare @): offered as a structure first, as any SMILES is - the lookup after it, never alone", () => {
    for (const smiles of [
      "Cl[Pt@SP1-2](Cl)(Br)Br",
      "Cl[Pt@SP1-2](Br)(Cl)Br",
      "Cl[Pt@SP1-2](Cl)(Br)Br.Cl[Pd@-2](Cl)(Br)Br",
      "[Co@OH1+]123456.Cl1.[NH2]2CC[NH2]3.[NH2]4CC[NH2]5.Cl6",
    ]) {
      const rows = field(smiles, true);
      expect([smiles, rows.offered.map((r) => r.as), rows.rows, enterDoes(rows, 0, false)]).toEqual([smiles, ["smiles"], 2, "smiles"]);
    }
    // (a name still goes where it went: the lookup, alone)
    expect(field("nedaplatin", true)).toMatchObject({ offered: [], lookup: true, rows: 1 });
  });
});
