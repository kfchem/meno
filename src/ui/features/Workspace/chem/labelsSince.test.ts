/**
 * A page of an earlier version with labels Meno reads otherwise now (docs/CTFILE.md, *A label on its bonds*): each ringed once, with one line,
 * and a value kept of its structure not taken for one of what it reads as now. The readings of the version before are written by hand.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/calc/workers", () => ({ readerClient: () => Promise.reject(new Error("no workers in tests")) }));
import { currentForm, inCurrentForm, WORKSPACE, type SavedData } from "../../../../lib/fileForms";
import { identityBefore } from "../../../../lib/chem/identity";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { arrangementsSettled } from "../utils/arrangementsSettled";
import { readDrawn, readRecord } from "../utils/copyPaste";
import { doubtsOf } from "../utils/labelMarks";
import { layoutNoteLines, layoutNotesOf } from "../utils/layoutNotes";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawnHash, hash, structureInputOf } from "../workflow/entries";
import { labelsDrawnOut } from "./identityOf";
import { labelsReadOtherwise } from "./labelsSince";

/** `label` at the origin, bonded by `order` to each of `beside`, an element each, round it from the left. */
function on(label: string, beside: readonly string[], order = 1, more: object = {}): Model {
  const at = [180, 0, 90, 270].map((d) => ({ x: 1.5 * Math.cos((d * Math.PI) / 180), y: 1.5 * Math.sin((d * Math.PI) / 180) }));
  return {
    atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: label } as Atom, ...beside.map((el, i) => ({ id: i + 2, ...at[i], r: 0.9, el }) as Atom)],
    bonds: beside.map((_, i) => ({ id: 10 + i, a: 1, b: i + 2, order, stereo: "none", ...more }) as Bond),
  };
}
const otherwise = (m: Model) => labelsReadOtherwise(m)(m.atoms[0]);

describe("whether a label reads otherwise than an earlier version read it", () => {
  it.each(["OMe", "Ph", "CO2Me", "NHBoc", "OTBS", "CF3", "CN", "NO2", "t-Bu", "SO2Ph"])("%s on a carbon: as it was", (label) => {
    expect(otherwise(on(label, ["C"]))).toBe(false);
  });

  it.each([["MeOH", ["C"]], ["PPh3", ["C"]], ["NMe3", ["C"]], ["CHOH", ["C"]], ["CHOMe", ["C"]]] as const)("%s hung on a carbon: words now", (label, beside) => {
    expect(otherwise(on(label, beside))).toBe(true);
  });

  it("CHOH alone, an aldehyde then and words now; MeOH and THF alone, as they were", () => {
    expect(otherwise(on("CHOH", []))).toBe(true);
    for (const label of ["MeOH", "THF"]) expect(otherwise(on(label, []))).toBe(false);
  });

  it.each([["NiPr", ["C", "C"]], ["PtBu", ["C", "C"]], ["COSiPr", ["C"]], ["O2SPh", ["C"]], ["O2NO", ["C"]], ["PO2H2", ["C"]], ["OPO2H2", ["C"]]] as const)("%s, a metal's symbol or a turned name then: a group now", (label, beside) => {
    expect(otherwise(on(label, beside))).toBe(true);
  });

  it.each(["NiBu", "NnBu", "NsBu", "Nt-Bu", "Ni-Pr", "NtBu", "PiPr", "PnBu"])("%s between two carbons, an amine or a phosphine now: another compound then, or words", (label) => {
    expect(otherwise(on(label, ["C", "C"]))).toBe(true);
  });

  it("an ion written with no brackets alone on the page, or a figure of its charge on a bond: words then, the ion now; those read then as they were", () => {
    for (const label of ["SO42-", "SO4 2-", "H3O+", "Na+ Cl-", "Hg22+"]) expect(otherwise(on(label, [])), label).toBe(true);
    for (const label of ["OPO32-", "PO3 2-", "NMe3+ Cl-"]) expect(otherwise(on(label, ["C"])), label).toBe(true);
    for (const label of ["BF4-", "NO3-", "[SO4]2-", "OAc-", "C60-", "SO43-"]) expect(otherwise(on(label, [])), label).toBe(false);
    for (const label of ["SO42-", "Na+ Cl-"]) expect(otherwise(on(label, ["C"])), label).toBe(false);
  });

  it("IZn and CONtBu on a carbon: as they were", () => {
    for (const label of ["IZn", "CONtBu"]) expect(otherwise(on(label, ["C"]))).toBe(false);
  });

  it("NiPr2, NHiPr, SiPr3 and SnBu3 on a carbon: as they were", () => {
    for (const label of ["NiPr2", "NHiPr", "SiPr3", "SnBu3"]) expect(otherwise(on(label, ["C"]))).toBe(false);
  });

  it("words then and words now, and an element: nothing to ask", () => {
    for (const label of ["CH2CH2", "step 1", "C", "Cl", "Na"]) expect(otherwise(on(label, ["C"]))).toBe(false);
  });
});

