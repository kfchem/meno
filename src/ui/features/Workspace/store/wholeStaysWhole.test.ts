/**
 * A structure selected whole is selected whole still, whatever an edit, an undo or a redo draws on it (docs/EDITOR-2D.md, *Selecting*;
 * utils/selection `selectionFollowed`): so Copy holds every stereocentre of it, Delete leaves nothing of it, and a letter typed is for no
 * atom but the one under the pointer. And what is no whole structure stays what was picked.
 */
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from ".";
import type { Atom, Bond, Model } from "./types";
import { measured } from "../../../../testing/timeouts";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { cleanUp } from "../chem/cleanUp";
import { cipAnswersOf, cipJobsOf, cipMarksFrom } from "../chem/cipMarks";
import { structureFromSmiles } from "../chem/fromSmiles";
import { withoutStereoOpen } from "../chem/openSaid";
import { partTaken } from "../utils/partTaken";
import { selectionFollowed } from "../utils/selection";
import { wholeStructures } from "../utils/menuScope";
import { labelBegunOnSelection } from "../utils/labelTyping";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

/** Molecules with stereocentres, and how many H's Clean-up draws to carry their wedges. */
const MOLECULES: [string, number, string][] = [
  ["estradiol", 3, "C[C@]12CC[C@@H]3c4ccc(O)cc4CC[C@H]3[C@@H]1CC[C@@H]2O"],
  ["testosterone", 3, "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@@]34C)[C@@H]1CC[C@@H]2O"],
  ["morphine", 3, "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O"],
  ["cholesterol", 4, "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C"],
  ["romidepsin", 2, "C/C=C\\1/C(=O)N[C@H](C(=O)O[C@H]\\2CC(=O)N[C@@H](C(=O)N[C@H](CSSCC/C=C2)C(=O)N1)C(C)C)C(C)C"],
  ["quinine", 0, "COc1ccc2nccc([C@@H](O)[C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)c2c1"],
  ["menthol", 0, "CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O"],
];

/** The R's and S's a drawing says, in the order of its atoms. */
function centres(m: Pick<Model, "atoms" | "bonds">): string {
  const jobs = cipJobsOf(m as Model, { atoms: m.atoms.map((a) => a.id), bonds: [] });
  return [...cipMarksFrom(jobs, jobs.map(cipAnswersOf)).centres].sort(([a], [b]) => a - b).map(([, said]) => said).join("");
}

function open() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = store.getState;
  const model = () => st().model;
  const selectAll = () => st().setSel({ atoms: new Set(model().atoms.map((a) => a.id)), bonds: new Set(model().bonds.map((b) => b.id)) });
  const selected = () => ({ atoms: [...st().sel.atoms].sort((a, b) => a - b), bonds: [...st().sel.bonds].sort((a, b) => a - b) });
  const all = () => ({ atoms: model().atoms.map((a) => a.id).sort((a, b) => a - b), bonds: model().bonds.map((b) => b.id).sort((a, b) => a - b) });
  const clean = (hydrogens?: "none") => cleanUp(store, [...st().sel.atoms], { ...CLEAN_UP_DEFAULTS, ...(hydrogens ? { hydrogens } : {}) }, { part: st().sel });
  return { doc, store, st, model, selectAll, selected, all, clean };
}

/** A page with the molecule on it, no H drawn, each atom a little off its place, selected whole. */
async function awry(smiles: string) {
  const p = open();
  p.st().pasteModel(withoutStereoOpen(await structureFromSmiles(smiles, styleOf(p.doc.getState().style))));
  p.selectAll();
  await p.clean("none");
  const off = (x: number) => 0.14 * L * x;
  p.doc.reset({ ...p.doc.getState(), model: { ...p.model(), atoms: p.model().atoms.map((a) => ({ ...a, x: a.x + off(Math.sin(a.id * 1.3)), y: a.y + off(Math.cos(a.id * 2.1)) })) } });
  p.selectAll();
  return p;
}

