import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { canReorder, chosenOf, frontBackOf } from "./frontBack";
import { thingsOrdered } from "./pageOrder";

// Bring to front and Send to back on every kind's menu (docs/EDITOR-2D.md, *Front and back*): when they are there, and what they act on.
// The page: words on a filled box at 0; a structure of two atoms on a second box at 40; words alone at 90.

const empty = createWorkspaceDocument().getState();
const atom = (id: number, x: number, y = 0) => ({ id, el: "C", x, y, r: 0.9 });
const rect = (id: number, x: number, more: object = {}) => ({ id, kind: "rect", x0: x - 3, y0: -3, x1: x + 3, y1: 3, fill: "#ffe08a", ...more });
const words = (id: number, x: number, more: object = {}) => ({ id, x, y: 0, text: "ab", ...more });
const doc = (over: object = {}): WorkspaceDocument =>
  ({
    ...empty,
    shapes: [rect(1, 0), rect(2, 40)],
    captions: [words(5, 0), words(6, 90)],
    model: { atoms: [atom(11, 40), atom(12, 41.5)], bonds: [{ id: 13, a: 11, b: 12, order: 1 }] },
    ...over,
  }) as WorkspaceDocument;

function page(over: object = {}) {
  const d = createWorkspaceDocument();
  const store = createEditorStore(d);
  connectStoreToDocument(store, d);
  d.edit("put things on the page", () => doc(over));
  const menu = (kind: string | null, id: number | null, selection: "none" | "elsewhere" | "here" = "none") => frontBackOf(store, d.getState(), { kind, id, selection });
  /** What is over the usual, by kind and id. */
  const raised = () => thingsOrdered(d.getState()).filter((t) => t.level > 0).map((t) => `${t.kind} ${t.id}`).sort();
  return { d, store, menu, raised };
}

describe("where a menu has the two", () => {
  it("is where the thing overlaps another, or lies elsewhere than its kind does", () => {
    const { menu } = page();
    expect(menu("caption", 5)).toBeTypeOf("function");
    expect(menu("caption", 6)).toBeUndefined();
    // (sent to the back, and overlapping nothing: there to be brought back)
    expect(page({ captions: [words(5, 0), words(6, 90, { level: -1 })] }).menu("caption", 6)).toBeTypeOf("function");
  });

  it("is always on a shape", () => {
    expect(page({ shapes: [rect(1, 200)] }).menu("shape", 1)).toBeTypeOf("function");
  });

  it("is on nothing that lies over nothing: an atom, a bond, the page, a slide, a set", () => {
    const { menu } = page();
    for (const [kind, id] of [["atom", 11], ["bond", 13], [null, null], ["slide", 1], ["set", 1], ["conversation", 1]] as const) expect(menu(kind, id), String(kind)).toBeUndefined();
  });

  it("is not on all there is on the page, with nothing to lie over", () => {
    const all = doc();
    const every = { atoms: [11], shapes: [1, 2], captions: [5, 6] };
    expect(canReorder(all, every)).toBe(false);
    // (nor where some of it was brought in front of the rest)
    expect(canReorder(doc({ captions: [words(5, 0, { level: 1 }), words(6, 90)] }), every)).toBe(false);
    expect(canReorder(all, { ...every, shapes: [1] })).toBe(true);
  });

  it("is on an electron arrow over something its structure is not, or over another arrow", () => {
    const push = (id: number, a: number, b: number) => ({ id, kind: "electrons", ends: [{ atom: a }, { atom: b }] });
    const on = (over: object) => canReorder(doc({ relations: [push(21, 11, 12)], ...over }), { relations: [21] });
    expect(on({ shapes: [] })).toBe(false);
    expect(on({})).toBe(true);
    expect(on({ shapes: [], relations: [push(21, 11, 12), push(22, 12, 11)] })).toBe(true);
  });

  it("is on an orbital: over what it is on, free over something, or something over it", () => {
    const lobes = (id: number, where: object) => ({ id, kind: "orbital", ends: [], shape: { form: "p", way: 90 }, ...where });
    const on = (r: object, over: object = {}) => canReorder(doc({ relations: [r], ...over }), { relations: [21] });
    expect(on(lobes(21, { ends: [{ atom: 11 }] }), { shapes: [] })).toBe(true);
    expect(on(lobes(21, { at: { x: 0, y: 0 } }))).toBe(true);
    expect(on(lobes(21, { at: { x: 200, y: 0 } }))).toBe(false);
    const push = { id: 22, kind: "electrons", ends: [{ atom: 11 }, { atom: 12 }] };
    // (over an arrow alone, and not over the bond that is on)
    const free = (x: number) => canReorder(doc({ shapes: [], relations: [lobes(21, { at: { x, y: 2.25 } }), push] }), { relations: [21] });
    expect([free(40.7), free(70)]).toEqual([true, false]);
    // (and words over one that is free)
    const over = (x: number) => canReorder(doc({ relations: [lobes(21, { at: { x, y: 0 } })] }), { captions: [6] });
    expect([over(90), over(120)]).toEqual([true, false]);
    const { menu, raised } = page({ relations: [lobes(21, { ends: [{ atom: 11 }] })] });
    menu("push", 21)!(true);
    expect(raised()).toEqual(["orbital 21"]);
  });

  it("goes by how far a molecule in 3D reaches", () => {
    const d = doc({ molecules3d: [{ id: 31, at: { x: 80, y: 0 }, atoms: [], bonds: [] }] });
    const reach = (r: number) => canReorder(d, { molecules3d: [31] }, () => ({ x0: -r, y0: -r, x1: r, y1: r }));
    expect([reach(2), reach(12)]).toEqual([false, true]);
  });

  it("is on a molecule in 3D whole, not on atoms or bonds of one", () => {
    const { store, d } = page({ molecules3d: [{ id: 31, at: { x: 80, y: 0 }, atoms: [], bonds: [], level: 1 }] });
    const on = (more: object) => frontBackOf(store, d.getState(), { kind: "molecule3d", id: 31, selection: "none", ...more });
    expect(on({})).toBeDefined();
    expect(on({ parts3d: true })).toBeUndefined();
  });
});

describe("what they act on", () => {
  it("is the thing right-clicked, whatever is selected elsewhere", () => {
    const { store, menu, raised, d } = page();
    store.getState().selectAlone("shape", 2);
    menu("shape", 1, "elsewhere")!(true);
    expect(raised()).toEqual(["shape 1"]);
    d.undo();
    expect(raised()).toEqual([]);
  });

  it("is all that is selected, of every kind, on the selection's menu: one step", () => {
    const { store, menu, raised, d } = page();
    store.setState({ sel: { atoms: new Set([11]), bonds: new Set() }, selShapes: new Set([2]) });
    expect(chosenOf(store.getState())).toMatchObject({ atoms: new Set([11]), shapes: new Set([2]) });
    menu("shape", 2, "here")!(true);
    // (the structure over its box, as they were)
    expect(raised().length).toBeGreaterThan(0);
    const at = (kind: string) => thingsOrdered(d.getState()).find((t) => t.kind === kind && (kind === "structure" || t.id === 2))!.level;
    expect(at("structure")).toBeGreaterThanOrEqual(at("shape"));
    d.undo();
    expect(raised()).toEqual([]);
  });

  it("sends under as it brings over", () => {
    const { menu, d } = page();
    menu("caption", 5)!(false);
    const level = (kind: string, id: number) => thingsOrdered(d.getState()).find((t) => t.kind === kind && t.id === id)!.level;
    expect(level("caption", 5)).toBeLessThan(level("shape", 1));
  });
});
