import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { EditorState } from "../store/types";
import { putDownRing, ringPlanned } from "./quickAddSmiles";
import { ringAtPoint, ringRadius, ringSizeTyped, type RingAim } from "./ringBySize";
import { enterDoes, fieldRows } from "../quickAddSmiles";
import { resolve } from "../chem/resolve";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";

const L = NOMINAL_BOND_LENGTH;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, st: () => store.getState() };
}

/** Quick Add opened by Space pressed twice, a ring typed in it aimed at `ring` (none: where Quick Add puts what it draws, (10, 5)). */
const opened = (st: () => EditorState, ring?: RingAim): NonNullable<EditorState["quickAdd"]> => {
  st().setQuickAdd({ at: { x: 10, y: 5 }, x: 100, y: 100, within: { width: 800, height: 600 }, typed: true, ...(ring ? { ring } : {}) });
  return st().quickAdd!;
};

/** A six-membered ring drawn by hand, regular, its middle at the origin; its atoms' ids, in order round it. */
function sixDrawn(st: () => EditorState): number[] {
  const corners = ringAtPoint(6, { x: 0, y: 0 });
  const first = st().addAtom(corners[0].x, corners[0].y, "C");
  const ids = [first];
  for (const p of corners.slice(1)) ids.push(st().addAtomBonded(ids[ids.length - 1], p.x, p.y));
  st().connectAtoms(ids[5], ids[0], 1);
  return ids;
}

describe("a ring's size typed in Quick Add's field, Enter pressed", () => {
  it("puts an eight down at the pointer's point, regular, as one undo step, and Quick Add closes", () => {
    const { doc, store, st } = editor();
    const before = doc.history().undoDepth;
    const asked = opened(st, { at: { x: -20, y: 7 } });
    expect(putDownRing(store, asked, 8)).toBe(true);
    expect(st().quickAdd).toBeNull();
    const { atoms, bonds } = st().model;
    expect(atoms).toHaveLength(8);
    expect(bonds).toHaveLength(8);
    expect(atoms.every((a) => a.el === "C")).toBe(true);
    expect(bonds.every((b) => b.order === 1)).toBe(true);
    const at = new Map(atoms.map((a) => [a.id, a]));
    for (const b of bonds) expect(Math.abs(Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y) - L)).toBeLessThan(1e-6);
    const mx = atoms.reduce((s, a) => s + a.x, 0) / 8;
    const my = atoms.reduce((s, a) => s + a.y, 0) / 8;
    expect(Math.abs(mx + 20)).toBeLessThan(1e-6);
    expect(Math.abs(my - 7)).toBeLessThan(1e-6);
    for (const a of atoms) expect(Math.abs(Math.hypot(a.x - mx, a.y - my) - ringRadius(8, L))).toBeLessThan(1e-6);
    expect(doc.history().undoDepth).toBe(before + 1);
    doc.undo();
    expect(st().model.atoms).toHaveLength(0);
  });

  it("puts it where Quick Add puts what it draws when nothing is aimed at", () => {
    const { store, st } = editor();
    expect(putDownRing(store, opened(st), 5)).toBe(true);
    const { atoms } = st().model;
    const xs = atoms.map((a) => a.x);
    const ys = atoms.map((a) => a.y);
    // (its box's middle at (10, 5), as a SMILES read is put: utils/copyPaste `centredAt`)
    expect(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 10)).toBeLessThan(1e-6);
    expect(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2 - 5)).toBeLessThan(1e-6);
  });

  it("fuses a three on a six's bond, outside, the shared bond kept, as one undo step", () => {
    const { doc, store, st } = editor();
    const ids = sixDrawn(st);
    const shared = st().model.bonds.find((b) => b.a === ids[2] && b.b === ids[3])!;
    const before = doc.history().undoDepth;
    expect(putDownRing(store, opened(st, { bond: shared.id }), 3)).toBe(true);
    const { atoms, bonds } = st().model;
    expect(atoms).toHaveLength(7);
    expect(bonds).toHaveLength(8);
    expect(bonds.find((b) => b.id === shared.id)).toEqual(shared);
    const apex = atoms.find((a) => !ids.includes(a.id))!;
    // (outside the six: further from its middle than the bond's middle, by sqrt(3)/2 of a bond)
    const a = atoms.find((x) => x.id === shared.a)!;
    const b = atoms.find((x) => x.id === shared.b)!;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    expect(Math.abs(Math.hypot(apex.x, apex.y) - (Math.hypot(mid.x, mid.y) + (Math.sqrt(3) / 2) * L))).toBeLessThan(1e-6);
    expect(doc.history().undoDepth).toBe(before + 1);
    doc.undo();
    expect(st().model.atoms).toHaveLength(6);
    expect(st().model.bonds).toHaveLength(6);
  });

  it("joins a five to a six's atom by a new bond, as one undo step", () => {
    const { doc, store, st } = editor();
    const ids = sixDrawn(st);
    const before = doc.history().undoDepth;
    expect(putDownRing(store, opened(st, { atom: ids[0] }), 5)).toBe(true);
    expect(st().model.atoms).toHaveLength(11);
    expect(st().model.bonds).toHaveLength(12);
    expect(doc.history().undoDepth).toBe(before + 1);
    doc.undo();
    expect(st().model.atoms).toHaveLength(6);
  });

  it("draws nothing once that Quick Add has gone, nor on a bond taken away", () => {
    const { store, st } = editor();
    const asked = opened(st);
    st().setQuickAdd(null);
    expect(putDownRing(store, asked, 6)).toBe(false);
    expect(st().model.atoms).toHaveLength(0);
    expect(putDownRing(store, opened(st, { bond: 999 }), 6)).toBe(false);
    expect(st().model.atoms).toHaveLength(0);
    expect(st().quickAdd).toBeNull();
  });

  it("shows, before Enter, the lines Enter draws: the ring's sides and, joined to an atom, its bond", () => {
    const { st } = editor();
    const ids = sixDrawn(st);
    expect(ringPlanned(st(), opened(st, { at: { x: 30, y: 30 } }), 8)!.lines).toHaveLength(8);
    expect(ringPlanned(st(), opened(st, { atom: ids[0] }), 8)!.lines).toHaveLength(9);
    // (the typed size forgotten as Quick Add closes or opens again)
    st().setQuickRing(8);
    expect(st().quickRing).toBe(8);
    st().setQuickAdd(null);
    expect(st().quickRing).toBeNull();
    st().setQuickRing(8);
    expect(st().quickRing).toBeNull();
  });
});

