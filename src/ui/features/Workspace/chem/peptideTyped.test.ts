import { describe, expect, it } from "vitest";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { enterDoes, fieldReadings, fieldRows, readingSaid, type GroupTyped } from "../quickAddSmiles";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { putDownSmiles } from "../utils/quickAddSmiles";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { cleanUp } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";
import { smilesArriving } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn } from "./identityOf";
import { resolve, type PeptideReading } from "./resolve";
import { apart, same } from "./testdata/oneDrawing";

const read = (typed: string, on: GroupTyped["on"] = "point") => fieldReadings(typed, true, { on, draw: () => {} });
/** The field's rows, and what Enter does on each. */
const field = (typed: string, on: GroupTyped["on"] = "point") => {
  const { readings, group } = read(typed, on);
  const shown = fieldRows(readings, false, group);
  return shown.offered.map((r, i) => `${readingSaid(r)}: ${enterDoes(shown, i, false, group)}`);
};
const line = (typed: string) => resolve(typed, "molecule").readings.find((r) => r.as === "peptide") as PeptideReading;
const identity = (m: Model) => identityOfDrawn(m).text;
const style = styleOf(createWorkspaceDocument().getState().style);

/** A page with Quick Add open, and the line typed in it put down there as Enter does. */
async function putDown(typed: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().setQuickAdd({ at: { x: 0, y: 0 } } as Parameters<ReturnType<typeof store.getState>["setQuickAdd"]>[0]);
  const drawn = withoutStereoOpen(await smilesArriving(line(typed).smiles, style, "refuse")) as Model;
  expect(putDownSmiles(store, store.getState().quickAdd, drawn)).toBe(true);
  return { doc, store, page: () => store.getState().model };
}

describe("a peptide's line in the field", () => {
  it("is a row with its ends and its formula, wherever the field is aimed", () => {
    expect(field("Ala-Gly")).toEqual(["H-Ala-Gly-OH \u00b7 C5H10N2O3: peptide"]);
    expect(field("H-Ala-Gly-OH", "atom")).toEqual(["H-Ala-Gly-OH \u00b7 C5H10N2O3: peptide"]);
    expect(field("boc-ala-gly-ome")).toEqual(["Boc-Ala-Gly-OMe \u00b7 C11H20N2O5: peptide"]);
    expect(field("cyclo(Ala-Gly)", "bond")).toEqual(["cyclo(Ala-Gly) \u00b7 C5H8N2O2: peptide"]);
    // (too long for its chip: by its length)
    expect(field("Asp-Arg-Val-Tyr-Ile-His-Pro-Phe")).toEqual(["Peptide of 8 residues \u00b7 C50H71N13O12: peptide"]);
    expect(field("cyclo(Arg-Gly-Asp-D-Phe-Val)")).toEqual(["Cyclic peptide of 5 residues \u00b7 C26H38N8O7: peptide"]);
  });
  it("leaves a residue's symbol alone as it was: both sides on an atom, the compound at a point", () => {
    expect(field("Ala", "atom")).toEqual(["L-alanine, by its N \u00b7 C3H6NO2: group", "L-alanine, by its C=O \u00b7 C3H6NO: beside", "L-alanine \u00b7 C3H7NO2: named"]);
    expect(field("Ala-", "atom")[0]).toBe("L-alanine, by its C=O \u00b7 C3H6NO: group");
    expect(field("-Ala", "atom")[0]).toBe("L-alanine, by its N \u00b7 C3H6NO2: group");
    expect(field("Ala")).toEqual(["L-alanine \u00b7 C3H7NO2: named"]);
  });
  it("in one-letter symbols comes after whatever else the text is", () => {
    expect(field("CCCC")).toEqual(["SMILES \u00b7 C4H10: smiles", "H-Cys-Cys-Cys-Cys-OH \u00b7 C12H22N4O5S4: peptide"]);
    expect(field("GGGG")).toEqual(["H-Gly-Gly-Gly-Gly-OH \u00b7 C8H14N4O5: peptide"]);
    // (silver, a silyl group, a solvent and a nucleotide, each first)
    expect(field("AG", "atom")[0]).toBe("AG \u00b7 Ag: group");
    expect(field("TIPS").map((r) => r.split(": ")[1])).toEqual(["group", "peptide"]);
    expect(field("TIPS", "atom").map((r) => r.split(": ")[1])).toEqual(["group", "peptide"]);
    expect(field("DMF").map((r) => r.split(": ")[1])).toEqual(["named", "peptide"]);
    expect(field("ATP").map((r) => r.split(": ")[1])).toEqual(["named", "peptide"]);
  });
  it("is offered no row beside a short SMILES, typed on the way to every other", () => {
    for (const typed of ["CC", "CN", "CCC", "CCN"]) expect(field(typed), typed).toEqual([]);
  });
  it("with a symbol that is not known says which, and leaves the text to be looked up", () => {
    const { readings, refused, beside } = read("Glu-urea-Lys");
    expect([readings, refused, beside]).toEqual([[], null, { head: "Glu-urea-Lys", headIsFormula: false, why: "urea is neither a residue nor a group Meno knows" }]);
    expect(fieldRows(readings, true).lookup).toBe(true);
    expect(read("D-Gly").beside?.why).toBe("Gly takes no D- or L-");
    expect(read("Asx").beside?.why).toBe("Asx may be Asp or Asn: write the one meant");
    // (nothing said of what is no peptide)
    expect(read("tert-butyl").beside).toBeUndefined();
  });
});

