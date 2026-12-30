import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { bracketsAround } from "../bracketsAround";
import { deleteFromMenu } from "../menuDelete";
import type { MenuTarget } from "../PartMenu";
import { drawingLayout } from "../fileActions";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { unitRound } from "../utils/bracketsRound";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { ACS_1996 } from "../../../../lib/chem/style";
import { emfRecords, layoutEmf } from "../../../../lib/chem/emf";
import { createSVG } from "../../../../lib/chem/layout2d";
import { abbreviationFromSelection } from "../chem/abbreviationFromSelection";
import { drawnWritten } from "../chem/drawnSmiles";
import { formulaOfDrawn, formulaWritten } from "../chem/nameLookup";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { templateFormula } from "../utils/templates";
import type { Model } from "./types";

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, state: () => store.getState() };
}

/** A chain of carbons drawn along the x axis, a bond apart: its atoms' ids, in order. */
function chain(e: ReturnType<typeof editor>, n: number): number[] {
  const ids = [e.state().addAtom(0, 0)];
  for (let i = 1; i < n; i++) {
    e.state().addAtomBonded(ids[i - 1], 1.8 * i, i % 2 ? 1 : 0);
    ids.push(Math.max(...e.state().model.atoms.map((a) => a.id)));
  }
  return ids;
}
const select = (e: ReturnType<typeof editor>, atoms: number[]) => {
  const ids = new Set(atoms);
  e.state().setSel({ atoms: ids, bonds: new Set(e.state().model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)).map((b) => b.id)) });
};
const put = (e: ReturnType<typeof editor>) => bracketsAround(e.store, { kind: null, id: null, selection: "here" }, () => null);
const boxOf = (e: ReturnType<typeof editor>) => {
  const { x0, y0, x1, y1 } = e.state().shapes[0];
  return { x0, y0, x1, y1 };
};
const moveAll = (e: ReturnType<typeof editor>, x: number, y: number) => e.state().moveAtoms(e.state().model.atoms.map((a) => ({ id: a.id, x: a.x + x, y: a.y + y })), "g");

describe("Brackets around these", () => {
  it("puts a repeat unit's round a part of a chain, one step, not twice; round whole structures, brackets that follow them", () => {
    const e = editor();
    const ids = chain(e, 6);
    select(e, ids.slice(2, 4));
    const depth = e.doc.history().undoDepth;
    put(e)!();
    expect(unitRound(e.state().model, new Set(ids.slice(2, 4)))).not.toBeNull();
    expect(e.state().shapes).toHaveLength(0);
    expect(e.doc.history().undoDepth).toBe(depth + 1);
    expect(put(e)).toBeUndefined();
    e.doc.undo();
    expect(e.state().model.atoms.some((a) => a.sgroups)).toBe(false);
    e.doc.redo();
    expect(e.state().model.atoms.filter((a) => a.sgroups)).toHaveLength(2);
    select(e, ids);
    put(e)!();
    expect(e.state().shapes).toMatchObject([{ kind: "brackets", around: ids }]);
  });

  it("goes round an orbital free on the page selected with a structure, where the two stand", () => {
    const e = editor();
    const ids = chain(e, 3);
    const orbital = e.state().putOrbital("p", { at: { x: 30, y: 0 } })!;
    select(e, ids);
    e.store.setState({ selPushes: new Set([orbital]) });
    bracketsAround(e.store, { kind: null, id: null, selection: "here" }, () => ({ x0: -1, y0: -2, x1: 32, y1: 2 }))!();
    expect(e.state().shapes).toMatchObject([{ kind: "brackets" }]);
    expect(e.state().shapes[0].around).toBeUndefined();
    expect(e.state().shapes[0].x1).toBeGreaterThan(32);
  });

  it("is not offered for one atom at the end of a chain, nor where nothing is selected", () => {
    const e = editor();
    const ids = chain(e, 3);
    expect(put(e)).toBeDefined(); // (whatever else is selected: a box is asked for, and there is none)
    expect(bracketsAround(e.store, { kind: null, id: null, selection: "none" }, () => null)).toBeUndefined();
    select(e, [ids[0]]);
    expect(put(e)).toBeUndefined();
    select(e, [ids[1]]);
    expect(put(e)).toBeDefined();
  });

  it("goes round one atom that is a structure by itself, an ammonium ion", () => {
    const e = editor();
    const n = e.state().addAtom(0, 0, "N");
    e.state().stepCharge(n, 1);
    select(e, [n]);
    put(e)!();
    expect(e.state().shapes).toMatchObject([{ kind: "brackets", around: [n] }]);
  });
});

