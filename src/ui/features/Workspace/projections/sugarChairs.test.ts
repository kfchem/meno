import { describe, expect, it } from "vitest";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { layout2D, measureLaidOut, type Layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { chairFaults, GROUP_TURN } from "../../../../lib/layout/chairTurns";
import { notAsGiven } from "../../../../lib/layout/readBack";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { asSeen, shuffled } from "../../../../lib/layout/testdata/shuffled";
import type { Atom } from "../store/types";
import { chairDrawing, chairOf, placeHeld } from "./chair";

// Free sugars whose chairs are known laid out as level chairs (lib/layout/sugarChairs), through the layout with the workspace's first
// setting; and those that are not, flat, as with the style's "Flat" - each structure written here as its SMILES.

const CHAIRS = {
  "beta-D-glucopyranose": "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O",
  "alpha-D-glucopyranose": "OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O",
  "methyl beta-D-glucopyranoside": "OC[C@H]1O[C@@H](OC)[C@H](O)[C@@H](O)[C@@H]1O",
  "methyl alpha-D-glucopyranoside": "OC[C@H]1O[C@H](OC)[C@H](O)[C@@H](O)[C@@H]1O",
  "beta-D-galactopyranose": "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@H]1O",
  "N-acetyl-beta-D-glucosamine": "OC[C@H]1O[C@@H](O)[C@H](NC(C)=O)[C@@H](O)[C@@H]1O",
  "D-glucopyranose, C1 not given": "C([C@@H]1[C@H]([C@@H]([C@H](C(O1)O)O)O)O)O",
  lactose: "C([C@@H]1[C@@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](O[C@H]([C@@H]([C@H]2O)O)O)CO)O)O)O)O",
  cellobiose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O",
} as const;

const FLAT = {
  // (an axial group on C2 stands against the back of the ring, its label on the ring O's)
  "beta-D-mannopyranose": "OC[C@H]1O[C@@H](O)[C@@H](O)[C@@H](O)[C@@H]1O",
  // (a unit joined 1->6: where it is put is not yet a chair's)
  gentiobiose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)OC[C@@H]2[C@H]([C@@H]([C@H](C(O2)O)O)O)O)O)O)O)O",
  // (the link's axial bond and C2's OH of its unit meet however far each may turn)
  maltose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O",
  sucrose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@]2([C@H]([C@@H]([C@H](O2)CO)O)O)CO)O)O)O)O",
  "alpha-D-idopyranose": "OC[C@H]1O[C@H](O)[C@@H](O)[C@H](O)[C@H]1O",
  adenosine: "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N",
  erythromycin:
    "CC[C@@H]1[C@@]([C@@H]([C@H](C(=O)[C@@H](C[C@@]([C@@H]([C@H]([C@@H]([C@H](C(=O)O1)C)O[C@H]2C[C@@]([C@H]([C@@H](O2)C)O)(C)OC)C)O[C@H]3[C@@H]([C@H](C[C@H](O3)C)N(C)C)O)(C)O)C)C)O)(C)O",
  digitoxin:
    "C[C@]12CC[C@H](O[C@H]6C[C@H](O)[C@H](O[C@H]7C[C@H](O)[C@H](O[C@H]8C[C@H](O)[C@H](O)[C@@H](C)O8)[C@@H](C)O7)[C@@H](C)O6)C[C@H]1CC[C@@H]3[C@@H]2CC[C@@]4(C)[C@]3(O)CC[C@@H]4C5=CC(=O)OC5",
  vancomycin:
    "C[C@H]1[C@H]([C@@](C[C@@H](O1)O[C@@H]2[C@H]([C@@H]([C@H](O[C@H]2OC3=C4C=C5C=C3OC6=C(C=C(C=C6)[C@H]([C@H](C(=O)N[C@H](C(=O)N[C@H]5C(=O)N[C@@H]7C8=CC(=C(C=C8)O)C9=C(C=C(C=C9O)O)[C@H](NC(=O)[C@H]([C@@H](C1=CC(=C(O4)C=C1)Cl)O)NC7=O)C(=O)O)CC(=O)N)NC(=O)[C@@H](CC(C)C)NC)O)Cl)CO)O)O)(C)N)O",
  levoglucosan: "O2C[C@H]1O[C@@H]2[C@H](O)[C@@H](O)[C@@H]1O",
  "a known and a not-known free unit": "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@H](O)[C@@H](O)[C@H](O)[C@H]1O",
} as const;

