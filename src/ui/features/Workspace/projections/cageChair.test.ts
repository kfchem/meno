import { describe, expect, it } from "vitest";
import molecules from "../../../../../scripts/layout/molecules.json";
import { KIN } from "../../../../lib/layout/testdata/kin";
import { recognisedSaid } from "../../../../lib/chem/perception/projection/depth";
import { drawnAsChair } from "../../../../lib/chem/perception/projection/recognise";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import { cageViews } from "../../../../lib/layout/recognised";
import { measured } from "../../../../testing/timeouts";
import { drawingOf } from "../chem/drawing";
import { stereoOf } from "../chem/engineLayout";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairDrawing, chairOf, chairsIn, depthRings } from "./chair";
import { flipOf } from "./flip";
import { chairFromFlat } from "./fromFlat";
import { isProjection } from "./projection";

// What main does with a cage's ring that lies on the chair tool's picture, and what *Draw as chair* offers on a flat ring: recorded as it
// is, before Clean-up and the tools change. Atoms by id: the SMILES's atom k is id k + 1.

const smilesOf = (name: string) => [...(molecules.molecules as { name: string; smiles: string }[]), ...KIN].find((m) => m.name === name)!.smiles;

/** Whether a ring's places, after a shift and one even scale (no turn), lie within 1e-4 of a bond on one of the pictures `chairOf` tries, its depths in that picture's order of near and far: which picture, or none. */
function onAPicture(model: Model, ring: readonly number[]): { form: 0 | 1; flip: boolean; sameDepths: boolean } | null {
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const mine = ring.map((id) => at.get(id)!);
  const middle = (ps: { x: number; y: number }[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });
  const rank = (zs: number[]) => zs.map((z) => zs.filter((w) => w < z - 1e-9).length).join(",");
  for (const form of [0, 1] as const)
    for (const flip of [false, true]) {
      const d = chairDrawing({ at: { x: 0, y: 0 }, form, flip, firstId: 1, firstBondId: 1, length: 1 });
      for (let turn = 0; turn < 6; turn++)
        for (const way of [1, -1]) {
          const theirs = mine.map((_, i) => d.atoms[(turn + way * i + 6) % 6]);
          const [m, t] = [middle(mine), middle(theirs)];
          const scale = mine.reduce((s, p, i) => s + (p.x - m.x) * (theirs[i].x - t.x) + (p.y - m.y) * (theirs[i].y - t.y), 0) / theirs.reduce((s, p) => s + (p.x - t.x) ** 2 + (p.y - t.y) ** 2, 0);
          const miss = Math.max(...mine.map((p, i) => Math.hypot(p.x - m.x - scale * (theirs[i].x - t.x), p.y - m.y - scale * (theirs[i].y - t.y)))) / scale;
          if (!(scale > 0) || miss > 1e-4 || rank(mine.map((p) => p.z!)) !== rank(theirs.map((p) => p.z!))) continue;
          const sameDepths = mine.every((p, i) => Math.abs(p.z! - scale * theirs[i].z!) < 1e-4 * scale);
          return { form, flip, sameDepths };
        }
    }
  return null;
}

/** A drawing with every depth taken off. */
const flat = (m: Model): Model => ({ atoms: m.atoms.map(({ z: _z, ...a }) => a), bonds: m.bonds });

/** Ring atoms as a set, written in order of id. */
const ids = (ring: readonly number[]) => [...ring].sort((p, q) => p - q);

