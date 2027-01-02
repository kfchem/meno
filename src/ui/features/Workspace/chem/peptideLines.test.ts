/**
 * Peptides as chemists write them - H-Gly-OH, Fmoc-Lys(Boc)-OH - from the text to the drawing (docs/EDITOR-2D.md, *A line of residues*):
 * each formula worked out by hand from the amino acids' own, each centre L but where D- is written, and drawn with its wedge.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { cipOf } from "../../../../lib/chem/cip/testdata/cipFrom";
import { styleOf } from "../../../../lib/chem/style";
import { writeClipboard } from "../../../../lib/clipboard";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { enterDoes, fieldReadings, fieldRows } from "../quickAddSmiles";
import { drawWordsOffered } from "../utils/drawWords";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { Model } from "../store/types";
import { structureOnClipboard } from "./fromClipboard";
import { smilesArriving } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";
import { namesRead } from "./patternOff";
import { resolve, type PeptideReading } from "./resolve";
import "../../../../testing/cleaningThere";

const style = styleOf(createWorkspaceDocument().getState().style);

/** The names' reader there before the first paste, as it is in the app after its first: how long it takes to start on a slow machine is not what is tested. */
beforeAll(async () => void (await namesRead(["ethane"])));

/** A line as it is typed, its formula, and its centres in the order they are written: L is S, but R for cysteine, whose sulfur comes before its C=O. */
const LINES: [string, string, string][] = [
  ["H-Gly-OH", "C2H5NO2", ""],
  ["H-Ala-OH", "C3H7NO2", "S"],
  ["H-Pro-OH", "C5H9NO2", "S"],
  ["H-D-Phe-OH", "C9H11NO2", "R"],
  ["Ac-Phe-OMe", "C12H15NO3", "S"],
  ["Boc-Ala-OH", "C8H15NO4", "S"],
  ["Boc-D-Ala-OH", "C8H15NO4", "R"],
  ["Z-Gly-OH", "C10H11NO4", ""],
  ["Cbz-Val-OH", "C13H17NO4", "S"],
  ["Ts-Pro-OH", "C12H15NO4S", "S"],
  ["Phe-OMe", "C10H13NO2", "S"],
  ["H-Gly-OEt", "C4H9NO2", ""],
  ["H-Ala-NH2", "C3H8N2O", "S"],
  ["Ac-Gly-NHMe", "C5H10N2O2", ""],
  ["Boc-Gly-OSu", "C11H16N2O6", ""],
  ["H-Lys(Boc)-OtBu", "C15H30N2O4", "S"],
  ["Fmoc-Lys(Boc)-OH", "C26H32N2O6", "S"],
  ["Fmoc-Cys(Trt)-OH", "C37H31NO4S", "R"],
  ["Fmoc-Arg(Pbf)-OH", "C34H40N4O7S", "S"],
  ["H-Gly-Gly-OH", "C4H8N2O3", ""],
  ["boc-ala-gly-ome", "C11H20N2O5", "S"],
  ["Boc-Ser(tBu)-D-Phe-OMe", "C22H34N2O6", "RS"],
  ["H-Glu(Cys-Gly-OH)-OH", "C10H17N3O6S", "RS"],
  ["pGlu-His-Pro-NH2", "C16H22N6O4", "SSS"],
  ["cyclo(-Gly-Pro-)", "C7H10N2O2", "S"],
  // (its hyphens as print has them; and with its acid, the two formulas added)
  ["Boc\u2010Ala\u2010OH", "C8H15NO4", "S"],
  ["H\u2013D\u2013Phe\u2013OH", "C9H11NO2", "R"],
  ["HCl.H-Phe-OMe", "C10H14ClNO2", "S"],
  ["H-Phe-OMe.HCl", "C10H14ClNO2", "S"],
  ["H-Phe-OMe TFA", "C12H14F3NO4", "S"],
  ["H-Lys-OMe\u00b72HCl", "C7H18Cl2N2O2", "S"],
];

describe("a peptide as chemists write it", () => {
  it.each(LINES)("%s: the one row at a point and over an atom, %s, its centres %s, each drawn with its wedge", async (typed, formula, centres) => {
    const rows = (["point", "atom"] as const).map((on) => {
      const { readings, group, refused, beside } = fieldReadings(typed, true, { on, draw: () => {} });
      const shown = fieldRows(readings, false, group);
      expect([shown.rows, refused, beside, enterDoes(shown, 0, false, group)]).toEqual([1, null, undefined, "peptide"]);
      return readings[0] as PeptideReading;
    });
    expect(rows.map((r) => r.formula)).toEqual([formula, formula]);
    const { smiles } = rows[0];
    expect(cipOf(smiles).map((s) => s.replace(/[^RS]/g, "")).sort().join("")).toBe(centres);
    const drawn = withoutStereoOpen(await smilesArriving(smiles, style, "refuse")) as Model;
    expect(new Set(drawn.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => b.narrow)).size).toBe(centres.length);
    expect(identityOfDrawn(drawn).text).toBe(identityOfDrawn(drawnFromSmiles(smiles)).text);
  }, 30000);
  it("pasted alone is words, and their menu opens the field with the line in it, which draws it", async () => {
    for (const [typed] of LINES) {
      await writeClipboard([{ flavor: "text", text: typed }]);
      expect([typed, await structureOnClipboard(style)]).toEqual([typed, null]);
      const doc = createWorkspaceDocument();
      doc.reset({ ...doc.getState(), captions: [{ id: 7, x: 0, y: 0, text: typed }] as never, nextId: 100 });
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      drawWordsOffered(store, 7, (at) => ({ ...at, within: { width: 800, height: 600 } }))!();
      expect(store.getState().quickAdd).toMatchObject({ typed: true, given: typed });
    }
  });
  it("in one-letter symbols, pasted alone, is words too, never a name Meno has not; what is a compound or a SMILES first is that", async () => {
    const pasted = async (text: string) => {
      await writeClipboard([{ flavor: "text", text }]);
      return structureOnClipboard(style);
    };
    for (const line of ["RGD", "GGGG", "KLVFF", "GRGDSP"]) expect([line, await pasted(line)]).toEqual([line, null]);
    expect((await pasted("CCCC"))!.atoms).toHaveLength(4);
    // (one letter no atom's: a SMILES with a slip in it, as ever)
    await expect(pasted("CCQ")).rejects.toThrow("Q is not an element");
    await expect(pasted("ryanodine")).rejects.toThrow("no compound by the name");
  });
  it("a residue bonded by its N and its other end, with print's hyphens, is the group it is with those typed", () => {
    const typed = resolve("-Phe-OMe", "group").readings[0] as { label: string; formula: string };
    expect(resolve("\u2011Phe\u2011OMe", "group").readings[0]).toMatchObject({ label: typed.label, formula: typed.formula });
  });
});
