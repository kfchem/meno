import { describe, expect, it } from "vitest";
import { layout2D, type Layout2D } from "./engine";
import { key, perceive, type LayoutInput } from "./perceive";
import { misreadCentres, notAsGiven } from "./readBack";
import { placeStereo } from "./stereo";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import diastereomers from "./testdata/diastereomers.json";

// A bridgehead of rings drawn flat with a bridge across them, with no H and no group out of the rings, marked on its bond into the
// bridge: a wedge for a bridge in front, hashes for one behind (docs/LAYOUT-2D.md, section 6; IUPAC 2006 ST-1.3.3).
// Atoms by their index in the SMILES. Morphine: 1 the N, 2 C16, 3 C15, 4 C13, 5 C14, 6 C9, 9 C12 (aromatic), 16 C5, 17 C6, 20 its O.
const MORPHINE = "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)O)O[C@H]3[C@H](C=C4)O";
// (its aromatic OH a methyl ether: the atoms before it numbered alike, its ring O and what follows one on)
const CODEINE = "CN1CC[C@]23[C@@H]4[C@H]1CC5=C2C(=C(C=C5)OC)O[C@H]3[C@H](C=C4)O";
// (morphine's mirror image: every centre the other way)
const ENT_MORPHINE = "CN1CC[C@@]23[C@H]4[C@@H]1CC5=C2C(=C(C=C5)O)O[C@@H]3[C@@H](C=C4)O";

const marks = (d: Layout2D, c: number) => d.wedges.filter((w) => w.from === c || w.to === c);
/** The drawing as Meno reads it: with its depth, and with every depth taken as none (0). */
const readsAsGiven = (input: LayoutInput, d: Layout2D) => {
  const flat = { ...d, depth: d.depth.map((z) => (z == null ? null : 0)) };
  expect(misreadCentres(input, d)).toEqual([]);
  expect(notAsGiven(input, d)).toEqual([]);
  expect(misreadCentres(input, flat)).toEqual([]);
  expect(notAsGiven(input, flat)).toEqual([]);
};

