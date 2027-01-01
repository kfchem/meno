import { describe, expect, it } from "vitest";
import benchmark from "../../../../../scripts/layout/molecules.json";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { measured } from "../../../../testing/timeouts";
import { chairDrawing, chairOf, chairsIn, depthRings } from "./chair";
import { chairExtension, projectionBond, projectionDrop } from "./extend";
import { isProjection } from "./projection";
import { chairOffered, projectionOffered } from "./ringMenu";
import { bridgedRing, projectionsIn } from "./rings";

// Tetrodotoxin as Clean-up draws it: the carbocycle of its cage lies on the chair's picture, its near and far in the picture's order. It is
// a chair to the places a new bond is given; its menu, and 3D, are as for any cage: Clean-up draws it in perspective either way. Atoms by id: the SMILES's atom k is id k + 1.

const TETRODOTOXIN = "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O";

/** Ring atoms as a set, written in order of id. */
const ids = (ring: readonly number[]) => [...ring].sort((p, q) => p - q);

/** The ends a bond dragged out of atom `id` takes, the pointer in each of eight directions round it: each end once, and each name it is given once. */
function dragged(m: Model, id: number) {
  const here = m.atoms.find((a) => a.id === id)!;
  const ends = Array.from({ length: 8 }, (_, k) => chairExtension(m, id, { x: here.x + Math.cos((k * Math.PI) / 4), y: here.y + Math.sin((k * Math.PI) / 4) }));
  return {
    ends: [...new Set(ends.map((e) => (e ? `${e.end.x.toFixed(6)},${e.end.y.toFixed(6)}` : "none")))],
    names: [...new Set(ends.flatMap((e) => (e?.name ? [e.name] : [])))].sort(),
  };
}

