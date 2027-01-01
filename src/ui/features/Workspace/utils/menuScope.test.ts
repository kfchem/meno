import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { menuScope, pageScope, reachedOf, structuresSelected, unitScope, unselectedScope, wholeStructures } from "./menuScope";

// A right-click menu's first line: what it acts on (docs/EDITOR-2D.md, *Selecting*).

function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtom(1, 0.5, "C");
  const c = st().addAtom(2, 0, "C");
  const d = st().addAtom(3, 0.5, "C");
  return { st, a, b, c, d, ab: st().addBond(a, b), bc: st().addBond(b, c), cd: st().addBond(c, d) };
}

describe("a right-click menu's first line", () => {
  it("says the one thing where it is selected alone: an atom, a bond", () => {
    const { st, a, ab } = page();
    st().selectAlone("atom", a);
    expect(menuScope(st(), "atom", a)).toEqual({ menu: "thing", thing: "This atom", count: "This atom", more: false, ofKind: "1 atom", whole: false });
    st().selectAlone("bond", ab);
    expect(menuScope(st(), "bond", ab)).toEqual({ menu: "thing", thing: "This bond", count: "This bond", more: false, ofKind: "1 bond", whole: false });
  });

  it("counts the selection by kind where it holds more: 3 atoms; 4 atoms, 2 bonds", () => {
    const { st, a, b, c, ab, bc } = page();
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set() });
    expect(menuScope(st(), "atom", b)).toEqual({ menu: "kind", thing: "This atom", count: "3 atoms", more: true, ofKind: "3 atoms", whole: false });
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set([ab, bc]) });
    expect(menuScope(st(), "bond", ab)).toMatchObject({ menu: "parts", count: "3 atoms, 2 bonds", more: true });
  });
});

describe("which menu a right-click gives (docs/EDITOR-2D.md, *What a right-click gives*)", () => {
  it("is the thing's own selected alone; its kind's, acting on all, where several of one kind are selected and nothing else", () => {
    const { st, a, b, c, ab, bc } = page();
    const arrows = [st().addArrow(10, 0), st().addArrow(10, 5)];
    const plus = st().addPlus(20, 0);
    const words = [st().addCaption("one", 30, 0), st().addCaption("two", 30, 5)];
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    expect(menuScope(st(), "atom", a)).toEqual({ menu: "kind", thing: "This atom", count: "2 atoms", more: true, ofKind: "2 atoms", whole: false });
    st().setSel({ atoms: new Set(), bonds: new Set() });
    st().selectArrows(arrows);
    expect(menuScope(st(), "arrow", arrows[0])).toMatchObject({ menu: "kind", count: "2 arrows" });
    st().selectPluses([plus], true);
    // (an arrow and a plus sign: two kinds - the menu as it was)
    expect(menuScope(st(), "arrow", arrows[0])).toMatchObject({ menu: "mixed", count: "2 arrows, 1 plus sign" });
    st().setSel({ atoms: new Set(), bonds: new Set() });
    st().selectArrows([]);
    st().selectPluses([]);
    st().selectCaptions(words);
    expect(menuScope(st(), "caption", words[1])).toMatchObject({ menu: "kind", count: "2 texts" });
    // (several bonds alone: the bond's, for them all)
    st().selectCaptions([]);
    st().setSel({ atoms: new Set(), bonds: new Set([ab, bc]) });
    expect(menuScope(st(), "bond", bc)).toMatchObject({ menu: "kind", count: "2 bonds" });
    // (atoms and bonds - less than a whole structure: theirs together, on an atom or a bond of them alike)
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set([ab, bc]) });
    expect(menuScope(st(), "bond", bc).menu).toBe("parts");
    expect(menuScope(st(), "atom", a).menu).toBe("parts");
    // (and with a thing of another kind: the menu as it was)
    st().selectArrows([arrows[0]], true);
    expect(menuScope(st(), "atom", a).menu).toBe("mixed");
  });

  it("says words that are a compound's number as a number: 'This number', '2 numbers' - and texts where any is not", () => {
    const { st } = page();
    const n = [st().addCaption("1", 0, 0), st().addCaption("2", 5, 0)];
    const plain = st().addCaption("heat", 10, 0);
    // (as Number compounds writes them: marked as numbers)
    const held = () => ({ ...st(), captions: st().captions.map((c) => (n.includes(c.id) ? { ...c, number: true as const } : c)) });
    st().selectCaptions([n[0]]);
    expect(menuScope(held(), "caption", n[0])).toMatchObject({ menu: "thing", count: "This number" });
    st().selectCaptions(n);
    expect(menuScope(held(), "caption", n[0])).toMatchObject({ menu: "kind", count: "2 numbers" });
    st().selectCaptions([n[0], plain]);
    expect(menuScope(held(), "caption", n[0])).toMatchObject({ menu: "kind", count: "2 texts" });
  });

  it("is the structure's on an atom or a bond of whole structures selected: 'This structure', '2 structures'", () => {
    const { st, a, b, c, d, ab, bc, cd } = page();
    st().setSel({ atoms: new Set([a, b, c, d]), bonds: new Set([ab, bc, cd]) });
    expect(menuScope(st(), "atom", b)).toEqual({ menu: "structure", thing: "This structure", count: "This structure", more: true, ofKind: "4 atoms", whole: true });
    expect(menuScope(st(), "bond", cd)).toMatchObject({ menu: "structure", count: "This structure" });
    // (a second structure, whole too)
    const e = st().addAtom(10, 0, "O");
    st().setSel({ atoms: new Set([a, b, c, d, e]), bonds: new Set([ab, bc, cd]) });
    expect(menuScope(st(), "atom", e)).toMatchObject({ menu: "structure", count: "2 structures" });
  });
});

