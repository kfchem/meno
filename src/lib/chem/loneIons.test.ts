import { describe, expect, it } from "vitest";
import { loneIons } from "./loneIons";

// The ions beside another molecule in a file of coordinates (./loneIons), over atoms and bonds made by hand at the lengths these ions have.

type At = { el: string; charge?: number; x: number; y: number; z: number };
type Part = { atoms: At[]; bonds: { a1: number; a2: number; order: number }[] };

const at = (el: string, x: number, y: number, z: number, charge?: number): At => ({ el, x, y, z, ...(charge != null ? { charge } : {}) });
const WAYS = { 4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], 6: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] };
/** One atom with `n` others round it, `d` off, its middle at `x`. */
const round = (middle: string, outer: string, n: 4 | 6, d: number, x = 0): Part => ({
  atoms: [at(middle, x, 0, 0), ...WAYS[n].map((w) => at(outer, x + (d * w[0]) / Math.hypot(...w), (d * w[1]) / Math.hypot(...w), (d * w[2]) / Math.hypot(...w)))],
  bonds: WAYS[n].map((_, k) => ({ a1: 0, a2: k + 1, order: 1 })),
});
const atom = (el: string, x: number, charge?: number): Part => ({ atoms: [at(el, x, 0, 0, charge)], bonds: [] });
const methane = (x = 0) => round("C", "H", 4, 1.09, x);

/** What is read of `parts` put in one file: each ion's charge as "element number:charge", the double bonds, the molecules that are ions. */
function readOf(...parts: Part[]) {
  const atoms: At[] = [], bonds: Part["bonds"] = [], of: number[][] = [];
  for (const p of parts) {
    const from = atoms.length;
    of.push(p.atoms.map((_, i) => from + i));
    atoms.push(...p.atoms);
    bonds.push(...p.bonds.map((b) => ({ ...b, a1: b.a1 + from, a2: b.a2 + from })));
  }
  const r = loneIons(atoms, bonds, of);
  return { charges: [...r.charges].map(([i, c]) => `${atoms[i].el}${i}:${c}`), double: r.double.size, parts: [...r.parts] };
}
const none = { charges: [], double: 0, parts: [] };

describe("the ions beside a molecule", () => {
  it.each(["Cl", "Br", "I"])("%s on its own is a halide", (el) => {
    expect(readOf(methane(), atom(el, 5))).toEqual({ charges: [`${el}5:-1`], double: 0, parts: [1] });
  });

  it("tetrafluoroborate and hexafluorophosphate have the charge on the middle atom, perchlorate on one oxygen beside three double bonds", () => {
    expect(readOf(round("B", "F", 4, 1.39))).toEqual({ charges: ["B0:-1"], double: 0, parts: [0] });
    expect(readOf(round("P", "F", 6, 1.6))).toEqual({ charges: ["P0:-1"], double: 0, parts: [0] });
    expect(readOf(round("Cl", "O", 4, 1.44))).toEqual({ charges: ["O4:-1"], double: 3, parts: [0] });
  });

  it("each of several is read, whichever atom its file writes first", () => {
    const [p] = [round("P", "F", 6, 1.6, 9)];
    const turned = { atoms: [...p.atoms.slice(1), p.atoms[0]], bonds: p.bonds.map((b) => ({ a1: b.a2 - 1, a2: 6, order: 1 })) };
    expect(readOf(methane(), atom("Cl", 5), turned, atom("Br", 14))).toEqual({ charges: ["Cl5:-1", "P12:-1", "Br13:-1"], double: 0, parts: [1, 2, 3] });
  });

  it("a halogen alone in its file, a fluorine, a noble gas and a metal are not taken for one", () => {
    expect(readOf(atom("Cl", 0))).toEqual(none);
    for (const el of ["F", "Ar", "Na", "O"]) expect(readOf(methane(), atom(el, 5)), el).toEqual(none);
  });

  it("a halogen half bonded to a carbon - leaving it or coming to it - is not taken for one", () => {
    expect(readOf(methane(), atom("Cl", 2.3))).toEqual(none);
    expect(readOf(methane(), atom("Cl", 3.2)).charges).toEqual(["Cl5:-1"]);
  });

  it("one that its file gives a charge or a bond's order is left as the file says", () => {
    expect(readOf(methane(), atom("Cl", 5, -1))).toEqual(none);
    const p = round("Cl", "O", 4, 1.44);
    expect(readOf({ ...p, bonds: p.bonds.map((b, k) => (k ? b : { ...b, order: 2 })) })).toEqual(none);
  });

  it("others of the same shape are not taken for one: carbon tetrafluoride, sulfur hexafluoride, tetrachloroborate, perchloric acid", () => {
    for (const p of [round("C", "F", 4, 1.32), round("S", "F", 6, 1.56), round("B", "Cl", 4, 1.85)]) expect(readOf(p)).toEqual(none);
    const acid = round("Cl", "O", 4, 1.44);
    const o = acid.atoms[1];
    expect(readOf({ atoms: [...acid.atoms, at("H", o.x + 0.97, o.y, o.z)], bonds: [...acid.bonds, { a1: 1, a2: 5, order: 1 }] })).toEqual(none);
  });
});
