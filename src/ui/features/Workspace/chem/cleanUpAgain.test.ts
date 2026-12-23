/**
 * Clean-up done again: what was selected whole is so still, the H's drawn anew on it selected with it, so that it is cleaned whole again
 * and never refused as a part; and a drawing cleaned up already is left as it is, with no undo step (docs/EDITOR-2D.md, *Clean-up*).
 */
import { describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument, relayout } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { arrangementsMarked } from "./arrangementsMarked";
import { cleanUp, partSelected, selectionAdded } from "./cleanUp";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import bench from "../../../../../scripts/layout/molecules.json";
import heldout from "../../../../../scripts/layout/heldout.json";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const ROMIDEPSIN = "C/C=C\\1/C(=O)N[C@H](C(=O)O[C@H]\\2CC(=O)N[C@@H](C(=O)N[C@H](CSSCC/C=C2)C(=O)N1)C(C)C)C(C)C";
const MORPHINE = "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O";
const PHORBOL = bench.molecules.concat(heldout.molecules).find((m) => m.name === "Phorbol")!.smiles!;
const CHOLESTEROL = "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CC=C4[C@@]3(CC[C@@H](C4)O)C)C";

/** A page with `smiles` pasted on it, and what is done there. */
async function page(smiles: string) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(withoutStereoOpen(await structureFromSmiles(smiles, styleOf(doc.getState().style))));
  const model = () => store.getState().model;
  const select = (atoms: Iterable<number>, bonds: Iterable<number> = []) => store.getState().setSel({ atoms: new Set(atoms), bonds: new Set(bonds) });
  return {
    doc,
    store,
    model,
    select,
    selectAll: () => select(model().atoms.map((a) => a.id), model().bonds.map((b) => b.id)),
    selected: () => ({ atoms: [...store.getState().sel.atoms].sort((a, b) => a - b), bonds: [...store.getState().sel.bonds].sort((a, b) => a - b) }),
    all: () => ({ atoms: model().atoms.map((a) => a.id).sort((a, b) => a - b), bonds: model().bonds.map((b) => b.id).sort((a, b) => a - b) }),
    hydrogens: () => model().atoms.filter((a) => a.el === "H").map((a) => a.id),
    steps: () => doc.history().undoDepth,
    /** The Clean-up key, on what is selected. */
    clean: (options: Partial<CleanUpOptions> = {}) => {
      const { sel } = store.getState();
      const ends = model().bonds.filter((b) => sel.bonds.has(b.id)).map((b) => b.a);
      return cleanUp(store, [...sel.atoms, ...ends], { ...CLEAN_UP_DEFAULTS, ...options }, { part: sel });
    },
  };
}

describe("a structure selected whole, cleaned up again", () => {
  it("romidepsin, whose Clean-up draws two H's: they are selected with it, and the second Clean-up is not refused", async () => {
    const p = await page(ROMIDEPSIN);
    p.selectAll();
    await p.clean({ hydrogens: "none" });
    expect(p.hydrogens()).toHaveLength(0);
    p.selectAll();
    await p.clean();
    expect(p.hydrogens()).toHaveLength(2);
    expect(p.selected()).toEqual(p.all());
    const [steps, drawn] = [p.steps(), p.model()];
    await p.clean();
    expect(p.steps()).toBe(steps);
    expect(p.model()).toBe(drawn);
  });

  it("is cleaned whole after an undo and a redo too, its H's back and not selected", async () => {
    const p = await page(ROMIDEPSIN);
    p.selectAll();
    await p.clean({ hydrogens: "none" });
    p.selectAll();
    await p.clean();
    p.doc.undo();
    p.doc.redo();
    expect(p.hydrogens()).toHaveLength(2);
    expect(p.selected().atoms).toHaveLength(p.all().atoms.length - 2);
    await expect(p.clean()).resolves.toBeUndefined();
  });

  it("takes in the atoms of a label it draws out", async () => {
    const p = await page("Cc1ccccc1");
    // (the toluene's methyl written CO2Me)
    p.doc.edit("label", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a, i) => (i === 0 ? { ...a, el: "CO2Me" } : a)) } }));
    p.selectAll();
    const before = p.all().atoms.length;
    await p.clean({ labels: "drawnOut" });
    expect(p.all().atoms.length).toBe(before + 3);
    expect(p.selected()).toEqual(p.all());
  });
});

