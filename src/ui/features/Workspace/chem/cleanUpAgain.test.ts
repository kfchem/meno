/**
 * Clean-up done again: what was selected whole is so still, the H's drawn anew on it selected with it, so that it is cleaned whole again
 * and never refused as a part; a part picked is the same atoms after as before; and a drawing cleaned up already is left as it is, with no undo step (docs/EDITOR-2D.md, *Clean-up*).
 */
import { describe, expect, it, vi } from "vitest";
import { bindRing, createWorkspaceDocument, relayout } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { bondKindMenu } from "../utils/bondKinds";
import { menuScope } from "../utils/menuScope";
import { namedDrawn } from "../utils/quickAddSmiles";
import { bondsAmong } from "../utils/selection";
import { arrangementsMarked } from "./arrangementsMarked";
import { cipAnswersOf, cipJobsOf, cipMarksFrom } from "./cipMarks";
import { cleanUp, drawnAfresh } from "./cleanUp";
import { partSelected, selectionAdded } from "./partSelected";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import bench from "../../../../../scripts/layout/molecules.json";
import heldout from "../../../../../scripts/layout/heldout.json";
import { measured } from "../../../../testing/timeouts";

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
  }, measured(650));

  it("is cleaned whole after an undo and a redo too, its H's back and selected with it", async () => {
    const p = await page(ROMIDEPSIN);
    p.selectAll();
    await p.clean({ hydrogens: "none" });
    p.selectAll();
    await p.clean();
    p.doc.undo();
    p.doc.redo();
    expect(p.hydrogens()).toHaveLength(2);
    expect(p.selected()).toEqual(p.all());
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
  /** What is added to `atoms` and `bonds` - unless said, the bonds between them. */
  const added = (atoms: number[], [was, is]: [Model, Model] = [before, after], bonds: Iterable<number> = bondsAmong(was, new Set(atoms))) => {
    const s = selectionAdded(was, { atoms: new Set(atoms), bonds: new Set(bonds) }, is);
    return [[...s.atoms], [...s.bonds]];
  };

  it("is all that is joined to a structure selected whole, and its bonds", () => {
    expect(added([1, 2, 3, 4])).toEqual([[10, 11, 12], [30, 31, 32]]);
  });

  it("is nothing where nothing is selected, or a part of the structure, however large", () => {
    for (const part of [[], [2], [1, 2], [2, 3], [3, 4, 1], [1, 2, 3]]) expect(added(part)).toEqual([[], []]);
  });

  it("is of the structure selected whole alone, beside one of which a part is selected", () => {
    const moved = (m: Model): Model => ({ atoms: m.atoms.map((a) => ({ ...a, id: a.id + 100, y: 9 * L })), bonds: m.bonds.map((b) => ({ ...b, id: b.id + 100, a: b.a + 100, b: b.b + 100 })) });
    const beside = (m: Model): Model => ({ atoms: [...m.atoms, ...moved(m).atoms], bonds: [...m.bonds, ...moved(m).bonds] });
    expect(added([1, 2, 101, 102, 103, 104], [beside(before), beside(after)])).toEqual([[110, 111, 112], [130, 131, 132]]);
    // (the atoms of the first picked one by one, no bond with them; the second selected with its bonds)
    expect(added([1, 2, 3, 4, 101, 102, 103, 104], [beside(before), beside(after)], [121, 122, 123])).toEqual([[10, 11, 12, 110, 111, 112], [130, 131, 132]]);
  });

  it("is the atoms alone, no bond, where the structure's bonds are not all selected with its atoms", () => {
    for (const bonds of [[], [21], [21, 22], [22, 23]]) expect([bonds, added([1, 2, 3, 4], undefined, bonds)]).toEqual([bonds, [[10, 11, 12], []]]);
  });

  it("is a label drawn out, atoms and bonds, of one atom by itself: with others picked without their bonds, its atoms alone", () => {
    const [was, is] = [before, after].map((m, i): Model => ({ atoms: [...m.atoms, atom(5), ...(i ? [atom(13)] : [])], bonds: [...m.bonds, ...(i ? [bond(33, 5, 13)] : [])] }));
    expect(added([5], [was, is])).toEqual([[13], [33]]);
    expect(added([1, 2, 3, 4, 5], [was, is], [])).toEqual([[10, 11, 12, 13], []]);
  });

  it("is nothing joined to an atom of another structure as well", () => {
    const two = (m: Model): Model => ({ ...m, atoms: [...m.atoms, atom(5)] });
    const joined: Model = { ...two(after), bonds: [...after.bonds, bond(33, 12, 5)] };
    expect(added([1, 2, 3, 4], [two(before), joined])).toEqual([[10], [30]]);
  });
});

