import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import * as ops from "../document";
import type { Atom, Bond, Model, Molecule3D } from "../store/types";
import { signatureOf } from "./drawnLink";
import { drawnFromSmiles } from "./smilesDrawn";
import { atomCardHead, atomGlyphsOf, glyphCode, textCode } from "./atomNumbers";
import { drawnLocants, kindsOffered, numberGroups, numbersSettled, ownOrder } from "./drawnNumbers";

/**
 * Atom numbers on a drawing (docs/WORKSPACE.md, *Atom numbers*): each kind worked out by one function - an atom's own order, its
 * map number, its locant - and shown one kind to a group. What each number should be is known before: the place each atom takes as
 * *3D structure* makes it (its structure's atoms in order), or a molecule's own numbers where the drawing is still its drawing; the
 * locants of naphthalen-1-ol as its name numbers it.
 */

/** A page of the structures given, each SMILES put down where the last left off. */
function page(...smiles: string[]): WorkspaceDocument {
  const atoms: Atom[] = [];
  const bonds: Bond[] = [];
  let next = 1;
  smiles.forEach((s, k) => {
    const m = drawnFromSmiles(s);
    const id = new Map(m.atoms.map((a) => [a.id, next++]));
    for (const a of m.atoms) atoms.push({ ...a, id: id.get(a.id)!, x: a.x + 10 * k });
    for (const b of m.bonds) bonds.push({ ...b, id: next++, a: id.get(b.a)!, b: id.get(b.b)! });
  });
  return { ...emptyWorkspaceDocument(), model: { atoms, bonds } as Model, nextId: next };
}

/** A molecule in 3D made from the drawn atoms `drawn` (null for an atom of no drawn atom, a hydrogen), still the drawing's. */
function tied(doc: WorkspaceDocument, id: number, els: string[], drawn: (number | null)[]): Molecule3D {
  return {
    id,
    atoms: els.map((el, i) => ({ el, x: i, y: 0, z: 0 })),
    bonds: [],
    at: { x: 0, y: -10 },
    drawnFrom: drawn,
    drawnAs: signatureOf(doc.model, drawn.filter((x): x is number => x != null)),
  } as unknown as Molecule3D;
}

const shownText = (doc: WorkspaceDocument) => doc.model.atoms.map((a) => (a.numberText ? `${a.numberText.base}${a.numberText.sup ?? ""}` : ""));

describe("an atom's own order on a drawing", () => {
  it("is the place it takes as its structure is made in 3D: iodoethane CCI numbered 1, 2, 3 on C, C, I", () => {
    const doc = page("CCI");
    expect(doc.model.atoms.map((a) => a.el)).toEqual(["C", "C", "I"]);
    expect([...ownOrder(doc.model).entries()]).toEqual([[1, 1], [2, 2], [3, 3]]);
  });

  it("is each structure's own, from 1: two structures on one page both start at 1", () => {
    const doc = page("CCO", "OCC");
    expect([...ownOrder(doc.model).values()]).toEqual([1, 2, 3, 1, 2, 3]);
  });

  it("is a molecule's own number where the drawing is still its drawing - a file's, gaps and all where its hydrogens stand between", () => {
    // (ethanol drawn from a molecule whose file wrote C, three H's, C, two H's, O, H: the drawing shows 1, 5 and 8)
    const doc = page("CCO");
    const m = tied(doc, 1, ["C", "H", "H", "H", "C", "H", "H", "O", "H"], [1, null, null, null, 2, null, null, 3, null]);
    expect([...ownOrder(doc.model, [m]).entries()]).toEqual([[1, 1], [2, 5], [3, 8]]);
    // (shown so: the drawing and the balls the same numbers)
    const shown = numbersSettled({ ...doc, molecules3d: [m], model: { ...doc.model, atoms: doc.model.atoms.map((a) => ({ ...a, numberShown: "order" as const })) } }, null);
    expect(shownText(shown)).toEqual(["1", "5", "8"]);
    // (a molecule no longer the drawing's - its structure since changed: its place again)
    const changed = { ...shown, model: { ...shown.model, atoms: [...shown.model.atoms, { id: 50, el: "C", x: 2, y: 2, r: 0 } as Atom], bonds: [...shown.model.bonds, { id: 51, a: 3, b: 50, order: 1 } as Bond] } };
    expect(shownText(numbersSettled(changed, shown))).toEqual(["1", "2", "3", ""]);
  });
});

