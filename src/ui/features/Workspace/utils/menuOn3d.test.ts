import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { logText } from "../../../../lib/log";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { canAddToChains } from "../chem/chainProtonation";
import { partOf } from "./completeness";
import { chosenPath } from "./molecule3d";
import { atomsSelected, completedAt, completedFrom, completesChains, menuOn3d, NOT_COMPLETED, wholeOn3d } from "./menuOn3d";
import { menuScope, partsScope } from "./menuScope";

// A right-click on a molecule in 3D, as the page makes it: in 3D the thing under the pointer is the atom or the bond
// (docs/EDITOR-2D.md, *Selecting*). Butane, written by hand.

const butane = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 1.53, y: 0, z: 0 },
    { el: "C", x: 2.04, y: 1.44, z: 0 },
    { el: "C", x: 3.57, y: 1.44, z: 0.5 },
  ],
  bonds: [
    { a1: 0, a2: 1, order: 1 },
    { a1: 1, a2: 2, order: 1 },
    { a1: 2, a2: 3, order: 1 },
  ],
};

function page() {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, { ...butane, at: { x: 0, y: 0 } }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const id = st().molecules3d[0].id;
  /** A right press on atom or bond (by index) of butane - or off them - and the menu it opens, and its first line. */
  const rightClick = (part: { atom: number } | { bond: number } | null) => {
    st().setPressed3d({ id, atom: part && "atom" in part ? part.atom : null, bond: part && "bond" in part ? part.bond : null });
    const menu = menuOn3d(store, id);
    const line = menu.parts3d ? partsScope(st().chosen3d).count : menuScope(st(), "molecule3d", id).count;
    return { menu, line };
  };
  return { doc, store, st, id, rightClick };
}

describe("a right-click on a molecule in 3D", () => {
  it("on one of four atoms clicked in turn: the four still selected in their order, the molecule not, 4 atoms, a torsion angle measured in the order clicked", () => {
    const { st, id, rightClick } = page();
    for (const atom of [3, 1, 2, 0]) st().chooseAtom3d(id, atom);
    const { menu, line } = rightClick({ atom: 2 });
    expect(menu).toMatchObject({ kind: "molecule3d", id, parts3d: true, atom: 2 });
    // (the atoms it opened on, whatever is selected from it since)
    expect(menu.atoms3d).toEqual([3, 1, 2, 0]);
    expect(line).toBe("4 atoms");
    expect(st().chosen3d).toEqual({ id, atoms: [3, 1, 2, 0], bonds: [] });
    expect(st().sel3d.size).toBe(0);
    // (what its Measure row goes by: four, a torsion angle - in the order clicked)
    expect(chosenPath(st().molecules3d[0], st().chosen3d!)).toEqual([3, 1, 2, 0]);
    st().measureChosen3d();
    expect(st().molecules3d[0].measures).toEqual([{ id: 1, atoms: [3, 1, 2, 0] }]);
  });

  it("on a third atom with two selected: it alone, This atom, nothing to measure", () => {
    const { st, id, rightClick } = page();
    st().chooseAtom3d(id, 0);
    st().chooseAtom3d(id, 1);
    const { menu, line } = rightClick({ atom: 3 });
    expect(menu.parts3d).toBe(true);
    expect(line).toBe("This atom");
    expect(st().chosen3d).toEqual({ id, atoms: [3], bonds: [] });
    expect(chosenPath(st().molecules3d[0], st().chosen3d!)).toBeNull();
    expect(st().sel3d.size).toBe(0);
  });

  it("on a bond not selected: that bond alone, This bond, its length to measure; with an atom of it selected, both kept", () => {
    const { st, id, rightClick } = page();
    st().chooseAtom3d(id, 3);
    const { menu, line } = rightClick({ bond: 1 });
    expect(menu).toMatchObject({ parts3d: true, bond: 1 });
    expect(menu.atoms3d).toEqual([1, 2]);
    expect(menu.atom).toBeUndefined();
    expect(line).toBe("This bond");
    expect(st().chosen3d).toEqual({ id, atoms: [], bonds: [1] });
    expect(chosenPath(st().molecules3d[0], st().chosen3d!)).toHaveLength(2);
    // (two atoms and a bond: said by kind)
    st().chooseAtom3d(id, 0);
    st().chooseAtom3d(id, 3);
    expect(rightClick({ atom: 2 }).line).toBe("2 atoms, 1 bond");
    expect(st().chosen3d).toEqual({ id, atoms: [0, 3], bonds: [1] });
  });

  it("on an atom of the molecule selected whole: the selection kept, the molecule's menu, This molecule", () => {
    const { st, id, rightClick } = page();
    st().selectMolecules3d([id]);
    const { menu, line } = rightClick({ atom: 1 });
    expect(menu).toMatchObject({ kind: "molecule3d", id, selection: "here", atom: 1 });
    expect(menu.parts3d).toBeUndefined();
    expect(line).toBe("This molecule");
    expect([...st().sel3d]).toEqual([id]);
    expect(st().chosen3d).toBeNull();
  });

  it("on the molecule off its atoms and bonds: it selected alone, the atoms let go", () => {
    const { st, id, rightClick } = page();
    st().chooseAtom3d(id, 0);
    st().chooseAtom3d(id, 1);
    const { menu, line } = rightClick(null);
    expect(menu).toMatchObject({ kind: "molecule3d", id, selection: "here" });
    expect(line).toBe("This molecule");
    expect([...st().sel3d]).toEqual([id]);
    expect(st().chosen3d).toBeNull();
  });

  it("then selected whole (a long press, a box): the atoms let go - what a drag then moves", () => {
    const { st, id, rightClick } = page();
    st().chooseAtom3d(id, 0);
    rightClick({ atom: 0 });
    st().selectAlone("molecule3d", id);
    expect([...st().sel3d]).toEqual([id]);
    expect(st().chosen3d).toBeNull();
  });

  it("after an undo has taken the molecule away, selects nothing of it", () => {
    const { doc, st, id } = page();
    st().chooseAtom3d(id, 0);
    doc.undo();
    expect(st().chosen3d).toBeNull();
    st().selectAlone3d(id, { atom: 0 });
    expect(st().chosen3d).toBeNull();
  });
});

