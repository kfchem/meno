// What the right-click menu offers of superposing (docs/WORKSPACE.md, *Superposition*).
import { describe, expect, it } from "vitest";
import { superposeOffered, superpositionOffered } from "./superposeOffered";
import type { Molecule3D } from "../store/types";

const m = (id: number, of?: { id: number; n: number; pale?: true }) =>
  ({ id, atoms: [], bonds: [], at: { x: 0, y: 0 }, ...(of ? { superposed: { colour: "#112233", ...of } } : {}) }) as Molecule3D;
const page = [m(1), m(2), m(3), m(4, { id: 7, n: 1 }), m(5, { id: 7, n: 2 }), m(6, { id: 8, n: 1, pale: true }), m(7, { id: 8, n: 2, pale: true })];
const on = (id: number, selection?: string) => ({ kind: "molecule3d", id, ...(selection ? { selection } : {}) });
const beside = { selection: "here" };

describe("*Superpose* on a menu", () => {
  it("the one right-clicked stays; from the page beside them, the first in the page's order", () => {
    expect(superposeOffered(page, new Set([3, 1, 2]), on(2, "here"))).toEqual({ stays: 2, ids: [1, 3] });
    expect(superposeOffered(page, new Set([3, 1, 2]), beside)).toEqual({ stays: 1, ids: [2, 3] });
    // (one of a superposition, and all of it, too)
    expect(superposeOffered(page, new Set([1, 5]), on(5, "here"))).toEqual({ stays: 5, ids: [1] });
    expect(superposeOffered(page, new Set([4, 5]), on(5, "here"))).toEqual({ stays: 5, ids: [4] });
  });

  it("none for one molecule, one not selected, an atom of a drawing, or no menu", () => {
    expect(superposeOffered(page, new Set([1]), on(1, "here"))).toBeNull();
    expect(superposeOffered(page, new Set([1, 2]), on(3, "here"))).toBeNull();
    expect(superposeOffered(page, new Set([1, 2]), on(1))).toBeNull();
    expect(superposeOffered(page, new Set([1, 2]), { kind: "atom", id: 1, selection: "here" })).toBeNull();
    expect(superposeOffered(page, new Set([1, 2]), { kind: null, selection: "away" })).toBeNull();
    expect(superposeOffered(page, new Set([1, 2]), null)).toBeNull();
  });
});

describe("a superposition's own rows on a menu", () => {
  it("on one of its structures, selected or not, and where several of it alone are selected", () => {
    expect(superpositionOffered(page, new Set(), on(5))).toEqual({ id: 5, pale: false });
    expect(superpositionOffered(page, new Set([4, 5]), on(5, "here"))).toEqual({ id: 4, pale: false });
    expect(superpositionOffered(page, new Set([6, 7]), beside)).toEqual({ id: 6, pale: true });
  });

  it("not of a molecule by itself, of two superpositions, of one with a molecule beside, or of one structure left", () => {
    expect(superpositionOffered(page, new Set(), on(1))).toBeNull();
    expect(superpositionOffered(page, new Set([5, 6]), on(5, "here"))).toBeNull();
    expect(superpositionOffered(page, new Set([1, 4, 5]), on(4, "here"))).toBeNull();
    expect(superpositionOffered(page.slice(0, 4), new Set(), on(4))).toBeNull();
  });
});