describe("whole structures, counted", () => {
  it("are as Meno takes a structure: ferrocene bound at its rings' middles is one, its iron without a ring none; a salt made one structure is one", () => {
    const { st } = page();
    st().setSel({ atoms: new Set(st().model.atoms.map((a) => a.id)), bonds: new Set() });
    st().deleteSelection();
    const ring = (y: number) => [0, 1, 2, 3, 4].map((k) => st().addAtom(20 + 1.5 * Math.cos((2 * Math.PI * k) / 5), y + 0.5 * Math.sin((2 * Math.PI * k) / 5), "C"));
    const iron = st().addAtom(20, 0, "Fe");
    const rings = [ring(3), ring(-3)];
    const bonds = rings.flatMap((r) => r.map((a, k) => st().addBond(a, r[(k + 1) % 5])));
    const stars = [st().addAtom(20, 3, "*"), st().addAtom(20, -3, "*")];
    stars.forEach((s) => bonds.push(st().addBond(s, iron)));
    const given = st().model;
    const held = { ...st(), model: { ...given, bonds: given.bonds.map((b) => (stars.includes(b.a) ? { ...b, endpoints: rings[stars.indexOf(b.a)] } : b)) } };
    const all = { atoms: new Set(given.atoms.map((a) => a.id)), bonds: new Set(given.bonds.map((b) => b.id)) };
    expect(bonds).toHaveLength(12);
    const scope = menuScope({ ...held, sel: all }, "atom", iron);
    expect(scope).toMatchObject({ menu: "structure", count: "This structure", whole: true });
    expect(pageScope({ ...held, sel: all })).toMatchObject({ count: "This structure" });
    const without = { atoms: new Set([iron, ...stars]), bonds: new Set(given.bonds.filter((b) => stars.includes(b.a)).map((b) => b.id)) };
    expect(structuresSelected({ ...held, sel: without })).toBe(0);
    expect(menuScope({ ...held, sel: without }, "atom", iron)).toMatchObject({ menu: "parts", count: "3 atoms, 2 bonds", whole: false });
    // (sodium chloride, its ions made one; then the two apart)
    const [na, cl] = [st().addAtom(40, 0, "Na"), st().addAtom(43, 0, "Cl")];
    st().setSel({ atoms: new Set([na, cl]), bonds: new Set() });
    expect(structuresSelected(st())).toBe(2);
    st().joinStructures([na, cl]);
    st().setSel({ atoms: new Set([na, cl]), bonds: new Set() });
    expect(menuScope(st(), "atom", na).count).toBe("This structure");
  });

  it("are none where the selection holds part of one, or anything but them and words that are theirs", () => {
    const { st, a, b, c, d, ab, bc, cd } = page();
    const all = { atoms: new Set([a, b, c, d]), bonds: new Set([ab, bc, cd]) };
    st().setSel(all);
    expect(structuresSelected(st())).toBe(1);
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set([ab, bc]) });
    expect(structuresSelected(st())).toBe(0);
    st().setSel({ atoms: new Set([b, c, d]), bonds: new Set([bc, cd]) });
    expect(structuresSelected(st())).toBe(0);
    // (words of the structure, selected with it: still the structure)
    const theirs = st().addCaption("1", 0, -2, undefined, undefined, undefined, undefined, { of: { atom: a } });
    st().setSel(all);
    st().selectCaptions([theirs]);
    expect(structuresSelected(st())).toBe(1);
    // (free words, or an arrow, beside it: not)
    const free = st().addCaption("heat", 5, 5);
    st().selectCaptions([theirs, free]);
    expect(structuresSelected(st())).toBe(0);
    st().selectCaptions([]);
    st().selectArrows([st().addArrow(10, 0)]);
    expect(structuresSelected(st())).toBe(0);
  });
});