describe("a structure selected whole, cleaned up", () => {
  /** Clean-up (C), undo (U) and redo (R): every order of up to four that begins with a Clean-up and in which each does something. */
  const orders: string[] = [];
  const more = (order: string, undone: number, done: number) => {
    if (order) orders.push(order);
    if (order.length === 4) return;
    more(`${order}C`, 0, done + 1);
    if (done && order.length < 4) more(`${order}U`, undone + 1, done - 1);
    if (undone) more(`${order}R`, undone - 1, done + 1);
  };
  more("C", 0, 1);

  it.each(MOLECULES)("%s, in every order of Clean-up, undo and redo: Copy keeps its centres, Delete leaves nothing, a letter is for no atom", async (name, hydrogens, smiles) => {
    const p = await awry(smiles);
    const [start, held] = [p.doc.getState(), p.st().sel];
    const heavy = start.model.atoms.length;
    await p.clean();
    expect([name, p.model().atoms.length - heavy]).toEqual([name, hydrogens]);
    const said = centres(p.model());
    expect(said.length).toBeGreaterThan(2);
    for (const order of name === "estradiol" ? orders : ["C", "CUR", "CURC", "CURUR"]) {
      p.doc.reset(start);
      p.st().setSel(held);
      for (const step of order) {
        if (step === "C") await p.clean();
        else if (step === "U") p.doc.undo();
        else p.doc.redo();
      }
      const now = [name, order];
      expect([...now, p.selected()]).toEqual([...now, p.all()]);
      expect([...now, labelBegunOnSelection(p.st(), null, { x: 0, y: 0 })]).toEqual([...now, null]);
      const over = p.model().atoms[3].id;
      expect([...now, labelBegunOnSelection(p.st(), over, null)]).toEqual([...now, { id: over }]);
      const { part } = partTaken(p.st())!;
      expect([...now, part.atoms.length, centres(part)]).toEqual([...now, p.model().atoms.length, p.model().atoms.length > heavy || !hydrogens ? said : centres(p.model())]);
      p.st().deleteSelection();
      expect([...now, p.model().atoms]).toEqual([...now, []]);
    }
  }, measured(1_700));

  it("Me and N written on the one atom under the pointer, after an undo and a redo: that atom is the only one changed", async () => {
    for (const label of ["N", "OMe"]) {
      const p = await awry(MOLECULES[0][2]);
      await p.clean();
      p.doc.undo();
      p.doc.redo();
      const before = p.model().atoms;
      const at = before.find((a) => a.el === "O")!.id;
      const on = labelBegunOnSelection(p.st(), at, null)!;
      p.st().beginLabelEdit(on.id, label[0], on.atoms ? { atoms: on.atoms } : undefined);
      p.st().setLabelEditValue(label);
      p.st().commitLabelEdit();
      expect(p.model().atoms.filter((a) => before.find((b) => b.id === a.id)?.el !== a.el).map((a) => a.id)).toEqual([at]);
    }
  }, measured(400));

  it("selected anew between the undo and the redo, it is whole after the redo; let go there, nothing is selected", async () => {
    const p = await awry(MOLECULES[0][2]);
    p.st().clearSel();
    p.selectAll();
    await p.clean();
    p.st().clearSel();
    p.doc.undo();
    p.selectAll();
    p.doc.redo();
    expect(p.selected()).toEqual(p.all());
    p.doc.undo();
    p.st().clearSel();
    p.doc.redo();
    expect(p.selected()).toEqual({ atoms: [], bonds: [] });
  }, measured(300));
});

