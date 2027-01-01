import { describe, expect, it } from "vitest";
import "../../../../testing/cleaningThere";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument, GROUP_STEP } from "../document";
import type { EditorState, Model } from "../store/types";
import { groupTyped, layRing, putDownGroup } from "./quickAddSmiles";
import type { FieldAim } from "./fieldAim";
import { enterDoes, fieldReadings, fieldRows, readingSaid } from "../quickAddSmiles";
import { identityOfDrawn } from "../chem/identityOf";
import { drawnFromSmiles } from "./smilesDrawn";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";

const L = NOMINAL_BOND_LENGTH;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

/** Quick Add opened by Space pressed twice, aimed at `aim` (none: where Quick Add puts what it draws, (10, 5)). */
const opened = (st: () => EditorState, aim?: FieldAim): NonNullable<EditorState["quickAdd"]> => {
  st().setQuickAdd({ at: { x: 10, y: 5 }, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, ...(aim ? { aim } : {}) });
  return st().quickAdd!;
};

/** Ethanol drawn by hand, flat: its CH3's carbon, its CH2's, its O - their ids in that order. */
function ethanolDrawn(st: () => EditorState): [number, number, number] {
  const c1 = st().addAtom(0, 0, "C");
  const c2 = st().addAtomBonded(c1, L * Math.cos(Math.PI / 6), L * Math.sin(Math.PI / 6));
  const o = st().addAtomBonded(c2, 2 * L * Math.cos(Math.PI / 6), 0, "O");
  return [c1, c2, o];
}

/** Whether `drawn` is the structure `smiles` is - a known answer written by hand - by Meno's identity of each, as drawn (chem/identityOf). */
const isStructure = (drawn: Model, smiles: string) => identityOfDrawn(drawn).text === identityOfDrawn(drawnFromSmiles(smiles)).text;

/** The atoms and bonds of `model` but those of `before`: what was put down. */
const addedTo = (model: Model, before: Model): Model => {
  const atoms = new Set(before.atoms.map((a) => a.id));
  const bonds = new Set(before.bonds.map((b) => b.id));
  return { atoms: model.atoms.filter((a) => !atoms.has(a.id)), bonds: model.bonds.filter((b) => !bonds.has(b.id)) };
};

/** `text` typed in the field of Quick Add `asked`, Enter pressed: the readings offered, and what Enter did (`fieldReadings`, `enterDoes`). */
function typedAndEntered(store: { getState(): EditorState }, asked: NonNullable<EditorState["quickAdd"]>, text: string) {
  const onGroup = groupTyped(store, asked);
  const read = fieldReadings(text, true, onGroup);
  const does = enterDoes(fieldRows(read.readings, false, read.group), 0, false, read.group);
  if (!read.refused && does === "group") onGroup.draw(read.group!);
  return { ...read, does, said: read.readings.map(readingSaid) };
}

