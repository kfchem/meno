/**
 * The Universal Force Field against the geometries its authors calculated with it: C. J. Casewit, K. S. Colwell, A. K. Rappe, J. Am. Chem.
 * Soc. 1992, 114, 10035-10046, tables I and III (organic molecules), and 10046-10053, table III (S=O of order 3). Theirs are what the
 * field gives, not what is measured: pyridine's C-N-C is 116.9 in fact.
 */
import { expect, it } from "vitest";
import { structureOf, plainReference } from "../../conformers3d/plainGeometry.fixtures";
import { readyFor, tryAt } from "../../conformers3d/tries";
import { angleAt, between, made } from "../places.fixtures";
import { settled } from "../settle";
import { uff } from "./index";

/** The lowest of a few tries from places drawn by distances. */
function lowestOf(smiles: string): Float64Array {
  const structure = structureOf(smiles);
  const [field, ready] = [made(uff(structure)), readyFor(structure, plainReference(structure))];
  if ("refused" in ready) throw new Error("no places");
  const ends = Array.from({ length: 4 }, (_, k) => tryAt(ready, 1, 0, k).places).flatMap((x) => {
    const end = x && settled(field.energy, Float64Array.from(x));
    return end && !("refused" in end) ? [end] : [];
  });
  return ends.reduce((low, end) => (end.energy < low.energy ? end : low)).places;
}

it.each<[string, string, [number, number, number][], [number, number, number, number][]]>([
  ["isobutane", "CC(C)C", [[0, 1, 1.532]], [[0, 1, 2, 110.6]]],
  ["cyclohexane", "C1CCCCC1", [[0, 1, 1.534]], [[0, 1, 2, 110.5]]],
  ["hexamethylethane", "CC(C)(C)C(C)(C)C", [[1, 4, 1.606], [0, 1, 1.552]], [[0, 1, 4, 111.8]]],
  ["norbornane", "C1CC2CCC1C2", [[2, 1, 1.539], [2, 6, 1.511], [0, 1, 1.538]], [[2, 1, 0, 102.7], [1, 2, 3, 108.6], [1, 2, 6, 101.8], [2, 6, 5, 94.4]]],
  ["pyridine", "n1ccccc1", [[0, 1, 1.361], [1, 2, 1.398], [2, 3, 1.397]], [[1, 0, 5, 121.6], [2, 1, 0, 120], [1, 2, 3, 119.3], [2, 3, 4, 119.8]]],
  ["pyrazine", "n1ccncc1", [[0, 1, 1.359], [1, 2, 1.397]], [[1, 0, 5, 121.1], [0, 1, 2, 119.4]]],
  ["pyrrole", "[nH]1cccc1", [[0, 1, 1.345], [1, 2, 1.38], [2, 3, 1.381]], [[1, 0, 4, 107.1], [0, 1, 2, 110], [1, 2, 3, 106.5]]],
  ["propionitrile", "CCC#N", [[2, 3, 1.157], [1, 2, 1.467], [0, 1, 1.523]], [[0, 1, 2, 110.5]]],
  ["acetamide", "CC(N)=O", [[0, 1, 1.497], [1, 3, 1.219], [1, 2, 1.364]], [[2, 1, 3, 119.8], [0, 1, 3, 119.4], [0, 1, 2, 120.9]]],
  ["nitromethane", "C[N+](=O)[O-]", [[0, 1, 1.455], [1, 2, 1.3], [1, 3, 1.3]], []],
  ["thionyl chloride", "ClS(=O)Cl", [[1, 2, 1.431], [0, 1, 2.087]], [[0, 1, 3, 103.2], [0, 1, 2, 103.2]]],
  ["dimethyl sulfone", "CS(=O)(=O)C", [[1, 2, 1.413], [0, 1, 1.779]], [[0, 1, 4, 109.5], [2, 1, 3, 109.4]]],
])("%s has the lengths and angles its authors calculated", (_, smiles, lengths, angles) => {
  const x = lowestOf(smiles);
  for (const [i, j, d] of lengths) expect(Math.abs(between(x, i, j) - d), `${i}-${j}`).toBeLessThan(0.004);
  for (const [i, j, k, a] of angles) expect(Math.abs(angleAt(x, i, j, k) - a), `${i}-${j}-${k}`).toBeLessThan(1);
});