describe("a ring refused where an atom has no room for its bond", () => {
  /** A carbon bonded to four carbons round it (neopentane's frame); its id first, then theirs. */
  function quaternary(st: () => EditorState): number[] {
    const c = st().addAtom(0, 0, "C");
    const ends = [0, 1, 2, 3].map((k) => st().addAtomBonded(c, L * Math.cos(Math.PI / 4 + (k * Math.PI) / 2), L * Math.sin(Math.PI / 4 + (k * Math.PI) / 2)));
    return [c, ...ends];
  }

  it("a carbon of four bonds selected: no ring offered, none drawn, nothing to undo, and the field stays", () => {
    const { doc, store, st } = editor();
    const [c] = quaternary(st);
    const before = { atoms: st().model.atoms.length, undo: doc.history().undoDepth };
    const asked = opened(st, { atom: c });
    const plan = ringPlanned(st(), asked, 6);
    expect(plan && "joined" in plan && plan.refused).toBe("C has no room for another bond");
    expect(plan!.lines).toHaveLength(0);
    expect(putDownRing(store, asked, 6)).toBe(false);
    expect(st().quickAdd).toBe(asked);
    expect(st().model.atoms).toHaveLength(before.atoms);
    expect(doc.history().undoDepth).toBe(before.undo);
  });

  it("a bond from a carbon of four bonds selected: refused too - the fused ring would give that carbon a fifth", () => {
    const { store, st } = editor();
    const [c, end] = quaternary(st);
    const bond = st().model.bonds.find((b) => (b.a === c && b.b === end) || (b.a === end && b.b === c))!;
    const asked = opened(st, { bond: bond.id });
    const plan = ringPlanned(st(), asked, 3);
    expect(plan && "joined" in plan && plan.refused).toBe("C has no room for another bond");
    expect(putDownRing(store, asked, 3)).toBe(false);
  });

  it("one of the carbons round it, of one bond, takes a ring as ever", () => {
    const { store, st } = editor();
    const [, end] = quaternary(st);
    const asked = opened(st, { atom: end });
    const plan = ringPlanned(st(), asked, 6);
    expect(plan && "joined" in plan && plan.refused).toBeNull();
    expect(putDownRing(store, asked, 6)).toBe(true);
    expect(st().model.atoms).toHaveLength(11);
  });
});

describe("Enter in Quick Add's field", () => {
  /** What Enter does with `text` typed, nothing else chosen, a plugin looking names up or not. */
  const enter = (text: string, lookable: boolean) => {
    const ring = ringSizeTyped(text);
    return enterDoes(fieldRows(ring == null ? resolve(text, "molecule").readings : [], lookable && ring == null), 0, false, ring != null);
  };
  it("draws a ring for a whole number alone, a names plugin or not; reads 8 with SMILES after it as a SMILES, as before", () => {
    expect(enter("8", false)).toBe("ring");
    expect(enter("8", true)).toBe("ring");
    expect(enter("12", true)).toBe("ring");
    expect(enter("8C", false)).toBe("smiles");
    // (with a plugin looking names up, what it did before: looked up, where nothing else reads it)
    expect(enter("8CC", true)).toBe(enterDoes(fieldRows(resolve("8CC", "molecule").readings, true), 0, false));
    expect(enter("8CC", true)).not.toBe("ring");
    // (out of range: read as before - a SMILES, or looked up where only that reads)
    expect(enter("2", false)).toBe("smiles");
    expect(enter("21", false)).toBe("smiles");
  });
});