describe("what a change of the page adds to a selection", () => {
  const atom = (id: number, el = "C", more: Partial<Atom> = {}): Atom => ({ id, el, x: id * L, y: 0, ...more }) as Atom;
  const bond = (id: number, a: number, b: number): Bond => ({ id, a, b, order: 1 }) as Bond;
  const model = (atoms: Atom[], bonds: Bond[]) => ({ atoms, bonds });
  // (1-2-3, and 5-6 beside it)
  const [atoms, bonds] = [[atom(1), atom(2), atom(3), atom(5), atom(6)], [bond(11, 1, 2), bond(12, 2, 3), bond(15, 5, 6)]];
  const page = model(atoms, bonds);
  const drawnOn = (...more: [number, number][]) => model([...atoms, ...more.map(([id]) => atom(id, "H"))], [...bonds, ...more.map(([id, on]) => bond(id + 100, on, id))]);
  const sel = (atomIds: number[], bondIds: number[] = []) => ({ atoms: new Set(atomIds), bonds: new Set(bondIds) });
  const added = (before: ReturnType<typeof model>, s: ReturnType<typeof sel>, after: ReturnType<typeof model>) => {
    const now = selectionFollowed()(before, s, after, true);
    return now === s ? null : [[...now.atoms].filter((id) => !s.atoms.has(id)), [...now.bonds].filter((id) => !s.bonds.has(id))];
  };
  const whole = sel([1, 2, 3], [11, 12]);

  it("is what is new and joined to a structure selected whole, and the bonds to it", () => {
    expect(added(page, whole, drawnOn([7, 2]))).toEqual([[7], [107]]);
    expect(added(page, whole, drawnOn([7, 2], [8, 7]))).toEqual([[7, 8], [107, 108]]);
    expect(added(page, whole, model(atoms, [...bonds, bond(20, 1, 3)]))).toEqual([[], [20]]);
  });
  it("is nothing where nothing was drawn, or on another structure, or on both at once", () => {
    expect(added(page, whole, page)).toBeNull();
    expect(added(page, whole, model(atoms.map((a) => ({ ...a, x: a.x + 1 })), bonds))).toBeNull();
    expect(added(page, whole, drawnOn([7, 5]))).toBeNull();
    expect(added(page, whole, model([...atoms, atom(9)], bonds))).toBeNull();
    expect(added(page, whole, model([...atoms, atom(7)], [...bonds, bond(21, 3, 7), bond(22, 7, 5)]))).toBeNull();
  });
  it("is nothing where a part is picked, however large, or one atom", () => {
    expect(added(page, sel([1, 2], [11]), drawnOn([7, 2]))).toBeNull();
    expect(added(page, sel([2]), drawnOn([7, 2]))).toBeNull();
    expect(added(model([atom(1, "O")], []), sel([1]), model([atom(1, "O"), atom(2)], [bond(11, 1, 2)]))).toBeNull();
    // (an H drawn already and left out, on purpose or not: a part)
    expect(added(drawnOn([7, 2]), whole, drawnOn([7, 2], [8, 3]))).toBeNull();
  });
  it("is the atoms alone where the structure's bonds are not selected", () => {
    expect(added(page, sel([1, 2, 3]), drawnOn([7, 2]))).toEqual([[7], []]);
    expect(added(page, sel([1, 2, 3], [11]), drawnOn([7, 2]))).toEqual([[7], []]);
    // (an atom by itself, its label drawn out: with all else selected whole, and beside atoms picked without their bonds)
    const [was, is] = [model([...atoms, atom(9)], bonds), model([...atoms, atom(9), atom(7)], [...bonds, bond(29, 9, 7)])];
    expect(added(was, sel([1, 2, 3, 9], [11, 12]), is)).toEqual([[7], [29]]);
    expect(added(was, sel([1, 2, 3, 9]), is)).toEqual([[7], []]);
  });

  it("is nothing where a part was picked and the rest of its structure taken away, whatever comes then - till something is selected anew", () => {
    const follow = selectionFollowed();
    const part = sel([1, 2], [11]);
    const without3 = model(atoms.filter((a) => a.id !== 3), bonds.filter((b) => b.id !== 12));
    expect(follow(page, part, without3, true)).toBe(part);
    expect(follow(without3, part, page, true)).toBe(part);
    expect(follow(page, part, without3, true)).toBe(part);
    const on2 = model([...without3.atoms, atom(9)], [...without3.bonds, bond(29, 2, 9)]);
    expect(follow(without3, part, on2, true)).toBe(part);
    // (all that is there selected anew: whole)
    const anew = sel([1, 2], [11]);
    expect([...follow(without3, anew, on2, true).atoms]).toEqual([1, 2, 9]);
  });
  it("is what an undo brings back into a whole structure that fell apart, one atom left alone among the parts", () => {
    const follow = selectionFollowed();
    const apart = model(atoms.filter((a) => a.id !== 2), bonds.filter((b) => b.id === 15));
    const left = follow(page, whole, apart, true);
    expect([[...left.atoms], [...left.bonds]]).toEqual([[1, 3], []]);
    const back = follow(apart, left, page, true);
    expect([[...back.atoms].sort(), [...back.bonds].sort()]).toEqual([[1, 2, 3], [11, 12]]);
  });

  it("a paste undone and redone comes back not selected; a file opened over a selection selects nothing of it", () => {
    const p = open();
    p.st().addBondedPair({ x: 0, y: 0 }, { x: L, y: 0 });
    p.selectAll();
    const one = p.selected();
    p.st().addBondedPair({ x: 0, y: 200 }, { x: L, y: 200 });
    p.st().setSel({ atoms: new Set(one.atoms), bonds: new Set(one.bonds) });
    p.doc.undo();
    p.doc.redo();
    expect(p.selected()).toEqual(one);
    const [a, b] = one.atoms;
    const now = p.doc.getState();
    p.doc.reset({ ...now, model: { ...now.model, atoms: [...now.model.atoms, { ...now.model.atoms[0], id: 90, x: -L }], bonds: [...now.model.bonds, { ...now.model.bonds[0], id: 91, a, b: 90 }] } });
    expect(p.selected()).toEqual({ atoms: [a, b], bonds: one.bonds });
  });
});