// A PDB entry of a chain of two residues, two ligands of two atoms each, bonds by index, and a calcium ion; written by hand.
const twoLigands = {
  atoms: [
    { el: "C", x: 0, y: 0, z: 0 },
    { el: "C", x: 3.8, y: 0, z: 0 },
    { el: "C", x: 0, y: 9, z: 0 },
    { el: "O", x: 1.2, y: 9, z: 0 },
    { el: "C", x: 0, y: 18, z: 0 },
    { el: "O", x: 1.2, y: 18, z: 0 },
    { el: "Ca", x: 9, y: 9, z: 0 },
  ],
  bonds: [
    { a1: 2, a2: 3, order: 1 },
    { a1: 4, a2: 5, order: 1 },
  ],
  bondOrders: "unknown" as const,
  biopolymer: {
    names: ["CA", "CA", "C1", "O1", "C1", "O1", "CA"],
    residueOf: [0, 1, 2, 2, 3, 3, 4],
    residues: [
      { name: "ALA", chain: "A", seq: 1, iCode: "", standard: true },
      { name: "ALA", chain: "A", seq: 2, iCode: "", standard: true },
      { name: "LIG", chain: "A", seq: 101, iCode: "", standard: false },
      { name: "LIG", chain: "A", seq: 102, iCode: "", standard: false },
      { name: "CA", chain: "A", seq: 103, iCode: "", standard: false },
    ],
    structure: [null, null, null, null, null],
  },
};