/** Molecules with stereocentres, and how many H's Clean-up draws on them where none was drawn. */
const WITH_CENTRES: [string, string][] = [
  ["estradiol", "C[C@]12CC[C@@H]3c4ccc(O)cc4CC[C@H]3[C@@H]1CC[C@@H]2O"],
  ["testosterone", "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@@]34C)[C@@H]1CC[C@@H]2O"],
  ["menthol", "CC(C)[C@@H]1CC[C@@H](C)C[C@H]1O"],
  ["camphor", "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2"],
  ["quinine", "COc1ccc2nccc([C@@H](O)[C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)c2c1"],
  ["glucose", "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
  ["ibuprofen", "CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O"],
  ["morphine", MORPHINE],
  ["cholesterol", CHOLESTEROL],
  ["romidepsin", ROMIDEPSIN],
];

describe("a part picked", () => {
  /** `smiles` cleaned up with no H drawn, then a little awry: each atom off its place by up to a seventh of a bond. */
  const awry = async (smiles: string) => {
    const p = await page(smiles);
    p.selectAll();
    await p.clean({ hydrogens: "none" });
    const off = (x: number) => 0.14 * L * x;
    p.doc.reset({ ...p.doc.getState(), model: { ...p.model(), atoms: p.model().atoms.map((a) => ({ ...a, x: a.x + off(Math.sin(a.id * 1.3)), y: a.y + off(Math.cos(a.id * 2.1)) })) } });
    return p;
  };

  it("is the same atoms after a Clean-up of the whole as before, any two bonded atoms of ten molecules, H's drawn on them or not; the whole stays whole", async () => {
    const drawn: number[] = [];
    for (const [name, smiles] of WITH_CENTRES) {
      const p = await awry(smiles);
      const before = p.model();
      p.select([]);
      await cleanUp(p.store, before.atoms.map((a) => a.id), CLEAN_UP_DEFAULTS);
      const after = p.model();
      drawn.push(after.atoms.length - before.atoms.length);
      const grown = before.bonds.filter((b) => selectionAdded(before, { atoms: new Set([b.a, b.b]), bonds: new Set([b.id]) }, after).atoms.size);
      expect([name, grown]).toEqual([name, []]);
      const whole = new Set(before.atoms.map((a) => a.id));
      expect(selectionAdded(before, { atoms: whole, bonds: new Set() }, after).atoms.size).toBe(after.atoms.length - before.atoms.length);
      // (H's drawn already, not picked with the rest: the structure is whole without them, as for its Clean-up)
      const [last, ...others] = after.atoms.filter((a) => a.el === "H" && !whole.has(a.id)).reverse();
      if (others.length) {
        const without: Model = { atoms: after.atoms.filter((a) => a !== last), bonds: after.bonds.filter((b) => b.a !== last.id && b.b !== last.id) };
        expect([name, [...selectionAdded(without, { atoms: whole, bonds: new Set() }, after).atoms]]).toEqual([name, [last.id]]);
      }
    }
    // (H's were drawn on them, so that there was something to add)
    expect(drawn.filter((n) => n > 0).length).toBeGreaterThan(4);
  }, measured(2_300));

  it("estradiol, two bonded carbons of a ring picked, the Clean-up key, then N: the two become N, and no H does", async () => {
    const p = await awry(WITH_CENTRES[0][1]);
    const carbon = new Set(p.model().atoms.filter((a) => a.el === "C").map((a) => a.id));
    const pairs = p.model().bonds.filter((b) => carbon.has(b.a) && carbon.has(b.b));
    let drewOn = 0;
    const start = p.doc.getState();
    for (const b of pairs) {
      p.doc.reset(start);
      p.select([b.a, b.b]);
      await p.clean();
      expect(p.selected().atoms).toEqual([b.a, b.b].sort((x, y) => x - y));
      drewOn += p.model().bonds.some((x) => p.hydrogens().includes(x.a === b.a || x.a === b.b ? x.b : x.b === b.a || x.b === b.b ? x.a : -1)) ? 1 : 0;
      const st = p.store.getState();
      st.beginLabelEdit(b.a, "N", { atoms: [...st.sel.atoms] });
      p.store.getState().setLabelEditValue("N");
      p.store.getState().commitLabelEdit();
      expect(p.model().atoms.filter((a) => a.el === "N").map((a) => a.id).sort((x, y) => x - y)).toEqual([b.a, b.b].sort((x, y) => x - y));
    }
    expect(drewOn).toBeGreaterThan(0);
  }, measured(950));
});

describe("a wedge chosen for one new C-H bond", () => {
  /** The R or S of each centre of `m`, by its atom. */
  const centres = (m: Model) => {
    const jobs = cipJobsOf(m, { atoms: m.atoms.map((a) => a.id), bonds: [] });
    return cipMarksFrom(jobs, jobs.map(cipAnswersOf)).centres;
  };

  it.each(WITH_CENTRES.filter(([name]) => ["estradiol", "testosterone", "cholesterol", "romidepsin"].includes(name)))(
    "is drawn on that bond alone, every other centre staying as it is, however %s was selected for its Clean-up",
    async (_, smiles) => {
      const p = await page(smiles);
      p.selectAll();
      await p.clean({ hydrogens: "none" });
      const start = p.doc.getState();
      const { atoms, bonds } = p.all();
      const ways: { how: string; atoms: number[]; bonds: number[]; menu: "own" | "structure" }[] = [
        { how: "its atoms, no bond", atoms, bonds: [], menu: "own" },
        { how: "its atoms and its bonds", atoms, bonds, menu: "structure" },
        { how: "its atoms and all its bonds but one", atoms, bonds: bonds.slice(1), menu: "own" },
        { how: "its bonds, no atom", atoms: [], bonds, menu: "own" },
      ];
      for (const { how, menu, ...picked } of ways) {
        p.doc.reset(start);
        p.select(picked.atoms, picked.bonds);
        await p.clean();
        const [st, page, h] = [p.store.getState, p.model(), new Set(p.hydrogens())];
        const drawn = page.bonds.filter((b) => (h.has(b.a) || h.has(b.b)) && !bonds.includes(b.id));
        expect(drawn.length).toBeGreaterThan(1);
        const said = centres(page);
        const sel = st().sel;
        for (const b of drawn) {
          // (as a right-click: a bond that is not selected is selected alone first)
          if (!sel.bonds.has(b.id)) st().selectAlone("bond", b.id);
          else st().setSel(sel);
          const scope = menuScope(st(), "bond", b.id);
          // (whole structures' menu has no kind of bond in it)
          expect([how, scope.menu]).toEqual([how, menu === "structure" ? "structure" : "thing"]);
          if (menu === "structure") continue;
          bondKindMenu(st(), b.id)!.choose(b.stereo === "up" ? "hashed-wedge" : "wedge");
          expect(p.model().bonds.filter((x) => page.bonds.find((y) => y.id === x.id)!.stereo !== x.stereo).map((x) => x.id)).toEqual([b.id]);
          const [on, is] = [h.has(b.a) ? b.b : b.a, centres(p.model())];
          expect(page.atoms.map((x) => x.id).filter((id) => said.get(id) !== is.get(id))).toEqual([on]);
          p.doc.undo();
        }
      }
    },
    measured(1_500),
  );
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

  // (known answers: the whole lay so much of a bond further at every Clean-up, its star at another place than the layout's, its allyl posed,
  //  or its end atom set out for its label)
  for (const [name, smiles, by] of [["[Pd(allyl)Cl]2", null, 0.136], ["Karstedt's catalyst", null, 0.044], ["methylmagnesium bromide", "C[Mg]Br", 0.11], ["methanol-d", "CO[2H]", 0.061], ["heavy water", "[2H]O[2H]", 0.061]] as const) {
    it(`moves nothing and makes no undo step, where it moved ${by} of a bond: ${name}`, async () => {
      const p = await page(smiles ?? "C");
      if (!smiles) {
        p.selectAll();
        p.store.getState().deleteSelection();
        p.store.getState().pasteModel(namedDrawn(name)!);
      }
      const middle = () => (["x", "y"] as const).map((k) => p.model().atoms.reduce((t, a) => t + a[k], 0) / p.model().atoms.length);
      p.selectAll();
      await p.clean();
      const [steps, drawn, at] = [p.steps(), p.model(), middle()];
      for (let i = 0; i < 2; i++) await p.clean();
      expect(p.steps()).toBe(steps);
      expect(p.model()).toBe(drawn);
      // (moved by hand, it is cleaned up where it was put)
      p.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a, i) => ({ ...a, x: a.x + (i ? 5 : 5.2) * L })) } }));
      p.selectAll();
      await p.clean();
      const moved = middle();
      expect(moved[0] - at[0]).toBeCloseTo((5 + 0.2 / drawn.atoms.length) * L, 6);
      expect(moved[1]).toBeCloseTo(at[1], 6);
    }, measured(1_500));
  }

  // (a molfile keeps four decimals of each place: read again, a drawing cleaned up is drawn so already)
  for (const [name, smiles] of [["morphine", MORPHINE], ["romidepsin", ROMIDEPSIN], ["ferrocene", null], ["Karstedt's catalyst", null], ["methylmagnesium bromide", "C[Mg]Br"]] as const)
    it(`makes no undo step of a drawing it cleaned up, its places written with four decimals since: ${name}`, async () => {
      const p = await page(smiles ?? "C");
      if (!smiles) {
        p.selectAll();
        p.store.getState().deleteSelection();
        p.store.getState().pasteModel(namedDrawn(name)!);
      }
      p.selectAll();
      await p.clean();
      const four = (v: number) => Math.round(v * 1e4) / 1e4;
      p.doc.edit("read", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: four(a.x), y: four(a.y), ...(a.z != null ? { z: four(a.z) } : {}) })) } }));
      const [steps, drawn] = [p.steps(), p.model()];
      p.selectAll();
      await p.clean();
      expect(p.steps()).toBe(steps);
      expect(p.model()).toBe(drawn);
    }, measured(1_500));

  it("moves an H it draws with the rest, where an end atom is set out for its label: a cis-fused decalinol, O-D", async () => {
    const p = await page("[2H]O[C@H]1CC[C@H]2CCCC[C@H]2C1");
    p.selectAll();
    // (drawn with no H first, so that the next Clean-up draws them)
    await p.clean({ hydrogens: "none" });
    expect(p.model().atoms.filter((a) => a.el === "H" && !a.isotope)).toEqual([]);
    p.selectAll();
    await p.clean();
    const { atoms, bonds } = p.model();
    const at = new Map(atoms.map((a) => [a.id, a]));
    // (its two H's at the ring fusion, each a bond's length from its carbon; the D is the end atom set out)
    const hs = bonds.map((b) => [at.get(b.a)!, at.get(b.b)!]).filter((ends) => ends.some((a) => a.el === "H" && !a.isotope));
    expect(hs.map(([a, b]) => +(Math.hypot(a.x - b.x, a.y - b.y) / L).toFixed(9))).toEqual([1, 1]);
    const [steps, drawn] = [p.steps(), p.model()];
    await p.clean();
    expect(p.steps()).toBe(steps);
    expect(p.model()).toBe(drawn);
  });

  // (known answers, each ligand drawn beside its metal and bound to it by hand: the first two drawn another way at the second Clean-up,
  //  the metal's cross, laid out 30 degrees round, read as an X; the nickel further along the page at every one, its allyls' centres left
  //  behind as they were set)
  for (const [name, core, ligand, on, times] of [
    ["Zeise's anion", "Cl[Pt-](Cl)Cl", "C=C", [0, 1], 1],
    ["(butadiene)Fe(CO)3", "[O+]#[C-][Fe]([C-]#[O+])[C-]#[O+]", "C=CC=C", [0, 1, 2, 3], 1],
    ["bis(allyl)nickel", "[Ni]", "C=C[CH2]", [0, 1, 2], 2],
  ] as const) {
    it(`moves nothing and makes no undo step where a ligand was bound by hand: ${name}, in three orders of its atoms`, async () => {
      for (const order of [0, 1, 2]) {
        const p = await page(core);
        const metal = p.model().atoms.find((a) => ["Pt", "Fe", "Ni"].includes(a.el))!.id;
        for (let i = 0; i < times; i++) {
          const was = new Set(p.model().atoms.map((a) => a.id));
          p.store.getState().pasteModel(withoutStereoOpen(await structureFromSmiles(ligand, styleOf(p.doc.getState().style))));
          const put = p.model().atoms.filter((a) => !was.has(a.id)).map((a) => a.id);
          p.doc.edit("bind", (d) => bindRing({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (put.includes(a.id) ? { ...a, x: a.x + (i ? -7 : 7) * L } : a)) } }, metal, on.map((k) => put[k])));
        }
        p.doc.edit("order", (d) => ({ ...d, model: { atoms: d.model.atoms.map((_, i, all) => all[(i * [1, all.length - 1, 1][order] + [0, 0, 3][order]) % all.length]), bonds: d.model.bonds } }));
        expect(p.model().bonds.filter((b) => b.endpoints)).toHaveLength(times);
        p.selectAll();
        await p.clean();
        const [steps, drawn] = [p.steps(), p.model()];
        for (let i = 0; i < 2; i++) await p.clean();
        expect(p.steps()).toBe(steps);
        expect(p.model()).toBe(drawn);
      }
    });
  }

  it("moves nothing where an allyl is laid out straight, however the drawing was turned: chloro(cinnamyl)(trimethylphosphine)palladium", async () => {
    const drawings: { x: number; y: number }[][] = [];
    for (const degrees of [0, 25, 40]) {
      const p = await page("[CH]1(c3ccccc3)[CH]2[CH2][Pd]12(Cl)P(C)(C)C");
      const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
      p.doc.edit("turn", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) } }));
      p.selectAll();
      await p.clean();
      const [steps, drawn] = [p.steps(), p.model()];
      await p.clean();
      expect(p.steps()).toBe(steps);
      expect(p.model()).toBe(drawn);
      const [first] = drawn.atoms;
      drawings.push(drawn.atoms.map((a) => ({ x: a.x - first.x, y: a.y - first.y })));
    }
    // (one drawing, whichever way it was turned)
    for (const other of drawings.slice(1)) other.forEach((q, i) => expect(Math.hypot(q.x - drawings[0][i].x, q.y - drawings[0][i].y)).toBeLessThan(1e-6));
  });

  // (a chemist's own drawing: a bond from the metal to each atom of the ligand, and no star - Clean-up makes them one bond to its centre)
  for (const [name, smiles, bonds, others, ligands] of [
    ["chloro(allyl)(trimethylphosphine)palladium", "[CH2]1[CH]2[CH2][Pd]12(Cl)P(C)(C)C", 3, 2, 1],
    ["(benzene)Cr(CO)3", "[CH]12[CH]3[CH]4[CH]5[CH]6[CH]1[Cr]23456([C-]#[O+])([C-]#[O+])[C-]#[O+]", 6, 3, 1],
    ["ferrocene", "[CH]12[CH]3[CH]4[CH]5[CH]1[Fe]23451678[CH]2[CH]1[CH]6[CH]7[CH]28", 10, 0, 2],
  ] as const) {
    it(`moves nothing and makes no undo step where a ligand was drawn with a bond from each of its atoms: ${name}`, async () => {
      const p = await page(smiles);
      p.doc.edit("draw", (d) => {
        const toCentre = d.model.bonds.filter((b) => b.endpoints);
        const metalOf = (b: (typeof toCentre)[number]) => (d.model.atoms.find((a) => a.id === b.a)!.el === "*" ? b.b : b.a);
        const drawn = toCentre.flatMap((b) => b.endpoints!.map((to) => ({ a: metalOf(b), b: to }))).map((b, i) => ({ ...b, id: d.nextId + i, order: 1 as const }));
        return { ...d, nextId: d.nextId + drawn.length, model: { atoms: d.model.atoms.filter((a) => a.el !== "*"), bonds: [...d.model.bonds.filter((b) => !b.endpoints), ...drawn] } };
      });
      const metal = p.model().atoms.find((a) => ["Pd", "Cr", "Fe"].includes(a.el))!.id;
      expect(p.model().bonds.filter((b) => b.a === metal || b.b === metal)).toHaveLength(bonds + others);
      const { change } = await drawnAfresh(p.model(), { kind: "drawn", ids: { next: p.doc.getState().nextId } }, CLEAN_UP_DEFAULTS, styleOf(p.doc.getState().style));
      p.selectAll();
      await p.clean();
      // (each centre handed on where the page has it: moved with the rest)
      const stars = p.model().atoms.filter((a) => a.el === "*");
      expect(change.eta?.map((e, i) => Math.hypot(e.x - stars[i].x, e.y - stars[i].y) < 1e-6)).toEqual(stars.map(() => true));
      expect(p.model().bonds.filter((b) => b.endpoints)).toHaveLength(ligands);
      p.selectAll();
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
    // (by the structure: morphine off by less than is seen is drawn so already, beside another that is not)
    const two = { ...d, model: { atoms: [...d.model.atoms, { ...d.model.atoms[0], id: 9001, x: 90, y: 0 }], bonds: d.model.bonds } };
    const both = relayout(two, { atoms: [...places.map((p) => ({ ...p, x: p.x + 5e-5 * L })), { id: 9001, x: 91, y: 0 }], bonds: [] });
    expect(both.model.atoms.flatMap((a, i) => (a === two.model.atoms[i] ? [] : [a.id]))).toEqual([9001]);
    // (a depth given, though the place is the same, is a change)
    expect(relayout(d, { atoms: places.map((p, i) => (i === 3 ? { ...p, z: 0 } : p)), bonds: [] })).not.toBe(d);
  });

  it("of a drawing whose places were given to a few digits is laid out exactly, every atom: none stays a little off beside the others", async () => {
    const { d, places } = await laid();
    // (each off by less than a millionth of a bond, one by a tenth)
    const off = { ...d, model: { ...d.model, atoms: d.model.atoms.map((a, i) => ({ ...a, x: a.x + (i === 3 ? 0.1 : (i % 5) * 2e-7) * L, y: a.y - (i % 3) * 3e-7 * L })) } };
    expect(relayout(off, { atoms: places, bonds: [] }).model.atoms.map((a) => [a.id, a.x, a.y])).toEqual(places.map((p) => [p.id, p.x, p.y]));
  });
});
