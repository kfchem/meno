import { describe, expect, it } from "vitest";
import { chainRuns } from "../../../../lib/chem/biopolymer";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import type { Molecule3D } from "../store/types";
import { bandsDrawn, layersAtRest, layersTowards, type LayersShown } from "./layersShown";
import { solidOf } from "./molecule3d";

/** Two chains of three residues, an alpha carbon and a side chain's one atom each, 40 Å apart. */
const entry = (chainsDrawn?: Molecule3D["chainsDrawn"]): Molecule3D => {
  const places = [0, 1].flatMap((c) => [0, 1, 2].flatMap((k) => [0, 1.5].map((y) => ({ el: "C", x: 3.8 * k, y: 40 * c + y, z: 0 }))));
  return {
    id: 1,
    atoms: places,
    bonds: [],
    at: { x: 0, y: 0 },
    biopolymer: {
      names: places.map((_, i) => (i % 2 ? "CB" : "CA")),
      residueOf: places.map((_, i) => i >> 1),
      residues: places.flatMap((_, i) => (i % 2 ? [] : [{ name: "ALA", chain: i < 6 ? "A" : "B", seq: (i >> 1) + 1, iCode: "", standard: true }])),
      structure: Array(6).fill(null),
    },
    ...(chainsDrawn ? { chainsDrawn } : {}),
  };
};
const RUNS = (m: Molecule3D) => chainRuns(m.biopolymer!, m.atoms);
const rest = (chainsDrawn?: Molecule3D["chainsDrawn"]) => {
  const m = entry(chainsDrawn);
  return layersAtRest(solidOf(m, STYLE_3D), RUNS(m), 6);
};

describe("what is drawn of a molecule's atoms and ribbons, on its way", () => {
  it("is at rest what its looks draw: each atom left out or not, each run's ribbon full or none", () => {
    const at = rest();
    expect([...at.left.primary]).toEqual(Array(12).fill(1));
    expect([...at.left.secondary]).toEqual(Array(12).fill(0));
    expect([...at.runs.primary]).toEqual([1, 1]);
    expect([...at.runs.secondary]).toEqual([0, 0]);
    // (an alpha carbon is seen, on the ribbon; a side chain is not)
    expect([...at.unseen.primary]).toEqual([0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1]);
    const some = rest({ primary: { chains: [{ chain: "B", ribbon: false }], residues: { shown: [1] } } });
    expect([...some.runs.primary]).toEqual([1, 0]);
    expect([...some.through.primary]).toEqual([0, 1, 0, 0, 0, 0]);
    expect([...some.left.primary].slice(0, 6)).toEqual([1, 1, 0, 0, 1, 1]);
  });

  it("goes a share of the way at each step, and is there itself at the end - at once, where its atoms are others", () => {
    const [from, to] = [rest(), rest({ primary: { residues: { shown: [1] } } })];
    const half = layersTowards(from, to, 0.5);
    expect(half.left.primary[2]).toBe(0.5);
    expect(half.left.primary[0]).toBe(1);
    expect(half.through.primary[1]).toBe(0.5);
    let now: LayersShown = from;
    let steps = 0;
    let before = 1;
    while (now !== to && steps < 100) {
      now = layersTowards(now, to, 0.2);
      expect(now.left.primary[2]).toBeLessThan(before);
      before = now.left.primary[2];
      steps++;
    }
    // (1 to 0.002 at a fifth a step: 28 of them)
    expect(steps).toBe(28);
    expect(layersTowards(to, to, 0.2)).toBe(to);
    const other: LayersShown = { ...to, left: { primary: new Float32Array(3), secondary: new Float32Array(3) } };
    expect(layersTowards(from, other, 0.2)).toBe(other);
  });

  it("draws each run's ribbon as much as the look, or the mix of the two, has it", () => {
    const m = entry({ primary: { chains: [{ chain: "B", ribbon: false }], residues: { shown: [1] } }, secondary: { ribbon: true } });
    const at = layersAtRest(solidOf(m, STYLE_3D), RUNS(m), 6);
    expect([...bandsDrawn(at, RUNS(m), 0).sizes]).toEqual([1, 0]);
    expect([...bandsDrawn(at, RUNS(m), 1).sizes]).toEqual([1, 1]);
    expect([...bandsDrawn(at, RUNS(m), 0.25).sizes]).toEqual([1, 0.25]);
    // through residue 2's atom in the one look, past it in the other
    expect([...bandsDrawn(at, RUNS(m), 0).through!]).toEqual([0, 1, 0, 0, 0, 0]);
    expect([...bandsDrawn(at, RUNS(m), 0.25).through!]).toEqual([0, 0.75, 0, 0, 0, 0]);
    // the ribbon of one look alone goes away as it stands: through the atom until it is gone
    const alone = entry({ primary: { residues: { shown: [1] } } });
    const going = bandsDrawn(layersAtRest(solidOf(alone, STYLE_3D), RUNS(alone), 6), RUNS(alone), 0.75);
    expect([...going.sizes]).toEqual([0.25, 0.25]);
    expect(going.through![1]).toBe(1);
    expect(bandsDrawn(rest(), RUNS(entry()), 0.5).through).toBeNull();
  });
});