describe("a group typed in Quick Add's field, one atom selected: joined to that atom by a bond of its own, drawn out, one undo step", () => {
  // (each a known answer written by hand: ethanol's CH3 carbon given the group - what the field draws is read back as this SMILES)
  it.each([
    ["Ph", "phenyl · C6H5", "OCCc1ccccc1"],
    ["OMe", "methoxy · CH3O", "OCCOC"],
    ["Boc", "tert-butoxycarbonyl · C5H9O2", "OCCC(=O)OC(C)(C)C"],
    ["CO2Et", "ethoxycarbonyl · C3H5O2", "OCCC(=O)OCC"],
    ["NCS", "isothiocyanato · CNS", "OCCN=C=S"],
    ["Cl", "Cl", "OCCCl"],
    ["*C(=O)C", "SMILES · C2H3O", "OCCC(C)=O"],
    ["*c1ccncc1", "SMILES · C5H4N", "OCCc1ccncc1"],
    ["*N1CCCC1", "SMILES · C4H8N", "OCCN1CCCC1"],
    ["6", "cyclohexyl · C6H11", "OCCC1CCCCC1"],
  ])("%s: offered first as %s, and drawn as %s", (text, said, smiles) => {
    const { doc, store, st } = editor();
    const [c1, c2, o] = ethanolDrawn(st);
    const before = { model: st().model, undo: doc.history().undoDepth };
    const asked = opened(st, { atom: c1 });
    const entered = typedAndEntered(store, asked, text);
    expect(entered.said[0]).toBe(said);
    expect([entered.refused, entered.does]).toEqual([null, "group"]);
    expect(st().quickAdd).toBeNull();
    const now = st().model;
    expect(isStructure(now, smiles)).toBe(true);
    // (the atoms drawn stay where they were, and the group hangs from the one selected: its "*" there, not on another)
    for (const a of before.model.atoms) expect(now.atoms.find((x) => x.id === a.id)).toMatchObject({ x: a.x, y: a.y, el: a.el });
    const added = addedTo(now, before.model);
    const join = added.bonds.filter((b) => [c1, c2, o].includes(b.a) || [c1, c2, o].includes(b.b));
    expect(join).toHaveLength(1);
    expect([join[0].a, join[0].b]).toContain(c1);
    // (a bond long, out of the CH3 carbon at 120 degrees from its one bond, away from the O - and no two atoms on each other)
    const head = now.atoms.find((a) => a.id === (join[0].a === c1 ? join[0].b : join[0].a))!;
    const from = now.atoms.find((a) => a.id === c1)!;
    const on = Math.atan2(now.atoms.find((a) => a.id === c2)!.y - from.y, now.atoms.find((a) => a.id === c2)!.x - from.x) + (2 * Math.PI) / 3;
    expect(Math.hypot(head.x - (from.x + L * Math.cos(on)), head.y - (from.y + L * Math.sin(on)))).toBeLessThan(1e-6);
    for (const [i, a] of now.atoms.entries()) for (const b of now.atoms.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.5 * L);
    expect(doc.history().undoDepth).toBe(before.undo + 1);
    expect(doc.history().undoLabel).toBe(text === "6" ? "draw ring" : GROUP_STEP);
    doc.undo();
    expect(st().model).toEqual(before.model);
  });

  it("a SMILES's \"*\" put at the atom selected, not another: on ethanol's CH2, 3-hydroxybutan-2-one - not 4-hydroxybutan-2-one", () => {
    const { store, st } = editor();
    const [, c2] = ethanolDrawn(st);
    typedAndEntered(store, opened(st, { atom: c2 }), "*C(=O)C");
    expect(isStructure(st().model, "CC(O)C(C)=O")).toBe(true);
    expect(isStructure(st().model, "OCCC(C)=O")).toBe(false);
  });

  it("CN: cyano joined first, and methylamine after it - what else it reads as, drawn on its own; C: methyl, then methane", () => {
    const { store, st } = editor();
    const [c1] = ethanolDrawn(st);
    expect(fieldReadings("CN", true, groupTyped(store, opened(st, { atom: c1 }))).readings.map(readingSaid)).toEqual(["cyano · CN", "SMILES · CH5N"]);
    expect(fieldReadings("C", true, groupTyped(store, opened(st, { atom: c1 }))).readings.map(readingSaid)).toEqual(["C · CH3", "SMILES · CH4", "cytidine · C9H13N3O5"]);
    const { does } = typedAndEntered(store, opened(st, { atom: c1 }), "C");
    expect(does).toBe("group");
    expect(isStructure(st().model, "CCCO")).toBe(true);
  });

  it("a carbon of four bonds selected: refused, its chip saying why - nothing drawn, nothing to undo, the field stays", () => {
    const { doc, store, st } = editor();
    const c = st().addAtom(0, 0, "C");
    for (let k = 0; k < 4; k++) st().addAtomBonded(c, L * Math.cos((k * Math.PI) / 2), L * Math.sin((k * Math.PI) / 2));
    const before = { model: st().model, undo: doc.history().undoDepth };
    const asked = opened(st, { atom: c });
    const entered = typedAndEntered(store, asked, "OMe");
    expect(entered.readings).toEqual([]);
    expect(entered.refused).toEqual({ head: "methoxy", headIsFormula: false, why: "C has no room for another bond" });
    expect(putDownGroup(store, asked, entered.group!)).toBe(false);
    expect(st().quickAdd).toBe(asked);
    expect(st().model).toBe(before.model);
    expect(doc.history().undoDepth).toBe(before.undo);
  });
});

describe("a group typed in Quick Add's field, one bond selected", () => {
  it("a ring's size: fused on the bond, its two atoms and the bond kept - cyclohexanol from ethanol's C-C - one undo step", () => {
    const { doc, store, st } = editor();
    const [c1, c2] = ethanolDrawn(st);
    const bond = st().model.bonds.find((b) => [b.a, b.b].includes(c1) && [b.a, b.b].includes(c2))!;
    const before = { model: st().model, undo: doc.history().undoDepth };
    const entered = typedAndEntered(store, opened(st, { bond: bond.id }), "6");
    expect([entered.said, entered.does]).toEqual([["cyclohexane · C6H12"], "group"]);
    const now = st().model;
    expect(isStructure(now, "OC1CCCCC1")).toBe(true);
    expect(now.bonds.find((b) => b.id === bond.id)).toEqual(bond);
    for (const a of before.model.atoms) expect(now.atoms.find((x) => x.id === a.id)).toEqual(a);
    expect(now.atoms).toHaveLength(7);
    expect(doc.history().undoDepth).toBe(before.undo + 1);
    doc.undo();
    expect(st().model).toEqual(before.model);
  });

  it.each([
    ["Ph", "phenyl"],
    ["OMe", "methoxy"],
    ["*C(=O)C", "SMILES"],
  ])("%s: refused - only a ring is fused on a bond - its chip saying why: nothing drawn, nothing to undo, the field stays", (text, head) => {
    const { doc, store, st } = editor();
    ethanolDrawn(st);
    const before = { model: st().model, undo: doc.history().undoDepth };
    const asked = opened(st, { bond: st().model.bonds[0].id });
    const entered = typedAndEntered(store, asked, text);
    expect(entered.readings).toEqual([]);
    expect(entered.refused).toMatchObject({ head, why: "only a ring is fused on a bond" });
    expect(putDownGroup(store, asked, entered.group!)).toBe(false);
    expect(st().quickAdd).toBe(asked);
    expect(st().model).toBe(before.model);
    expect(doc.history().undoDepth).toBe(before.undo);
  });

  it("a SMILES or a molecule the dictionary has: drawn on its own, as before - not refused", () => {
    const { store, st } = editor();
    ethanolDrawn(st);
    const on = groupTyped(store, opened(st, { bond: st().model.bonds[0].id }));
    expect(fieldReadings("CN", true, on)).toMatchObject({ group: null, refused: null });
    expect(fieldReadings("CN", true, on).readings.map(readingSaid)).toEqual(["SMILES · CH5N"]);
    expect(fieldReadings("DMF", true, on).readings.map(readingSaid)).toEqual(["N,N-dimethylformamide · C3H7NO", "H-Asp-Met-Phe-OH · C18H25N3O6S"]);
  });
});