describe("what Clean-up adds to a selection", () => {
  const atom = (id: number, el = "C") => ({ id, el, r: 0.9, x: id * L, y: 0 });
  const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const });
  // (1-2-3-4, then an H 10 on atom 2, and two atoms 11 and 12 in a row on atom 3)
  const before: Model = { atoms: [1, 2, 3, 4].map((i) => atom(i)), bonds: [bond(21, 1, 2), bond(22, 2, 3), bond(23, 3, 4)] };
  const after: Model = { atoms: [...before.atoms, atom(10, "H"), atom(11), atom(12)], bonds: [...before.bonds, bond(30, 2, 10), bond(31, 3, 11), bond(32, 11, 12)] };
  const added = (atoms: number[], bonds: number[] = []) => {
    const s = selectionAdded(before, { atoms: new Set(atoms), bonds: new Set(bonds) }, after);
    return [[...s.atoms], [...s.bonds]];
  };

  it("is what is joined to selected atoms, and its bonds", () => {
    expect(added([1, 2, 3, 4], [21, 22, 23])).toEqual([[10, 11, 12], [30, 31, 32]]);
    expect(added([1, 2], [])).toEqual([[10], [30]]);
    expect(added([3, 4, 1])).toEqual([[11, 12], [31, 32]]);
  });

  it("is nothing where nothing is selected, or one atom or one bond, which names its structure", () => {
    expect(added([])).toEqual([[], []]);
    expect(added([2])).toEqual([[], []]);
    expect(added([], [22])).toEqual([[], []]);
    expect(added([2, 3], [22])).toEqual([[], []]);
  });

  it("is nothing joined to an atom not selected as well", () => {
    const ring: Model = { ...after, bonds: [...after.bonds, bond(33, 12, 4)] };
    const s = selectionAdded(before, { atoms: new Set([1, 2, 3]), bonds: new Set() }, ring);
    expect([[...s.atoms], [...s.bonds]]).toEqual([[10], [30]]);
  });
});

describe("a part selected", () => {
  it("is the whole structure where only the H's drawn at its stereocentres are left out, and a part where an atom is", async () => {
    const p = await page(ROMIDEPSIN);
    const ids = new Set(p.all().atoms);
    const hs = new Set(p.hydrogens());
    expect(hs.size).toBe(2);
    const heavy = [...ids].filter((id) => !hs.has(id));
    expect(partSelected(p.model(), ids, heavy, [])).toBeNull();
    const end = heavy.find((id) => p.model().atoms.find((a) => a.id === id)!.el === "C" && p.model().bonds.filter((b) => b.a === id || b.b === id).length === 1)!;
    expect(partSelected(p.model(), ids, heavy.filter((id) => id !== end), [])).toHaveLength(heavy.length - 1);
  });
});

describe("Clean-up of what is cleaned up already", () => {
  for (const [name, smiles] of [["morphine", MORPHINE], ["cholesterol", CHOLESTEROL], ["romidepsin", ROMIDEPSIN]] as const) {
    it(`changes nothing and makes no undo step: ${name}`, async () => {
      const p = await page(smiles);
      p.selectAll();
      await p.clean();
      const [steps, drawn] = [p.steps(), p.model()];
      for (let i = 0; i < 2; i++) await p.clean();
      expect(p.steps()).toBe(steps);
      expect(p.model()).toBe(drawn);
    });
  }

  it("nor of morphine shown twice as large", async () => {
    const p = await page(MORPHINE);
    p.selectAll();
    await p.clean();
    const m = p.model();
    const large = { ...m, atoms: m.atoms.map((a) => ({ ...a, x: 2 * a.x, y: 2 * a.y, magnified: 2 })) };
    p.doc.reset({ ...p.doc.getState(), model: large });
    p.selectAll();
    await p.clean();
    const [steps, drawn] = [p.steps(), p.model()];
    await p.clean();
    expect(p.steps()).toBe(steps);
    expect(p.model()).toBe(drawn);
  });

  it("is one step where an atom was moved, and puts it back", async () => {
    const p = await page(MORPHINE);
    p.selectAll();
    await p.clean();
    const o = p.model().atoms.find((a) => a.el === "O")!;
    p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === o.id ? { ...a, x: a.x + 0.3 * L } : a)) } }));
    const steps = p.steps();
    p.selectAll();
    await p.clean();
    expect(p.steps()).toBe(steps + 1);
    const there = p.model().atoms.find((a) => a.id === o.id)!;
    expect(Math.hypot(there.x - (o.x + 0.3 * L), there.y - o.y)).toBeGreaterThan(0.1 * L);
  });
});

