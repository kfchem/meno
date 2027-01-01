// The metals the converter of a ligand's odd electron names for itself (./electronsOfMetals), against the core's.
import { expect, it } from "vitest";
import { metal } from "../chem/perception/elements";
import { ELEMENTS } from "../chem/elements";
import { electronsOfMetals } from "./electronsOfMetals";

/** A cyclopentadienyl ring bound to `el` by its middle, its fifth carbon marked with an unpaired electron, as version 0.1.37 drew it. */
const ring = (el: string) => ({
  atoms: [{ id: 1, el, x: 0, y: 0 }, { id: 2, el: "*", x: 0, y: 1 }, ...[3, 4, 5, 6, 7].map((id) => ({ id, el: "C", x: id, y: 2, ...(id === 7 ? { radical: "doublet" } : {}) }))],
  bonds: [{ id: 1, a: 1, b: 2, order: 1, endpoints: [3, 4, 5, 6, 7], attach: "all" }, ...[[3, 4, 2], [4, 5, 1], [5, 6, 2], [6, 7, 1], [7, 3, 1]].map(([a, b, order], i) => ({ id: i + 2, a, b, order }))],
});

it("takes the mark off on each of the core's metals up to lawrencium, and on no other element", () => {
  const off = (el: string) => !(electronsOfMetals(ring(el)).atoms as { radical?: string }[]).some((a) => a.radical);
  const upTo = ELEMENTS.map((e) => e.symbol).slice(0, 103);
  expect(upTo.filter((el) => off(el) !== metal.has(el))).toEqual([]);
});
