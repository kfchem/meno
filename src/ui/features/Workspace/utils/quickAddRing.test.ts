import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { EditorState } from "../store/types";
import { groupRefused, groupTyped, layRing, putDownGroup, ringLaid } from "./quickAddSmiles";
import { cleanUp } from "../chem/cleanUp";
import { ringAtPoint, ringRadius } from "./ringBySize";
import type { FieldAim } from "./fieldAim";
import { enterDoes, fieldReadings, fieldRows, readingSaid, type GroupReading } from "../quickAddSmiles";
import { resolve, ringReading } from "../chem/resolve";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import "../../../../testing/cleaningThere";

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

/** A ring of `n` as Quick Add's field reads its size typed (chem/resolve `ringReading`). */
const ringOf = (n: number) => ringReading(String(n), "molecule")!;

/** A ring of `n` typed in Quick Add's field (`asked`) put down on Enter, by the one path every group typed takes. */
const putDownRing = (store: { getState(): EditorState }, asked: EditorState["quickAdd"], n: number) => putDownGroup(store, asked, ringOf(n));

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
  it("puts an eight down at the pointer's point, regular, as one undo step, and Quick Add closes", async () => {
    const { doc, store, st } = editor();
    await layRing(8, st().docStyle);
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

  it("puts it where Quick Add puts what it draws when nothing is aimed at", async () => {
    const { store, st } = editor();
    await layRing(5, st().docStyle);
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

});

describe("a ring's size typed in Quick Add however it opened: the same row, nothing before Enter, the same drawing", () => {
  /** Quick Add opened as each opening opens it, nothing aimed at: two clicks on empty page (Selection2D), or Space pressed twice (hooks/useSpaceTwice), the pointer at (-20, 7). */
  const OPENINGS: [string, (st: () => EditorState) => NonNullable<EditorState["quickAdd"]>][] = [
    ["two clicks on empty page", (st) => (st().doubleClickOnEmpty({ at: { x: -20, y: 7 }, x: 100, y: 100, within: { width: 800, height: 600 } }), st().quickAdd!)],
    ["Space pressed twice", (st) => opened(st, { at: { x: -20, y: 7 } })],
  ];

  it.each(OPENINGS)("opened by %s: 8 offered as cyclooctane, C8H16, the dictionary's way; nothing shown or drawn as it is typed; Enter puts the eight at the point, one step", async (_, open) => {
    const { doc, store, st } = editor();
    await layRing(8, st().docStyle);
    const asked = open(st);
    const onGroup = groupTyped(store, asked);
    // (what the field reads, as it is typed: the store not touched - no lines, no state, no step)
    const before = { state: st(), undo: doc.history().undoDepth };
    const { readings, group, refused } = fieldReadings("8", true, onGroup);
    expect(st()).toBe(before.state);
    expect(st().model.atoms).toHaveLength(0);
    expect(readings.map(readingSaid)).toEqual(["cyclooctane \u00b7 C8H16"]);
    expect([group?.as === "ring" && group.size, refused]).toEqual([8, null]);
    expect(enterDoes(fieldRows(readings, false, group), 0, false, group)).toBe("group");
    onGroup.draw(group!);
    expect(st().quickAdd).toBeNull();
    const { atoms, bonds } = st().model;
    expect([atoms.length, bonds.length]).toEqual([8, 8]);
    const mx = atoms.reduce((t, a) => t + a.x, 0) / 8;
    const my = atoms.reduce((t, a) => t + a.y, 0) / 8;
    expect(Math.hypot(mx + 20, my - 7)).toBeLessThan(1e-6);
    expect(doc.history().undoDepth).toBe(before.undo + 1);
  });

  it("aimed at an atom (Space pressed twice, it selected or under the pointer): cyclooctyl, C8H15; at a bond: cyclooctane, C8H16 - the ring's own formula", () => {
    const { store, st } = editor();
    const ids = sixDrawn(st);
    const said = (asked: NonNullable<EditorState["quickAdd"]>) => fieldReadings("8", true, groupTyped(store, asked)).readings.map(readingSaid);
    expect(said(opened(st, { atom: ids[0] }))).toEqual(["cyclooctyl \u00b7 C8H15", "Spiro ring of 8"]);
    const bond = st().model.bonds[0];
    expect(said(opened(st, { bond: bond.id }))).toEqual(["cyclooctane \u00b7 C8H16"]);
  });
});

describe("a ring's size typed on an atom: the ring joined to it by a bond, or the ring it is itself in", () => {
  /** What the field offers for `text` typed on `atom`, and what Enter does with the row `choice` chosen - as Quick Add draws it. */
  const typedOn = (store: { getState(): EditorState }, st: () => EditorState, atom: number, text: string, choice: number) => {
    const onGroup = groupTyped(store, opened(st, { atom }));
    const read = fieldReadings(text, true, onGroup);
    const rows = fieldRows(read.readings, false, read.group);
    return { ...read, does: enterDoes(rows, choice, false, read.group), draw: () => onGroup.draw(rows.offered[choice] as GroupReading) };
  };

  it("5 on a six's atom: cyclopentyl first, which Enter draws as before; Spiro ring of 5 second, the atom in it, one undo step", () => {
    const first = editor();
    const joined = typedOn(first.store, first.st, sixDrawn(first.st)[0], "5", 0);
    expect(joined.readings.map(readingSaid)).toEqual(["cyclopentyl \u00b7 C5H9", "Spiro ring of 5"]);
    expect([joined.does, joined.refused, joined.beside]).toEqual(["group", null, undefined]);
    joined.draw();
    expect([first.st().model.atoms.length, first.st().model.bonds.length]).toEqual([11, 12]);

    const { doc, store, st } = editor();
    const ids = sixDrawn(st);
    st().setSel({ atoms: new Set([ids[0]]), bonds: new Set() });
    const before = { model: st().model, undo: doc.history().undoDepth };
    const spiro = typedOn(store, st, ids[0], "5", 1);
    expect(spiro.does).toBe("spiro");
    // (nothing shown or drawn before Enter)
    expect(st().model).toBe(before.model);
    spiro.draw();
    expect(st().quickAdd).toBeNull();
    expect([st().model.atoms.length, st().model.bonds.length]).toEqual([10, 11]);
    expect(st().model.bonds.filter((b) => b.a === ids[0] || b.b === ids[0])).toHaveLength(4);
    expect(doc.history().undoDepth).toBe(before.undo + 1);
    // (what was selected stays so, as with the ring joined by a bond)
    expect([...st().sel.atoms]).toEqual([ids[0]]);
    doc.undo();
    expect(st().model).toEqual(before.model);
    doc.redo();
    expect(st().model.atoms).toHaveLength(10);
  });

  it("where the atom has room for one bond alone, only the first is offered, and why not the second is said beside it; Enter draws the first", () => {
    const { store, st } = editor();
    const ids = sixDrawn(st);
    const x = st().model.atoms.find((a) => a.id === ids[0])!;
    st().addAtomBonded(ids[0], x.x, x.y + L);
    const read = typedOn(store, st, ids[0], "5", 0);
    expect(read.readings.map(readingSaid)).toEqual(["cyclopentyl \u00b7 C5H9"]);
    expect(read.refused).toBeNull();
    expect(read.beside).toEqual({ head: "Spiro ring of 5", headIsFormula: false, why: "C has no room for two more bonds" });
    expect(read.does).toBe("group");
    read.draw();
    expect(st().model.atoms).toHaveLength(12);
  });

  it("the second is a spiro ring only where the atom is in a ring already; on a chain, or a ring's own methyl, a ring of 5 with this atom", () => {
    const { store, st } = editor();
    const ids = sixDrawn(st);
    const x = st().model.atoms.find((a) => a.id === ids[0])!;
    const methyl = st().addAtomBonded(ids[0], x.x, x.y + L);
    // (butane, apart from the ring; then a macrocycle of 24, larger than any ring by its size)
    const chain = [st().addAtom(20 * L, 0, "C")];
    for (let k = 1; k < 4; k++) chain.push(st().addAtomBonded(chain[k - 1], (20 + k) * L, 0));
    const big = [st().addAtom(0, 40 * L, "C")];
    for (let k = 1; k < 24; k++) big.push(st().addAtomBonded(big[k - 1], 4 * L * Math.sin((k * Math.PI) / 12), 36 * L + 4 * L * Math.cos((k * Math.PI) / 12)));
    st().connectAtoms(big[23], big[0], 1);
    const second = (atom: number, text: string) => {
      const read = typedOn(store, st, atom, text, 0);
      return [read.beside ? read.beside.head : readingSaid(read.readings[read.readings.length - 1]), read.does];
    };
    for (const [atom, said] of [[ids[1], "Spiro ring of 5"], [ids[0], "Spiro ring of 5"], [big[5], "Spiro ring of 5"], [methyl, "Ring of 5 with this atom"], [chain[0], "Ring of 5 with this atom"], [chain[1], "Ring of 5 with this atom"]] as const)
      expect(second(atom, "5")).toEqual([said, "group"]);
    // (typed in so many words, it is the one thing offered, and is said by what it makes all the same)
    expect(second(ids[1], "spiro 5")).toEqual(["Spiro ring of 5", "group"]);
    expect(second(chain[1], "spiro 5")).toEqual(["Ring of 5 with this atom", "group"]);
    // (two ends of the chain joined: its atoms are in a ring now)
    st().connectAtoms(chain[3], chain[0], 1);
    expect(second(chain[1], "5")).toEqual(["Spiro ring of 5", "group"]);
  });

  it("on a bond, at a point, and for any other text, nothing more is offered than before", () => {
    const { store, st } = editor();
    sixDrawn(st);
    const on = (aim: FieldAim, text: string) => fieldReadings(text, true, groupTyped(store, opened(st, aim)));
    expect(on({ bond: st().model.bonds[0].id }, "5").readings.map(readingSaid)).toEqual(["cyclopentane \u00b7 C5H10"]);
    expect(on({ at: { x: -20, y: 7 } }, "5").readings.map(readingSaid)).toEqual(["cyclopentane \u00b7 C5H10"]);
    expect(on({ atom: st().model.atoms[0].id }, "Ph").readings.map(readingSaid)).toEqual(["phenyl \u00b7 C6H5"]);
    expect(on({ at: { x: -20, y: 7 } }, "spiro 5").group).toBeNull();
  });
});

describe("a ring on its own, laid out as Clean-up lays that ring out alone", () => {
  it.each([3, 4, 5, 6, 7, 8, 9, 10, 11, 12])("of %i is where Clean-up puts it: a Clean-up after it moves no atom, up to a shift, within 1e-6", async (n) => {
    // (the known answer: Meno's own Clean-up of the ring the field put down - so a Clean-up afterwards does not turn it)
    const { store, st } = editor();
    await layRing(n, st().docStyle);
    expect(putDownRing(store, opened(st, { at: { x: 3, y: -4 } }), n)).toBe(true);
    const drawn = st().model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y }));
    expect(drawn).toHaveLength(n);
    await cleanUp(store);
    const cleaned = new Map(st().model.atoms.map((a) => [a.id, a]));
    expect(cleaned.size).toBe(n);
    const middle = (ps: readonly { x: number; y: number }[]) => ({ x: ps.reduce((t, p) => t + p.x, 0) / ps.length, y: ps.reduce((t, p) => t + p.y, 0) / ps.length });
    const m0 = middle(drawn);
    const m1 = middle([...cleaned.values()]);
    for (const a of drawn) {
      const b = cleaned.get(a.id)!;
      expect(Math.abs(a.x - m0.x - (b.x - m1.x))).toBeLessThan(1e-6);
      expect(Math.abs(a.y - m0.y - (b.y - m1.y))).toBeLessThan(1e-6);
    }
  });

  it("a three with a corner straight down, as Clean-up draws one", async () => {
    const { store, st } = editor();
    await layRing(3, st().docStyle);
    putDownRing(store, opened(st, { at: { x: 0, y: 0 } }), 3);
    const ys = st().model.atoms.map((a) => a.y).sort((p, q) => p - q);
    // (model y up: one corner lowest, the other two level above it)
    expect(ys[1] - ys[0]).toBeGreaterThan(0.5 * L);
    expect(Math.abs(ys[2] - ys[1])).toBeLessThan(1e-6);
  });

  it("Enter before it is laid out: Quick Add closes at once, and the ring is put down as soon as it is, as one undo step", async () => {
    const { doc, store, st } = editor();
    const asked = opened(st, { at: { x: 1, y: 2 } });
    expect(ringLaid(17, st().docStyle)).toBeUndefined();
    expect(groupRefused(st(), asked, ringOf(17))).toBeNull();
    const before = doc.history().undoDepth;
    expect(putDownRing(store, asked, 17)).toBe(true);
    expect(st().quickAdd).toBeNull();
    await layRing(17, st().docStyle);
    await new Promise((done) => setTimeout(done, 0));
    expect(st().model.atoms).toHaveLength(17);
    expect(st().model.bonds).toHaveLength(17);
    expect(doc.history().undoDepth).toBe(before + 1);
  });
});