describe("a bridgehead's wedge on its bond into the bridge", () => {
  it("morphine: C13's wedge solid on C13-C15, into the bridge drawn in front; C9, C14, C5 and C6 marked on their H and O", () => {
    const input = fromSmiles(MORPHINE);
    const d = layout2D(input);
    // (the piperidine's ethano bridge N-C16-C15 across the flat rings, in front of them)
    for (const a of [1, 2, 3]) expect(d.depth[a]).toBe(1);
    for (const a of [4, 5, 6, 9, 16, 17]) expect(d.depth[a]).toBe(0);
    expect(d.solid.some(Boolean)).toBe(false);
    expect(marks(d, 4)).toEqual([{ from: 4, to: 3, stereo: "up" }]);
    expect(d.wedges).toContainEqual({ from: 6, to: -1, stereo: "down" });
    expect(d.wedges).toContainEqual({ from: 5, to: -1, stereo: "up" });
    expect(d.wedges).toContainEqual({ from: 16, to: -1, stereo: "up" });
    expect(d.wedges).toContainEqual({ from: 17, to: 20, stereo: "down" });
    readsAsGiven(input, d);
  }, measured(4000));

  it("codeine: the same at its C13", () => {
    const input = fromSmiles(CODEINE);
    const d = layout2D(input);
    for (const a of [1, 2, 3]) expect(d.depth[a]).toBe(1);
    expect(marks(d, 4)).toEqual([{ from: 4, to: 3, stereo: "up" }]);
    expect(d.wedges).toContainEqual({ from: 6, to: -1, stereo: "down" });
    readsAsGiven(input, d);
  }, measured(4000));

  it("a bridge drawn behind: morphine's mirror image, C13 hashed on C13-C15, C9 still on its H", () => {
    const input = fromSmiles(ENT_MORPHINE);
    const d = layout2D(input);
    for (const a of [1, 2, 3]) expect(d.depth[a]).toBe(-1);
    expect(marks(d, 4)).toEqual([{ from: 4, to: 3, stereo: "down" }]);
    expect(d.wedges).toContainEqual({ from: 6, to: -1, stereo: "up" });
    readsAsGiven(input, d);
  }, measured(4000));

  // Where the choice is made: morphine's drawing handed to the chooser with the bridge it is told of. At C13 its bonds run at 0
  // degrees (to C15), 30 (C14), 150 (C12) and 270 (C5): C12 has a third of a turn on either side, C15 a twelfth on one.
  describe("the chooser, told which atoms are a bridge", () => {
    const input = fromSmiles(MORPHINE);
    const d = layout2D(input);
    const mol = perceive(input);
    const pos = new Map(d.x.map((x, i) => [i, { x, y: d.y[i] }]));
    const tetra = new Map([[4, input.atoms[4].tetra!]]);
    const flatRings = (bridge: Record<number, number>) => new Map(mol.systems[mol.systemOf[4]].atoms.map((a) => [a, bridge[a] ?? 0]));

    it("told of the bridge in front, a solid wedge on the bond into it", () => {
      const told = placeStereo(mol, pos, tetra, undefined, undefined, flatRings({ 1: 1, 2: 1, 3: 1 }));
      expect(told.wedges).toEqual([{ from: 4, to: 3, stereo: "up" }]);
    });

    it("two bonds into bridges alike: the one with more room on its narrower side", () => {
      const told = placeStereo(mol, pos, tetra, undefined, undefined, flatRings({ 1: 1, 2: 1, 3: 1, 9: 1 }));
      expect(told.wedges).toEqual([{ from: 4, to: 9, stereo: "up" }]);
    });

    it("never the mark that does not say the side the bridge is on: hashes into a bridge in front read otherwise, so not taken", () => {
      // (C12 told it is behind: hashes there would give the other configuration, so the bond into the bridge in front takes it)
      const told = placeStereo(mol, pos, tetra, undefined, undefined, flatRings({ 1: 1, 2: 1, 3: 1, 9: -1 }));
      expect(told.wedges).toEqual([{ from: 4, to: 3, stereo: "up" }]);
    });

    it("not on a bond into a bridge whose first atom is a stereocentre too", () => {
      // (C5, a centre, told it is a bridge: its bond keeps the place a bond between two centres has)
      const both = new Map([...tetra, [16, input.atoms[16].tetra!]]);
      const told = placeStereo(mol, pos, both, undefined, undefined, flatRings({ 16: 1 }));
      expect(told.wedges.some((w) => (w.from === 4 && w.to === 16) || (w.from === 16 && w.to === 4))).toBe(false);
    });
  });

  // The lists' molecules drawn flat with a bridge across their rings, and each of their diastereomers so drawn: every bridgehead with no H
  // and no bond out of the rings, whose bridge's first atom is no stereocentre, marked on its bond into the bridge, the side it
  // is drawn on; every centre read as given, with the depth and flat.
  const bridged = ["Morphine", "Codeine", "Artemisinin", "Huperzine A", "Picrotoxinin", "Gibberellic acid"];
  const listed = [...benchmark.molecules, ...heldout.molecules, ...diastereomers.molecules].filter((m) => bridged.some((b) => m.name === b || m.name.startsWith(`${b},`)));
  it.each(listed.map((m) => [m.name, m.smiles] as const))("%s", (_name, smiles) => {
    const input = fromSmiles(smiles);
    const d = layout2D(input);
    const mol = perceive(input);
    // (a diastereomer the layout draws as a solid instead - picrotoxinin's with its atom 3 inverted - read with its depth only)
    if (d.solid.some(Boolean)) return void expect(misreadCentres(input, d)).toEqual([]);
    expect(d.depth.some((z) => z != null && z !== 0)).toBe(true);
    input.atoms.forEach((a, c) => {
      if (!a.tetra || a.tetra.neighbours.includes(-1) || d.depth[c] == null) return;
      if (mol.neighbours[c].some((n) => !mol.ringBonds.has(key(c, n)))) return;
      const into = mol.neighbours[c].filter((n) => !input.atoms[n].tetra && d.depth[n] != null && d.depth[n] !== d.depth[c] && mol.systemOf[n] === mol.systemOf[c]);
      if (!into.length) return;
      const [mark, ...more] = marks(d, c);
      expect(more).toEqual([]);
      expect(into).toContain(mark.to);
      expect(mark).toEqual({ from: c, to: mark.to, stereo: d.depth[mark.to]! > d.depth[c]! ? "up" : "down" });
    });
    readsAsGiven(input, d);
  }, measured(8000));
});