describe("the page's menu beside a selection", () => {
  it("is whole structures' where it is they; the selection's where it is of one kind - 'this' for one - and as before where of several", () => {
    const { st, a, b, c, d, ab, bc, cd } = page();
    st().setSel({ atoms: new Set(), bonds: new Set() });
    expect(pageScope(st())).toBeNull();
    st().setSel({ atoms: new Set([a, b, c, d]), bonds: new Set([ab, bc, cd]) });
    expect(pageScope(st())).toEqual({ menu: "structure", thing: "This structure", count: "This structure", more: true, ofKind: "", whole: true });
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    expect(pageScope(st())).toEqual({ menu: "selection", thing: "2 atoms", count: "2 atoms", more: true, ofKind: "", whole: false });
    st().setSel({ atoms: new Set(), bonds: new Set() });
    st().selectArrows([st().addArrow(10, 0)]);
    expect(pageScope(st())).toMatchObject({ menu: "selection", count: "1 arrow", more: false });
    st().setSel({ atoms: new Set([a]), bonds: new Set() });
    expect(pageScope(st())).toMatchObject({ menu: "mixed", count: "1 atom, 1 arrow", more: true });
    // (atoms and bonds, less than a structure: the selection's)
    st().selectArrows([]);
    st().setSel({ atoms: new Set([a, b]), bonds: new Set([bc]) });
    expect(pageScope(st())).toMatchObject({ menu: "selection", count: "2 atoms, 1 bond", more: true });
  });

  it("says a bond selected alone as the bond, several as their count, and a bond with its two atoms chosen as both", () => {
    const { st, a, b, ab, bc, cd } = page();
    // (Cmd/Ctrl-clicks on bonds: the bonds alone)
    st().toggleBondSel(ab);
    expect(menuScope(st(), "bond", ab)).toEqual({ menu: "thing", thing: "This bond", count: "This bond", more: false, ofKind: "1 bond", whole: false });
    st().toggleBondSel(bc);
    st().toggleBondSel(cd);
    // (several bonds alone: the bond's menu, for them all)
    expect(menuScope(st(), "bond", bc)).toEqual({ menu: "kind", thing: "This bond", count: "3 bonds", more: true, ofKind: "3 bonds", whole: false });
    // (the bond and its two atoms, each chosen: theirs together)
    st().setSel({ atoms: new Set([a, b]), bonds: new Set([ab]) });
    expect(menuScope(st(), "bond", ab)).toEqual({ menu: "parts", thing: "This bond", count: "2 atoms, 1 bond", more: true, ofKind: "1 bond", whole: false });
  });
});