describe("a ring refused where an atom has no room for its bond", () => {
  /** A carbon bonded to four carbons round it (neopentane's frame); its id first, then theirs. */
  function quaternary(st: () => EditorState): number[] {
    const c = st().addAtom(0, 0, "C");
    const ends = [0, 1, 2, 3].map((k) => st().addAtomBonded(c, L * Math.cos(Math.PI / 4 + (k * Math.PI) / 2), L * Math.sin(Math.PI / 4 + (k * Math.PI) / 2)));
    return [c, ...ends];
  }

  it("a carbon of four bonds selected: no ring offered, its chip saying why, none drawn, nothing to undo, and the field stays", () => {
    const { doc, store, st } = editor();
    const [c] = quaternary(st);
    const before = { atoms: st().model.atoms.length, undo: doc.history().undoDepth };
    const asked = opened(st, { atom: c });
    expect(groupRefused(st(), asked, ringOf(6))).toBe("C has no room for another bond");
    // (offered by no reading: its chip says why, and Enter draws nothing)
    expect(fieldReadings("6", true, groupTyped(store, asked))).toMatchObject({ readings: [], refused: { head: "cyclohexyl", why: "C has no room for another bond" } });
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
    expect(groupRefused(st(), asked, ringOf(3))).toBe("C has no room for another bond");
    expect(putDownRing(store, asked, 3)).toBe(false);
  });

  it("one of the carbons round it, of one bond, takes a ring as ever", () => {
    const { store, st } = editor();
    const [, end] = quaternary(st);
    const asked = opened(st, { atom: end });
    expect(groupRefused(st(), asked, ringOf(6))).toBeNull();
    expect(putDownRing(store, asked, 6)).toBe(true);
    expect(st().model.atoms).toHaveLength(11);
  });
});

