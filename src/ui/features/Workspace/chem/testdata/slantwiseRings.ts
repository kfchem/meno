/**
 * Isopropyl beta-D-glucopyranoside drawn by hand with its ring in perspective, the near edge (C2-C3) bold and no atom with a depth, in two
 * ways Meno reads as no projection where they lie, so that none of the five stereocentres is read: a chair seen from 40 degrees above, and
 * a Haworth ring seen from 40 degrees above and 20 degrees round. Turned on the page by some angles either is read as a projection, its
 * near edge then another than the one drawn. The atoms are in the order `SLANTWISE_SMILES` writes them; places in bonds, made up.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import type { Model } from "../../store/types";

const k = NOMINAL_BOND_LENGTH;

/** The compound drawn, its atoms in the drawings' order. */
export const SLANTWISE_SMILES = "CC(C)O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O";

/** Each drawing's atoms: element, place. */
export const SLANTWISE: Record<"a chair seen from high above" | "a Haworth ring seen slantwise", [string, number, number][]> = {
  "a chair seen from high above": [
    ["C", 1.45, 1.8],
    ["C", 2.16, 1.09],
    ["C", 3.13, 1.35],
    ["O", 1.9, 0.12],
    ["C", 0.96, -0.13],
    ["O", 0.48, 0.66],
    ["C", -0.48, 0.4],
    ["C", -0.95, 1.18],
    ["O", -0.47, 2.06],
    ["C", -0.96, 0.13],
    ["O", -1.9, -0.12],
    ["C", -0.48, -0.66],
    ["O", -1.13, -1.04],
    ["C", 0.48, -0.4],
    ["O", 0.95, -1.18],
  ],
  "a Haworth ring seen slantwise": [
    ["C", 0.07, 2.49],
    ["C", 0.07, 1.49],
    ["C", -0.79, 0.99],
    ["O", 0.94, 0.99],
    ["C", 0.94, 0.22],
    ["O", 0.17, 0.63],
    ["C", -0.77, 0.41],
    ["C", -0.77, 1.18],
    ["O", -1.63, 1.68],
    ["C", -0.94, -0.22],
    ["O", -0.94, -0.99],
    ["C", -0.17, -0.63],
    ["O", -0.17, 0.13],
    ["C", 0.77, -0.41],
    ["O", 0.77, -1.18],
  ],
};
export type Slantwise = keyof typeof SLANTWISE;

/** The bonds of both, by their atoms' places in the lists above: the aglycone's, then round the ring from C1, each group after its atom. */
const BONDS: [number, number][] = [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [6, 9], [9, 10], [9, 11], [11, 12], [11, 13], [13, 14], [13, 4]];

/** The drawing `name` on the page, its first atom at `from` and its others next to it in order, then its bonds; `side` -1, seen in a mirror (the other hand of it); moved along by `x`. */
export function slantwise(name: Slantwise, from = 1, side: 1 | -1 = 1, x = 0): Model {
  const atoms = SLANTWISE[name];
  return {
    atoms: atoms.map(([el, px, py], i) => ({ id: from + i, x: x + side * px * k, y: py * k, r: 0.9, el })),
    bonds: BONDS.map(([a, b], i) => ({ id: from + atoms.length + i, a: from + a, b: from + b, order: 1, ...(a === 11 && b === 13 ? { display: "bold" as const } : {}) })),
  };
}