/** A page, or a copy, of the form version 0.1.37 wrote. */
const file = (m: Model, format = "meno-workspace") => JSON.stringify({ format, version: format === "meno-workspace" ? 5 : 3, nextId: 100, ...m });
const asks = (m: Pick<Model, "atoms">) => m.atoms.flatMap((a) => (doubtsOf(a).length ? [[a.el, ...doubtsOf(a)]] : []));
/** A workspace's text opened on a page, as a .meno is. */
function opened(text: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(text)!, true);
  return { store, model: () => store.getState().model, text: () => workspaceText({ ...store.getState(), molecules3d: [] } as never) };
}
const LINE = "Check what this label stands for: an earlier version read it as something else.";

describe("such a page", () => {
  const model = { ...on("PPh3", ["C"]), atoms: [...on("PPh3", ["C"]).atoms, { id: 5, x: 9, y: 0, r: 0.9, el: "OMe" } as Atom, { id: 6, x: 10.5, y: 0, r: 0.9, el: "C" } as Atom] };
  model.bonds = [...model.bonds, { id: 20, a: 5, b: 6, order: 1, stereo: "none" } as Bond];

  it("opens with that label ringed, and it alone, one line to it; a copy pastes the same", () => {
    for (const read of [readWorkspace(file(model))!.drawn!, readRecord(file(model, "meno-structure"))!]) {
      expect(asks(read)).toEqual([["PPh3", "read"]]);
      expect(layoutNotesOf(read).map(layoutNoteLines)).toEqual([[LINE]]);
      expect(JSON.stringify(read)).not.toContain("labelSince");
    }
    const two = { atoms: [...model.atoms, { id: 7, x: 0, y: 9, r: 0.9, el: "C" } as Atom, { id: 8, x: 1.5, y: 9, r: 0.9, el: "NMe3" } as Atom], bonds: [...model.bonds, { id: 21, a: 6, b: 7, order: 1, stereo: "none" } as Bond, { id: 22, a: 7, b: 8, order: 1, stereo: "none" } as Bond, { id: 23, a: 2, b: 6, order: 1, stereo: "none" } as Bond] };
    expect(layoutNotesOf(readWorkspace(file(two))!.drawn!).map(layoutNoteLines)).toEqual([["Check what 2 labels stand for: an earlier version read them as something else (ringed)."]]);
  });

  it("says it once: saved and opened again the mark is as it was, and once checked it is gone for good", () => {
    const first = opened(file(model));
    const again = opened(first.text());
    expect(asks(again.model())).toEqual([["PPh3", "read"]]);
    expect(again.model().atoms).toEqual(first.model().atoms);
    again.store.getState().setLabelsChecked([1]);
    expect(asks(again.model())).toEqual([]);
    expect(asks(opened(again.text()).model())).toEqual([]);
  });

  it("goes as what the label is on is changed, or its letters are", () => {
    const { atoms, bonds } = readWorkspace(file(model))!.drawn!;
    expect(layoutNotesOf({ atoms: atoms.map((a) => (a.id === 1 ? { ...a, el: "PPh2" } : a)), bonds })).toEqual([]);
    expect(layoutNotesOf({ atoms, bonds: bonds.map((b) => (b.id === 10 ? { ...b, order: 2 } : b)) })).toEqual([]);
  });

  it("of the form written now is asked nothing", () => {
    const { version: _was, ...page } = JSON.parse(file(model));
    expect(asks(readWorkspace(JSON.stringify({ ...page, version: currentForm(WORKSPACE) }))!.drawn!)).toEqual([]);
  });
});

