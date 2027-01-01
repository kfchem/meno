/** Small structures typed here, as MOL files, for the tests and the README's example: invented, nothing read from elsewhere. */
export type Atom = [string, number, number];

/** A bond: its two atoms by number from 1, its order (single unless given), and its MOL stereo (0 none, 1 a wedge, 6 a hash: narrow at its first atom). */
export type BondAt = [number, number] | [number, number, number] | [number, number, number, 0 | 1 | 6];

/** A V2000 MOL block: atoms (element, x, y in Angstrom) and bonds between them, by number from 1. */
export function mol(name: string, atoms: Atom[], bonds: BondAt[]): string {
  const head = `${String(atoms.length).padStart(3)}${String(bonds.length).padStart(3)}  0  0  0  0  0  0  0  0999 V2000`;
  const a = atoms.map(([e, x, y]) => `${x.toFixed(4).padStart(10)}${y.toFixed(4).padStart(10)}${(0).toFixed(4).padStart(10)} ${e.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`);
  const b = bonds.map(([p, q, order = 1, stereo = 0]) => `${String(p).padStart(3)}${String(q).padStart(3)}${String(order).padStart(3)}${String(stereo).padStart(3)}`);
  return [name, "  typed", "", head, ...a, ...b, "M  END", ""].join("\n");
}

/**
 * Propan-1-ol as a zigzag, C2 at the top, with one H of C1 drawn: C1 (1), C2 (2), C3 (3), its O (4) at C3's end, and the H (5) out
 * from C1 - the drawing the page's own tests of arrows between atoms use (Workspace/utils/links.test.ts), at a file's 1.5 bond.
 */
export const PROPANOL_H = mol(
  "propanol",
  [["C", 0, 0], ["C", 1.299, 0.75], ["C", 2.598, 0], ["O", 3.897, 0.75], ["H", -1.299, 0.75]],
  [[1, 2], [2, 3], [3, 4], [1, 5]],
);

/**
 * Ethanol with both H's of its CH2 drawn, as Workspace/chem/hydrogensSaid.test.ts draws it: C1 (1) at the middle, its methyl C (2)
 * down left, its O (3) down right, H 4 straight up and H 5 up right - each on a wedge (1), a hash (6) from C1, or flat (0).
 */
export function ethanol(h4: 0 | 1 | 6, h5: 0 | 1 | 6): string {
  return mol("ethanol", [["C", 0, 0], ["C", -1.3, -0.75], ["O", 1.3, -0.75], ["H", 0, 1.5], ["H", 1.3, 0.75]], [[1, 2], [1, 3], [1, 4, 1, h4], [1, 5, 1, h5]]);
}

/**
 * Hydroxide's O (1) on its own, left of formaldehyde: its C (2) and O (3), up right of it, joined by a double bond (bond 1). The
 * electrons of an addition: from the hydroxide's O to the gap between it and the C, and from the C=O bond to its O.
 */
export const HYDROXIDE_AND_FORMALDEHYDE = mol("addition", [["O", -2.25, 0], ["C", 0, 0], ["O", 0.75, 1.299]], [[2, 3, 2]]);

/** A zigzag chain of `n` carbons from `x`, every bond `length` long, its angles 120 degrees. */
export function chain(name: string, n: number, length = 1.5, x = 0): string {
  const atoms: Atom[] = Array.from({ length: n }, (_, i) => ["C", x + i * length * Math.cos(Math.PI / 6), i % 2 ? length * Math.sin(Math.PI / 6) : 0]);
  return mol(name, atoms, atoms.slice(1).map((_, i) => [i + 1, i + 2]));
}

/** A chain of four carbons bent into a U, its angles 90 degrees, its three bonds 1.5 long: nothing Meno's own layout would draw. */
export const U_SHAPE = mol("u", [["C", 0, 0], ["C", 1.5, 0], ["C", 1.5, 1.5], ["C", 0, 1.5]], [[1, 2], [2, 3], [3, 4]]);

/** A reaction: two reactants (a chain of three carbons, one of four) and a product (a chain of five), as an RXN file with its arrow. */
export function reaction(): string {
  return ["$RXN", "", "  typed", "", "  2  1", "$MOL", chain("a", 3, 1.5, 0), "$MOL", chain("b", 4, 1.5, 6), "$MOL", chain("c", 5, 1.5, 16)].join("\n");
}