describe("locants on a drawing", () => {
  it("are naphthalen-1-ol's as its name numbers it: 1 on the C of the OH, 4a and 8a at the fusion, none on the O", () => {
    const doc = page("Oc1cccc2ccccc12");
    const l = drawnLocants(doc.model);
    const at = doc.model.atoms.map((a) => l.get(a.id)?.base ?? "");
    // (SMILES order: O, C1, C2, C3, C4, C4a, C5, C6, C7, C8, C8a)
    expect(at).toEqual(["", "1", "2", "3", "4", "4a", "5", "6", "7", "8", "8a"]);
  });

  it("are offered as a kind only where a structure has any; map numbers only where a map numbers it", () => {
    const doc = page("Oc1cccc2ccccc12", "C");
    const [naphthol, methane] = numberGroups(doc);
    expect(kindsOffered(doc, naphthol)).toEqual(["order", "locant"]);
    expect(kindsOffered(doc, methane)).toEqual(["order"]);
  });

  it("are drawn on the balls of a molecule in 3D showing Locants, from its drawing: 4a as one number", () => {
    const doc = page("Oc1cccc2ccccc12");
    const ids = doc.model.atoms.map((a) => a.id);
    const m = { ...tied(doc, 1, doc.model.atoms.map((a) => a.el), ids), atomNumbers: { kind: "locant" as const } };
    const shown = numbersSettled({ ...doc, molecules3d: [m] }, null);
    const got = shown.molecules3d![0];
    expect(got.locants!.map(([i, t]) => [i, t.base])).toEqual([[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "4a"], [6, "5"], [7, "6"], [8, "7"], [9, "8"], [10, "8a"]]);
    const glyphs = atomGlyphsOf(got, "locant", 0);
    expect(glyphs[5]).toBe(textCode({ base: "4a" }));
    expect(glyphs[1]).toBe(glyphCode(1, { base: "1" }));
    // (the O, of no parent: no number - never another kind's)
    expect(glyphs[0]).toBe(0);
  });

  it("are said on the card of an atom pointed at whatever kind its balls show: after Renumber atoms the fusion atom is Atom map 9, Locant 4a", () => {
    const doc = page("Oc1cccc2ccccc12");
    const ids = doc.model.atoms.map((a) => a.id);
    // (the map numbers Renumber atoms gives naphthalen-1-ol, as the app gave them: the parent's order, the fusion atoms 9 and 10, the O 11)
    const maps = [11, 1, 2, 3, 4, 9, 5, 6, 7, 8, 10];
    const base = tied(doc, 1, [...doc.model.atoms.map((a) => a.el), "H"], [...ids, null]);
    const m = { ...base, atoms: base.atoms.map((a, i) => (maps[i] ? { ...a, map: maps[i] } : a)), atomNumbers: { kind: "map" as const } };
    const store = createWorkspaceDocument();
    store.reset({ ...doc, molecules3d: [m], nextMolecule3dId: 2 });
    store.edit("show", (d) => ops.setAtomNumbers(d, [], true, ids));
    const card = (i: number) => {
      const h = atomCardHead(store.getState().molecules3d![0], [i]);
      return [h.title, ...h.numbers.map((r) => `${r.label} ${r.text}`)].join(" | ");
    };
    expect(store.getState().molecules3d![0].atomNumbers).toEqual({ kind: "map" });
    expect(card(5)).toBe("C | Atom order 6 | Atom map 9 | Locant 4a");
    expect(card(10)).toBe("C | Atom order 11 | Atom map 10 | Locant 8a");
    expect(card(1)).toBe("C | Atom order 2 | Atom map 1 | Locant 1");
    // (the O and the H, of no parent, and the H of no map: those kinds left out - never another kind's number in their place)
    expect(card(0)).toBe("O | Atom order 1 | Atom map 11");
    expect(card(11)).toBe("H | Atom order 12");
    // (its balls on Atom map show the plain map number, 9; on Locants, 4a - the card says both, each under its own kind)
    expect(atomGlyphsOf(store.getState().molecules3d![0], "map")[5]).toBe(glyphCode(9));
    store.edit("locants", (d) => ops.setAtomNumberKind(d, [1], "locant"));
    expect(atomGlyphsOf(store.getState().molecules3d![0], "locant")[5]).toBe(textCode({ base: "4a" }));
    expect(card(5)).toBe("C | Atom order 6 | Atom map 9 | Locant 4a");
    // (the drawing changed - the O made an S: the molecule is no longer its drawing's, and has no locants)
    store.edit("element", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === ids[0] ? { ...a, el: "S" } : a)) } }));
    expect(store.getState().molecules3d![0].locants).toBeUndefined();
    expect(card(5)).toBe("C | Atom order 6 | Atom map 9");
  });
});

