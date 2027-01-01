import { afterEach, describe, expect, it } from "vitest";
import { keptLabel, liveLabel } from "../../../../lib/chem/smartLabel";
import { setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import { createWorkspaceDocument } from "../document";
import { enterDoes, fieldReadings, fieldRows, readingSaid, type GroupTyped } from "../quickAddSmiles";
import { connectStoreToDocument, createEditorStore } from "../store";
import { useNotices } from "../../../notices";
import { grow } from "../utils/grow";
import { labelReading } from "../utils/labelTyping";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { readOption } from "../workflow/enumerateRead";
import { resolve } from "./resolve";

const rows = (typed: string, where: "group" | "molecule") => resolve(typed, where).readings.map((r) => `${r.as === "element" ? r.el : r.label} ${r.formula}`);
const kept = (typed: string) => keptLabel(typed, labelReading);
/** The field's rows with an atom selected, and what each does on Enter. */
const field = (typed: string, on: GroupTyped["on"]) => {
  const { readings, group } = fieldReadings(typed, true, { on, draw: () => {} });
  const shown = fieldRows(readings, false, group);
  return shown.offered.map((r, i) => `${readingSaid(r)}: ${enterDoes(shown, i, false, group)}`);
};

describe("texts that were read as another group, silently", () => {
  it.each([
    // (typed, on an atom, whole)
    ["Cys", ["-Cys C3H6NO2S", "Cys- C3H6NOS", "SCy C6H11S"], ["Cys C3H7NO2S"]],
    ["cys", ["-Cys C3H6NO2S", "Cys- C3H6NOS", "SCy C6H11S"], ["Cys C3H7NO2S"]],
    ["Pro", ["-Pro C5H8NO2", "Pro- C5H8NO", "OPr C3H7O"], ["Pro C5H9NO2"]],
    ["Trp", ["-Trp C11H11N2O2", "Trp- C11H11N2O", "PTr C19H16P"], ["Trp C11H12N2O2"]],
    ["Ado", ["-Ado C10H12N5O4", "Ado- C10H12N5O4", "OAd C10H15O"], ["Ado C10H13N5O4"]],
    ["Hse", ["-Hse C4H8NO3", "Hse- C4H8NO2", "Se Se"], ["Hse C4H9NO3"]],
    ["His", ["-His C6H8N3O2", "His- C6H8N3O"], ["His C6H9N3O2", "HIS HIS"]],
    ["Fru", [], ["Fru C6H12O6", "FRu FRu"]],
    ["ONp", ["ONp C6H4NO3"], []],
    // (two capitals that are an element's symbol are that element on an atom; whole, where they are nothing else, a line of one-letter symbols)
    ["AG", ["Ag Ag"], ["H-Ala-Gly-OH C5H10N2O3"]],
  ])("%s", (typed, onAtom, whole) => {
    expect(rows(typed, "group")).toEqual(onAtom);
    expect(rows(typed, "molecule")).toEqual(whole);
  });
  it("leaves what is written otherwise as it was", () => {
    expect(["CyS", "PrO", "TrP", "AdO", "HSe", "HIS", "mes", "ONpe", "OPfp"].map(kept)).toEqual(["SCy", "OPr", "PTr", "OAd", "SeH", "HIS", "SMe", "ONpe", "OPfp"]);
    expect([rows("CyS", "group"), rows("HIS", "molecule")]).toEqual([["SCy C6H11S"], ["HIS HIS", "H-His-Ile-Ser-OH C15H25N5O5"]]);
  });
});

describe("a residue's symbol typed", () => {
  afterEach(() => setCustomAbbreviations([]));
  it("is given its case, and kept as it is written", () => {
    expect(["glcnac", "neu5ac", "-ala", "ala-", "datp", "bala"].map(kept)).toEqual(["GlcNAc", "Neu5Ac", "-Ala", "Ala-", "dATP", "bAla"]);
    expect(liveLabel("trp", labelReading)).toBe("Trp");
  });
  it("comes after an element and a SMILES where it is one letter", () => {
    expect([rows("C", "molecule"), rows("U", "molecule"), rows("A", "molecule"), rows("G", "molecule")]).toEqual([["C CH4", "Cyd C9H13N3O5"], ["Urd C9H12N2O6"], ["Ado C10H13N5O4"], ["Guo C10H13N5O5"]]);
    expect([rows("C", "group"), rows("U", "group")]).toEqual([["C C"], ["U U"]]);
  });
  it("is offered on an atom by both sides, each joined there, and whole at a point", () => {
    expect(field("Cys", "atom")).toEqual([
      "L-cysteine, by its N · C3H6NO2S: group",
      "L-cysteine, by its C=O · C3H6NOS: beside",
      "cyclohexylsulfanyl · C6H11S: beside",
      "L-cysteine · C3H7NO2S: named",
    ]);
    expect(field("Glc", "atom")).toEqual(["D-glucopyranose, by its C-1 · C6H11O5: group", "D-glucopyranose · C6H12O6: named"]);
    expect([field("Cys", "point"), field("Ala-", "point")]).toEqual([["L-cysteine · C3H7NO2S: named"], ["L-alanine · C3H7NO2: named"]]);
  });
  it("in small letters comes after the group they are typed for as meo is: pro is propoxy, then proline; alone, proline", () => {
    expect(["pro", "ado", "meo", "eto", "Pro", "Ado", "cys", "ala"].map(kept)).toEqual(["OPr", "OAd", "OMe", "OEt", "Pro", "Ado", "Cys", "Ala"]);
    const read = (text: string, on: "group" | "molecule") => { const { readings, asks } = resolve(text, on); return [...readings.map((r) => ("label" in r ? r.label : "")), ...(asks ? ["asks"] : [])]; };
    expect(read("pro", "group")).toEqual(["OPr", "-Pro", "Pro-"]);
    expect(read("ado", "group")).toEqual(["OAd", "-Ado", "Ado-"]);
    expect(read("Pro", "group")).toEqual(["-Pro", "Pro-", "OPr", "asks"]);
    expect([read("pro", "molecule"), read("Pro", "molecule")]).toEqual([["Pro"], ["Pro"]]);
  });

  it("is asked for where nobody chooses", () => {
    const asks = "Cys may be -Cys or Cys-: write the one meant";
    expect(readOption("Cys")).toEqual({ typed: "Cys", problem: asks });
    expect(readOption("-Cys")).toMatchObject({ label: "-Cys", formula: "C3H6NO2S" });
    expect(readOption("Asx")).toEqual({ typed: "Asx", problem: "Asx may be Asp or Asn: write the one meant" });
    const model = drawnFromSmiles("CC=O");
    expect(grow(model, { atom: model.atoms[0].id }, "Cys")).toEqual({ ok: false, why: asks });
    expect(grow(model, { atom: model.atoms[0].id }, "Cys-")).toMatchObject({ ok: true });
  });
  it("typed as an atom's label is words until its side is said, and both ways are said", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const a = store.getState().addAtom(0, 0, "C");
    const b = store.getState().addAtomBonded(a, 1.5, 0);
    store.getState().beginLabelEdit(b, "");
    store.getState().setLabelEditValue(kept("cys"));
    store.getState().commitLabelEdit("cys");
    expect(store.getState().model.atoms.find((x) => x.id === b)!.el).toBe("Cys");
    expect(useNotices.getState().notices.map((n) => n.text)).toEqual(["Cys may be -Cys or Cys-. Type the one you mean; until then the label is words."]);
  });
  it("typed with its hyphen first is the symbol by its N, though the key alone lowers the charge; one undo takes back both", () => {
    const page = () => {
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const a = store.getState().addAtom(0, 0, "C");
      const b = store.getState().addAtomBonded(a, 1.5, 0);
      const type = (text: string) => {
        store.getState().beginLabelEdit(b, "");
        store.getState().setLabelEditValue(kept(text));
        store.getState().commitLabelEdit(text);
      };
      const atom = () => store.getState().model.atoms.find((x) => x.id === b)!;
      return { doc, store, a, b, type, atom, is: () => `${atom().el} ${atom().charge ?? 0}` };
    };
    for (const [text, is] of [["Cys", "-Cys 0"], ["cys", "-Cys 0"], ["dA", "-dA 0"], ["D-Ala", "-D-Ala 0"]]) {
      const p = page();
      useNotices.setState({ notices: [] });
      p.store.getState().stepCharge(p.b, -1);
      expect(p.is()).toBe("C -1");
      p.type(text);
      expect(p.is(), text).toBe(is);
      expect(p.doc.history().undoLabel).toBe(`change atom to ${p.atom().el}`);
      expect(useNotices.getState().notices).toEqual([]);
      p.doc.undo();
      expect(p.is()).toBe("C 0");
    }
    // (any other label as ever; the charge of another atom, a "+", or another step between: no hyphen)
    const other = page();
    other.store.getState().stepCharge(other.b, -1);
    other.type("OMe");
    expect(other.is()).toBe("OMe 0");
    for (const before of [
      (p: ReturnType<typeof page>) => p.store.getState().stepCharge(p.a, -1),
      (p: ReturnType<typeof page>) => p.store.getState().stepCharge(p.b, 1),
      (p: ReturnType<typeof page>) => {
        p.store.getState().stepCharge(p.b, -1);
        p.store.getState().addAtomBonded(p.a, -1.5, 0);
      },
    ]) {
      const p = page();
      before(p);
      p.type("Cys");
      expect(p.atom().el).toBe("Cys");
    }
  });
  it("with its other end written, -Phe-OMe, is that residue's ester typed whole or after the charge key; what is not read stays as typed", () => {
    // (as an amine's aryl: 3-methylphenyl on the N of methyl L-phenylalaninate, by its formula)
    const page = () => {
      const doc = createWorkspaceDocument();
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const a = store.getState().addAtom(0, 0, "C");
      const b = store.getState().addAtomBonded(a, 1.5, 0);
      useNotices.setState({ notices: [] });
      return {
        doc,
        type: (text: string, key = true) => {
          if (key) store.getState().stepCharge(b, -1);
          store.getState().beginLabelEdit(b, "");
          store.getState().setLabelEditValue(kept(text));
          store.getState().commitLabelEdit(text);
        },
        is: () => { const x = store.getState().model.atoms.find((at) => at.id === b)!; return `${x.el} ${x.charge ?? 0}`; },
        said: () => useNotices.getState().notices.map((n) => n.title),
      };
    };
    for (const [typed, is] of [["Phe-OMe", "-Phe-OMe 0"], ["phe-ome", "-Phe-OMe 0"], ["D-Phe-OMe", "-D-Phe-OMe 0"], ["Ala-NH2", "-Ala-NH2 0"]]) {
      const [byKey, whole] = [page(), page()];
      byKey.type(typed);
      expect(byKey.is(), typed).toBe(is);
      expect(byKey.said(), typed).toEqual([]);
      byKey.doc.undo();
      expect(byKey.is()).toBe("C 0");
      whole.type(`-${typed}`, false);
      expect(whole.is(), typed).toBe(is);
      expect(whole.said(), typed).toEqual([]);
    }
    expect(rows("-Phe-OMe", "group")).toEqual(["-Phe-OMe C10H12NO2"]);
    for (const typed of ["Phe-Ala", "Phe-Xyz", "dA-dT"]) {
      const p = page();
      p.type(typed);
      expect(p.is(), typed).toBe(`-${typed} 0`);
      expect(p.said(), typed).toEqual(["Kept as words"]);
      p.doc.undo();
      expect(p.is()).toBe("C 0");
    }
    // (no residue first: the key was a charge, as before)
    const other = page();
    other.type("Xyz-OMe");
    expect(other.is()).toBe("Xyz-OMe 0");
  });
  it("gives way to a label of the chemist's own", () => {
    setCustomAbbreviations([{ label: "Cys", name: "mine", smiles: "*CC" }]);
    expect(rows("Cys", "group")).toEqual(["Cys C2H5"]);
  });
});