/** A drawing's atoms as the page has them, by index: x, y, and the depth as `z`. */
const pageAtoms = (g: LayoutInput, out: Layout2D): Atom[] =>
  g.atoms.map((a, i) => ({ id: i, el: a.el, x: out.x[i], y: out.y[i], ...(out.depth[i] != null ? { z: out.depth[i]! } : {}) }) as Atom);

const flatOf = (g: LayoutInput) => layout2D({ ...g, sugarsFlat: true });

describe("a free sugar whose chairs are known, laid out", { timeout: 60_000 }, () => {
  it.each(Object.entries(CHAIRS))("%s: each unit a level chair, C1 at the right, the ring O at the back right", (_, smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const f = factsOf(g);
    const atoms = pageAtoms(g, out);
    for (const u of f.sugars.units) {
      const ring = u.atoms;
      expect(chairOf({ atoms }, ring)).not.toBeNull();
      expect(ring.every((a) => out.depth[a] != null)).toBe(true);
      // (no wedge on a ring bond or a bond to a ring's group)
      expect(out.wedges.filter((w) => ring.includes(w.from) || ring.includes(w.to))).toEqual([]);
      const xs = ring.map((a) => out.x[a]);
      const mx = xs.reduce((s, v) => s + v, 0) / 6;
      expect(out.x[u.c1]).toBeCloseTo(Math.max(...xs), 9);
      expect(out.x[ring[3]]).toBeCloseTo(Math.min(...xs), 9);
      expect(out.depth[u.o]!).toBeLessThan(out.depth[ring[1]]!);
      expect(out.depth[u.o]!).toBeLessThan(out.depth[ring[2]]!);
      expect(out.x[u.o]).toBeGreaterThan(mx);
    }
    expect(notAsGiven(g, out)).toEqual([]);
  });

  /**
   * Each group of a unit: its ring atom, its first atom, the place it stands on as the tools read it (`placeHeld`), and how far, in
   * degrees, its bond is turned from that place's direction (counter-clockwise positive).
   */
  const placesOf = (g: LayoutInput, out: Layout2D, unit: number) => {
    const f = factsOf(g);
    const u = f.sugars.units[unit];
    const atoms = pageAtoms(g, out);
    const found = chairOf({ atoms }, u.atoms)!;
    const d = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 1, length: found.scale });
    return u.atoms.flatMap((r) =>
      f.around[r]
        .filter((x) => !u.atoms.includes(x))
        .map((x) => {
          const k = found.index.get(r)!;
          const place = placeHeld(d, k, atoms[r], atoms[x]);
          const w = place ? Math.atan2(place.place.y - d.atoms[k].y, place.place.x - d.atoms[k].x) : NaN;
          const v = Math.atan2(out.y[x] - out.y[r], out.x[x] - out.x[r]);
          return { at: r, group: x, kind: place?.free.kind, turn: (Math.atan2(Math.sin(v - w), Math.cos(v - w)) * 180) / Math.PI };
        }),
    );
  };
  const ringOf = (g: LayoutInput, unit = 0) => factsOf(g).sugars.units[unit].atoms;

  it.each(Object.entries(CHAIRS))("%s: every group on its place, no label on a label or on a bond", (_, smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const f = factsOf(g);
    f.sugars.units.forEach((_, k) => {
      for (const p of placesOf(g, out, k)) {
        expect(p.kind).toBeDefined();
        expect(Math.abs(p.turn)).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
      }
    });
    const units = f.sugars.units.map((u) => u.atoms);
    expect(chairFaults({ x: out.x, y: out.y, el: g.atoms.map((a) => a.el), hs: g.atoms.map((a) => a.hs ?? 0), neighbours: f.around, L: 1, units })).toEqual([]);
  });

  it("beta-D-glucose: only the C3 and C4 hydroxyls turned, apart and alike; alpha-D-glucose: C1's axial OH and C2's OH too", () => {
    const turned = (smiles: string) => {
      const g = fromSmiles(smiles);
      const ring = ringOf(g);
      return new Map(placesOf(g, layout2D(g), 0).filter((p) => Math.abs(p.turn) > 1e-6).map((p) => [ring.indexOf(p.at), p]));
    };
    const beta = turned(CHAIRS["beta-D-glucopyranose"]);
    expect([...beta.keys()].sort()).toEqual([2, 3]);
    expect(beta.get(2)!.turn).toBeCloseTo(-beta.get(3)!.turn, 9);
    const alpha = turned(CHAIRS["alpha-D-glucopyranose"]);
    expect([...alpha.keys()].sort()).toEqual([0, 1, 2, 3]);
    expect(alpha.get(0)!.kind).toBe("axial");
    expect(alpha.get(0)!.turn).toBeCloseTo(-alpha.get(1)!.turn, 9);
    // (C1's OH, pointing down, turned away from C2 - to the right)
    expect(alpha.get(0)!.turn).toBeGreaterThan(0);
  });

  it.each(["lactose", "cellobiose"] as const)("%s: the link bent, 150 degrees at its O, C1-O rising 30 degrees, O-C4' level", (name) => {
    const g = fromSmiles(CHAIRS[name]);
    const out = layout2D(g);
    const s = factsOf(g).sugars;
    const [chain] = s.chains;
    const other = s.units[chain.units.find((k) => k !== chain.reducing)!];
    const c4 = s.units[chain.reducing].atoms[3];
    const o = factsOf(g).around[other.c1].find((x) => factsOf(g).around[c4].includes(x))!;
    const deg = (a: number, b: number) => (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;
    expect(deg(other.c1, o)).toBeCloseTo(30, 6);
    expect(deg(o, c4)).toBeCloseTo(0, 6);
  });

  it("lactose: the galactose's O4 on its axial place pointing up, the reducing glucose to the right", () => {
    const g = fromSmiles(CHAIRS.lactose);
    const out = layout2D(g);
    const s = factsOf(g).sugars;
    const [chain] = s.chains;
    const other = chain.units.find((k) => k !== chain.reducing)!;
    const c4 = s.units[other].atoms[3];
    const o4 = placesOf(g, out, other).filter((p) => p.at === c4);
    expect(o4.map((p) => p.kind)).toEqual(["axial"]);
    expect(out.y[o4[0].group]).toBeGreaterThan(out.y[c4]);
    const mean = (k: number) => s.units[k].atoms.reduce((sum, a) => sum + out.x[a], 0) / 6;
    expect(mean(chain.reducing)).toBeGreaterThan(mean(other));
  });

  it("D-glucose with C1 not given: C1's O equatorial, on a wavy bond", () => {
    const g = fromSmiles(CHAIRS["D-glucopyranose, C1 not given"]);
    const out = layout2D(g);
    const u = factsOf(g).sugars.units[0];
    const o1 = factsOf(g).around[u.c1].find((b) => !u.atoms.includes(b))!;
    expect(out.wavy).toEqual([[u.c1, o1]]);
  });

  it.each(Object.entries(CHAIRS))("%s: the same drawing in eight other orders", (_, smiles) => {
    const g = fromSmiles(smiles);
    const seen = asSeen(g, layout2D(g));
    for (let k = 1; k <= 8; k++) {
      const other = shuffled(g, k * 7919);
      expect(asSeen(other, layout2D(other)), `order ${k}`).toBe(seen);
    }
  });
});