describe("whole structures selected", () => {
  it("are every atom of each structure and every bond between them, more than the one thing", () => {
    const { st, a, b, c, d, ab, bc, cd } = page();
    // (one structure a-b-c-d, all of it)
    st().setSel({ atoms: new Set([a, b, c, d]), bonds: new Set([ab, bc, cd]) });
    expect(wholeStructures(st())).toBe(true);
    expect(menuScope(st(), "atom", b).whole).toBe(true);
    expect(menuScope(st(), "bond", bc).whole).toBe(true);
  });

  it("are not half a structure: an atom missing, or a bond missing between atoms held", () => {
    const { st, a, b, c, d, ab, bc, cd } = page();
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set([ab, bc]) });
    expect(wholeStructures(st())).toBe(false);
    st().setSel({ atoms: new Set([a, b, c, d]), bonds: new Set([ab, bc]) });
    expect(wholeStructures(st())).toBe(false);
    expect(menuScope(st(), "atom", b).whole).toBe(false);
    st().setSel({ atoms: new Set([a, b, c, d]), bonds: new Set([cd, bc, ab]) });
    expect(wholeStructures(st())).toBe(true);
  });

  it("are two whole structures together, but not one whole beside an atom of another", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const [a, b, c, d, e] = [0, 1, 2, 3, 4].map((i) => st().addAtom(i * 2, 0, "C"));
    const ab = st().addBond(a, b);
    const cd = st().addBond(c, d);
    st().setSel({ atoms: new Set([a, b, c, d]), bonds: new Set([ab, cd]) });
    expect(wholeStructures(st())).toBe(true);
    // (e is a lone atom, a structure of its own; one atom of a structure with its neighbour left out is half of one)
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set([ab]) });
    expect(wholeStructures(st())).toBe(false);
    st().setSel({ atoms: new Set([a, b, e]), bonds: new Set([ab]) });
    expect(wholeStructures(st())).toBe(true);
  });

  it("is not said of one atom or one bond alone", () => {
    const { st, a, b, ab } = page();
    st().selectAlone("atom", a);
    expect(menuScope(st(), "atom", a).whole).toBe(false);
    st().selectAlone("bond", ab);
    expect(menuScope(st(), "bond", ab).whole).toBe(false);
    void b;
  });
});

describe("a right-click on a thing not selected", () => {
  it("selects it alone, whatever was selected let go - a structure's atoms let go for one atom; for a bond, the bond alone", () => {
    const { st, a, b, c, d, ab, cd } = page();
    st().setSel({ atoms: new Set([a, b, c]), bonds: new Set([ab]) });
    st().selectAlone("atom", d);
    expect([[...st().sel.atoms], [...st().sel.bonds]]).toEqual([[d], []]);
    st().selectAlone("bond", cd);
    expect([[...st().sel.atoms], [...st().sel.bonds]]).toEqual([[], [cd]]);
    // (a Shift+click's path still starts from the bond's first atom)
    expect(st().selAnchor).toBe(c);
  });
});

describe("the menu of a thing that is never selected", () => {
  it("says the thing, one of its kind, and nothing selected - a conversation right-clicked on its frame", () => {
    expect(unselectedScope("conversation")).toEqual({ menu: "thing", thing: "This conversation", count: "This conversation", more: false, ofKind: "1 conversation", whole: false });
  });
});

describe("what a menu's own items reach", () => {
  it("is the selected things of its kind where the menu is the selection's and the thing is among them; else the thing alone", () => {
    expect(reachedOf({ selection: "here" }, new Set([3, 5, 7]), 5)).toEqual([5, 3, 7]);
    expect(reachedOf({ selection: "here" }, new Set([3, 7]), 5)).toEqual([5]);
    expect(reachedOf({ selection: "none" }, new Set([3, 5]), 5)).toEqual([5]);
  });

  it("as one undo step: words given a size together, each its own patch", () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    const a = st().addCaption("one", 0, 0);
    const b = st().addCaption("two", 5, 0);
    const depth = doc.history().undoDepth;
    st().updateCaptions(reachedOf({ selection: "here" }, new Set([a, b]), a).map((id) => [id, { size: 14 }] as const), "size text");
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(st().captions.map((c) => c.size)).toEqual([14, 14]);
    doc.undo();
    expect(st().captions.map((c) => c.size ?? null)).toEqual([null, null]);
  });
});

describe("brackets in a menu's first line", () => {
  it("are named as brackets, and counted in pairs; with a box among them, shapes", () => {
    const { st } = page();
    const [p, q] = [0, 10].map((x) => st().addShape({ kind: "brackets", x0: x, y0: 0, x1: x + 5, y1: 5 })!);
    st().selectAlone("shape", p);
    expect(menuScope(st(), "shape", p)).toMatchObject({ menu: "thing", thing: "These brackets", count: "These brackets", more: false });
    st().selectShapes([p, q]);
    expect(menuScope(st(), "shape", p)).toMatchObject({ menu: "kind", count: "2 pairs of brackets" });
    const box = st().addShape({ kind: "rect", x0: 20, y0: 0, x1: 25, y1: 5 })!;
    st().selectShapes([p, box]);
    expect(menuScope(st(), "shape", p)).toMatchObject({ count: "2 shapes" });
    expect(unitScope()).toMatchObject({ menu: "thing", thing: "These brackets", more: false });
  });
});
