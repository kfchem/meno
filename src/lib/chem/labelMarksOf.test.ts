import { describe, expect, it } from "vitest";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";
import { layoutMolecule, type Atom, type Bond } from "./layout2d";
import { layoutByStructure, structureLayouts } from "./layoutStructures";

// The marks of a label - a charge's sign in its circle, a radical's dot - each say the atom they are of, by its place in the
// drawing, so that the page draws them as strong as that atom's letters (ui utils/appear `lettersOf`); nothing else says one.

/** Methylammonium (its N+ the second atom), and apart from it, a methyl radical (its C the fourth) bonded to a methyl. */
function drawing(): { atoms: Atom[]; bonds: Bond[] } {
  const atoms: Atom[] = [
    { id: 1, x: 0, y: 0, el: "C" },
    { id: 2, x: L * 0.866, y: L / 2, el: "N", charge: 1 },
    { id: 3, x: 10 * L, y: 0, el: "C" },
    { id: 4, x: 10 * L + L * 0.866, y: L / 2, el: "C", radical: "doublet" },
  ];
  const bonds: Bond[] = [
    { a1: 0, a2: 1, order: 1 },
    { a1: 2, a2: 3, order: 1 },
  ];
  return { atoms, bonds };
}

const o = acsWorldOptions([], [], { units: "world", showChargedCarbons: true });

/** The atoms the layout's lines, shapes and filled circles say they are marks of, each list's own. */
function marksOf(l: { lines: { label?: number }[]; polys: { label?: number }[]; fills: { label?: number }[] }) {
  const of = (xs: { label?: number }[]) => [...new Set(xs.filter((x) => x.label != null).map((x) => x.label))];
  return { lines: of(l.lines), polys: of(l.polys), fills: of(l.fills), counted: l.lines.filter((x) => x.label != null).length };
}

describe("a label's marks", () => {
  it("say the atom they are of: the charge's sign and circle the N+, the radical's dot its carbon", () => {
    const { atoms, bonds } = drawing();
    const m = marksOf(layoutMolecule(atoms, bonds, o, 40));
    // (the plus: two lines; its circle, forty pieces; the dot, one filled circle)
    expect(m).toEqual({ lines: [1], polys: [1], fills: [3], counted: 2 });
  });

  it("say it by its place in the whole drawing where each structure is laid out alone", () => {
    const { atoms } = drawing();
    // (the radical's structure first: its places 0 and 1 in its own layout)
    const swapped = [atoms[2], atoms[3], atoms[0], atoms[1]];
    const swappedBonds: Bond[] = [
      { a1: 2, a2: 3, order: 1 },
      { a1: 0, a2: 1, order: 1 },
    ];
    const m = marksOf(layoutByStructure(swapped, swappedBonds, o, 40, structureLayouts()));
    expect(m).toEqual({ lines: [3], polys: [3], fills: [1], counted: 2 });
  });

  it("are the only items that say an atom", () => {
    const atoms: Atom[] = [
      { id: 1, x: 0, y: 0, el: "C" },
      { id: 2, x: L * 0.866, y: L / 2, el: "O" },
    ];
    const l = layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 2 }], o, 40);
    expect(marksOf(l)).toEqual({ lines: [], polys: [], fills: [], counted: 0 });
  });
});