describe("drawn flat", { timeout: 120_000 }, () => {
  it.each(Object.entries(FLAT))("%s: as with the sugars flat", (_, smiles) => {
    const g = fromSmiles(smiles);
    expect(layout2D(g)).toEqual(flatOf(g));
  });

  it.each(["beta-D-mannopyranose", "gentiobiose", "maltose"] as const)("%s: drawn flat with no fault - no atom or label overlapping, no bond crossing, no label on a label or a bond", (name) => {
    const g = fromSmiles(FLAT[name]);
    const out = layout2D(g);
    const f = factsOf(g);
    expect(f.sugars.units.flatMap((u) => u.atoms).filter((a) => out.depth[a] != null)).toEqual([]);
    const m = measureLaidOut(g, out);
    expect(m.overlaps + m.crossings + m.clashes).toBe(0);
    const units = f.sugars.units.map((u) => u.atoms);
    expect(chairFaults({ x: out.x, y: out.y, el: g.atoms.map((a) => a.el), hs: g.atoms.map((a) => a.hs ?? 0), neighbours: f.around, L: 1, units })).toEqual([]);
  });

  it.each(Object.entries({ ...CHAIRS, ...FLAT }))("%s, with the sugars flat: no unit in depth", (_, smiles) => {
    const g = fromSmiles(smiles);
    const out = flatOf(g);
    expect(factsOf(g).sugars.units.flatMap((u) => u.atoms).filter((a) => out.depth[a] != null)).toEqual([]);
  });
});
