import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import { forgetLaidOut, layout2D, measureLaidOut, type Layout2D } from "./engine";
import { drawnRegular } from "./macrocycle";
import { perceive, type LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { isMacrocycle } from "./ringSystem";
import { smilesInput } from "./smilesInput";
import { measured } from "../../testing/timeouts";

// A ring of nine or more whose double bonds are all cis, where no closed zigzag of its size has corners enough for them, is drawn as a
// regular polygon, as a ring of three to eight is (docs/LAYOUT-2D.md, section 2, *Macrocycles*): a regular polygon draws every bond in
// it cis. Rings a zigzag holds are drawn as before.

/** Each ring double bond's configuration as the input gives it, read against the ring's own atoms: "Z", "E", or "-" where none is given. */
function ringDoubles(input: LayoutInput, ring: readonly number[]): string[] {
  const n = ring.length;
  return ring.flatMap((u, k) => {
    const v = ring[(k + 1) % n];
    const b = input.bonds.find((e) => e.order === 2 && ((e.a === u && e.b === v) || (e.a === v && e.b === u)));
    if (!b) return [];
    if (!b.stereo) return ["-"];
    const [before, after] = [ring[(k - 1 + n) % n], ring[(k + 2) % n]];
    const onU = b.stereo.refs.find((r) => r !== v && input.bonds.some((e) => (e.a === u && e.b === r) || (e.a === r && e.b === u)))!;
    const onV = b.stereo.refs.find((r) => r !== onU)!;
    return [b.stereo.cis !== (onU !== before) !== (onV !== after) ? "Z" : "E"];
  });
}

/** The angles round a ring as drawn, in degrees, and its bond lengths. */
function shapeOf(out: Layout2D, ring: readonly number[]): { angles: number[]; bonds: number[] } {
  const n = ring.length;
  const at = (k: number) => ({ x: out.x[ring[(k + n) % n]], y: out.y[ring[(k + n) % n]] });
  return {
    angles: ring.map((_, k) => {
      const [p, a, q] = [at(k - 1), at(k), at(k + 1)];
      const t = Math.atan2(p.y - a.y, p.x - a.x) - Math.atan2(q.y - a.y, q.x - a.x);
      return (Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) * 180) / Math.PI;
    }),
    bonds: ring.map((_, k) => Math.hypot(at(k + 1).x - at(k).x, at(k + 1).y - at(k).y)),
  };
}

/** The input's largest ring. */
function largest(input: LayoutInput): number[] {
  return perceive(input).rings.reduce((a, r) => (r.length > a.length ? r : a));
}

/** Laid out afresh: the engine keeps its last drawings, and a repeat would be a copy. */
function laid(input: LayoutInput): Layout2D {
  forgetLaidOut();
  return layout2D(input);
}

/** Whether `ring` is drawn as the regular polygon of its size: every bond one length, every angle the polygon's. */
function expectRegular(out: Layout2D, ring: readonly number[]): void {
  const { angles, bonds } = shapeOf(out, ring);
  for (const l of bonds) expect(l / bonds[0]).toBeCloseTo(1, 4);
  for (const t of angles) expect(t).toBeCloseTo(180 - 360 / ring.length, 2);
}