describe("every kind of edit on a structure selected, undone and done again", () => {
  // (1-2-3-4, the 4 a CO2Me, and 7-8 beside it, not selected)
  const start = (): Model => ({
    atoms: [[1, "C", 0], [2, "C", 1], [3, "C", 2], [4, "CO2Me", 3], [7, "C", 6], [8, "O", 7]].map(([id, el, x]) => ({ id, el, r: 0.9, x: (x as number) * L, y: (id as number) % 2 ? 0 : 5 }) as Atom),
    bonds: [[11, 1, 2], [12, 2, 3], [13, 3, 4], [17, 7, 8]].map(([id, a, b]) => ({ id, a, b, order: 1 }) as Bond),
  });
  const page = (atoms: number[], bonds: number[]) => {
    const p = open();
    p.doc.reset({ ...p.doc.getState(), nextId: 100, model: start() });
    p.st().setSel({ atoms: new Set(atoms), bonds: new Set(bonds) });
    return p;
  };
  type Page = ReturnType<typeof open>;
  const EDITS: [string, (p: Page) => unknown, "whole" | "joined"][] = [
    ["an atom drawn out of it", (p) => p.st().addAtomBonded(1, -L, 0), "whole"],
    ["a chain drawn out of it", (p) => p.st().drawStroke(1, [{ x: -L, y: 0 }, { x: -2 * L, y: 0 }] as never, "chain"), "whole"],
    ["a ring closed in it", (p) => p.st().connectAtoms(1, 3), "whole"],
    ["its label drawn out", (p) => p.st().expandAbbreviation(4), "whole"],
    ["a bond of it taken away", (p) => p.st().deleteBond(12), "whole"],
    ["an atom of it taken away", (p) => p.st().deleteAtom(2), "whole"],
    ["written anew by a conversation, with an atom more and one less", (p) => p.st().rewriteStructure({ was: [1, 2, 3, 4], atoms: [...p.model().atoms.filter((a) => a.id < 4), { ...p.model().atoms[3], id: 100, el: "N" }], bonds: [...p.model().bonds.filter((b) => b.id < 13), { id: 101, a: 3, b: 100, order: 1 }], nextId: 102 }), "whole"],
    ["an atom put on it from outside this window", (p) => p.doc.edit("from outside", (d) => ({ ...d, nextId: 102, model: { atoms: [...d.model.atoms, { id: 100, el: "F", r: 0.9, x: 0, y: -L }], bonds: [...d.model.bonds, { id: 101, a: 2, b: 100, order: 1 }] } })), "whole"],
    ["a bond drawn to the structure beside it", (p) => p.st().connectAtoms(4, 7), "joined"],
    ["an atom between the two", (p) => p.doc.edit("between", (d) => ({ ...d, nextId: 103, model: { atoms: [...d.model.atoms, { id: 100, el: "C", r: 0.9, x: 4.5 * L, y: 0 }], bonds: [...d.model.bonds, { id: 101, a: 4, b: 100, order: 1 }, { id: 102, a: 100, b: 7, order: 1 }] } })), "joined"],
    ["an atom of the structure beside it put on one of it", (p) => p.st().replaceDraggedAtomWith(7, 4), "joined"],
  ];
  /** What is selected of what was drawn anew, and the atoms and bonds of the structure beside it that are selected. */
  const beside = (p: Page) => p.selected().atoms.filter((id) => id === 7 || id === 8);

  it.each(EDITS)("selected whole, %s: whole after it, after an undo and after a redo - unless it is joined to one that was not selected", (_, edit, is) => {
    const p = page([1, 2, 3, 4], [11, 12, 13]);
    const [was, had] = [p.model(), p.selected()];
    edit(p);
    expect(p.model()).not.toBe(was);
    const after = p.selected();
    for (const step of ["", "undo", "redo", "undo", "redo"] as const) {
      if (step) p.doc[step]();
      expect(beside(p)).toEqual([]);
      if (step === "undo") expect(p.selected()).toEqual(had);
      else if (is === "whole") expect([step, wholeStructures(p.st())]).toEqual([step, true]);
      else expect([step, wholeStructures(p.st()), p.selected()]).toEqual([step, false, after]);
    }
    if (is === "joined") expect(after).toEqual(had);
  });

  it.each(EDITS)("a part of it picked, %s: nothing is selected that was not, after it, an undo and a redo", (_, edit) => {
    for (const [atoms, bonds] of [[[1, 2], [11]], [[1, 2, 3], [11, 12]], [[3, 4], [13]], [[1], []], [[], [11, 12]]]) {
      const p = page(atoms, bonds);
      edit(p);
      for (const step of ["", "undo", "redo", "undo", "redo"] as const) {
        if (step) p.doc[step]();
        const now = p.selected();
        expect([now.atoms.filter((id) => !atoms.includes(id)), now.bonds.filter((id) => !bonds.includes(id))]).toEqual([[], []]);
      }
    }
  });

  it("the rest of its structure deleted, then brought back by an undo, a part picked is that part still", () => {
    const p = page([1, 2, 3], [11, 12]);
    p.st().deleteAtom(4);
    expect(wholeStructures(p.st())).toBe(true);
    p.doc.undo();
    expect(p.selected()).toEqual({ atoms: [1, 2, 3], bonds: [11, 12] });
  });
});

