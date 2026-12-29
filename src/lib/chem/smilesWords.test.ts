/** A SMILES among words on the page, in a table's cell and in a label's: set as it is typed, its rings' digits no counts (docs/EDITOR-2D.md, *Text*). */
import { describe, expect, it } from "vitest";
import { captionLines, captionRuns, captionSet, captionWords, wordsSet } from "./captions";
import { ACS_LABEL_SET } from "./layout2d";
import { smilesWord } from "./smilesWords";

const shown = (line: string) =>
  captionRuns(line)
    .map((r) => (r.sub ? `_${r.text}` : r.sup ? `^${r.text}` : r.italic ? `/${r.text}/` : r.text))
    .join("|");
/** The numbers of some words set low, as they are set in a width, or in a table. */
const lows = (items: readonly { runs?: readonly { text: string; sub?: boolean }[] }[]) => items.flatMap((t) => (t.runs ?? []).filter((r) => r.sub).map((r) => r.text));

const CAFFEINE = "CN1C=NC2=C1C(=O)N(C(=O)N2C)C";
/** Aspirin, caffeine, ibuprofen, paracetamol, nicotine; rings written in capitals alone, from 2 on, over ten; a bond's sides; salts. */
const SMILES = ["CC(=O)Oc1ccccc1C(=O)O", CAFFEINE, "CC(C)Cc1ccc(cc1)C(C)C(=O)O", "CC(=O)Nc1ccc(O)cc1", "CN1CCC[C@H]1c1cccnc1", "C1CC1", "OC2CCCCC2", "C1=CC=CC=C1", "C%10CCC%10", "CCOC(=O)/C=C/C1CC1", "C1CCC/C=C/CC1", "O1CCCO1", "F/C(Cl)=C\\C1CO1", "C[N+]1(C)CCCC1", "[NH4+].[Cl-]"];
const FORMULAS: [string, string][] = [
  ["C2H6O", "C|_2|H|_6|O"],
  ["CaCl2", "CaCl|_2"],
  ["C6H12O6", "C|_6|H|_12|O|_6"],
  ["CO2", "CO|_2"],
  ["Ca(OH)2", "Ca(OH)|_2"],
  ["(CH2)4", "(CH|_2|)|_4"],
  ["CF2=CF2", "CF|_2|=CF|_2"],
  ["C6F5C6F5", "C|_6|F|_5|C|_6|F|_5"],
  ["CCl3CCl3", "CCl|_3|CCl|_3"],
  ["Cs2CO3", "Cs|_2|CO|_3"],
];

describe("a SMILES among words", () => {
  it("is set as it is typed, whatever its rings are numbered", () => {
    for (const s of SMILES) expect(shown(s), s).toBe(s);
  });

  it("is set as it is typed with a slip in it too: a ring or a branch left open, a bond too many", () => {
    for (const s of ["C1CCCCC", "CN1C=NC2=C1C(=O)N(C(=O)N2C", "CC1CCC(CC1C(=O)O", "C1CCCCC1C2CC", "FC(F)(F)C1CCNCC", "OC1CCCCC1(C)(C)C"]) expect(shown(s), s).toBe(s);
    expect(shown("made C1CCCCC from C6H12O6 (C1CCCCC).")).toBe("made C1CCCCC from C|_6|H|_12|O|_6| (C1CCCCC).");
    // (as before: atoms numbered each, a count of several figures, a share of one, an element no SMILES writes bare)
    const before = { "C10F21I": "C|_10|F|_21|I", "C15F31CO2": "C|_15|F|_31|CO|_2", "C2-C3": "C|_2|-C|_3" };
    for (const [typed, set] of Object.entries(before)) expect(shown(typed), typed).toBe(set);
    for (const typed of ["C1-C2-C3-C4-C5", "C1N2O3", "Ba1-xKxFe2As2", "C1H2CCCC"]) expect(smilesWord(typed), typed).toBe(false);
  });

  it("is told beside a name, a formula and what ends the sentence", () => {
    expect(shown(`caffeine ${CAFFEINE}, K2CO3`)).toBe(`caffeine ${CAFFEINE}, K|_2|CO|_3`);
    expect(shown("cyclopropane (C1CC1).")).toBe("cyclopropane (C1CC1).");
    expect(shown("C1CC1: CO2")).toBe("C1CC1: CO|_2");
  });

  it("is no formula's: those keep their counts low, where they read as rings too", () => {
    for (const [formula, set] of FORMULAS) expect(shown(formula), formula).toBe(set);
    // (nitrogen dioxide's two together, an oxalate, a labelled methyl iodide, an ion alone: formulas chemists write)
    expect(["O2NNO2", "O2CCO2", "[13CH3]I", "[NH4+]"].map(shown)).toEqual(["O|_2|NNO|_2", "O|_2|CCO|_2", "[13CH|_3|]I", "[NH|_4|+]"]);
    // (and what parts two words by a slash)
    expect(shown("CO2/H2O")).toBe("CO|_2|/H|_2|O");
  });

  it("is set so in a table's cells, as in words: one line no formula beside others that are none", () => {
    const text = SMILES.map((s, i) => `${s}\tcompound ${i}`).join("\n");
    const cells = wordsSet({ text, x: 0, y: 0, grid: {} }, { fontPx: 10 }).items;
    expect(lows(cells)).toEqual([]);
    expect(cells.length).toBeGreaterThanOrEqual(2 * SMILES.length);
    expect(lows(wordsSet({ text: "CO2\tK2CO3\nC1CC1\tDMF", x: 0, y: 0, grid: {} }, { fontPx: 10 }).items)).toEqual(["2", "2", "3"]);
  });

  it("broken over lines, is broken as a name is and set as typed on each, a slash in it too", () => {
    for (const s of [CAFFEINE, `CCOC(=O)/C=C/${CAFFEINE.slice(1)}`, "C1CC2CC3CC4CC/C=C/CC4CC3CC2CC1"]) {
      for (let width = 30; width <= 120; width += 3) {
        expect(captionLines(s, 10, ACS_LABEL_SET, width).join(""), `${s} ${width}`).toBe(s);
        expect(lows(captionSet(s, 0, 0, 10, ACS_LABEL_SET, width).items), `${s} ${width}`).toEqual([]);
        expect(lows(captionWords(s, 0, 0, 10, ACS_LABEL_SET, width).items), `${s} ${width}`).toEqual([]);
        // (each line no wider than the room: its numbers measured as large as they are set)
        for (const line of captionWords(s, 0, 0, 10, ACS_LABEL_SET, width).words) expect(line.w, `${s} ${width}`).toBeLessThanOrEqual(width + 1e-6);
      }
    }
    // (as much on a line as goes there, not as far as a formula's group)
    expect(captionLines("CN1C=NC2=C1CCCNCN2CCC", 10, ACS_LABEL_SET, 110)).toEqual(["CN1C=NC2=C1CCCNC", "N2CCC"]);
  });
});
