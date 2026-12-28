/** Whether the first row of a table pasted is its head: it is, unless it is plainly one of the rows beneath it (docs/EDITOR-2D.md, *A table*). */
import { describe, expect, it } from "vitest";
import { tableLaid } from "../../../../lib/chem/tableWords";
import { headPasted } from "./headRow";
import { pastePut, textPut } from "./textOnPage";

const table = (...rows: string[]) => rows.map((r) => r.split(" | ").join("\t")).join("\n");
const lines = (text: string) => tableLaid({ text, grid: headPasted(text) }, 10).rules.map((r) => r.key);
const LIST = ["CC(=O)Oc1ccccc1C(=O)O | aspirin", "CN1C=NC2=C1C(=O)N(C(=O)N2C)C | caffeine", "CC(=O)Nc1ccc(O)cc1 | paracetamol"];

describe("the first row of a table pasted", () => {
  it.each([
    ["SMILES over SMILES", table(...LIST)],
    ["SMILES after their names", table("aspirin | CC(=O)Oc1ccccc1C(=O)O", "ethanol | CCO")],
    ["a SMILES with a slip in it over others", table("CC(=O)Oc1ccccc1C(=O | aspirin", ...LIST)],
    ["a number over numbers", table("THF | 82", "DMF | 75")],
    ["a number over numbers, one not found", table("aspirin | 82", "caffeine | n.d.", "ibuprofen | 85")],
    ["numbers with their percent and units", table("THF | 92% | 30min", "DMF | <5% | 12 h")],
    ["compounds' numbers", table("1a | red", "1b | blue", "2 | green")],
    ["a formula over formulas", table("NaH | red", "K2CO3 | blue", "Et3N | green")],
  ])("is one of the rows beneath, and no head: %s", (_what, text) => {
    expect(headPasted(text)).toEqual({ head: 0 });
    // (a line over it and one at its foot, and none under its first row)
    expect(lines(text)).toEqual(["row-0", "foot"]);
  });

  it.each([
    ["words over words", table("Person | Task", "Ann | draws", "Ben | writes")],
    ["words over numbers and formulas", table("Entry | Ligand | Yield", "1 | PPh3 | 82")],
    ["a list headed SMILES", table("SMILES | name", ...LIST)],
    ["one headed by something else", table("drug | known as", ...LIST)],
    ["names over names, which nothing tells", table("toluene | red", "hexane | blue")],
    ["substituents over numbers", table("Solvent | 4-Cl | 4-OMe", "THF | 90 | 80")],
    ["compounds' numbers over yields", table("Solvent | 1a | 1b", "THF | 90 | 80")],
    ["a number over words, and over nothing found", table("Solvent | 24 h | 5", "THF | red | n.d.")],
    ["a formula over words", table("Solvent | K2CO3", "THF | good")],
    ["temperatures over yields, beside a word over numbers", table("Entry | 25 \u00b0C | 50 \u00b0C", "1 | 90 | 80", "2 | 85 | n.d.")],
    ["a number over numbers, beside a word over compounds' numbers", table("Compound | 24", "1a | 90", "1b | 85")],
  ])("is a head, as a table's is unless it is told otherwise: %s", (_what, text) => {
    expect(headPasted(text)).toEqual({});
    expect(lines(text)).toEqual(["row-0", "row-1", "foot"]);
  });

  it("is one where it alone is set bold, as a spreadsheet sets it, whatever it reads as", () => {
    const row = (tag: string, ...cells: string[]) => `<tr>${cells.map((c) => `<${tag}>${c}</${tag}>`).join("")}</tr>`;
    const head = (...rows: string[]) => (pastePut(undefined, `<table>${rows.join("")}</table>`) as { grid: object }).grid;
    expect(head(row("th", "THF", "25"), row("td", "DMF", "90"))).toEqual({});
    expect(head(row("td", "THF", "25"), row("td", "DMF", "90"))).toEqual({ head: 0 });
    expect(head(row("th", "THF", "25"), row("th", "DMF", "90"))).toEqual({ head: 0 });
  });

  it("is told by nothing where it stands alone: as a table is without a word of it", () => {
    expect(headPasted(table("NBS | 45"))).toEqual({});
    expect(headPasted("1\t2\n\t")).toEqual({});
  });

  it("is told so of a list pasted as text", () => {
    expect(textPut(table(...LIST), true)).toEqual({ text: table(...LIST), grid: { head: 0 } });
    expect(textPut(table("SMILES | name", ...LIST), true)).toEqual({ text: table("SMILES | name", ...LIST), grid: {} });
  });
});