describe("tetrodotoxin as Clean-up draws it: a ring of its cage on the chair tool's picture, as main reads it", () => {
  const ttx = drawnFromSmiles(smilesOf("Tetrodotoxin"));
  const all = new Set(ttx.atoms.map((a) => a.id));

  it("gives every heavy atom but the O of its CH2OH a depth, and draws two wedges, each on the bond out of the cage: at C5, on the ring fused on it and neither flat nor a chair, and at C14, on a ring that looks flat", () => {
    expect(ttx.atoms).toHaveLength(22);
    expect(ttx.atoms.filter((a) => a.z == null).map((a) => `${a.el}${a.id}`)).toEqual(["O22"]);
    expect(ttx.bonds.filter((b) => b.stereo).map(({ a, b, stereo, narrow }) => ({ a, b, stereo, narrow })).sort((p, q) => p.narrow! - q.narrow!)).toEqual([
      { a: 5, b: 20, stereo: "up", narrow: 5 },
      { a: 14, b: 15, stereo: "up", narrow: 14 },
    ]);
    for (const id of [5, 14]) expect(ttx.atoms.find((a) => a.id === id)!.stereoCentre).toBeUndefined();
  }, measured(1300));

  it("has one ring with depth that lies on the chair's picture, its near and far in the picture's order but its depths not the picture's", () => {
    const rings = depthRings(ttx);
    expect(rings).toHaveLength(5);
    const on = rings.filter((r) => onAPicture(ttx, r));
    // (atoms 2, 3, 4, 9, 10 and 11 by id, all carbon: the cage's carbocycle)
    expect(on.map(ids)).toEqual([[2, 3, 4, 9, 10, 11]]);
    expect(onAPicture(ttx, on[0])).toEqual({ form: 0, flip: false, sameDepths: false });
    // (a second ring has a chair's outline - the one through the ortho ester's O12 and O16 - but lies on no picture)
    const outlined = rings.filter((r) => drawnAsChair(r.map((id) => ttx.atoms.find((a) => a.id === id)!)));
    expect(outlined.map(ids)).toEqual([
      [2, 3, 4, 9, 10, 11],
      [2, 3, 11, 12, 13, 16],
    ]);
    expect(onAPicture(ttx, outlined[1])).toBeNull();
  }, measured(1300));

  it("is a chair to the tools on its one chair face: that ring alone is the tools' chair, the structure holds no projection, and there is no ring flip", () => {
    // (the cage's carbocycle, on the chair's picture with its near and far in the picture's order, is a chair to the tools)
    expect(depthRings(ttx).filter((r) => chairOf(ttx, r) != null).map(ids)).toEqual([[2, 3, 4, 9, 10, 11]]);
    expect(chairsIn(ttx, all).map(ids)).toEqual([[2, 3, 4, 9, 10, 11]]);
    // (and the structure holds no projection to lay out flat: Clean-up draws a cage in perspective either way)
    expect(isProjection(ttx, all)).toBe(false);
    // (and stays so: a ring of a bridged system cannot flip)
    expect(flipOf(ttx, all)).toBeNull();
  }, measured(1300));

  it("with every depth taken off, reads each of its centres as unread but the two with a wedge, and none as the other configuration, and says nothing of its rings", () => {
    const off = flat(ttx);
    const differences = compared(stereoOf(ttx), stereoOf(off));
    expect(stereoOf(ttx).centres.size).toBe(9);
    expect(differences.filter((d) => d.how === "opened")).toHaveLength(7);
    expect([...stereoOf(off).centres.keys()].sort((p, q) => p - q)).toEqual([5, 14]);
    expect(differences.filter((d) => d.how !== "opened")).toEqual([]);
    const d = drawingOf(off);
    expect(recognisedSaid(d.atoms, d.bonds, cageViews).size).toBe(0);
  }, measured(1300));
});

describe("Draw as chair on a flat ring, as main offers it", () => {
  /** What *Draw as chair* gives on the ring through atom `id`: a chair, a line why not, or nothing. */
  const offered = (name: string, id: number) => {
    const made = chairFromFlat(drawnFromSmiles(smilesOf(name)), id);
    return made == null ? "nothing" : "refused" in made ? "refused" : "chair";
  };

  it("draws flat methyl beta-D-glucopyranoside and flat cyclohexanol as chairs, from any ring atom", () => {
    // (the ring: C3, O4, C5, C8, C10, C12)
    for (const id of [3, 4, 5, 8, 10, 12]) expect(offered("methyl beta-D-glucopyranoside", id)).toBe("chair");
    for (const id of [2, 3, 4, 5, 6, 7]) expect(offered("cyclohexanol", id)).toBe("chair");
  });

  it("offers nothing on trans-decalin: a fused ring is not offered", () => {
    for (let id = 1; id <= 10; id++) expect(offered("trans-decalin", id)).toBe("nothing");
  });
});
