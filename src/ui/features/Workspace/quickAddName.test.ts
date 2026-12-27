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

  it('"EDTA", "DTT", "TNT", "HEPES": names first, the lookup chosen till another is, the peptide of those letters a row beside it; any other reading comes first', () => {
    const begun = (typed: string, lookable = true) => {
      const rows = field(typed, lookable);
      return [rows.offered.map((r) => r.as).join(" "), enterDoes(rows, rows.first, false)];
    };
    for (const name of ["EDTA", "DTT", "TNT", "HEPES"]) expect([name, ...begun(name)]).toEqual([name, "peptide", "look up"]);
    expect(enterDoes(field("EDTA", true), 0, false)).toBe("peptide");
    // (a cofactor by the three letters chemists write it with, before the residues of those letters; TPP, which several compounds are called, is a name)
    for (const name of ["HEM", "FAD", "NAD", "ATP", "SAM", "PLP", "FMN", "GTP"]) expect([name, ...begun(name)]).toEqual([name, "label peptide", "named"]);
    expect([begun("CoA"), begun("TPP")]).toEqual([["label", "named"], ["peptide", "look up"]]);
    // (nothing here looks names up: the one reading there is)
    expect(begun("EDTA", false)).toEqual(["peptide", "peptide"]);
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
