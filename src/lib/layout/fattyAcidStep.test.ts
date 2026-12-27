/**
 * A fatty acid's chain lies level, a zigzag, with one step in it at each cis double bond and no bend anywhere else (docs/LAYOUT-2D.md,
 * *Chains*): past the double bond it runs along the line it ran along before, set over by the step. Known answers: the acids below, whose
 * cis double bonds lie where their names say, as such acids are drawn - the acid at the right, its C=O up.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { layout2D } from "./engine";
import { fromSmiles } from "./testdata/fromSmiles";

/** Each acid without its C(=O)O: its chain from the last carbon to C-2, its carbons with C-1, and its cis double bonds by their lower carbon. */
const ACIDS: [name: string, chain: string, carbons: number, cis: number[]][] = [
  ["oleic", "CCCCCCCC/C=C\\CCCCCCC", 18, [9]],
  ["elaidic", "CCCCCCCC/C=C/CCCCCCC", 18, []],
  ["cis-oct-5-enoic", "CC/C=C\\CCC", 8, [5]],
  ["hexadeca-9,12-dienoic", "CCC/C=C\\C/C=C\\CCCCCCC", 16, [9, 12]],
  ["myristoleic", "CCCC/C=C\\CCCCCCC", 14, [9]],
  ["palmitoleic", "CCCCCC/C=C\\CCCCCCC", 16, [9]],
  ["cis-vaccenic", "CCCCCC/C=C\\CCCCCCCCC", 18, [11]],
  ["petroselinic", "CCCCCCCCCCC/C=C\\CCCC", 18, [6]],
  ["gondoic", "CCCCCCCC/C=C\\CCCCCCCCC", 20, [11]],
  ["erucic", "CCCCCCCC/C=C\\CCCCCCCCCCC", 22, [13]],
  ["nervonic", "CCCCCCCC/C=C\\CCCCCCCCCCCCC", 24, [15]],
  ["rumenic", "CCCCCC/C=C/C=C\\CCCCCCC", 18, [9]],
  ["linoleic", "CCCCC/C=C\\C/C=C\\CCCCCCC", 18, [9, 12]],
];

describe("a fatty acid's cis double bond is one step in its straight chain", () => {
  it.each(ACIDS.flatMap(([name, chain, n, cis]) => [["acid", "O"], ["anion", "[O-]"], ["amide", "N"], ["methyl ester", "OC"]].map(([as, end]) => [`${name}, ${as}`, `${chain}C(=O)${end}`, n, cis] as const)))("%s", (_, smiles, n, cis) => {
    const { x, y } = layout2D(fromSmiles(smiles));
    // (C-k is the atom n - k; the bonds' length, as most are drawn)
    const at = (c: number) => ({ x: x[n - c], y: y[n - c] });
    const L = Math.hypot(at(3).x - at(2).x, at(3).y - at(2).y);
    // (the acid at the right - an amide on either side - its C=O up, and the chain running on to it all the way: never back)
    const way = smiles.endsWith("N") ? Math.sign(at(1).x - at(n).x) : 1;
    expect(y[n] - at(1).y).toBeGreaterThan(0.4 * L);
    for (let c = 1; c < n; c++) expect(way * (at(c).x - at(c + 1).x)).toBeGreaterThan(-1e-6);
    // (the parts between the double bonds, without the atoms of these: each on one level line)
    const cuts = [0, ...cis.flatMap((c) => [c, c + 1]), n + 1];
    const parts = Array.from({ length: cis.length + 1 }, (_, k) => Array.from({ length: cuts[2 * k + 1] - cuts[2 * k] - 1 }, (_, i) => at(cuts[2 * k] + 1 + i).y));
    for (const part of parts) expect(Math.max(...part) - Math.min(...part)).toBeLessThan(0.6 * L);
    // (one step from each to the next: the double bond and the bond beside it stand the line over by a bond and a half)
    const lines = parts.filter((p) => p.length > 1).map((p) => (Math.max(...p) + Math.min(...p)) / 2);
    if (cis.length === 1) expect(Math.abs(lines[1] - lines[0])).toBeCloseTo(1.5 * L, 2);
    // (two double bonds with one carbon between them step out and back: the chain runs on along its first line)
    if (cis.length === 2) expect(lines[1]).toBeCloseTo(lines[0], 2);
  }, measured(3000));

  it("a monoacylglycerol, more than its chain, is laid out as it was: one step, the glycerol straight down from the ester O", () => {
    const { x, y } = layout2D(fromSmiles("CCCCCCCC/C=C\\CCCCCCCC(=O)OCC(O)CO"));
    // (the tail 0 to 7, C=C 8 and 9, the part to C-2 10 to 16, C-1 17, the ester O 19, the glycerol's CH2, CH, OH, CH2, OH 20 to 24)
    for (const [from, to] of [[0, 7], [10, 16]]) expect(Math.max(...y.slice(from, to + 1)) - Math.min(...y.slice(from, to + 1))).toBeLessThan(0.6);
    expect(Math.abs(x[20] - x[19])).toBeLessThan(0.01);
    expect(y[20]).toBeLessThan(y[19]);
  }, measured(3000));
});