describe("brackets round structures", () => {
  const bracketed = () => {
    const e = editor();
    const ids = chain(e, 3);
    select(e, ids);
    put(e)!();
    e.state().clearSel();
    return { ...e, ids };
  };

  it("go with them, undone with the move", () => {
    const e = bracketed();
    const was = boxOf(e);
    moveAll(e, 3, -2);
    expect(boxOf(e).x0).toBeCloseTo(was.x0 + 3, 9);
    expect(boxOf(e).y1).toBeCloseTo(was.y1 - 2, 9);
    e.doc.undo();
    expect(boxOf(e)).toEqual(was);
  });

  it("widen as an atom is drawn on the structure, and go with the last of its atoms", () => {
    const e = bracketed();
    const was = boxOf(e);
    e.state().addAtomBonded(e.ids[2], 7.2, 0);
    expect(e.state().shapes[0].around).toHaveLength(4);
    expect(boxOf(e).x1).toBeGreaterThan(was.x1 + 1);
    select(e, e.state().model.atoms.map((a) => a.id));
    e.state().deleteSelection();
    expect(e.state().shapes).toEqual([]);
    e.doc.undo();
    expect(e.state().shapes).toHaveLength(1);
  });

  it("are deleted alone, the structure left", () => {
    const e = bracketed();
    e.state().removeShape(e.state().shapes[0].id);
    expect(e.state().shapes).toEqual([]);
    expect(e.state().model.atoms).toHaveLength(3);
  });

  it("moved or sized themselves, follow nothing any more", () => {
    const e = bracketed();
    e.state().updateShape(e.state().shapes[0].id, { x1: boxOf(e).x1 + 2 });
    expect(e.state().shapes[0].around).toBeUndefined();
    const was = boxOf(e);
    moveAll(e, 5, 0);
    expect(boxOf(e)).toEqual(was);
  });

  it("are copied with the structure they are round, though not selected, and round the copy's atoms", () => {
    const e = bracketed();
    select(e, e.ids);
    const part = readRecord(recordText(partTaken(e.state())!.part))!;
    expect(part.shapes).toHaveLength(1);
    e.state().pasteModel(centredAt(part, { x: 60, y: 0 }));
    expect(e.state().shapes).toHaveLength(2);
    const copy = e.state().shapes[1];
    expect(copy.around).toHaveLength(3);
    expect(copy.around!.some((id) => e.ids.includes(id))).toBe(false);
    expect(copy.x0).toBeGreaterThan(40);
  });

  it("keep their word, their form and what they follow in the workspace's file; one that names an atom not there is free", () => {
    const e = bracketed();
    const id = e.state().shapes[0].id;
    e.state().updateShape(id, { word: "\u2021" });
    e.state().styleShapes([id], { round: true });
    const text = workspaceText(e.state());
    const back = editor();
    back.state().openWorkspace(readWorkspace(text)!, true);
    expect(back.state().shapes).toMatchObject([{ kind: "brackets", round: true, word: "\u2021" }]);
    expect(back.state().shapes[0].around).toHaveLength(3);
    const other = editor();
    const data = JSON.parse(text);
    data.shapes[0].around = [999];
    other.state().openWorkspace(readWorkspace(JSON.stringify(data))!, true);
    expect(other.state().shapes[0].around).toBeUndefined();
  });

  it("show the charge of what is inside in a picture, and the atom does not", () => {
    const e = editor();
    const n = e.state().addAtom(0, 0, "N");
    e.state().stepCharge(n, 1);
    const words = () => drawingLayout({ ...e.state().model, shapes: e.state().shapes }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996).layout.texts.map((t) => (t.runs ?? []).map((r) => r.text).join(""));
    expect(words().join(" ")).toContain("+");
    select(e, [n]);
    e.state().addShape({ kind: "brackets", x0: -3, y0: -3, x1: 3, y1: 3, around: [n] });
    const all = words();
    expect(all.filter((t) => t.includes("+"))).toEqual(["+"]);
    // (the atom keeps it)
    expect(e.state().model.atoms[0].charge).toBe(1);
  });

  it("are written with their word in SVG and in EMF", () => {
    const e = editor();
    e.state().addAtom(0, 0, "N");
    const picture = () => drawingLayout({ ...e.state().model, shapes: e.state().shapes }, { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const count = () => {
      const { layout, opts } = picture();
      return { paths: createSVG(layout, opts).match(/<(path|polyline|line)\b/g)?.length ?? 0, records: emfRecords(layoutEmf(layout, opts).emf)!.length };
    };
    const bare = count();
    e.state().addShape({ kind: "brackets", x0: -3, y0: -3, x1: 3, y1: 3 });
    const put = count();
    // (one bracket at each side)
    expect(put.paths).toBe(bare.paths + 2);
    expect(put.records).toBeGreaterThan(bare.records);
    e.state().updateShape(e.state().shapes[0].id, { word: "TS1" });
    const { layout, opts } = picture();
    expect(createSVG(layout, opts)).toMatch(/>TS<.*>1</);
    expect(count().records).toBeGreaterThan(put.records);
  });
});

describe("a repeat unit's brackets", () => {
  const unit = () => {
    const e = editor();
    const ids = chain(e, 6);
    const id = e.state().bracketUnit(ids.slice(2, 4))!;
    return { ...e, ids, id };
  };

  it("have their count written, one step, and are deleted, selected, without the atoms", () => {
    const e = unit();
    e.state().updateUnit(e.id, { count: "12" });
    expect(e.state().model.atoms[2].sgroups![0].label).toBe("12");
    e.state().selectMarkAlone(`unit:${e.id}`);
    expect(e.state().selMarks.size).toBe(1);
    e.state().deleteSelection();
    expect(e.state().model.atoms).toHaveLength(6);
    expect(e.state().model.atoms.some((a) => a.sgroups)).toBe(false);
    expect(e.state().selMarks.size).toBe(0);
    e.doc.undo();
    expect(e.state().model.atoms[2].sgroups![0].label).toBe("12");
  });

  it("are deleted from their menu without the atoms, one step", () => {
    const e = unit();
    const n = e.state().model.atoms.length;
    deleteFromMenu(e.state(), { kind: "unit", id: e.id, x: 0, y: 0, selection: "none" } as unknown as MenuTarget, () => {});
    expect(e.state().model.atoms).toHaveLength(n);
    expect(e.state().model.atoms.every((a) => !a.sgroups?.length)).toBe(true);
    e.doc.undo();
    expect(e.state().model.atoms.filter((a) => a.sgroups?.length)).toHaveLength(2);
  });

  it("go with their atoms in a copy, numbered as its own", () => {
    const e = unit();
    select(e, e.ids);
    const part = readRecord(recordText(partTaken(e.state())!.part))!;
    e.state().pasteModel(centredAt(part, { x: 60, y: 0 }));
    const ids = e.state().model.atoms.flatMap((a) => a.sgroups?.map((g) => g.id) ?? []);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(2);
  });

  it("left by one bond, once the chain past them is deleted, are written with two brackets still, and read back the same", () => {
    const e = unit();
    select(e, e.ids.slice(4));
    e.state().deleteSelection();
    const { model } = e.state();
    expect(model.atoms.map((a) => a.sgroups?.length ?? 0)).toEqual([0, 0, 1, 1]);
    const text = writeMolfile(model, { version: "V2000" });
    expect(text).toMatch(/M {2}SBL {3}1 {2}1 /);
    expect(text.match(/M {2}SDI/g)).toHaveLength(2);
    const again = moleculesToEditorModel(readMoleculesFromText(text, "mol")).model;
    expect(again.atoms.map((a) => a.sgroups?.map((g) => [g.type, g.label]))).toEqual(model.atoms.map((a) => a.sgroups?.map((g) => [g.type, g.label])));
  });

  it("are written to MOL as the format's repeat-unit group with the count and both brackets' places, and read back the same", () => {
    const e = unit();
    e.state().updateUnit(e.id, { count: "12", round: true });
    for (const version of ["V2000", "V3000"] as const) {
      const text = writeMolfile(e.state().model, { version });
      if (version === "V2000") {
        expect(text).toMatch(/M {2}STY {2}1 {3}1 SRU/);
        expect(text).toMatch(/M {2}SMT {3}1 12/);
        expect(text.match(/M {2}SDI/g)).toHaveLength(2);
      } else expect(text.match(/BRKXYZ/g)).toHaveLength(2);
      const again = moleculesToEditorModel(readMoleculesFromText(text, "mol")).model;
      expect(again.atoms.map((a) => a.sgroups?.map((g) => [g.type, g.label, g.bracketStyle]))).toEqual([undefined, undefined, [["SRU", "12", "paren"]], [["SRU", "12", "paren"]], undefined, undefined]);
    }
  });
});

describe("a repeat unit and what is taken out of it, written by a label or in a file", () => {
  // (CH3-[CH2-CH(C6H5)]3-CH2CH3: three styrenes, C27H32)
  const STYRENES = "CCC(C1=CC=CC=C1)CC(C1=CC=CC=C1)CC(CC)C1=CC=CC=C1";
  const drawn = (smiles: string, places: readonly number[], count: string) => {
    const e = editor();
    e.state().pasteModel(drawnFromSmiles(smiles) as never);
    const ids = e.state().model.atoms.map((a) => a.id);
    e.state().updateUnit(e.state().bracketUnit(places.map((p) => ids[p]))!, { count });
    return { ...e, ids };
  };
  const styrenes = () => drawn("CCC(c1ccccc1)CC", [1, 2, 3, 4, 5, 6, 7, 8], "3");
  const smilesOf = (m: Model) => drawnWritten(m).smiles;

  it("a part of a unit is copied without brackets: a phenyl out of three styrenes is one benzene, not three", () => {
    const e = styrenes();
    select(e, e.ids.slice(3, 9));
    const part = partTaken(e.state())!.part;
    expect(part.atoms.some((a) => a.sgroups)).toBe(false);
    expect(smilesOf(part)).toBe("C1=CC=CC=C1");
    // (the unit whole, its ends left: a unit still; and the page's is as it was)
    select(e, e.ids.slice(1, 9));
    expect(partTaken(e.state())!.part.atoms.every((a) => a.sgroups?.[0].label === "3")).toBe(true);
    expect(smilesOf(e.state().model)).toBe(STYRENES);
  });

  it("a group of a unit put under its label, and a label typed there drawn out, are in the unit all the while", () => {
    const e = styrenes();
    expect(smilesOf(e.state().model)).toBe(STYRENES);
    e.state().contractToAbbreviation(new Set(e.ids.slice(3, 9)), "Ph");
    expect(e.state().model.atoms.map((a) => a.el).sort()).toEqual(["C", "C", "C", "C", "C", "Ph"].sort());
    expect(smilesOf(e.state().model)).toBe(STYRENES);
    e.state().expandAbbreviation(e.ids[3]);
    expect(smilesOf(e.state().model)).toBe(STYRENES);
    expect(e.state().model.atoms.map((a) => a.sgroups?.length ?? 0).sort()).toEqual([0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
    // (typed, not put there: the dictionary's phenyl)
    const typed = drawn("CCC(C)CC", [1, 2, 3], "3");
    typed.doc.edit("label", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === typed.ids[3] ? { ...a, el: "Ph" } : a)) } }));
    expect(templateFormula(typed.state().model)).toBe("C27H32");
    typed.state().expandAbbreviation(typed.ids[3]);
    expect(typed.state().model.atoms.filter((a) => a.sgroups)).toHaveLength(8);
    expect(smilesOf(typed.state().model)).toBe(STYRENES);
  });

  it("a group with a unit in it goes under no label, which would say no count", () => {
    // (CH3CH2CH2[CH2]8-O-acetyl: the chain is eleven carbons, not four)
    const e = drawn("CCCCOC(C)=O", [1, 2], "8");
    const chain = new Set(e.ids.slice(0, 4));
    const was = e.state().model;
    e.state().contractToAbbreviation(chain, "R");
    expect(e.state().model).toBe(was);
    expect(abbreviationFromSelection(was, chain)).toMatchObject({ problem: expect.stringContaining("repeat unit") });
  });

  it.each(["V2000", "V3000"] as const)("a label in a unit is written to MOL %s with all its atoms in the unit, and read back the same", (version) => {
    const e = styrenes();
    e.state().contractToAbbreviation(new Set(e.ids.slice(3, 9)), "Ph");
    const text = writeMolfile(e.state().model, { version });
    // (eight atoms in the unit, two bonds out of it)
    if (version === "V2000") expect(text).toMatch(/M {2}SAL {3}2 {2}8 /);
    else expect(text).toMatch(/SRU 0 ATOMS=\(8 /);
    const again = moleculesToEditorModel(readMoleculesFromText(text, "mol")).model;
    expect(again.atoms.map((a) => a.el)).toContain("Ph");
    expect(smilesOf(again)).toBe(STYRENES);
    // (a file's abbreviation with a repeat unit in it: drawn out as it is read)
    const long = drawn("CCCCOC(C)=O", [1, 2], "8");
    const [a, ...rest] = long.state().model.atoms;
    const held = { ...long.state().model, atoms: [a, ...rest] };
    const inside = held.atoms.slice(0, 4);
    const o = held.atoms[3];
    const group = {
      atoms: [
        ...held.atoms.slice(4),
        { id: o.id, el: "Dec", x: o.x, y: o.y, r: o.r, abbrev: { atoms: inside.map((x) => ({ el: "C", x: x.x - o.x, y: x.y - o.y, ...(x.sgroups ? { sgroups: x.sgroups } : {}) })), bonds: [0, 1, 2].map((k) => ({ a1: k, a2: k + 1, order: 1 as const })), attach: [3] } },
      ],
      bonds: held.bonds.filter((b) => !(inside.some((x) => x.id === b.a) && inside.some((x) => x.id === b.b))),
    };
    const read = moleculesToEditorModel(readMoleculesFromText(writeMolfile(group as Model, { version }), "mol")).model;
    expect(formulaWritten(formulaOfDrawn(read)!)).toBe("C20H40O2");
  });
});

describe("Quick Add after a double-click that let a selection go", () => {
  const q = { at: { x: 0, y: 0 }, x: 1, y: 1, within: { width: 800, height: 600 } };

  it("still knows what was selected, once", () => {
    const e = editor();
    const ids = chain(e, 4);
    select(e, ids.slice(1, 3));
    e.state().letSelGo();
    expect(e.state().sel.atoms.size).toBe(0);
    // (the second click, on nothing selected)
    e.state().letSelGo();
    e.state().doubleClickOnEmpty(q);
    expect([...e.state().quickAdd!.had!.atoms]).toEqual(ids.slice(1, 3));
    e.state().setQuickAdd(null);
    e.state().doubleClickOnEmpty(q);
    expect(e.state().quickAdd!.had).toBeUndefined();
  });
});
