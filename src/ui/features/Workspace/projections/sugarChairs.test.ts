import { describe, expect, it } from "vitest";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { layout2D, measureLaidOut, type Layout2D, type LayoutInput } from "../../../../lib/layout/engine";
import { chairFaults, GROUP_TURN, PAIR_OPENING } from "../../../../lib/layout/chairTurns";
import { notAsGiven } from "../../../../lib/layout/readBack";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { asSeen, shuffled } from "../../../../lib/layout/testdata/shuffled";
import { perceive } from "../../../../lib/layout/perceive";
import { linkAngle, sugarChairs, turnedOver } from "../../../../lib/layout/sugarChairs";
import type { Atom } from "../store/types";
import { chairDrawing, chairOf, placeHeld } from "./chair";

// Free sugars whose chairs are known laid out as level chairs (lib/layout/sugarChairs), through the layout with the workspace's first
// setting; and those that are not, flat, as with the style's "Flat" - each structure written here as its SMILES. A glycoside's chairs on
// its aglycone: ./glycosideChairs.test.ts.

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

/** Chains of two units whose links run between ring atoms; the pictures each unit is laid out in (`sugarChairs`). */
const CHAINS = {
  lactose: CHAIRS.lactose,
  cellobiose: CHAIRS.cellobiose,
  maltose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O",
} as const;

const FLAT = {
  // (an axial group on C2 stands against the back of the ring, its label on the ring O's)
  "beta-D-mannopyranose": "OC[C@H]1O[C@@H](O)[C@@H](O)[C@@H](O)[C@@H]1O",
  // (a unit joined 1->6: where it is put is not yet a chair's)
  gentiobiose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@@H](O1)OC[C@@H]2[C@H]([C@@H]([C@H](C(O2)O)O)O)O)O)O)O)O",
  // (the link's O upright at C1 beside the equatorial C2 OH: the two labels meet, and neither bond may leave its place that far)
  maltose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@@H]2[C@H](OC([C@@H]([C@H]2O)O)O)CO)O)O)O)O",
  sucrose: "C([C@@H]1[C@H]([C@@H]([C@H]([C@H](O1)O[C@]2([C@H]([C@@H]([C@H](O2)CO)O)O)CO)O)O)O)O",
  "alpha-D-idopyranose": "OC[C@H]1O[C@H](O)[C@@H](O)[C@H](O)[C@H]1O",
  adenosine: "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N",
  erythromycin:
    "CC[C@@H]1[C@@]([C@@H]([C@H](C(=O)[C@@H](C[C@@]([C@@H]([C@H]([C@@H]([C@H](C(=O)O1)C)O[C@H]2C[C@@]([C@H]([C@@H](O2)C)O)(C)OC)C)O[C@H]3[C@@H]([C@H](C[C@H](O3)C)N(C)C)O)(C)O)C)C)O)(C)O",
  vancomycin:
    "C[C@H]1[C@H]([C@@](C[C@@H](O1)O[C@@H]2[C@H]([C@@H]([C@H](O[C@H]2OC3=C4C=C5C=C3OC6=C(C=C(C=C6)[C@H]([C@H](C(=O)N[C@H](C(=O)N[C@H]5C(=O)N[C@@H]7C8=CC(=C(C=C8)O)C9=C(C=C(C=C9O)O)[C@H](NC(=O)[C@H]([C@@H](C1=CC(=C(O4)C=C1)Cl)O)NC7=O)C(=O)O)CC(=O)N)NC(=O)[C@@H](CC(C)C)NC)O)Cl)CO)O)O)(C)N)O",
  levoglucosan: "O2C[C@H]1O[C@@H]2[C@H](O)[C@@H](O)[C@@H]1O",
  "a known and a not-known free unit": "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O.OC[C@H]1O[C@H](O)[C@@H](O)[C@H](O)[C@H]1O",
} as const;

