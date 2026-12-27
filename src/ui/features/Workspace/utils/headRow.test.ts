/** Whether the first row of a table pasted is its head: only where it reads otherwise than the rows beneath it (docs/EDITOR-2D.md, *A table*). */
import { describe, expect, it } from "vitest";
import { tableLaid } from "../../../../lib/chem/tableWords";
import { headPasted } from "./headRow";
import { pastePut, textPut } from "./textOnPage";

const table = (...rows: string[]) => rows.map((r) => r.split(" | ").join("\t")).join("\n");
const lines = (text: string) => tableLaid({ text, grid: headPasted(text) }, 10).rules.map((r) => r.key);
const LIST = ["CC(=O)Oc1ccccc1C(=O)O | aspirin", "CN1C=NC2=C1C(=O)N(C(=O)N2C)C | caffeine", "CC(=O)Nc1ccc(O)cc1 | paracetamol"];

describe("the first row of a table pasted", () => {
  it.each([
    ["a list of SMILES with names", table(...LIST)],
    ["names before their SMILES", table("aspirin | CC(=O)Oc1ccccc1C(=O)O", "ethanol | CCO")],
    ["a SMILES with a slip in it before others", table("CC(=O)Oc1ccccc1C(=O | aspirin", ...LIST)],
    ["a list whose first has a word where the others have a number", table("CC(=O)Oc1ccccc1C(=O)O | failed", "CCOC(=O)C | 45", "CC(=O)Nc1ccc(O)cc1 | 50")],
    ["reagents and yields", table("NBS | 45", "NCS | 30")],
    ["names and yields, one not found", table("aspirin | n.d.", "caffeine | 90%", "ibuprofen | 85%")],
    ["compounds' numbers and times", table("1a | 12 h", "1b | 3 h")],
    ["reagents alone", table("THF | NaH", "DMF | K2CO3")],
    ["words alone", table("Ann | draws", "Ben | writes")],
  ])("is none of a head: %s", (_what, text) => {
    expect(headPasted(text)).toEqual({ head: 0 });
    // (a line over it and one at its foot, and none under its first row)
    expect(lines(text)).toEqual(["row-0", "foot"]);
  });

  it.each([
    ["a list headed SMILES", table("SMILES | name", ...LIST)],
    ["one headed by something else", table("drug | known as", ...LIST)],
    ["words over numbers", table("dose | found", "5 | 90%", "10 | n.d.", "20 | <5")],
    ["numbers with their units among them", table("Entry | 25 \u00b0C | 50 \u00b0C", "1 | 90 | 80")],
    ["what columns are headed over names", table("Solvent | Supplier", "toluene | Ann", "THF | Ben")],
    ["a word over formulas", table("Halide | seen", "MeI | yes", "NaBr | no")],
  ])("is one over what reads otherwise: %s", (_what, text) => {
    expect(headPasted(text)).toEqual({});
    expect(lines(text)).toEqual(["row-0", "row-1", "foot"]);
  });

  it("is one where it alone is set bold, as a spreadsheet sets it", () => {
    const row = (tag: string, ...cells: string[]) => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;
    const head = (...rows: string[]) => (pastePut(undefined, `<table>${rows.join("")}</table>`) as { grid: object }).grid;
    expect(head(row("th", "Who", "Does"), row("td", "Ann", "draws"))).toEqual({});
    expect(head(row("td", "Who", "Does"), row("td", "Ann", "draws"))).toEqual({ head: 0 });
    expect(head(row("th", "Who", "Does"), row("th", "Ann", "draws"))).toEqual({ head: 0 });
  });

  it("is told by nothing where it stands alone: as a table is without a word of it", () => {
    expect(headPasted(table("NBS | 45"))).toEqual({});
    expect(headPasted("a\tb\n\t")).toEqual({});
  });

  it("is told so of a list pasted as text, and of the same from its cells", () => {
    expect(textPut(table(...LIST), true)).toEqual({ text: table(...LIST), grid: { head: 0 } });
    expect(textPut(table("SMILES | name", ...LIST), true)).toEqual({ text: table("SMILES | name", ...LIST), grid: {} });
  });
});