describe("a group showing numbers", () => {
  it("shows one kind: Locants picked on the drawing turns its molecule in 3D too, in one undo step - iodoethane's C1 bears the I", () => {
    const doc = page("CCI");
    const m = { ...tied(doc, 1, ["C", "C", "I", "H", "H", "H", "H", "H"], [1, 2, 3, null, null, null, null, null]), atomNumbers: { kind: "order" as const } };
    const store = createWorkspaceDocument();
    store.reset({ ...doc, molecules3d: [m], nextMolecule3dId: 2 });
    // (shown on the drawing: the kind its group shows - the molecule's order, the same numbers as its balls)
    store.edit("show", (d) => ops.setAtomNumbers(d, [], true, [1, 2, 3]));
    expect(store.getState().model.atoms.map((a) => a.numberShown)).toEqual(["order", "order", "order"]);
    expect(shownText(store.getState())).toEqual(["1", "2", "3"]);
    // (Locants picked on the drawing: drawing and balls alike; the I, of no parent, none)
    store.edit("locants", (d) => ops.setAtomNumberKind(d, [], "locant", [1]));
    expect(store.getState().model.atoms.map((a) => a.numberShown)).toEqual(["locant", "locant", "locant"]);
    expect(store.getState().molecules3d![0].atomNumbers).toEqual({ kind: "locant" });
    expect(shownText(store.getState())).toEqual(["2", "1", ""]);
    expect(store.getState().molecules3d![0].locants).toEqual([[0, { base: "2" }], [1, { base: "1" }]]);
    // (one undo step: back as it was, both)
    store.undo();
    expect(store.getState().model.atoms.map((a) => a.numberShown)).toEqual(["order", "order", "order"]);
    expect(store.getState().molecules3d![0].atomNumbers).toEqual({ kind: "order" });
    // (its locants kept whatever kind it shows: the card of an atom says them beside its other numbers)
    expect(store.getState().molecules3d![0].locants).toEqual([[0, { base: "2" }], [1, { base: "1" }]]);
  });

  it("takes a member made later to the group's kind: a molecule in 3D made from a drawing showing order shows order", () => {
    const doc = page("CCI");
    const store = createWorkspaceDocument();
    store.reset(doc);
    store.edit("show", (d) => ops.setAtomNumbers(d, [], true, [1, 2, 3]));
    expect(store.getState().model.atoms.map((a) => a.numberShown)).toEqual(["order", "order", "order"]);
    // (made, its numbers shown as a map first numbers them would: the group's kind wins)
    const m = { ...tied(store.getState(), 1, ["C", "C", "I"], [1, 2, 3]), atomNumbers: { kind: "map" as const } };
    store.edit("3d", (d) => ({ ...d, molecules3d: [m], nextMolecule3dId: 2 }));
    expect(store.getState().molecules3d![0].atomNumbers).toEqual({ kind: "order" });
  });

  it("follows the member an edit set, whatever set it: one molecule turned to Atom order by itself turns its drawing too", () => {
    const doc = page("CCI");
    const m = { ...tied(doc, 1, ["C", "C", "I"], [1, 2, 3]), atomNumbers: { kind: "locant" as const } };
    const store = createWorkspaceDocument();
    store.reset({ ...doc, molecules3d: [m], nextMolecule3dId: 2 });
    store.edit("show", (d) => ops.setAtomNumbers(d, [], true, [1, 2, 3]));
    expect(store.getState().model.atoms.map((a) => a.numberShown)).toEqual(["locant", "locant", "locant"]);
    store.edit("one", (d) => ({ ...d, molecules3d: d.molecules3d!.map((x) => ({ ...x, atomNumbers: { kind: "order" as const } })) }));
    expect(store.getState().model.atoms.map((a) => a.numberShown)).toEqual(["order", "order", "order"]);
    expect(shownText(store.getState())).toEqual(["1", "2", "3"]);
  });

  it("is written nowhere but where it shows: nothing shown, nothing written", () => {
    const doc = page("CCO");
    expect(numbersSettled(doc, null)).toBe(doc);
  });
});