describe("a ring of nine or more whose double bonds are all cis, which no zigzag of its size keeps", () => {
  it("draws ethyl 1H-azonine-1-carboxylate as a regular nonagon, its four double bonds Z, its CO2Et straight out from N", () => {
    const input = smilesInput("CCOC(=O)N1/C=C\\C=C/C=C\\C=C/1");
    const ring = largest(input);
    expect(ring).toHaveLength(9);
    // (Meno's own reader gives every ring double bond Z)
    expect(ringDoubles(input, ring)).toEqual(["Z", "Z", "Z", "Z"]);
    const mol = perceive(input);
    expect(isMacrocycle(mol, ring)).toBe(false);
    const out = laid(input);
    expect(notAsGiven(input, out)).toEqual([]);
    expectRegular(out, ring);
    // (the N's bond out on the line from the ring's middle through it)
    const n = input.atoms.findIndex((a) => a.el === "N");
    const c = input.bonds.map((b) => (b.a === n ? b.b : b.b === n ? b.a : -1)).find((v) => v >= 0 && !ring.includes(v))!;
    const mid = { x: ring.reduce((s, a) => s + out.x[a], 0) / 9, y: ring.reduce((s, a) => s + out.y[a], 0) / 9 };
    const out1 = Math.atan2(out.y[c] - out.y[n], out.x[c] - out.x[n]);
    const radial = Math.atan2(out.y[n] - mid.y, out.x[n] - mid.x);
    expect(Math.cos(out1 - radial)).toBeCloseTo(1, 4);
    const m = measureLaidOut(input, out);
    expect(m.overlaps + m.crossings + m.clashes + m.wrongDoubles).toBe(0);
    // (measured as the regular ring it is: not round a zigzag's corners)
    expect(m.ringError).toBeCloseTo(0, 6);
    expect(m.macroAngleError).toBeCloseTo(0, 6);
  });

  it("draws cyclononatetraene, all Z, as a regular nonagon", () => {
    // (written with the CH2's own two bonds marked: from C1=C\C=C/C=C\C=C/C1 Meno's reader leaves the first double bond open, its
    // CH2 side unmarked)
    expect(ringDoubles(smilesInput("C1=C\\C=C/C=C\\C=C/C1"), largest(smilesInput("C1=C\\C=C/C=C\\C=C/C1")))).toContain("-");
    const input = smilesInput("C1/C=C\\C=C/C=C\\C=C/1");
    const ring = largest(input);
    expect(ringDoubles(input, ring)).toEqual(["Z", "Z", "Z", "Z"]);
    const out = laid(input);
    expect(notAsGiven(input, out)).toEqual([]);
    expectRegular(out, ring);
  });

  it("draws all-cis [10]annulene as a regular decagon, its five double bonds Z", () => {
    // (no marks on its bonds give all five Z: each single bond lies between two of them, and marks alternating round five would
    // not close - so its fifth is given here as the drawing reader gives it from a decagon: cis)
    const input = smilesInput("C1=C\\C=C/C=C\\C=C/C=C/1");
    const ring = largest(input);
    expect(ringDoubles(input, ring)).toEqual(["Z", "Z", "Z", "Z", "E"]);
    for (const b of input.bonds) if (b.stereo && !b.stereo.cis) b.stereo = { ...b.stereo, cis: true };
    expect(ringDoubles(input, ring)).toEqual(["Z", "Z", "Z", "Z", "Z"]);
    const out = laid(input);
    expect(notAsGiven(input, out)).toEqual([]);
    expectRegular(out, ring);
  });

  it("draws one with a ring fused on its side regular too, where that side, cis as well, leaves the zigzag no shape: a benzo-fused cyclononatriene", () => {
    // (its three double bonds alone a zigzag of nine keeps; with the benzene's side as well, none does - laid as a zigzag, the
    // benzene was drawn over the ring)
    const input = smilesInput("C1/C=C\\C=C/c2ccccc2/C=C\\1");
    const mol = perceive(input);
    const nine = mol.rings.find((r) => r.length === 9)!;
    const six = mol.rings.find((r) => r.length === 6)!;
    expect(isMacrocycle(mol, nine)).toBe(false);
    const out = laid(input);
    expect(notAsGiven(input, out)).toEqual([]);
    expectRegular(out, nine);
    expectRegular(out, six);
    const m = measureLaidOut(input, out);
    expect(m.overlaps + m.crossings + m.clashes).toBe(0);
  });

  it("is a rule of the ring alone: a trans double bond, one given cis that a zigzag keeps, or a ring bridged across another leaves it a macrocycle", () => {
    const cisAt = (...is: number[]) => is.map((i) => ({ i, cis: true }));
    const nine = Array.from({ length: 9 }, (_, i) => i);
    expect(drawnRegular(nine, [nine], cisAt(0, 2, 4, 6))).toBe(true);
    // (one of them trans; two cis, which a zigzag of nine keeps; none given)
    expect(drawnRegular(nine, [nine], [...cisAt(0, 2, 4), { i: 6, cis: false }])).toBe(false);
    expect(drawnRegular(nine, [nine], cisAt(0, 2))).toBe(false);
    expect(drawnRegular(nine, [nine], [])).toBe(false);
    // (eight and fewer are regular already: not this rule's)
    expect(drawnRegular(nine.slice(0, 8), [nine.slice(0, 8)], cisAt(0, 2, 4, 6))).toBe(false);
    // (sharing three atoms with another ring: bridged, laid as before)
    expect(drawnRegular(nine, [nine, [0, 1, 2, 9]], cisAt(0, 2, 4, 6))).toBe(false);
  });
});

describe("rings a zigzag holds, or regular already, drawn as before", () => {
  it("draws (Z)-cyclooctene as a regular octagon and (E)-cyclooctene with one end of its double bond dented in", () => {
    const z = smilesInput("C1CCC/C=C\\CC1");
    const zr = largest(z);
    const zo = laid(z);
    expect(notAsGiven(z, zo)).toEqual([]);
    expectRegular(zo, zr);
    const e = smilesInput("C1CCC/C=C/CC1");
    const er = largest(e);
    expect(ringDoubles(e, er)).toEqual(["E"]);
    const eo = laid(e);
    expect(notAsGiven(e, eo)).toEqual([]);
    // (one angle turned in past a straight line's other side: the dent)
    expect(Math.min(...shapeOf(eo, er).angles)).toBeLessThan(120);
  });

  it("draws (E)- and (Z)-cyclononene as a zigzag closed on itself, each double bond as given", () => {
    for (const [smiles, given] of [
      ["C1CCC/C=C/CCC1", "E"],
      ["C1CCC/C=C\\CCC1", "Z"],
    ]) {
      const input = smilesInput(smiles);
      const ring = largest(input);
      expect(ringDoubles(input, ring)).toEqual([given]);
      expect(isMacrocycle(perceive(input), ring)).toBe(true);
      const out = laid(input);
      expect(notAsGiven(input, out), smiles).toEqual([]);
      // (no angle a nonagon's 140 degrees: the shape of a ring of ten on the lattice, two atoms drawn together)
      for (const t of shapeOf(out, ring).angles) expect(t).toBeLessThan(132);
    }
  });

  it("draws a macrolide and a cyclic peptide from the benchmark, erythromycin and ciclosporin, as macrocycles, as given", () => {
    for (const name of ["Erythromycin", "Ciclosporin"]) {
      const input = smilesInput(benchmark.molecules.find((m) => m.name === name)!.smiles);
      const mol = perceive(input);
      const ring = largest(input);
      expect(ring.length).toBeGreaterThanOrEqual(14);
      expect(isMacrocycle(mol, ring), name).toBe(true);
      const out = laid(input);
      expect(notAsGiven(input, out), name).toEqual([]);
      const m = measureLaidOut(input, out);
      expect(m.overlaps + m.crossings, name).toBe(0);
    }
  }, measured(1_600));
});