describe("a peptide put down", () => {
  it.each(["H-Ala-Gly-OH", "Boc-Ser(tBu)-D-Phe-OMe", "H-Ile-Thr-Pro-NH2", "H-Glu(Cys-Gly-OH)-OH", "cyclo(Arg-Gly-Asp-D-Phe-Val)", "H-Cys-Tyr-Ile-Gln-Asn-Cys-Pro-Leu-Gly-NH2", "Asp-Arg-Val-Tyr-Ile-His-Pro-Phe"])(
    "%s: the compound typed, copied as the same one; Clean up moves nothing; one undo takes it off",
    async (typed) => {
      const { store, page } = await putDown(typed);
      const placed = page();
      const meant = identity(drawnFromSmiles(line(typed).smiles));
      // (its heavy atoms: an H is drawn on a centre where the drawing needs one)
      expect(placed.atoms.filter((a) => a.el !== "H").length).toBe(line(typed).group.atoms.length);
      expect(identity(placed)).toBe(meant);
      expect(identity(drawnFromSmiles(smilesToCopy(placed).smiles))).toBe(meant);
      await cleanUp(store, null);
      expect(same(apart(placed, page())), JSON.stringify(apart(placed, page()))).toBe(true);
      const again = await putDown(typed);
      expect(again.doc.history().undoLabel).toBe("add structure");
      again.doc.undo();
      expect([again.page().atoms.length, again.doc.history().undoLabel ?? null]).toEqual([0, null]);
      again.doc.redo();
      expect(again.page().atoms.length).toBe(placed.atoms.length);
    },
    60000,
  );
  it.each([
    ["Ser", "COC"], ["Tyr", "Cc1ccc(OC)cc1"], ["Cys", "CSC"], ["Lys", "CCCCNC"], ["Arg", "CCCNC(=N)NC"], ["His", "Cc1cn(C)cn1"],
    ["Trp", "Cc1cn(C)c2ccccc12"], ["Asn", "CC(=O)NC"], ["Gln", "CCC(=O)NC"], ["Asp", "CC(=O)OC", "OMe"], ["Glu", "CCC(=O)OC", "OMe"],
  ])("a methyl in brackets on %s goes on its side chain's own O, S or N: %s", (symbol, side, group = "Me") => {
    // (Lys's far N, the NH2 of Arg's guanidine, His's N-tau, Trp's ring N)
    expect(identity(drawnFromSmiles(line(`${symbol}(${group})`).smiles))).toBe(identity(drawnFromSmiles(`N[C@@H](${side})C(=O)O`)));
  });
  it("Ala-Gly and Gly-Ala, and L- and D-alanine in one, are not one compound", () => {
    const of = (typed: string) => identity(drawnFromSmiles(line(typed).smiles));
    expect(new Set([of("Ala-Gly"), of("Gly-Ala"), of("D-Ala-Gly")]).size).toBe(3);
    expect(of("Ala-Gly")).toBe(of("H-L-Ala-Gly-OH"));
  });
});