describe("a mark Clean-up leaves", () => {
  it("on a metal whose arrangement is not given stays, and Clean-up again makes no undo step", async () => {
    // (dibromodichloroplatinate, cis or trans not said)
    const p = await page("Cl[Pt-2](Br)(Cl)Br");
    p.doc.reset({ ...p.doc.getState(), model: arrangementsMarked(p.model()) });
    p.selectAll();
    await p.clean();
    const metal = () => p.model().atoms.find((a) => a.el === "Pt")!;
    expect(metal().unsure?.said).toEqual([ARRANGEMENT_SAID]);
    const [steps, drawn] = [p.steps(), p.model()];
    await p.clean();
    expect(p.steps()).toBe(steps);
    expect(p.model()).toBe(drawn);
  });

  it("on an H drawn though none was asked is put on, and let go, though no atom moves: phorbol, one step each", async () => {
    const p = await page(PHORBOL);
    p.selectAll();
    await p.clean({ hydrogens: "none" });
    const marked = p.model().atoms.filter((a) => a.unsure);
    expect(marked.map((a) => a.el)).toEqual(["H"]);
    // (the same drawing, its H drawn by the plain Clean-up's rules: no mark on it)
    const bare = { ...p.model(), atoms: p.model().atoms.map((a) => (a.id === marked[0].id ? { ...a, unsure: undefined } : a)) };
    p.doc.reset({ ...p.doc.getState(), model: bare });
    p.selectAll();
    const steps = p.steps();
    await p.clean({ hydrogens: "none" });
    expect(p.steps()).toBe(steps + 1);
    expect(p.model().atoms.filter((a) => a.unsure).map((a) => a.id)).toEqual([marked[0].id]);
    await p.clean({ hydrogens: "none" });
    expect(p.steps()).toBe(steps + 1);
    // (and laid out just there with no such word of it, the mark goes)
    const d = p.doc.getState();
    const there = d.model.atoms.map(({ id, x, y, z, stereoCentre, reads }) => ({ id, x, y, ...(z != null ? { z } : {}), ...(stereoCentre ? { stereoCentre } : {}), ...(reads ? { reads } : {}) }));
    expect(relayout(d, { atoms: there, bonds: [] }).model.atoms.filter((a) => a.unsure)).toEqual([]);
  });
});

describe("a new layout", () => {
  const laid = async () => {
    const p = await page(MORPHINE);
    const d = p.doc.getState();
    return { d, places: d.model.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, ...(a.z != null ? { z: a.z } : {}), ...(a.stereoCentre ? { stereoCentre: true } : {}), ...(a.reads ? { reads: a.reads } : {}) })) };
  };

  it("whose every place is the atom's own but for rounding is no edit; one place a thousandth of a bond off is, and moves that atom alone", async () => {
    const { d, places } = await laid();
    expect(relayout(d, { atoms: places.map((p) => ({ ...p, x: p.x + 1e-14, y: p.y - 1e-14 })), bonds: [] })).toBe(d);
    const moved = relayout(d, { atoms: places.map((p, i) => ({ ...p, x: p.x + (i === 3 ? 1e-3 * L : 1e-14) })), bonds: [] });
    expect(moved.model.atoms.flatMap((a, i) => (a === d.model.atoms[i] ? [] : [i]))).toEqual([3]);
    // (a depth given, though the place is the same, is a change)
    expect(relayout(d, { atoms: places.map((p, i) => (i === 3 ? { ...p, z: 0 } : p)), bonds: [] })).not.toBe(d);
  });
});
