import { describe, expect, it } from "vitest";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { chosenPath } from "./molecule3d";
import { menuOn3d } from "./menuOn3d";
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

  it("then Select this molecule: it selected whole, the atoms let go - what a drag then moves", () => {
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
