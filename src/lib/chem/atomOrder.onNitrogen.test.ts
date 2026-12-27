import { describe, expect, it } from "vitest";
import { built, type Line } from "./atomOrder.fixtures";
import { orderedAs, type Placed } from "./atomOrder";
import type { Molecule } from "./molecule";
import { rmsd } from "./rigidFit";

// The hydrogens of one N listed in each other's place, the geometry the same: known by hand - the two change places, no other atom does,
// and the two geometries lie on each other.

const own = (n: number) => Array.from({ length: n }, (_, i) => i);
const charged = (m: Molecule, at: number): Molecule => ({ ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, charge: 1 } : a)) });
const three = (on: number, from: number, to: number, turn = 60): Line[] => [0, 120, 240].map((t): Line => ["H", on, 1, from, 109.5, to, turn + t]);
/** `m` with the atoms `a` and `b` listed in each other's place: the same atoms, bonds and geometry. */
const exchanged = (m: Molecule, a: number, b: number): Molecule => ({ ...m, atoms: m.atoms.map((x, i) => (i === a ? { ...m.atoms[b], map: x.map } : i === b ? { ...m.atoms[a], map: x.map } : x)) }) as Molecule;
const swapped = (n: number, a: number, b: number) => own(n).map((i) => (i === a ? b : i === b ? a : i));
const xyz = (m: Placed, order = own(m.atoms.length)) => order.flatMap((i) => [m.atoms[i].x, m.atoms[i].y, m.atoms[i].z]);
const apart = (a: Placed, b: Placed, order?: number[]) => rmsd(xyz(a), xyz(b, order));

// (C-C-N chains: the N third, its hydrogens the last listed)
const CHAIN: Line[] = [["C"], ["C", 0], ["N", 1, 1, 0, 110], ["O", 0, 1, 1, 110, 2, 60]];
const propylammonium = charged(built([...CHAIN, ...three(2, 1, 0)]), 2);
const secondary = charged(built([...CHAIN, ["C", 2, 1, 1, 112, 0, 180], ["H", 2, 1, 1, 109, 0, 60], ["H", 2, 1, 1, 109, 0, 300]]), 2);
const amine = built([...CHAIN, ["H", 2, 1, 1, 109, 0, 60], ["H", 2, 1, 1, 109, 0, 180]]);
const amide = built([["C"], ["O", 0, 2], ["N", 0, 1, 1, 122], ["C", 0, 1, 1, 121, 2, 180], ["H", 2, 1, 0, 120, 1, 0], ["H", 2, 1, 0, 120, 1, 180]]);

describe("the hydrogens of one N are paired by place", () => {
  it.each([
    ["an NH3(+)'s", propylammonium, 4, 5],
    ["an NH3(+)'s, the last two", propylammonium, 5, 6],
    ["an NH2(+)'s", secondary, 5, 6],
    ["an amine's NH2", amine, 4, 5],
    ["an amide's NH2, flat", amide, 4, 5],
  ])("%s, listed the other way round", (_, m, a, b) => {
    const other = exchanged(m, a, b);
    expect(apart(m, other)).toBeGreaterThan(0.3);
    const found = orderedAs(m)(other);
    expect(found).toEqual({ order: swapped(m.atoms.length, a, b) });
    if ("order" in found) expect(apart(m, other, found.order)).toBeLessThan(1e-3);
  });

  it("an NH3(+) turned about its bond stays as it is listed, as a methyl does", () => {
    const turned = charged(built([...CHAIN, ...three(2, 1, 0, 180)]), 2);
    expect(orderedAs(propylammonium)(turned)).toEqual({ order: own(7) });
  });

  it("told apart by an atom map, they stay as the file has them", () => {
    const mapped = { ...amide, atoms: amide.atoms.map((a, i) => (i > 3 ? { ...a, map: i } : a)) } as Molecule;
    expect(orderedAs(mapped)(exchanged(mapped, 4, 5))).toEqual({ order: own(6) });
  });

  it("a hydrogen and a deuterium of one N are not each other's", () => {
    const labelled = { ...amide, atoms: amide.atoms.map((a, i) => (i === 5 ? { ...a, isotope: 2 } : a)) } as Molecule;
    const turned = { ...labelled, atoms: labelled.atoms.map((a, i) => (i > 3 ? { ...a, x: amide.atoms[9 - i].x, y: amide.atoms[9 - i].y, z: amide.atoms[9 - i].z } : a)) } as Molecule;
    expect(orderedAs(labelled)(turned)).toEqual({ order: own(6) });
  });
});