describe("a value a step gave a structure of such a page", () => {
  /** What the record of the structure of `m` is of once the page is opened, against the key it has now; its key then made as that version made it, every bond of a label at one atom. */
  function kept(m: Model): { of: string; now: string | undefined; was: string } {
    const { input } = structureInputOf(labelsDrawnOut(m, undefined, true));
    const was = hash(identityBefore({ ...input, arrangements: [] }).text).toString(36);
    const ids = m.atoms.map((a) => a.id);
    const read = inCurrentForm({ ...JSON.parse(file(m)), sets: [{ members: [{ structure: ids, record: { of: was } }] }] }, WORKSPACE) as { data: SavedData };
    const out = arrangementsSettled(read.data, readDrawn) as unknown as Model & { sets: { members: { record: { of: string } }[] }[] };
    return { of: out.sets[0].members[0].record.of, now: drawnHash(readDrawn(out)!, ids), was };
  }

  it("on a metal: stays where its label reads as it did, and is not taken for one of the compound the label makes it now", () => {
    const same = kept(on("Ph", ["Pd"]));
    expect(same.of).toBe(same.now);
    // (NH3 by a plain line: an amide then, the ammine now)
    const other = kept(on("NH3", ["Pd"]));
    expect(other.now).not.toBe(other.was);
    expect(other.of).toBe(other.was);
    expect(asks(readWorkspace(file(on("NH3", ["Pd"])))!.drawn!)).toEqual([["NH3", "read"]]);
  });

  /** An aminoacyl under a label, its N and its C=O each bonded to a carbon of its own, as it was put (`over` false) or the page turned over since. */
  const held = (over: boolean): Model => {
    const s = over ? -1 : 1;
    const abbrev = {
      atoms: [{ el: "N", x: 0, y: 0 }, { el: "C", x: 1.2, y: 0.9 }, { el: "C", x: 2.4, y: 0 }, { el: "O", x: 2.4, y: -1.5 }],
      bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }, { a1: 2, a2: 3, order: 2 }],
      attach: [0, 2],
      toward: { x: -1.2, y: 0.9 },
    };
    return {
      atoms: [{ id: 1, x: 0, y: 0, r: 0.9, el: "Xaa", abbrev }, { id: 2, x: -1.2 * s, y: 0.9, r: 0.9, el: "C" }, { id: 3, x: 3.6 * s, y: 0.9, r: 0.9, el: "C" }] as unknown as Atom[],
      bonds: [{ id: 10, a: 1, b: 2, order: 1, stereo: "none" }, { id: 11, a: 1, b: 3, order: 1, stereo: "none" }] as Bond[],
    };
  };

  it("with a group of two ways out under a label: stays, its key made anew with each bond at its own atom", () => {
    for (const over of [false, true]) {
      const { of, now, was } = kept(held(over));
      expect(now).not.toBe(was);
      expect(of).toBe(now);
    }
    // (its C=O's bond listed first: read otherwise than the file has it, the same compound, a carbon at either end)
    const m = held(false);
    const { of, now } = kept({ ...m, bonds: [m.bonds[1], m.bonds[0]] });
    expect(of).toBe(now);
  });

  it("on a damaged group, a way out of it at no atom of its own: the page is read, and the value left as the file has it", () => {
    const m = held(false);
    const damaged = { ...m, atoms: m.atoms.map((a) => (a.id === 1 ? { ...a, abbrev: { ...a.abbrev!, attach: [0, 9] } } : a)) };
    const text = JSON.stringify({ ...JSON.parse(file(damaged)), sets: [{ id: 1, x0: 0, y0: 0, x1: 1, y1: 1, members: [{ structure: [1, 2, 3], record: { of: "k" } }] }] });
    expect(readWorkspace(text)!.drawn!.atoms).toHaveLength(3);
    const read = inCurrentForm(JSON.parse(text), WORKSPACE) as { data: SavedData };
    const out = arrangementsSettled(read.data, readDrawn) as unknown as { sets: { members: { record: { of: string } }[] }[] };
    expect(out.sets[0].members[0].record.of).toBe("k");
  });

  it("where the file has that group's bonds at each other's atoms: not taken for the compound it reads as now", () => {
    const m = held(false);
    // (the C=O's bond listed first, as that version could leave it: read then as the amide the other way round)
    const { of, now, was } = kept({ ...m, atoms: m.atoms.map((a) => (a.id === 2 ? { ...a, el: "O" } : a)), bonds: [m.bonds[1], m.bonds[0]] });
    expect(of).toBe(was);
    expect(of).not.toBe(now);
  });
});