describe("a group typed in Quick Add's field, nothing selected: drawn whole at the pointer's point, an H where its bond out was", () => {
  /** Quick Add opened as each opening opens it, nothing selected: two clicks on empty page (Selection2D), or Space pressed twice (hooks/useSpaceTwice), the pointer at (-20, 7). */
  const OPENINGS: [string, (st: () => EditorState) => NonNullable<EditorState["quickAdd"]>][] = [
    ["two clicks on empty page", (st) => (st().doubleClickOnEmpty({ at: { x: -20, y: 7 }, x: 100, y: 100, within: { width: 800, height: 600 } }), st().quickAdd!)],
    ["Space pressed twice", (st) => opened(st, { at: { x: -20, y: 7 } })],
  ];
  const CASES: [string, string, string][] = [
    ["Ph", "Ph · C6H6", "c1ccccc1"],
    ["OMe", "OMe · CH4O", "CO"],
    ["Boc", "Boc · C5H10O2", "O=COC(C)(C)C"],
    ["*C(=O)C", "SMILES · C2H4O", "CC=O"],
  ];
  for (const [opening, open] of OPENINGS) {
    it.each(CASES)(`opened by ${opening}, %s: offered as %s - by its label, a group's name is not the molecule's - and drawn as %s, one step, selected`, (text, said, smiles) => {
      const { doc, store, st } = editor();
      ethanolDrawn(st);
      const before = { model: st().model, undo: doc.history().undoDepth };
      const entered = typedAndEntered(store, open(st), text);
      expect([entered.said, entered.refused, entered.does]).toEqual([[said], null, "group"]);
      expect(st().quickAdd).toBeNull();
      const added = addedTo(st().model, before.model);
      expect(isStructure(added, smiles)).toBe(true);
      // (its box's middle at the point, as a SMILES read is put down: utils/copyPaste `centredAt` - nothing there before it)
      const xs = added.atoms.map((a) => a.x);
      const ys = added.atoms.map((a) => a.y);
      expect(Math.hypot((Math.min(...xs) + Math.max(...xs)) / 2 + 20, (Math.min(...ys) + Math.max(...ys)) / 2 - 7)).toBeLessThan(1e-6);
      expect([...st().sel.atoms].sort()).toEqual(added.atoms.map((a) => a.id).sort());
      expect(doc.history().undoDepth).toBe(before.undo + 1);
      doc.undo();
      expect(st().model).toEqual(before.model);
    });
  }

  it("a ring's size: the cycloalkane, as before; an element's symbol, a SMILES or a molecule the dictionary has: read as before, no group", async () => {
    const { store, st } = editor();
    await layRing(6, st().docStyle);
    const on = groupTyped(store, opened(st, { at: { x: 0, y: 0 } }));
    expect(fieldReadings("6", true, on).readings.map(readingSaid)).toEqual(["cyclohexane · C6H12"]);
    for (const text of ["Cl", "Fe", "8C", "CCO", "DMF", "CN"]) expect(fieldReadings(text, true, on)).toMatchObject({ group: null, refused: null, readings: fieldReadings(text, true).readings });
  });
});

describe("a SMILES with a \"*\" that cannot be read, typed in Quick Add's field", () => {
  it.each<[string, FieldAim | undefined]>([
    ["an atom selected", { atom: 1 }],
    ["a bond selected", { bond: 4 }],
    ["nothing selected", undefined],
  ])("%s: no reading, its chip saying why, nothing drawn", (_, aim) => {
    const { store, st } = editor();
    const [c1, c2] = ethanolDrawn(st);
    const bond = st().model.bonds.find((b) => [b.a, b.b].includes(c1) && [b.a, b.b].includes(c2))!;
    const asked = opened(st, aim && "atom" in aim ? { atom: c1 } : aim ? { bond: bond.id } : undefined);
    const before = st().model;
    for (const text of ["*C1CC", "*Xy", "**"]) {
      const entered = typedAndEntered(store, asked, text);
      expect(entered.readings).toEqual([]);
      expect(entered.group).toBeNull();
      expect(entered.refused?.head).toBe("SMILES");
      expect(entered.refused?.why).toBeTruthy();
    }
    expect(st().model).toBe(before);
    expect(st().quickAdd).toBe(asked);
  });
});