/** A drawing's atoms as the page has them, by index: x, y, and the depth as `z`. */
const pageAtoms = (g: LayoutInput, out: Layout2D): Atom[] =>
  g.atoms.map((a, i) => ({ id: i, el: a.el, x: out.x[i], y: out.y[i], ...(out.depth[i] != null ? { z: out.depth[i]! } : {}) }) as Atom);

const flatOf = (g: LayoutInput) => layout2D({ ...g, sugarsFlat: true });

/** The angle, in degrees, at atom `at` of a drawing between its bonds to `a` and `b`. */
const angleAt = (out: Layout2D, at: number, a: number, b: number) => {
  const d = Math.abs(Math.atan2(out.y[a] - out.y[at], out.x[a] - out.x[at]) - Math.atan2(out.y[b] - out.y[at], out.x[b] - out.x[at])) * (180 / Math.PI);
  return d > 180 ? 360 - d : d;
};

describe("a free sugar whose chairs are known, laid out", { timeout: 60_000 }, () => {
  it.each(Object.entries(CHAIRS))("%s: each unit a level chair, C1 at the right, the ring O at the back right - at the front right on the unit further out of a beta(1->4) link, turned over", (_, smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const f = factsOf(g);
    const atoms = pageAtoms(g, out);
    const over = new Set(f.sugars.chains.flatMap((c) => c.links.map((l) => l.from)));
    for (const [k, u] of f.sugars.units.entries()) {
      const ring = u.atoms;
      expect(chairOf({ atoms }, ring)).not.toBeNull();
      expect(ring.every((a) => out.depth[a] != null)).toBe(true);
      // (no wedge on a ring bond or a bond to a ring's group)
      expect(out.wedges.filter((w) => ring.includes(w.from) || ring.includes(w.to))).toEqual([]);
      const xs = ring.map((a) => out.x[a]);
      const mx = xs.reduce((s, v) => s + v, 0) / 6;
      expect(out.x[u.c1]).toBeCloseTo(Math.max(...xs), 9);
      expect(out.x[ring[3]]).toBeCloseTo(Math.min(...xs), 9);
      const z = over.has(k) ? -1 : 1;
      expect(z * out.depth[u.o]!).toBeLessThan(z * out.depth[ring[1]]!);
      expect(z * out.depth[u.o]!).toBeLessThan(z * out.depth[ring[2]]!);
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

  // (the groups turned clear of a label, by unit and by their ring atoms' places in the ring - C1 first, the ring O last: every other
  //  bond from a ring atom exactly on its place)
  const TURNED: Record<keyof typeof CHAIRS, number[][]> = {
    "beta-D-glucopyranose": [[2, 3]],
    "alpha-D-glucopyranose": [[0, 1, 2, 3]],
    "methyl beta-D-glucopyranoside": [[2, 3]],
    "methyl alpha-D-glucopyranoside": [[0, 1, 2, 3]],
    "beta-D-galactopyranose": [[3, 4]],
    "N-acetyl-beta-D-glucosamine": [[2, 3]],
    "D-glucopyranose, C1 not given": [[2, 3]],
    // (the galactose, turned over, and the reducing glucose, its C3 hydroxyl beside the link's O)
    lactose: [[3, 4], [2]],
    cellobiose: [[2, 3], [2]],
  };

  it.each(Object.entries(CHAIRS))("%s: each group exactly on its place but where its label could not stand there", (name, smiles) => {
    const g = fromSmiles(smiles);
    const out = layout2D(g);
    const units = factsOf(g).sugars.units;
    const off = units.map((u, k) => [...new Set(placesOf(g, out, k).filter((p) => Math.abs(p.turn) > 1e-6).map((p) => u.atoms.indexOf(p.at)))].sort());
    expect(off).toEqual(TURNED[name as keyof typeof CHAIRS]);
  });

  it.each(["lactose", "cellobiose"] as const)("%s: the link's bonds exactly on their places; the reducing unit's C3 hydroxyl beside the link's O turned alone, the whole opening, within GROUP_TURN; two free groups each within half of PAIR_OPENING", (name) => {
    const g = fromSmiles(CHAIRS[name]);
    const out = layout2D(g);
    const s = factsOf(g).sugars;
    const [chain] = s.chains;
    const [link] = chain.links;
    s.units.forEach((u, k) => {
      for (const p of placesOf(g, out, k)) {
        if (p.group === link.via) expect(Math.abs(p.turn)).toBeLessThan(1e-6);
        else if (k === chain.reducing && u.atoms.indexOf(p.at) === 2) {
          expect(Math.abs(p.turn)).toBeGreaterThan(PAIR_OPENING / 2);
          expect(Math.abs(p.turn)).toBeLessThanOrEqual(GROUP_TURN + 1e-6);
        } else expect(Math.abs(p.turn)).toBeLessThanOrEqual(PAIR_OPENING / 2 + 1e-6);
      }
    });
    expect(angleAt(out, link.via, s.units[link.from].c1, link.at)).toBeCloseTo(150, 6);
    // (the unit further out turned over: its ring O in front, at the right)
    const other = s.units[link.from];
    expect(out.depth[other.o]!).toBeGreaterThan(out.depth[other.atoms[1]]!);
    expect(out.x[other.c1]).toBeCloseTo(Math.max(...other.atoms.map((a) => out.x[a])), 9);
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

  /** Each unit of a chain as `sugarChairs` lays it out, the reducing end first: whether turned over (its ring O in front), and the link's angle. */
  const chainPictures = (smiles: string) => {
    const g = fromSmiles(smiles);
    const mol = perceive(g);
    const laid = sugarChairs(mol)!;
    const s = factsOf(g).sugars;
    const [chain] = s.chains;
    const [link] = chain.links;
    const of = (k: number) => laid.get(mol.systemOf[s.units[k].c1])!;
    const over = (k: number) => of(k).depth.get(s.units[k].o)! > of(k).depth.get(s.units[k].atoms[1])!;
    return {
      reducing: over(chain.reducing),
      other: over(link.from),
      angle: linkAngle(of(link.to), link.at, of(link.from), s.units[link.from].c1, link.via)!,
      laid: of(link.from),
      unit: s.units[link.from],
      g,
    };
  };

  it.each(["lactose", "cellobiose"] as const)("%s: the beta(1->4) link 180 degrees with both units alike, so the further unit turned over, 150 degrees at its O", (name) => {
    const p = chainPictures(CHAINS[name]);
    expect(p.reducing).toBe(false);
    expect(p.other).toBe(true);
    expect(p.angle).toBeCloseTo(150, 6);
  });

  it("maltose: the alpha(1->4) link 75 degrees with both units alike, neither turned over", () => {
    const p = chainPictures(CHAINS.maltose);
    expect(p.reducing).toBe(false);
    expect(p.other).toBe(false);
    expect(p.angle).toBeCloseTo(75, 6);
  });

  it("lactose: the galactose turned over, its O4 on its axial place pointing down; its picture the standard one mirrored top to bottom", () => {
    const p = chainPictures(CHAINS.lactose);
    const c4 = p.unit.atoms[3];
    const o4 = factsOf(p.g).around[c4].find((x) => !p.unit.atoms.includes(x) && p.laid.hints.get(c4)?.has(x))!;
    const v = { x: p.laid.hints.get(c4)!.get(o4)!.x - p.laid.pos.get(c4)!.x, y: p.laid.hints.get(c4)!.get(o4)!.y - p.laid.pos.get(c4)!.y };
    expect(v.x).toBeCloseTo(0, 9);
    expect(v.y).toBeLessThan(0);
    const back = turnedOver(p.laid);
    for (const a of p.unit.atoms) {
      expect(back.depth.get(a)!).toBeCloseTo(-p.laid.depth.get(a)!, 12);
      expect(back.pos.get(a)!.y).toBeCloseTo(-p.laid.pos.get(a)!.y, 12);
    }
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