describe("a letter typed with all of a structure picked but an H", () => {
  /** A centre with four neighbours, an H drawn at it (`h`) on a bond of its own (`bond`), all selected but that H. */
  const but = (h: Partial<Atom>, hashed: Partial<Bond>, left = [5]) => {
    const p = open();
    const at = [[0, 0], [L, 0], [-L, 0], [0, L], [0, -L]];
    const d = p.doc.getState();
    p.doc.reset({
      ...d,
      model: {
        ...d.model,
        atoms: ["C", "Br", "Cl", "F", "H"].map((el, i) => ({ id: i + 1, el, x: at[i][0], y: at[i][1], ...(i === 4 ? h : {}) }) as Atom),
        bonds: [2, 3, 4, 5].map((b) => ({ id: b + 10, a: 1, b, order: 1, ...(b === 5 ? hashed : {}) }) as Bond),
      },
    });
    p.st().setSel({ atoms: new Set([1, 2, 3, 4, 5].filter((id) => !left.includes(id))), bonds: new Set([12, 13, 14, 15].filter((id) => !left.includes(id - 10))) });
    return labelBegunOnSelection(p.st(), null, { x: 0, y: 0 });
  };
  const wedge = { stereo: "down", narrow: 1 } as Partial<Bond>;

  it("that carries the wedge, as a deuterium or a charged H too: it is a whole structure, and the letter is for no atom", () => {
    expect(but({}, wedge)).toBeNull();
    expect(but({}, { stereo: "up", narrow: 1 })).toBeNull();
    expect(but({ isotope: 2 }, wedge)).toBeNull();
    expect(but({ charge: 1 }, wedge)).toBeNull();
  });
  it("that carries none, or with another atom left out: a part, and the letter is for the atoms picked", () => {
    const picked = { id: 1, atoms: [1, 2, 3, 4] };
    expect(but({}, {})).toEqual(picked);
    expect(but({ isotope: 2 }, {})).toEqual(picked);
    expect(but({ charge: 1 }, {})).toEqual(picked);
    expect(but({}, wedge, [4, 5])).toEqual({ id: 1, atoms: [1, 2, 3] });
  });
  it("H2, with both its H's picked, is whole; one of them picked is one atom", () => {
    const p = open();
    p.st().addBondedPair({ x: 0, y: 0 }, { x: L, y: 0 });
    p.doc.edit("H2", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, el: "H" })) } }));
    p.selectAll();
    expect(labelBegunOnSelection(p.st(), null, { x: 0, y: 0 })).toBeNull();
    const [one] = p.model().atoms;
    p.st().setSel({ atoms: new Set([one.id]), bonds: new Set() });
    expect(labelBegunOnSelection(p.st(), null, { x: 0, y: 0 })).toEqual({ id: one.id });
  });
});