describe("what a molecule's menu completes: its bond orders, its hydrogens", () => {
  function entry(m: Parameters<typeof addMolecule3d>[1]) {
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecule3d(d, m));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const id = st().molecules3d[0].id;
    /** The menu a right press on an atom, on a bond or off them opens, and what it completes. */
    const completes = (part: { atom: number } | { bond: number } | null) => {
      st().setPressed3d({ id, atom: part && "atom" in part ? part.atom : null, bond: part && "bond" in part ? part.bond : null });
      return completedFrom(st().molecules3d[0], menuOn3d(store, id), st().chosen3d);
    };
    return { store, st, id, completes };
  }

  it("on an atom or a bond of a ligand: that ligand, of the several there are", () => {
    const { completes } = entry({ ...twoLigands, at: { x: 0, y: 0 } });
    expect(completes({ atom: 5 })).toEqual({ atom: 5, part: [4, 5] });
    expect(completes({ atom: 2 })).toEqual({ atom: 2, part: [2, 3] });
    expect(completes({ bond: 1 })).toEqual({ atom: 4, part: [4, 5] });
  });

  it("on a chain's atom, or a lone ion: nothing", () => {
    const { completes } = entry({ ...twoLigands, at: { x: 0, y: 0 } });
    expect(completes({ atom: 1 }).part).toBeNull();
    expect(completes({ atom: 6 }).part).toBeNull();
  });

  it("on a metal of a ligand's residue that no bond joins to it: that ligand, said by an atom of it - on the entry's own menu too", () => {
    const ion = twoLigands.biopolymer;
    const { st, id, completes } = entry({ ...twoLigands, biopolymer: { ...ion, residueOf: [0, 1, 2, 2, 3, 3, 3] }, at: { x: 0, y: 0 } });
    expect(completes({ atom: 6 })).toEqual({ atom: 4, part: [4, 5] });
    expect(partOf(st().molecules3d[0], 4)).toEqual([4, 5]);
    st().selectAlone("molecule3d", id);
    expect(completes({ atom: 6 })).toEqual({ atom: 4, part: [4, 5] });
    // (a lone ion's, the entry selected whole: nothing, as before)
    const lone = entry({ ...twoLigands, at: { x: 0, y: 0 } });
    lone.st().selectAlone("molecule3d", lone.id);
    expect(lone.completes({ atom: 6 }).part).toBeNull();
  });

  it("with several atoms selected: the ligand that holds them all, and nothing where they are not of one", () => {
    const { st, id, completes } = entry({ ...twoLigands, at: { x: 0, y: 0 } });
    for (const atom of [2, 3]) st().chooseAtom3d(id, atom);
    expect(completes({ atom: 3 }).part).toEqual([2, 3]);
    st().chooseAtom3d(id, 5);
    expect(st().chosen3d?.atoms).toEqual([2, 3, 5]);
    expect(completes({ atom: 3 }).part).toBeNull();
  });

  it("on the entry's own menu: the ligand under the pointer, it selected whole; else its only one, and of several, none", () => {
    const { store, st, id, completes } = entry({ ...twoLigands, at: { x: 0, y: 0 } });
    expect(completes(null)).toEqual({ atom: null, part: null });
    expect(completedFrom(st().molecules3d[0], wholeOn3d(store, id), st().chosen3d).part).toBeNull();
    expect(completes({ atom: 5 })).toEqual({ atom: 5, part: [4, 5] });
    const one = { ...twoLigands, atoms: twoLigands.atoms.slice(0, 4), bonds: twoLigands.bonds.slice(0, 1), biopolymer: { ...twoLigands.biopolymer, names: twoLigands.biopolymer.names.slice(0, 4), residueOf: [0, 1, 2, 2], residues: twoLigands.biopolymer.residues.slice(0, 3), structure: [null, null, null] } };
    expect(entry({ ...one, at: { x: 0, y: 0 } }).completes(null).part).toEqual([2, 3]);
  });

  it("an entry's chains, their hydrogens: from the entry's own menu and a chain's atom, with one ligand as with none or several; not from a ligand's atom", () => {
    const upTo = (atoms: number, bonds: number, residues: number) => {
      const bp = twoLigands.biopolymer;
      return { ...twoLigands, atoms: twoLigands.atoms.slice(0, atoms), bonds: twoLigands.bonds.slice(0, bonds), biopolymer: { ...bp, names: bp.names.slice(0, atoms), residueOf: bp.residueOf.slice(0, atoms), residues: bp.residues.slice(0, residues), structure: bp.structure.slice(0, residues) } };
    };
    for (const [m, ligands] of [[upTo(2, 0, 2), 0], [upTo(4, 1, 3), 1], [twoLigands, 2]] as const) {
      const chains = (part: { atom: number } | { bond: number } | null, whole = false) => {
        const { store, st, id, completes } = entry({ ...m, at: { x: 0, y: 0 } });
        expect(canAddToChains(st().molecules3d[0])).toBe(true);
        if (whole) st().selectAlone("molecule3d", id);
        const { part: ligand } = completes(part);
        return { chains: completesChains(menuOn3d(store, id), ligand), ligand };
      };
      // (off its atoms: the entry's, its one ligand's rows with them)
      expect(chains(null)).toEqual({ chains: true, ligand: ligands === 1 ? [2, 3] : null });
      expect(chains({ atom: 1 }).chains).toBe(true);
      if (!ligands) continue;
      expect(chains({ atom: 2 })).toEqual({ chains: false, ligand: [2, 3] });
      expect(chains({ bond: 0 }).chains).toBe(false);
      // (the entry selected whole, pressed at its ligand: the menu is the entry's)
      expect(chains({ atom: 2 }, true)).toEqual({ chains: true, ligand: [2, 3] });
    }
  });

  it("of a molecule that is no PDB entry: all of it on its own menu, and nothing on its atoms'", () => {
    const { completes } = entry({ ...butane, at: { x: 0, y: 0 } });
    expect(completes({ atom: 1 })).toEqual({ atom: 1, part: null });
    expect(completes(null).part).toEqual([0, 1, 2, 3]);
  });

  it.each<[string, string[], [number, number][]]>([
    // (the iron bonded to all ten carbons, as a file of coordinates gives it)
    ["ferrocene", ["Fe", ...Array<string>(10).fill("C"), ...Array<string>(10).fill("H")], Array.from({ length: 10 }, (_, k) => [[0, k + 1], [k + 1, k < 5 ? ((k + 1) % 5) + 1 : ((k - 4) % 5) + 6], [k + 1, k + 11]] as [number, number][]).flat()],
    ["cisplatin", ["Pt", "Cl", "Cl", "N", "N", ...Array<string>(6).fill("H")], [[0, 1], [0, 2], [0, 3], [0, 4], [3, 5], [3, 6], [3, 7], [4, 8], [4, 9], [4, 10]]],
    ["a zinc ion alone", ["Zn"], []],
  ])("on the metal of %s from a file that is no PDB entry: what any other atom of it gives", (_name, els, pairs) => {
    const atoms = els.map((el, i) => ({ el, x: 1.5 * i, y: 0, z: 0, ...(els.length === 1 ? { charge: 2 } : {}) }));
    const { st, id, completes } = entry({ atoms, bonds: pairs.map(([a1, a2]) => ({ a1, a2, order: 1 })), bondOrders: "unknown", at: { x: 0, y: 0 } });
    const all = atoms.map((_, i) => i);
    for (const atom of all) expect(completes({ atom })).toEqual({ atom, part: null });
    pairs.forEach(([a1], bond) => expect(completes({ bond })).toEqual({ atom: a1, part: null }));
    // (on its own menu, it selected whole: all of it, from the metal as from the rest)
    st().selectAlone("molecule3d", id);
    for (const atom of all) expect(completes({ atom })).toEqual({ atom, part: all });
  });
});