describe("Enter in Quick Add's field", () => {
  /** What Enter does with `text` typed, nothing selected, nothing else chosen, a plugin looking names up or not - a lookup offered only where no group is read, as the field offers it. */
  const enter = (text: string, lookable: boolean) => {
    const { readings, group } = fieldReadings(text, true, { on: "point", draw: () => {} });
    return enterDoes(fieldRows(readings, lookable && !group, group), 0, false, group);
  };
  it("draws a ring for a whole number alone, a names plugin or not; reads 8 with SMILES after it as a SMILES, as before", () => {
    expect(enter("8", false)).toBe("group");
    expect(enter("8", true)).toBe("group");
    expect(enter("12", true)).toBe("group");
    expect(enter("8C", false)).toBe("smiles");
    // (with a plugin looking names up, what it did before: looked up, where nothing else reads it)
    expect(enter("8CC", true)).toBe(enterDoes(fieldRows(resolve("8CC", "molecule").readings, true), 0, false));
    expect(enter("8CC", true)).not.toBe("group");
    // (out of range: read as before - a SMILES, or looked up where only that reads)
    expect(enter("2", false)).toBe("smiles");
    expect(enter("21", false)).toBe("smiles");
  });
});

describe("a silyl group's short name typed in Quick Add's field", () => {
  const said = (text: string, on: "point" | "atom") => readingSaid(fieldReadings(text, true, { on, draw: () => {} }).readings[0]);
  it("alone, TMS is tetramethylsilane, by its name and its formula; the others are their silanes, as before", () => {
    expect(["TMS", "tms"].map((t) => said(t, "point"))).toEqual(Array(2).fill("tetramethylsilane \u00b7 C4H12Si"));
    expect(["TES", "TBS", "TIPS"].map((t) => said(t, "point"))).toEqual(["TES \u00b7 C6H16Si", "TBS \u00b7 C6H16Si", "TIPS \u00b7 C9H22Si"]);
  });
  it("on an atom, TMS is the group", () => {
    expect(said("TMS", "atom")).toBe("trimethylsilyl \u00b7 C3H9Si");
  });
  it("put down alone, it is a silicon with four carbons on it", () => {
    const { store, st } = editor();
    const asked = opened(st);
    const { group } = fieldReadings("TMS", true, { on: "point", draw: () => {} });
    expect(putDownGroup(store, asked, group!)).toBe(true);
    const { atoms, bonds } = st().model;
    const si = atoms.find((a) => a.el === "Si")!;
    expect(atoms.map((a) => a.el).sort()).toEqual(["C", "C", "C", "C", "Si"]);
    expect(bonds.map((b) => [b.order, b.a === si.id || b.b === si.id])).toEqual(Array(4).fill([1, true]));
  });
});
