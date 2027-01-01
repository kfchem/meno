/**
 * All the searches one question about a structure asks have one limit of steps together (perception/symmetry `oneQuestion`), and what is cut for want of them is said,
 * never guessed.
 */
import { expect, it } from "vitest";
import { facesOf } from "./heldIn3d";
import { identity, identityCut } from "./identity";
import { canonicalSearched, oneQuestion, ranOut } from "./perception/symmetry";
import { fromSmiles } from "../layout/testdata/fromSmiles";
import { cagesWithRings } from "./testdata/likeArms";

const renumbered = <G extends ReturnType<typeof cagesWithRings>>(g: G): G => {
  const last = g.atoms.length - 1;
  return { ...g, atoms: [...g.atoms].reverse(), bonds: g.bonds.map((b) => ({ ...b, a: last - b.a, b: last - b.b })) };
};

it("a structure that asks for many long searches is told as not worked out to its end, its cut text the same however it is numbered", () => {
  const g = cagesWithRings(16);
  const found = identity(g);
  expect(found.complete).toBe(false);
  expect(found.cut).toBe(identityCut(g));
  expect(identityCut(renumbered(g))).toBe(found.cut);
}, 60_000);

it("the steps of one question are counted together, and the next one has its own", () => {
  const g = cagesWithRings(1);
  const one = canonicalSearched(g);
  // (twelve such searches and a part of one more)
  const LIMIT = Math.floor(12.5 * one.steps * g.atoms.length);
  oneQuestion(() => {
    // (the last atom another each time, so that none is taken from one before)
    let asked = 0;
    const marked = (k: number) => ({ ...g, atoms: g.atoms.map((a, i) => (i === g.atoms.length - 1 ? { ...a, el: `C^${900 + k}` } : a)) });
    while (!ranOut() && asked < 1000) canonicalSearched(marked(asked++));
    expect(ranOut()).toBe(true);
    expect(asked).toBeGreaterThan(10);
    // (even a structure of one step is no longer said to be done)
    expect(canonicalSearched(fromSmiles("CC(C)(C)O")).complete).toBe(false);
  }, LIMIT);
  expect(ranOut()).toBe(false);
  expect(canonicalSearched(fromSmiles("CC(C)(C)O")).complete).toBe(true);
  expect(canonicalSearched(g).steps).toBe(one.steps);
}, 60_000);

it("the same asked again within one question is answered from what was found", () => {
  const g = cagesWithRings(1);
  oneQuestion(() => {
    const first = canonicalSearched({ ...g });
    const again = canonicalSearched({ ...g });
    expect(again.automorphisms).toBe(first.automorphisms);
    expect(again.text).toBe(first.text);
  });
}, 60_000);

it("a face whose two sides were not told apart to the end is not said to be one of two", () => {
  const g = cagesWithRings(1);
  const metal = g.atoms.map((a) => a.el).lastIndexOf("U");
  const ring = g.bonds.flatMap((b) => (b.a === metal && g.atoms[b.b].el === "C" ? [b.b] : b.b === metal && g.atoms[b.a].el === "C" ? [b.a] : [])).slice(0, 4);
  let untold = 0;
  const places = g.atoms.map((_, i): [number, number, number] => [Math.cos(i), Math.sin(2 * i), Math.cos(3 * i + 1)]);
  const faces = facesOf(g, [{ metal, atoms: ring }], places, () => untold++);
  expect(faces.length + untold).toBeLessThan(2);
  expect(faces).toEqual([]);
}, 60_000);