describe("tetrodotoxin's chair face, a chair to the tools", () => {
  const ttx = drawnFromSmiles(TETRODOTOXIN);
  const all = new Set(ttx.atoms.map((a) => a.id));
  const FACE = [2, 3, 4, 9, 10, 11];

  it("is found as a chair and a ring of a bridged system, and the structure holds no projection to lay out flat", () => {
    expect(depthRings(ttx).filter((r) => chairOf(ttx, r)).map(ids)).toEqual([FACE]);
    expect(chairsIn(ttx, all).map(ids)).toEqual([FACE]);
    expect(isProjection(ttx, all)).toBe(false);
    const found = projectionsIn(ttx);
    expect(found.map((f) => [f.kind, ids(f.ring), f.bridged])).toEqual([["chair", FACE, true]]);
    expect(bridgedRing(ttx, found[0].ring)).toBe(true);
  }, measured(1300));

  it("offers neither Draw flat, nor a ring flip, nor a chair to fuse, nor Draw as chair in the menu of any of its atoms and bonds", () => {
    for (const id of FACE) {
      expect(projectionOffered(ttx, { kind: "atom", id, at: id })).toBeNull();
      expect(chairOffered(ttx, { kind: "atom", id, at: id })).toBeNull();
    }
    for (const b of ttx.bonds.filter((b) => FACE.includes(b.a) && FACE.includes(b.b))) {
      expect(projectionOffered(ttx, { kind: "bond", id: b.id, at: b.a })).toBeNull();
      expect(chairOffered(ttx, { kind: "bond", id: b.id, at: b.a })).toBeNull();
    }
  }, measured(1300));

  it("gives a new bond the one place left at an atom with a hydrogen, wherever the pointer is, equatorial where every six-ring through it is a chair it is that to; a full atom none", () => {
    // (C-2 and C-9 carry four atoms; C-3, C-4, C-10 and C-11 three and a hydrogen. The cage is a dioxaadamantane's: C-3 and C-11 are two of its
    //  CHs, their fourth place equatorial to all three chairs, as adamantane's; C-10, one of its two-bonded corners, has its place axial to
    //  one chair and equatorial to the other; C-4 is in the guanidine's flat ring as well)
    for (const id of [2, 9]) {
      expect(projectionBond(ttx, id)).toBe("full");
      expect(dragged(ttx, id)).toEqual({ ends: ["none"], names: [] });
    }
    for (const id of [3, 4, 10, 11]) {
      const placed = projectionBond(ttx, id);
      expect(typeof placed).toBe("object");
      const p = placed as { x: number; y: number };
      expect(dragged(ttx, id)).toEqual({ ends: [`${p.x.toFixed(6)},${p.y.toFixed(6)}`], names: id === 3 || id === 11 ? ["equatorial"] : [] });
    }
  }, measured(1300));

  it("lets a group dragged off a ring atom rest only at a place no bond of the cage holds, wherever it is let go, or change places with another group", () => {
    // (a group of one atom on an atom of the face: an OH)
    const groups = FACE.flatMap((id) =>
      ttx.bonds.flatMap((b) => {
        const g = b.a === id ? b.b : b.b === id ? b.a : null;
        return g != null && !FACE.includes(g) && ttx.bonds.filter((c) => c.a === g || c.b === g).length === 1 ? [{ id, g }] : [];
      }),
    );
    expect(groups.length).toBeGreaterThan(0);
    for (const { id, g } of groups) {
      const here = ttx.atoms.find((a) => a.id === id)!;
      const rests = Array.from({ length: 8 }, (_, k) => projectionDrop(ttx, g, { x: here.x + Math.cos((k * Math.PI) / 4), y: here.y + Math.sin((k * Math.PI) / 4) }));
      // (let go where no other group stands, it rests at a place; where one stands, the two change places - no atom of the cage moved)
      const ends = new Set(rests.flatMap((r) => (r && !r.swap ? [`${r.to.x.toFixed(6)},${r.to.y.toFixed(6)}`] : [])));
      // (two places, less the one a bond of the cage or another group holds at an atom of four)
      const bonds = ttx.bonds.filter((b) => b.a === id || b.b === id).length;
      expect(ends.size, `group ${g} on ${id}`).toBe(bonds === 4 ? 1 : 2);
      for (const r of rests) for (const moved of r?.swap?.keys() ?? []) expect(ttx.bonds.filter((b) => b.a === moved || b.b === moved).length <= 2 && !FACE.includes(moved)).toBe(true);
    }
  }, measured(1300));

  it("is no conformation chosen: 3D says nothing of one for it, as it does for a chair of the tool's", () => {
    // (3D's notice is raised where the structure holds a projection)
    expect(isProjection(ttx, all)).toBe(false);
    const d = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
    expect(isProjection({ atoms: d.atoms, bonds: d.bonds }, new Set(d.ring))).toBe(true);
  }, measured(1300));
});

describe("other rings of bridged systems that Clean-up draws on a chair's picture", () => {
  const smilesOf = (name: string) => (benchmark.molecules as { name: string; smiles: string }[]).find((m) => m.name === name)!.smiles;

  it("adamantane: one face a chair to new bonds, its menu none of the three entries, two places at each CH2 of it, unnamed, and one at each bridgehead, equatorial", () => {
    const m = drawnFromSmiles(smilesOf("Adamantane"));
    const found = projectionsIn(m);
    expect(found.map((f) => [f.kind, f.ring.length, f.bridged])).toEqual([["chair", 6, true]]);
    for (const id of found[0].ring) {
      expect(projectionOffered(m, { kind: "atom", id, at: id })).toBeNull();
      const bonds = m.bonds.filter((b) => b.a === id || b.b === id).length;
      expect(dragged(m, id).ends, `atom ${id}`).toHaveLength(bonds === 2 ? 2 : 1);
      expect(dragged(m, id).names).toEqual(bonds === 2 ? [] : ["equatorial"]);
    }
  }, measured(1300));

  it("cocaine: the six-ring of its tropane a chair to new bonds, its menu none of the three entries, the places named where it is the atom's only six-ring", () => {
    const m = drawnFromSmiles(smilesOf("Cocaine"));
    const found = projectionsIn(m);
    expect(found.map((f) => [f.kind, f.ring.length, f.bridged])).toEqual([["chair", 6, true]]);
    for (const id of found[0].ring) {
      expect(dragged(m, id).names.length).toBeGreaterThan(0);
      expect(projectionOffered(m, { kind: "atom", id, at: id })).toBeNull();
    }
  }, measured(1300));
});