describe("the atoms the menu of what is selected in a molecule acts on", () => {
  it("are those selected and those its bonds selected join - none of another molecule's", () => {
    const m = { ...butane, id: 1, at: { x: 0, y: 0 } };
    expect(atomsSelected(m, { id: 1, atoms: [0], bonds: [1] })).toEqual([0, 1, 2]);
    expect(atomsSelected(m, { id: 2, atoms: [0], bonds: [] })).toEqual([]);
    expect(atomsSelected(m, null)).toEqual([]);
  });
});

describe("what the menu open completes, as the canvas asks it while it is drawn", () => {
  const m = { ...butane, id: 1, at: { x: 0, y: 0 } };
  it("is what the molecule's menu completes, and nothing where no molecule's is open", () => {
    expect(completedAt(m, { atom: 2 }, null)).toEqual({ ...completedFrom(m, { atom: 2 }, null), chains: true });
    expect(completedAt(m, { atom: 2, parts3d: true }, null)).toEqual({ atom: 2, part: null, chains: true });
    expect(completedAt(undefined, { atom: 2 }, null)).toEqual({ atom: null, part: null, chains: true });
    expect(completedAt(m, null, null)).toEqual({ atom: null, part: null, chains: false });
  });

  it("is nothing where it cannot be worked out - an entry with no residues to its atoms - which is logged, not thrown", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = { ...m, biopolymer: {} } as never;
    expect(() => completedFrom(broken, { atom: 2 }, null)).toThrow(TypeError);
    expect(completedAt(broken, { atom: 2 }, null)).toEqual({ atom: null, part: null, chains: false });
    expect(logged.mock.calls.map(([said]) => said)).toEqual([NOT_COMPLETED]);
    expect(logText([NOT_COMPLETED])).toBe(NOT_COMPLETED);
    logged.mockRestore();
  });

  it("is asked by the canvas nowhere but there", () => {
    const code = readFileSync(new URL("../Workspace.tsx", import.meta.url), "utf8");
    expect(code.match(/completedAt\(/g)).toHaveLength(1);
    expect(code).not.toMatch(/completedFrom|completesChains/);
  });
});
